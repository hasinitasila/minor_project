import dotenv from 'dotenv';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

process.env.PORT = '5014';

const { default: app, httpServer } = await import('./src/index.js');
const { pool, query } = await import('./src/db/index.js');
const { stopExpirySweeper } = await import('./src/services/expirySweeper.js');
const {
  sendToUsers,
  sendToFlat,
  sendToRole,
  sendToRoles,
  setSendNotificationFn,
  resetSendNotificationFn,
} = await import('./src/services/push.js');
const {
  ensureSubscriptionMatchesKey,
  doKeysMatch,
  urlBase64ToUint8Array,
} = await import('../client/src/lib/pushNotifications.js');

const BASE_URL = 'http://127.0.0.1:5014';

// Track test resources to clean up safely
const createdNoticeIds = [];
const createdComplaintIds = [];
const createdPassIds = [];
const createdVisitIds = [];
const createdSubscriptionEndpoints = new Set();

let recordedPushes = [];

function stubSendSuccess(subscription, payloadString, options) {
  recordedPushes.push({
    subscription,
    payloadString,
    parsedPayload: JSON.parse(payloadString),
    options,
    time: Date.now(),
  });
  return Promise.resolve({ statusCode: 201 });
}

function clearRecordedPushes() {
  recordedPushes = [];
}

async function waitForRecordedPushes(minCount = 1, timeoutMs = 3500) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (recordedPushes.length >= minCount) return;
    await new Promise((r) => setTimeout(r, 50));
  }
}

async function runTests() {
  console.log('=== Starting Web Push Notification Automated Tests ===\n');

  // Let HTTP server bind
  await new Promise((r) => setTimeout(r, 600));

  // 1. Authenticate test users
  console.log('1. Logging in test users...');
  const login = async (email, password) => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(`Login failed for ${email}: ${data.message}`);
    return data;
  };

  const adminData = await login('admin@demo.com', 'demo1234');
  const adminToken = adminData.token;
  const adminId = adminData.user.id;

  const res1Data = await login('resident1@demo.com', 'demo1234');
  const res1Token = res1Data.token;
  const res1Id = res1Data.user.id;
  const flat1Id = res1Data.user.flat_id;

  const res2Data = await login('resident2@demo.com', 'demo1234');
  const res2Token = res2Data.token;
  const res2Id = res2Data.user.id;
  const flat2Id = res2Data.user.flat_id;

  const guardData = await login('guard1@demo.com', 'demo1234');
  const guardToken = guardData.token;
  const guardId = guardData.user.id;

  console.log(`   Admin: ${adminId}, Resident 1: ${res1Id} (Flat ${flat1Id}), Resident 2: ${res2Id} (Flat ${flat2Id}), Guard: ${guardId}`);

  // Set default low-level send stub
  setSendNotificationFn(stubSendSuccess);

  // ---------------------------------------------------------
  // 2. GET /api/push/public-key
  // ---------------------------------------------------------
  console.log('\n2. Testing GET /api/push/public-key...');
  {
    // Unauth
    const unauthRes = await fetch(`${BASE_URL}/api/push/public-key`);
    if (unauthRes.status !== 401) {
      throw new Error(`Expected 401 for unauthenticated public-key, got ${unauthRes.status}`);
    }

    // Auth
    const res = await fetch(`${BASE_URL}/api/push/public-key`, {
      headers: { Authorization: `Bearer ${res1Token}` },
    });
    if (!res.ok) throw new Error(`Failed to get public key: ${res.status}`);
    const body = await res.json();
    if (!body.publicKey || body.publicKey !== process.env.VAPID_PUBLIC_KEY) {
      throw new Error('Public key mismatch with environment variable');
    }
    console.log('   ✓ GET /api/push/public-key returns correct public key and rejects unauth (401)');
  }

  // ---------------------------------------------------------
  // 3. POST /api/push/subscribe Input Validation
  // ---------------------------------------------------------
  console.log('\n3. Testing POST /api/push/subscribe input validation...');
  {
    // Unauth
    const unauthRes = await fetch(`${BASE_URL}/api/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: 'https://push.example.com/sub/1', keys: { p256dh: 'abc', auth: 'xyz' } }),
    });
    if (unauthRes.status !== 401) {
      throw new Error(`Expected 401 for unauthenticated subscribe, got ${unauthRes.status}`);
    }

    // Missing endpoint
    const bad1 = await fetch(`${BASE_URL}/api/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
      body: JSON.stringify({ keys: { p256dh: 'abc', auth: 'xyz' } }),
    });
    if (bad1.status !== 400) throw new Error(`Expected 400 for missing endpoint, got ${bad1.status}`);

    // HTTP instead of HTTPS
    const bad2 = await fetch(`${BASE_URL}/api/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
      body: JSON.stringify({ endpoint: 'http://push.example.com/sub/1', keys: { p256dh: 'abc', auth: 'xyz' } }),
    });
    if (bad2.status !== 400) throw new Error(`Expected 400 for HTTP endpoint, got ${bad2.status}`);

    // Non-URL endpoint
    const bad3 = await fetch(`${BASE_URL}/api/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
      body: JSON.stringify({ endpoint: 'not-a-valid-url', keys: { p256dh: 'abc', auth: 'xyz' } }),
    });
    if (bad3.status !== 400) throw new Error(`Expected 400 for invalid URL endpoint, got ${bad3.status}`);

    // Missing p256dh
    const bad4 = await fetch(`${BASE_URL}/api/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
      body: JSON.stringify({ endpoint: 'https://push.example.com/sub/1', keys: { auth: 'xyz' } }),
    });
    if (bad4.status !== 400) throw new Error(`Expected 400 for missing p256dh, got ${bad4.status}`);

    // Missing auth
    const bad5 = await fetch(`${BASE_URL}/api/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
      body: JSON.stringify({ endpoint: 'https://push.example.com/sub/1', keys: { p256dh: 'abc' } }),
    });
    if (bad5.status !== 400) throw new Error(`Expected 400 for missing auth, got ${bad5.status}`);

    // Oversized endpoint (> 2000 chars)
    const longEndpoint = 'https://push.example.com/' + 'a'.repeat(2100);
    const bad6 = await fetch(`${BASE_URL}/api/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
      body: JSON.stringify({ endpoint: longEndpoint, keys: { p256dh: 'abc', auth: 'xyz' } }),
    });
    if (bad6.status !== 400) throw new Error(`Expected 400 for oversized endpoint, got ${bad6.status}`);

    console.log('   ✓ Input validation rejects missing endpoint, http URL, non-URL, missing keys, and oversized endpoints');
  }

  // ---------------------------------------------------------
  // 4. POST /api/push/subscribe Upsert & Reassignment (Shared Device)
  // ---------------------------------------------------------
  console.log('\n4. Testing POST /api/push/subscribe upsert & reassignment on shared device...');
  const sharedEndpoint = `https://fcm.googleapis.com/fcm/send/test-shared-${Date.now()}`;
  createdSubscriptionEndpoints.add(sharedEndpoint);

  {
    // Step A: User 1 subscribes with sharedEndpoint
    const subRes1 = await fetch(`${BASE_URL}/api/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
      body: JSON.stringify({
        endpoint: sharedEndpoint,
        keys: { p256dh: 'p256dh-key-user1', auth: 'auth-key-user1' },
      }),
    });
    if (!subRes1.ok) throw new Error(`User 1 subscribe failed: ${subRes1.status}`);

    // Check DB
    const check1 = await query(`SELECT user_id, p256dh FROM push_subscriptions WHERE endpoint = $1`, [sharedEndpoint]);
    if (check1.rows.length !== 1 || check1.rows[0].user_id !== res1Id) {
      throw new Error(`Expected endpoint to belong to user 1 (${res1Id}), got ${JSON.stringify(check1.rows)}`);
    }

    // Step B: User 2 logs into same device and subscribes with same sharedEndpoint
    const subRes2 = await fetch(`${BASE_URL}/api/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res2Token}` },
      body: JSON.stringify({
        endpoint: sharedEndpoint,
        keys: { p256dh: 'p256dh-key-user2', auth: 'auth-key-user2' },
      }),
    });
    if (!subRes2.ok) throw new Error(`User 2 subscribe failed: ${subRes2.status}`);

    // Check DB: must now belong to user 2, exactly one row
    const check2 = await query(`SELECT user_id, p256dh FROM push_subscriptions WHERE endpoint = $1`, [sharedEndpoint]);
    if (check2.rows.length !== 1) {
      throw new Error(`Expected exactly 1 row for endpoint, found ${check2.rows.length}`);
    }
    if (check2.rows[0].user_id !== res2Id) {
      throw new Error(`Expected endpoint to be reassigned to user 2 (${res2Id}), but user_id is ${check2.rows[0].user_id}`);
    }
    if (check2.rows[0].p256dh !== 'p256dh-key-user2') {
      throw new Error(`Expected p256dh to be updated to user 2's key`);
    }

    console.log('   ✓ Shared device endpoint successfully reassigned from User 1 to User 2 without duplicate rows');
  }

  // ---------------------------------------------------------
  // 5. POST /api/push/unsubscribe Scoping
  // ---------------------------------------------------------
  console.log('\n5. Testing POST /api/push/unsubscribe scoping...');
  const user1Endpoint = `https://fcm.googleapis.com/fcm/send/test-user1-${Date.now()}`;
  createdSubscriptionEndpoints.add(user1Endpoint);

  {
    // Subscribe user 1 to user1Endpoint
    await fetch(`${BASE_URL}/api/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
      body: JSON.stringify({
        endpoint: user1Endpoint,
        keys: { p256dh: 'key1', auth: 'auth1' },
      }),
    });

    // Unauth unsubscribe -> 401
    const unauthUnsub = await fetch(`${BASE_URL}/api/push/unsubscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: user1Endpoint }),
    });
    if (unauthUnsub.status !== 401) throw new Error(`Expected 401 for unauth unsubscribe, got ${unauthUnsub.status}`);

    // User 2 attempts to unsubscribe user 1's endpoint
    const crossUnsub = await fetch(`${BASE_URL}/api/push/unsubscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res2Token}` },
      body: JSON.stringify({ endpoint: user1Endpoint }),
    });
    if (!crossUnsub.ok) throw new Error(`Cross unsub returned non-ok status: ${crossUnsub.status}`);

    // Confirm user 1's subscription in DB is NOT deleted
    const checkUser1StillExists = await query(`SELECT id, user_id FROM push_subscriptions WHERE endpoint = $1`, [user1Endpoint]);
    if (checkUser1StillExists.rows.length !== 1 || checkUser1StillExists.rows[0].user_id !== res1Id) {
      throw new Error("User 2 unsubscribed User 1's endpoint! Scoping failed.");
    }

    // User 1 unsubscribes their own endpoint
    const ownUnsub = await fetch(`${BASE_URL}/api/push/unsubscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
      body: JSON.stringify({ endpoint: user1Endpoint }),
    });
    if (!ownUnsub.ok) throw new Error(`User 1 own unsub failed: ${ownUnsub.status}`);

    // Confirm row is deleted
    const checkDeleted = await query(`SELECT id FROM push_subscriptions WHERE endpoint = $1`, [user1Endpoint]);
    if (checkDeleted.rows.length !== 0) {
      throw new Error("Expected User 1's subscription to be deleted from DB, but it still exists");
    }

    console.log("   ✓ User cannot delete another user's subscription; callers can only delete their own endpoint");
  }

  // ---------------------------------------------------------
  // Setup Subscriptions for Role & Trigger Scoping Tests
  // ---------------------------------------------------------
  console.log('\nSetting up test subscriptions for Admin, Resident 1, Resident 2, and Guard...');
  const adminEp = `https://fcm.googleapis.com/fcm/send/test-admin-${Date.now()}`;
  const res1Ep = `https://fcm.googleapis.com/fcm/send/test-res1-${Date.now()}`;
  const res2Ep = `https://fcm.googleapis.com/fcm/send/test-res2-${Date.now()}`;
  const guardEp = `https://fcm.googleapis.com/fcm/send/test-guard-${Date.now()}`;

  for (const ep of [adminEp, res1Ep, res2Ep, guardEp]) {
    createdSubscriptionEndpoints.add(ep);
  }

  const registerSub = async (token, endpoint) => {
    const res = await fetch(`${BASE_URL}/api/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        endpoint,
        keys: { p256dh: 'test-p256dh-key', auth: 'test-auth-key' },
      }),
    });
    if (!res.ok) throw new Error(`Failed to register subscription for ${endpoint}: ${res.status}`);
  };

  await registerSub(adminToken, adminEp);
  await registerSub(res1Token, res1Ep);
  await registerSub(res2Token, res2Ep);
  await registerSub(guardToken, guardEp);

  // ---------------------------------------------------------
  // 6. POST /api/push/test Endpoint
  // ---------------------------------------------------------
  console.log('\n6. Testing POST /api/push/test endpoint...');
  {
    clearRecordedPushes();
    const testRes = await fetch(`${BASE_URL}/api/push/test`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${res1Token}` },
    });
    if (!testRes.ok) throw new Error(`POST /api/push/test failed: ${testRes.status}`);

    await waitForRecordedPushes(1);

    if (recordedPushes.length !== 1) {
      throw new Error(`Expected exactly 1 test push for Resident 1, found ${recordedPushes.length}`);
    }
    const push = recordedPushes[0];
    if (push.subscription.endpoint !== res1Ep) {
      throw new Error(`Test push delivered to wrong endpoint: ${push.subscription.endpoint}`);
    }
    if (push.parsedPayload.title !== 'Test notification') {
      throw new Error(`Unexpected test notification title: ${push.parsedPayload.title}`);
    }
    if (push.parsedPayload.tag !== 'test-notification') {
      throw new Error(`Unexpected test tag: ${push.parsedPayload.tag}`);
    }
    if (push.parsedPayload.url !== '/') {
      throw new Error(`Unexpected test url: ${push.parsedPayload.url}`);
    }

    console.log("   ✓ POST /api/push/test reaches only caller's devices with correct test payload");
  }

  // ---------------------------------------------------------
  // 7. Trigger 1: Walk-in for Flat 101 -> Flat 101 Resident ONLY
  // ---------------------------------------------------------
  console.log('\n7. Testing Trigger 1: Walk-in for Flat 101...');
  {
    clearRecordedPushes();
    const walkinRes = await fetch(`${BASE_URL}/api/gate/walkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
      body: JSON.stringify({
        visitor_name: 'Priya Amazon',
        flat_id: flat1Id,
        purpose: 'Delivery',
      }),
    });
    const walkinData = await walkinRes.json();
    if (!walkinRes.ok) throw new Error(`Create walkin failed: ${walkinData.message}`);
    if (walkinData.visit?.id) createdVisitIds.push(walkinData.visit.id);

    await waitForRecordedPushes(1);

    // Verify: delivered to Resident 1 (Flat 101) only
    const res1Pushes = recordedPushes.filter((p) => p.subscription.endpoint === res1Ep);
    const res2Pushes = recordedPushes.filter((p) => p.subscription.endpoint === res2Ep);
    const guardPushes = recordedPushes.filter((p) => p.subscription.endpoint === guardEp);
    const adminPushes = recordedPushes.filter((p) => p.subscription.endpoint === adminEp);

    if (res1Pushes.length !== 1) {
      throw new Error(`Expected 1 walkin push to Resident 1, got ${res1Pushes.length}`);
    }
    if (res2Pushes.length !== 0) {
      throw new Error(`Resident 2 received walkin push for Flat 101! Scoping failed.`);
    }
    if (guardPushes.length !== 0 || adminPushes.length !== 0) {
      throw new Error('Guard or Admin received resident walk-in push!');
    }

    const payload = res1Pushes[0].parsedPayload;
    if (payload.title !== 'Visitor at the gate') {
      throw new Error(`Expected title 'Visitor at the gate', got '${payload.title}'`);
    }
    if (!payload.body.includes('Priya Amazon') || !payload.body.includes('Delivery')) {
      throw new Error(`Payload body missing visitor details: ${payload.body}`);
    }
    if (!payload.tag || !payload.tag.startsWith('walkin-')) {
      throw new Error(`Expected tag 'walkin-<id>', got '${payload.tag}'`);
    }
    if (payload.url !== '/resident') {
      throw new Error(`Expected url '/resident', got '${payload.url}'`);
    }
    if (!payload.requireInteraction) {
      throw new Error(`Expected requireInteraction to be true for walkin`);
    }
    if (res1Pushes[0].options.TTL !== 60) {
      throw new Error(`Expected walkin TTL to be 60s, got ${res1Pushes[0].options.TTL}`);
    }

    console.log('   ✓ Walk-in request notifies Flat 101 resident only; Flat 102, guards, admins receive nothing');
  }

  // ---------------------------------------------------------
  // 8. Trigger 2: Gate Entry for Pre-approved Pass -> Pass Creator ONLY
  // ---------------------------------------------------------
  console.log('\n8. Testing Trigger 2: Gate entry for pre-approved pass...');
  {
    // Resident 1 creates a pre-approved pass
    const passRes = await fetch(`${BASE_URL}/api/passes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
      body: JSON.stringify({
        visitor_name: 'Dr. Ramesh Kumar',
        visitor_phone: '9876543210',
        purpose: 'Medical Visit',
        valid_from: new Date().toISOString(),
        valid_to: new Date(Date.now() + 86400000).toISOString(),
      }),
    });
    const passData = await passRes.json();
    if (!passRes.ok) throw new Error(`Pass creation failed: ${passData.message}`);
    const passId = passData.pass.id;
    const passCode = passData.pass.code;
    createdPassIds.push(passId);

    clearRecordedPushes();

    // Guard logs entry using code
    const entryRes = await fetch(`${BASE_URL}/api/gate/entry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
      body: JSON.stringify({ code: passCode }),
    });
    const entryData = await entryRes.json();
    if (!entryRes.ok) throw new Error(`Gate entry failed: ${entryData.message}`);
    if (entryData.visit?.id) createdVisitIds.push(entryData.visit.id);

    await waitForRecordedPushes(1);

    const res1Pushes = recordedPushes.filter((p) => p.subscription.endpoint === res1Ep);
    const res2Pushes = recordedPushes.filter((p) => p.subscription.endpoint === res2Ep);

    if (res1Pushes.length !== 1) {
      throw new Error(`Expected 1 arrival push to pass creator (Resident 1), got ${res1Pushes.length}`);
    }
    if (res2Pushes.length !== 0) {
      throw new Error(`Resident 2 received arrival push for Resident 1's guest!`);
    }

    const payload = res1Pushes[0].parsedPayload;
    if (payload.title !== 'Your guest has arrived') {
      throw new Error(`Expected title 'Your guest has arrived', got '${payload.title}'`);
    }
    if (!payload.body.includes('Dr. Ramesh Kumar entered at')) {
      throw new Error(`Payload body missing visitor arrival info: ${payload.body}`);
    }
    // Never include phone number in payload
    if (payload.body.includes('9876543210')) {
      throw new Error('Visitor phone number leaked into push payload!');
    }
    if (!payload.tag || !payload.tag.startsWith('arrival-')) {
      throw new Error(`Expected tag 'arrival-<id>', got '${payload.tag}'`);
    }
    if (payload.url !== '/resident/history') {
      throw new Error(`Expected url '/resident/history', got '${payload.url}'`);
    }

    console.log('   ✓ Gate arrival notifies the pass creator only; no phone numbers in payload');
  }

  // ---------------------------------------------------------
  // 9. Trigger 3: Emergency Notice vs General Notice
  // ---------------------------------------------------------
  console.log('\n9. Testing Trigger 3: Emergency Notice vs General Notice...');
  {
    // A. General Notice -> No push notifications sent
    clearRecordedPushes();
    const genRes = await fetch(`${BASE_URL}/api/admin/notices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        title: 'Community Garden Cleanup',
        body: 'Join us this Sunday morning for the garden cleanup.',
        category: 'general',
      }),
    });
    const genData = await genRes.json();
    if (!genRes.ok) throw new Error(`Create general notice failed: ${genData.message}`);
    createdNoticeIds.push(genData.notice?.id || genData.id);

    // Wait a brief period to confirm zero pushes arrive
    await new Promise((r) => setTimeout(r, 600));

    if (recordedPushes.length !== 0) {
      throw new Error(`General notice sent ${recordedPushes.length} push notifications; should send 0`);
    }
    console.log('   ✓ General notice dispatches 0 push notifications');

    // B. Emergency Notice -> Residents and Guards receive push
    clearRecordedPushes();
    const emergRes = await fetch(`${BASE_URL}/api/admin/notices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        title: 'Water Supply Disruption',
        body: 'Main pipe burst in Block A. Repair in progress.',
        category: 'emergency',
      }),
    });
    const emergData = await emergRes.json();
    if (!emergRes.ok) throw new Error(`Create emergency notice failed: ${emergData.message}`);
    createdNoticeIds.push(emergData.notice?.id || emergData.id);

    await waitForRecordedPushes(3);

    const res1Pushes = recordedPushes.filter((p) => p.subscription.endpoint === res1Ep);
    const res2Pushes = recordedPushes.filter((p) => p.subscription.endpoint === res2Ep);
    const guardPushes = recordedPushes.filter((p) => p.subscription.endpoint === guardEp);
    const adminPushes = recordedPushes.filter((p) => p.subscription.endpoint === adminEp);

    if (res1Pushes.length !== 1 || res2Pushes.length !== 1) {
      throw new Error('Not all active residents received emergency notice push');
    }
    if (guardPushes.length !== 1) {
      throw new Error('Guard did not receive emergency notice push');
    }
    if (adminPushes.length !== 0) {
      throw new Error('Admin received emergency notice push when only resident & guard were targeted');
    }

    const payload = res1Pushes[0].parsedPayload;
    if (payload.title !== 'Emergency: Water Supply Disruption') {
      throw new Error(`Expected title 'Emergency: Water Supply Disruption', got '${payload.title}'`);
    }
    if (!payload.requireInteraction) {
      throw new Error('Expected requireInteraction: true for emergency notice');
    }

    console.log('   ✓ Emergency notice notifies all active residents and guards; admin excluded');
  }

  // ---------------------------------------------------------
  // 10. Trigger 4 & 5: Complaints (New Complaint & Status/Comment Updates)
  // ---------------------------------------------------------
  console.log('\n10. Testing Trigger 4 & 5: Complaints push scoping...');
  {
    // A. Resident 1 creates complaint -> Admins receive push
    clearRecordedPushes();
    const compRes = await fetch(`${BASE_URL}/api/complaints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
      body: JSON.stringify({
        title: 'Elevator squeaking loudly',
        description: 'Block A lift 2 makes high pitch grinding noise.',
        category: 'lift',
        priority: 'high',
      }),
    });
    const compData = await compRes.json();
    if (!compRes.ok) throw new Error(`Create complaint failed: ${compData.message}`);
    const compId = compData.complaint?.id || compData.id;
    createdComplaintIds.push(compId);

    await waitForRecordedPushes(1);

    const adminPushes = recordedPushes.filter((p) => p.subscription.endpoint === adminEp);
    const res1Pushes = recordedPushes.filter((p) => p.subscription.endpoint === res1Ep);
    const res2Pushes = recordedPushes.filter((p) => p.subscription.endpoint === res2Ep);

    if (adminPushes.length !== 1) {
      throw new Error(`Expected 1 push to Admin on new complaint, got ${adminPushes.length}`);
    }
    if (res1Pushes.length !== 0 || res2Pushes.length !== 0) {
      throw new Error('Residents received push notification for new complaint creation!');
    }

    const adminPayload = adminPushes[0].parsedPayload;
    if (adminPayload.title !== 'New complaint') {
      throw new Error(`Expected title 'New complaint', got '${adminPayload.title}'`);
    }
    if (!adminPayload.body.includes('Elevator squeaking loudly')) {
      throw new Error(`Body missing complaint title: ${adminPayload.body}`);
    }
    if (adminPayload.url !== '/admin/complaints') {
      throw new Error(`Expected url '/admin/complaints', got '${adminPayload.url}'`);
    }
    console.log('   ✓ New complaint notifies admins only');

    // B. Admin updates complaint status -> Resident 1 (creator) receives push
    clearRecordedPushes();
    const statusUpdateRes = await fetch(`${BASE_URL}/api/admin/complaints/${compId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        status: 'in_progress',
        message: 'Technician scheduled for 3 PM.',
      }),
    });
    if (!statusUpdateRes.ok) throw new Error(`Update status failed: ${statusUpdateRes.status}`);

    await waitForRecordedPushes(1);

    const res1StatusPushes = recordedPushes.filter((p) => p.subscription.endpoint === res1Ep);
    const res2StatusPushes = recordedPushes.filter((p) => p.subscription.endpoint === res2Ep);

    if (res1StatusPushes.length !== 1) {
      throw new Error(`Expected 1 push to complaint creator (Resident 1), got ${res1StatusPushes.length}`);
    }
    if (res2StatusPushes.length !== 0) {
      throw new Error(`Resident 2 received push for Resident 1's complaint status update!`);
    }
    const updatePayload = res1StatusPushes[0].parsedPayload;
    if (updatePayload.title !== 'Complaint update') {
      throw new Error(`Expected title 'Complaint update', got '${updatePayload.title}'`);
    }
    if (!updatePayload.body.includes('in_progress')) {
      throw new Error(`Expected body to reflect in_progress status, got '${updatePayload.body}'`);
    }
    if (updatePayload.url !== '/resident/complaints') {
      throw new Error(`Expected url '/resident/complaints', got '${updatePayload.url}'`);
    }
    console.log('   ✓ Complaint status change notifies the complaint creator only');

    // C. Admin adds comment -> Resident 1 receives push
    clearRecordedPushes();
    const commentRes = await fetch(`${BASE_URL}/api/admin/complaints/${compId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        message: 'Motor bearing has been lubricated and tested.',
      }),
    });
    if (!commentRes.ok) throw new Error(`Add comment failed: ${commentRes.status}`);

    await waitForRecordedPushes(1);

    const res1CommentPushes = recordedPushes.filter((p) => p.subscription.endpoint === res1Ep);
    if (res1CommentPushes.length !== 1) {
      throw new Error(`Expected 1 push to complaint creator on admin comment, got ${res1CommentPushes.length}`);
    }
    const commentPayload = res1CommentPushes[0].parsedPayload;
    if (commentPayload.title !== 'Complaint update') {
      throw new Error(`Expected title 'Complaint update', got '${commentPayload.title}'`);
    }
    if (!commentPayload.body.includes('New comment')) {
      throw new Error(`Expected body to mention 'New comment', got '${commentPayload.body}'`);
    }
    console.log('   ✓ Admin comment on complaint notifies the complaint creator only');
  }

  // ---------------------------------------------------------
  // 11. Inactive Users Receive Nothing
  // ---------------------------------------------------------
  console.log('\n11. Testing inactive user filtering...');
  {
    // Deactivate Resident 2 temporarily
    await query(`UPDATE users SET is_active = false WHERE id = $1`, [res2Id]);

    try {
      clearRecordedPushes();
      await sendToRoles(['resident', 'guard'], {
        title: 'Fire Drill Alert',
        body: 'Scheduled drill at 4 PM.',
      });

      const res2Pushes = recordedPushes.filter((p) => p.subscription.endpoint === res2Ep);
      const res1Pushes = recordedPushes.filter((p) => p.subscription.endpoint === res1Ep);

      if (res2Pushes.length !== 0) {
        throw new Error('Deactivated user received push notification!');
      }
      if (res1Pushes.length !== 1) {
        throw new Error('Active resident did not receive push when another was inactive');
      }
      console.log('   ✓ Deactivated user received zero push notifications');
    } finally {
      // Restore Resident 2
      await query(`UPDATE users SET is_active = true WHERE id = $1`, [res2Id]);
    }
  }

  // ---------------------------------------------------------
  // 12. Stale Subscription Pruning (410/404 vs 500)
  // ---------------------------------------------------------
  console.log('\n12. Testing stale subscription pruning (410 Gone / 404 Not Found vs 500 Server Error)...');
  {
    const prune410Ep = `https://fcm.googleapis.com/fcm/send/test-prune-410-${Date.now()}`;
    const prune404Ep = `https://fcm.googleapis.com/fcm/send/test-prune-404-${Date.now()}`;
    const keep500Ep = `https://fcm.googleapis.com/fcm/send/test-keep-500-${Date.now()}`;

    for (const ep of [prune410Ep, prune404Ep, keep500Ep]) {
      createdSubscriptionEndpoints.add(ep);
    }

    await registerSub(res1Token, prune410Ep);
    await registerSub(res1Token, prune404Ep);
    await registerSub(res1Token, keep500Ep);

    // Case A: 410 Gone -> deletes subscription
    setSendNotificationFn(async (sub) => {
      if (sub.endpoint === prune410Ep) {
        const err = new Error('Subscription expired');
        err.statusCode = 410;
        throw err;
      }
      return { statusCode: 201 };
    });

    await sendToUsers([res1Id], { title: 'Prune Test', body: 'Testing 410' });
    const check410 = await query(`SELECT id FROM push_subscriptions WHERE endpoint = $1`, [prune410Ep]);
    if (check410.rows.length !== 0) {
      throw new Error('Subscription with 410 response was not pruned from DB');
    }
    console.log('   ✓ 410 Gone pruned subscription immediately');

    // Case B: 404 Not Found -> deletes subscription
    setSendNotificationFn(async (sub) => {
      if (sub.endpoint === prune404Ep) {
        const err = new Error('Subscription not found');
        err.statusCode = 404;
        throw err;
      }
      return { statusCode: 201 };
    });

    await sendToUsers([res1Id], { title: 'Prune Test', body: 'Testing 404' });
    const check404 = await query(`SELECT id FROM push_subscriptions WHERE endpoint = $1`, [prune404Ep]);
    if (check404.rows.length !== 0) {
      throw new Error('Subscription with 404 response was not pruned from DB');
    }
    console.log('   ✓ 404 Not Found pruned subscription immediately');

    // Case C: 500 Internal Server Error -> does NOT delete subscription
    setSendNotificationFn(async (sub) => {
      if (sub.endpoint === keep500Ep) {
        const err = new Error('Remote push server error');
        err.statusCode = 500;
        throw err;
      }
      return { statusCode: 201 };
    });

    await sendToUsers([res1Id], { title: 'Prune Test', body: 'Testing 500' });
    const check500 = await query(`SELECT id FROM push_subscriptions WHERE endpoint = $1`, [keep500Ep]);
    if (check500.rows.length !== 1) {
      throw new Error('Subscription with 500 error was incorrectly deleted from DB!');
    }
    console.log('   ✓ 500 Server Error preserved the subscription without deleting it');

    // Reset stub
    setSendNotificationFn(stubSendSuccess);
  }

  // ---------------------------------------------------------
  // 13. Resilience: Throwing Stub Does Not Fail Caller Request
  // ---------------------------------------------------------
  console.log('\n13. Testing resilience: throwing push service does not fail caller request...');
  {
    setSendNotificationFn(async () => {
      throw new Error('Catastrophic push gateway network failure');
    });

    const safeWalkinRes = await fetch(`${BASE_URL}/api/gate/walkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
      body: JSON.stringify({
        visitor_name: 'Resilient Visitor',
        flat_id: flat1Id,
        purpose: 'Inspection',
      }),
    });

    const safeWalkinData = await safeWalkinRes.json();
    if (!safeWalkinRes.ok) {
      throw new Error(`Caller request failed when push failed! Status: ${safeWalkinRes.status}`);
    }
    if (safeWalkinData.visit?.id) createdVisitIds.push(safeWalkinData.visit.id);
    console.log('   ✓ Gate walk-in succeeded with HTTP 201 despite push service throwing an exception (fire-and-forget)');

    setSendNotificationFn(stubSendSuccess);
  }

  // ---------------------------------------------------------
  // 14. Payload Format & Constraints (< 2 KB, no secrets)
  // ---------------------------------------------------------
  console.log('\n14. Testing payload formatting and security constraints...');
  {
    clearRecordedPushes();
    await sendToUsers([res1Id], {
      title: 'Important Alert',
      body: 'Detailed announcement text.',
      tag: 'custom-tag-1',
      url: '/resident/notices',
      requireInteraction: true,
    });

    if (recordedPushes.length === 0) throw new Error('Expected at least 1 push');
    const sentPush = recordedPushes[0];
    const byteLength = Buffer.byteLength(sentPush.payloadString, 'utf8');
    if (byteLength > 2000) {
      throw new Error(`Payload exceeded 2000 bytes: ${byteLength} bytes`);
    }
    if (!sentPush.parsedPayload.title || !sentPush.parsedPayload.url) {
      throw new Error('Payload missing required structure');
    }
    console.log(`   ✓ Payload size: ${byteLength} bytes (< 2000 bytes max limit)`);
  }

  // ---------------------------------------------------------
  // 14b. GET /api/push/status & Clear Test Push Results
  // ---------------------------------------------------------
  console.log('\n14b. Testing GET /api/push/status and detailed POST /api/push/test results...');
  {
    // Check status for Resident 1's registered endpoint
    const statusOkRes = await fetch(
      `${BASE_URL}/api/push/status?endpoint=${encodeURIComponent(res1Ep)}`,
      { headers: { Authorization: `Bearer ${res1Token}` } }
    );
    if (!statusOkRes.ok) throw new Error(`GET /api/push/status failed: ${statusOkRes.status}`);
    const statusOk = await statusOkRes.json();
    if (!statusOk.hasAnySubscription || !statusOk.deviceRegistered) {
      throw new Error(`Expected deviceRegistered=true for res1Ep, got ${JSON.stringify(statusOk)}`);
    }

    // Check status for an unregistered endpoint
    const statusMissRes = await fetch(
      `${BASE_URL}/api/push/status?endpoint=${encodeURIComponent('https://fcm.googleapis.com/fcm/send/not-saved')}`,
      { headers: { Authorization: `Bearer ${res1Token}` } }
    );
    const statusMiss = await statusMissRes.json();
    if (statusMiss.deviceRegistered !== false) {
      throw new Error('Expected deviceRegistered=false for unregistered endpoint');
    }

    // Test POST /api/push/test with a 401 push-service error from stub -> clear status + code returned
    setSendNotificationFn(async () => {
      const err = new Error('Received unexpected response code');
      err.statusCode = 401;
      err.body = 'VapidPkHashMismatch';
      throw err;
    });
    const failTestRes = await fetch(`${BASE_URL}/api/push/test`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${res1Token}` },
    });
    const failTestBody = await failTestRes.json();
    if (failTestBody.success !== false || failTestBody.status !== 'error') {
      throw new Error(`Expected structured error status, got ${JSON.stringify(failTestBody)}`);
    }
    if (!failTestBody.message.includes('401') || !failTestBody.message.includes('VapidPkHashMismatch')) {
      throw new Error(`Expected 401 and body in test result message, got: ${failTestBody.message}`);
    }

    // Test POST /api/push/test when user has NO subscriptions -> status: 'no_subscription'
    const noSubUserRes = await login('resident3@demo.com', 'demo1234');
    const noSubTestRes = await fetch(`${BASE_URL}/api/push/test`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${noSubUserRes.token}` },
    });
    const noSubBody = await noSubTestRes.json();
    if (noSubBody.success !== false || noSubBody.status !== 'no_subscription') {
      throw new Error(`Expected no_subscription status for user without subscriptions, got ${JSON.stringify(noSubBody)}`);
    }

    setSendNotificationFn(stubSendSuccess);
    console.log('   ✓ /api/push/status & /api/push/test report clear sent / no_subscription / error statuses');
  }

  // ---------------------------------------------------------
  // 14c. Client Key-Mismatch Re-Subscribe Logic (No Browser Needed)
  // ---------------------------------------------------------
  console.log('\n14c. Testing client key-mismatch re-subscribe logic...');
  {
    const oldKeyBytes = Buffer.alloc(65, 2);
    oldKeyBytes[0] = 4;
    const newPublicKey = process.env.VAPID_PUBLIC_KEY;

    if (doKeysMatch(oldKeyBytes, newPublicKey)) {
      throw new Error('Expected doKeysMatch to return false for mismatched VAPID keys');
    }
    if (!doKeysMatch(urlBase64ToUint8Array(newPublicKey), newPublicKey)) {
      throw new Error('Expected doKeysMatch to return true for matching VAPID keys');
    }

    let unsubscribedCalled = false;
    let subscribedKeyBytes = null;
    const apiCalls = [];

    const oldSub = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/old-stale-endpoint',
      options: { applicationServerKey: oldKeyBytes.buffer },
      unsubscribe: async () => {
        unsubscribedCalled = true;
        return true;
      },
      toJSON: () => ({ keys: { p256dh: 'old-p256dh', auth: 'old-auth' } }),
    };

    const newSub = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/fresh-rekeyed-endpoint',
      options: { applicationServerKey: urlBase64ToUint8Array(newPublicKey).buffer },
      unsubscribe: async () => true,
      toJSON: () => ({ keys: { p256dh: 'new-p256dh', auth: 'new-auth' } }),
    };

    let currentBrowserSub = oldSub;
    const mockRegistration = {
      pushManager: {
        getSubscription: async () => currentBrowserSub,
        subscribe: async ({ applicationServerKey }) => {
          subscribedKeyBytes = applicationServerKey;
          currentBrowserSub = newSub;
          return newSub;
        },
      },
    };

    const mockApiClient = {
      post: async (url, body) => {
        apiCalls.push({ url, body });
        return { success: true };
      },
    };

    const rotateResult = await ensureSubscriptionMatchesKey({
      registration: mockRegistration,
      publicKey: newPublicKey,
      apiClient: mockApiClient,
    });

    if (!rotateResult.rotated || !unsubscribedCalled) {
      throw new Error('Expected mismatched key to unsubscribe old subscription and rotate');
    }
    if (!doKeysMatch(subscribedKeyBytes, newPublicKey)) {
      throw new Error('Expected new pushManager.subscribe call to use the new server VAPID key');
    }
    if (
      apiCalls[0]?.url !== '/api/push/unsubscribe' ||
      apiCalls[0]?.body?.endpoint !== oldSub.endpoint ||
      apiCalls[1]?.url !== '/api/push/subscribe' ||
      apiCalls[1]?.body?.endpoint !== newSub.endpoint
    ) {
      throw new Error(`Unexpected API call sequence during key rotation: ${JSON.stringify(apiCalls)}`);
    }

    // Second call with matching key should NOT unsubscribe or rotate
    unsubscribedCalled = false;
    apiCalls.length = 0;
    const steadyResult = await ensureSubscriptionMatchesKey({
      registration: mockRegistration,
      publicKey: newPublicKey,
      apiClient: mockApiClient,
    });
    if (steadyResult.rotated || unsubscribedCalled) {
      throw new Error('Expected matching key NOT to re-subscribe');
    }

    console.log('   ✓ Key mismatch triggers clean unsubscribe -> re-subscribe -> server update; matching key stays steady');
  }

  // ---------------------------------------------------------
  // 14d. Real web-push Send to Fake Endpoint (Handled Error, No Crash)
  // ---------------------------------------------------------
  console.log('\n14d. Testing real web-push send to a fake HTTPS endpoint...');
  {
    // Switch back to real web-push sendNotification (no stub)
    resetSendNotificationFn();

    const ecdh = crypto.createECDH('prime256v1');
    ecdh.generateKeys();
    const fakeP256dh = ecdh.getPublicKey().toString('base64url');
    const fakeAuth = crypto.randomBytes(16).toString('base64url');
    const fakeRealEp = `https://fcm.googleapis.com/fcm/send/real-fake-endpoint-${Date.now()}`;
    createdSubscriptionEndpoints.add(fakeRealEp);

    // Temporarily subscribe Resident 3 to the fake endpoint so only that subscription is tested
    const res3Login = await login('resident3@demo.com', 'demo1234');
    await fetch(`${BASE_URL}/api/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res3Login.token}` },
      body: JSON.stringify({
        endpoint: fakeRealEp,
        keys: { p256dh: fakeP256dh, auth: fakeAuth },
      }),
    });

    const realResult = await sendToUsers([res3Login.user.id], {
      title: 'Real Send Error Check',
      body: 'Verifying real web-push error handling.',
      url: '/',
    });

    if (realResult.sent !== 0 || realResult.failed !== 1) {
      throw new Error(`Expected real send to fake endpoint to fail gracefully (sent=0, failed=1), got ${JSON.stringify(realResult)}`);
    }
    if (!realResult.failures?.[0]?.statusCode && !realResult.failures?.[0]?.message) {
      throw new Error(`Expected failure details from real web-push call, got ${JSON.stringify(realResult)}`);
    }

    console.log(
      `   ✓ Real web-push send to fake endpoint handled cleanly without crash (status: ${realResult.failures[0].statusCode || 'network'}, removed: ${realResult.removed})`
    );

    // Restore stub for rate limit tests
    setSendNotificationFn(stubSendSuccess);
  }

  // ---------------------------------------------------------
  // 15. Rate Limiting Tests (Subscribe 20/hr and Test 5/min)
  // ---------------------------------------------------------
  console.log('\n15. Testing rate limiters on /api/push routes...');
  {
    // A. POST /api/push/test rate limit (5/min per user)
    // Use guardToken for test push rate limiter
    let testRateLimitHit = false;
    for (let i = 0; i < 7; i++) {
      const res = await fetch(`${BASE_URL}/api/push/test`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${guardToken}` },
      });
      if (res.status === 429) {
        testRateLimitHit = true;
        break;
      }
    }
    if (!testRateLimitHit) {
      throw new Error('Expected 429 Too Many Requests on POST /api/push/test after exceeding 5 requests/min');
    }
    console.log('   ✓ POST /api/push/test rate limit triggered HTTP 429 after 5 requests/min');

    // B. POST /api/push/subscribe rate limit (20/hr per user)
    // Use res2Token for subscribe rate limiter
    let subRateLimitHit = false;
    for (let i = 0; i < 22; i++) {
      const dummyEp = `https://fcm.googleapis.com/fcm/send/test-rate-${i}-${Date.now()}`;
      createdSubscriptionEndpoints.add(dummyEp);
      const res = await fetch(`${BASE_URL}/api/push/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res2Token}` },
        body: JSON.stringify({
          endpoint: dummyEp,
          keys: { p256dh: 'dummy-p256dh', auth: 'dummy-auth' },
        }),
      });
      if (res.status === 429) {
        subRateLimitHit = true;
        break;
      }
    }
    if (!subRateLimitHit) {
      throw new Error('Expected 429 Too Many Requests on POST /api/push/subscribe after exceeding 20 requests/hr');
    }
    console.log('   ✓ POST /api/push/subscribe rate limit triggered HTTP 429 after 20 requests/hr');
  }

  console.log('\n======================================================');
  console.log('ALL WEB PUSH AUTOMATED TESTS PASSED SUCCESSFULLY!');
  console.log('======================================================\n');
}

try {
  await runTests();
} catch (err) {
  console.error('\n❌ TEST RUN FAILED:', err);
  process.exitCode = 1;
} finally {
  // Always clean up created test rows safely without deleting pre-existing data
  console.log('\nStarting database cleanup...');
  try {
    // 1. Delete created push subscriptions
    if (createdSubscriptionEndpoints.size > 0) {
      const epArray = Array.from(createdSubscriptionEndpoints);
      const subDelRes = await query(
        `DELETE FROM push_subscriptions WHERE endpoint = ANY($1::text[])`,
        [epArray]
      );
      console.log(`[Cleanup] Deleted ${subDelRes.rowCount} test push subscriptions.`);
    }

    // 2. Delete created complaints
    if (createdComplaintIds.length > 0) {
      const compDelRes = await query(
        `DELETE FROM complaints WHERE id = ANY($1::int[])`,
        [createdComplaintIds]
      );
      console.log(`[Cleanup] Deleted ${compDelRes.rowCount} test complaints.`);
    }

    // 3. Delete created notices
    if (createdNoticeIds.length > 0) {
      const notDelRes = await query(
        `DELETE FROM notices WHERE id = ANY($1::int[])`,
        [createdNoticeIds]
      );
      console.log(`[Cleanup] Deleted ${notDelRes.rowCount} test notices.`);
    }

    // 4. Delete created visits
    if (createdVisitIds.length > 0) {
      const visDelRes = await query(
        `DELETE FROM visits WHERE id = ANY($1::int[])`,
        [createdVisitIds]
      );
      console.log(`[Cleanup] Deleted ${visDelRes.rowCount} test visits.`);
    }

    // 5. Delete created passes
    if (createdPassIds.length > 0) {
      const passDelRes = await query(
        `DELETE FROM passes WHERE id = ANY($1::int[])`,
        [createdPassIds]
      );
      console.log(`[Cleanup] Deleted ${passDelRes.rowCount} test passes.`);
    }
  } catch (cleanErr) {
    console.error('Error during cleanup:', cleanErr.message);
  }

  resetSendNotificationFn();
  try { stopExpirySweeper(); } catch {}
  try {
    httpServer.close(() => {
      pool.end();
      process.exit(process.exitCode || 0);
    });
  } catch {
    process.exit(process.exitCode || 0);
  }
}
