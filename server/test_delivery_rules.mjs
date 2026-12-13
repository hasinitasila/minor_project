import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { io as ClientIO } from 'socket.io-client';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

process.env.PORT = '5015';

const { default: app, httpServer } = await import('./src/index.js');
const { pool, query } = await import('./src/db/index.js');
const { stopExpirySweeper } = await import('./src/services/expirySweeper.js');
const { setSendNotificationFn, resetSendNotificationFn } = await import('./src/services/push.js');

const BASE_URL = 'http://127.0.0.1:5015';

const createdRuleIds = [];
const createdVisitIds = [];
const createdSubEndpoints = new Set();
const openSockets = [];

let recordedPushes = [];
function stubPush(subscription, payloadString, options) {
  recordedPushes.push({
    endpoint: subscription.endpoint,
    payload: JSON.parse(payloadString),
    options,
  });
  return Promise.resolve({ statusCode: 201 });
}

async function waitForRecordedPushes(minCount = 1, timeoutMs = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (recordedPushes.length >= minCount) return;
    await new Promise((r) => setTimeout(r, 50));
  }
}

function createSocket(token) {
  const s = ClientIO(BASE_URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: false,
    timeout: 5000,
  });
  openSockets.push(s);
  return s;
}

function waitForEvent(socket, eventName, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timed out waiting for socket event "${eventName}"`));
    }, timeoutMs);
    function handler(data) {
      clearTimeout(timer);
      resolve(data);
    }
    socket.once(eventName, handler);
  });
}

async function runTests() {
  console.log('=== Starting Delivery Auto-Approval Automated Tests ===\n');

  await new Promise((r) => setTimeout(r, 600));
  setSendNotificationFn(stubPush);

  // 1. Login test accounts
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

  console.log('1. Logging in test accounts...');
  const adminData = await login('admin@demo.com', 'demo1234');
  const guardData = await login('guard1@demo.com', 'demo1234');
  const res1Data = await login('resident1@demo.com', 'demo1234');
  const res2Data = await login('resident2@demo.com', 'demo1234');

  const adminToken = adminData.token;
  const guardToken = guardData.token;
  const res1Token = res1Data.token;
  const res2Token = res2Data.token;

  const flat1Id = res1Data.user.flat_id;
  const flat2Id = res2Data.user.flat_id;

  console.log(`   Admin: ${adminData.user.id}, Guard: ${guardData.user.id}, Res1 (Flat ${flat1Id}): ${res1Data.user.id}, Res2 (Flat ${flat2Id}): ${res2Data.user.id}`);

  // Clean start for flat1/flat2 test isolation: record pre-existing rules count
  const preExistingRes1 = await fetch(`${BASE_URL}/api/resident/delivery-rules`, {
    headers: { Authorization: `Bearer ${res1Token}` },
  });
  const preExistingRules = (await preExistingRes1.json()).rules || [];
  if (preExistingRules.length > 0) {
    console.log(`   Note: Flat ${flat1Id} already has ${preExistingRules.length} pre-existing active rules (will preserve them).`);
  }

  // Register push subscription stubs for Res1 and Res2
  const res1Ep = `https://fcm.googleapis.com/fcm/send/delivery-test-r1-${Date.now()}`;
  const res2Ep = `https://fcm.googleapis.com/fcm/send/delivery-test-r2-${Date.now()}`;
  createdSubEndpoints.add(res1Ep);
  createdSubEndpoints.add(res2Ep);

  await fetch(`${BASE_URL}/api/push/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
    body: JSON.stringify({ endpoint: res1Ep, keys: { p256dh: 'k1', auth: 'a1' } }),
  });
  await fetch(`${BASE_URL}/api/push/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res2Token}` },
    body: JSON.stringify({ endpoint: res2Ep, keys: { p256dh: 'k2', auth: 'a2' } }),
  });

  // ---------------------------------------------------------
  // 2. Role Access Control Tests (401 & 403)
  // ---------------------------------------------------------
  console.log('\n2. Testing role access controls...');
  {
    const unauth = await fetch(`${BASE_URL}/api/resident/delivery-rules`);
    if (unauth.status !== 401) throw new Error(`Expected 401 unauthenticated, got ${unauth.status}`);

    for (const [label, tok] of [['Guard', guardToken], ['Admin', adminToken]]) {
      const rGet = await fetch(`${BASE_URL}/api/resident/delivery-rules`, {
        headers: { Authorization: `Bearer ${tok}` },
      });
      const rPost = await fetch(`${BASE_URL}/api/resident/delivery-rules`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({ company: 'Swiggy', hours: 3 }),
      });
      const rDel = await fetch(`${BASE_URL}/api/resident/delivery-rules/1`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tok}` },
      });

      if (rGet.status !== 403 || rPost.status !== 403 || rDel.status !== 403) {
        throw new Error(`${label} expected 403 on all rule routes, got ${rGet.status}/${rPost.status}/${rDel.status}`);
      }
    }
    console.log('   ✓ Unauthenticated gets 401; Guard and Admin get 403 on all delivery-rule routes');
  }

  // ---------------------------------------------------------
  // 3. Input Validation Tests
  // ---------------------------------------------------------
  console.log('\n3. Testing rule input validation...');
  {
    const badInputs = [
      { body: { company: 'Dominoes', hours: 3 }, desc: 'unknown company' },
      { body: { company: 'Other', hours: 3 }, desc: 'Other company forbidden' },
      { body: { company: '', hours: 3 }, desc: 'empty company' },
      { body: { company: 'Swiggy', hours: 'always' }, desc: 'hours=always' },
      { body: { company: 'Swiggy', hours: 48 }, desc: 'hours > 24' },
      { body: { company: 'Swiggy', hours: 0 }, desc: 'hours=0' },
      { body: { company: 'Swiggy', hours: 2 }, desc: 'hours=2 (not in list)' },
      { body: { company: 'Swiggy', hours: 1.5 }, desc: 'non-integer hours' },
    ];

    for (const { body, desc } of badInputs) {
      const res = await fetch(`${BASE_URL}/api/resident/delivery-rules`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
        body: JSON.stringify(body),
      });
      if (res.status !== 400) {
        throw new Error(`Validation failed for ${desc}: expected 400, got ${res.status}`);
      }
    }
    console.log('   ✓ Bad company, "Other", "always", >24h, and invalid hours all return 400');
  }

  // ---------------------------------------------------------
  // 4. Create Rule, Replace (No Duplicates), & Default 3 Hours
  // ---------------------------------------------------------
  console.log('\n4. Testing rule creation, default 3h, and replacement without duplication...');
  let swiggyRuleId;
  {
    // Create with default hours (omitted -> 3 hours)
    const createRes = await fetch(`${BASE_URL}/api/resident/delivery-rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
      body: JSON.stringify({ company: 'Swiggy' }),
    });
    const createData = await createRes.json();
    if (!createRes.ok) throw new Error(`Create Swiggy rule failed: ${createData.message}`);
    swiggyRuleId = createData.rule.id;
    createdRuleIds.push(swiggyRuleId);

    const diffMs = new Date(createData.rule.expires_at).getTime() - Date.now();
    if (diffMs < 2.9 * 3600 * 1000 || diffMs > 3.1 * 3600 * 1000) {
      throw new Error(`Expected default 3h expiry, got diffMs=${diffMs}`);
    }

    // Replace same company with 6 hours -> must NOT duplicate
    const replaceRes = await fetch(`${BASE_URL}/api/resident/delivery-rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
      body: JSON.stringify({ company: 'Swiggy', hours: 6 }),
    });
    const replaceData = await replaceRes.json();
    if (!replaceRes.ok || !replaceData.replaced) {
      throw new Error(`Expected rule replacement, got ${JSON.stringify(replaceData)}`);
    }
    if (replaceData.rule.id !== swiggyRuleId) {
      createdRuleIds.push(replaceData.rule.id);
    }

    // Verify only 1 active Swiggy rule exists for flat 1
    const listRes = await fetch(`${BASE_URL}/api/resident/delivery-rules`, {
      headers: { Authorization: `Bearer ${res1Token}` },
    });
    const listData = await listRes.json();
    const swiggyRules = listData.rules.filter((r) => r.company === 'Swiggy');
    if (swiggyRules.length !== 1) {
      throw new Error(`Expected 1 active Swiggy rule after replacement, found ${swiggyRules.length}`);
    }

    const diff6h = new Date(swiggyRules[0].expires_at).getTime() - Date.now();
    if (diff6h < 5.9 * 3600 * 1000) {
      throw new Error(`Expected replaced expiry ~6h, got ${diff6h}`);
    }

    console.log('   ✓ Default 3h works; replacing Swiggy rule updates expiry without duplicating');
  }

  // ---------------------------------------------------------
  // 5. Cross-Flat Isolation (Resident 2 cannot see/delete Flat 1's rule)
  // ---------------------------------------------------------
  console.log('\n5. Testing cross-flat isolation...');
  {
    const res2List = await fetch(`${BASE_URL}/api/resident/delivery-rules`, {
      headers: { Authorization: `Bearer ${res2Token}` },
    });
    const res2ListData = await res2List.json();
    if (res2ListData.rules.some((r) => r.id === swiggyRuleId)) {
      throw new Error('Resident 2 can see Resident 1 delivery rule!');
    }

    const res2Del = await fetch(`${BASE_URL}/api/resident/delivery-rules/${swiggyRuleId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${res2Token}` },
    });
    if (res2Del.status !== 404) {
      throw new Error(`Expected 404 when Resident 2 deletes Resident 1 rule, got ${res2Del.status}`);
    }
    console.log('   ✓ Resident 2 cannot view or delete Resident 1 rules (404)');
  }

  // ---------------------------------------------------------
  // 6. Max 10 Active Rules Per Flat Limit
  // ---------------------------------------------------------
  console.log('\n6. Testing max 10 active rules per flat limit...');
  {
    // Insert synthetic active rules for flat 2 until flat 2 has 10 active rules
    const tempLimitIds = [];
    const existingFlat2 = await query(
      `SELECT COUNT(*)::int AS cnt FROM delivery_rules WHERE flat_id = $1 AND is_active = TRUE AND expires_at > NOW()`,
      [flat2Id]
    );
    const needed = 10 - (existingFlat2.rows[0]?.cnt || 0);
    for (let i = 0; i < needed; i++) {
      const ins = await query(
        `INSERT INTO delivery_rules (flat_id, resident_id, company, expires_at, is_active)
         VALUES ($1, $2, $3, NOW() + INTERVAL '2 hours', TRUE) RETURNING id`,
        [flat2Id, res2Data.user.id, `TestBrand${i}`]
      );
      tempLimitIds.push(ins.rows[0].id);
      createdRuleIds.push(ins.rows[0].id);
    }

    const overLimitRes = await fetch(`${BASE_URL}/api/resident/delivery-rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res2Token}` },
      body: JSON.stringify({ company: 'Swiggy', hours: 3 }),
    });
    if (overLimitRes.status !== 400) {
      throw new Error(`Expected 400 when flat exceeds 10 active rules, got ${overLimitRes.status}`);
    }

    // Clean up flat2 limit rules right away so flat2 stays clean for subsequent isolation tests
    await query(`DELETE FROM delivery_rules WHERE id = ANY($1::int[])`, [tempLimitIds]);
    console.log('   ✓ Creating an 11th active rule for a flat is rejected with HTTP 400');
  }

  // ---------------------------------------------------------
  // 7. Connect Sockets & Test Auto-Approved vs Pending Flows
  // ---------------------------------------------------------
  console.log('\n7. Testing Guard Delivery Walk-in Auto-Approval & Socket/Push Events...');
  const guardSock = createSocket(guardToken);
  const res1Sock = createSocket(res1Token);
  const res2Sock = createSocket(res2Token);

  await Promise.all([
    waitForEvent(guardSock, 'connect'),
    waitForEvent(res1Sock, 'connect'),
    waitForEvent(res2Sock, 'connect'),
  ]);

  {
    // A. Missing or bad company for Delivery -> 400
    const missingCompRes = await fetch(`${BASE_URL}/api/gate/walkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
      body: JSON.stringify({
        visitor_name: 'Delivery Guy',
        purpose: 'Delivery',
        flat_id: flat1Id,
      }),
    });
    if (missingCompRes.status !== 400) {
      throw new Error(`Expected 400 when Delivery lacks company, got ${missingCompRes.status}`);
    }

    // B. Matching active rule (Swiggy on Flat 1) -> Auto-approved!
    recordedPushes = [];
    let res1GotWalkinRequest = false;
    let res2GotAnyEvent = false;
    const onR1Req = () => { res1GotWalkinRequest = true; };
    const onR2Any = () => { res2GotAnyEvent = true; };
    res1Sock.once('walkin:request', onR1Req);
    res2Sock.once('delivery:auto_approved', onR2Any);
    res2Sock.once('walkin:request', onR2Any);

    const guardDecidedPromise = waitForEvent(guardSock, 'walkin:decided');
    const res1AutoPromise = waitForEvent(res1Sock, 'delivery:auto_approved');

    const autoWalkinRes = await fetch(`${BASE_URL}/api/gate/walkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
      body: JSON.stringify({
        visitor_name: 'Raju Swiggy',
        purpose: 'Delivery',
        company: 'Swiggy',
        flat_id: flat1Id,
      }),
    });
    const autoWalkinData = await autoWalkinRes.json();
    if (!autoWalkinRes.ok) throw new Error(`Auto walkin failed: ${autoWalkinData.message}`);
    const autoVisitId = autoWalkinData.visit.id;
    createdVisitIds.push(autoVisitId);

    if (!autoWalkinData.auto_approved || autoWalkinData.visit.status !== 'approved' || autoWalkinData.visit.auto_approved !== true || autoWalkinData.visit.company !== 'Swiggy') {
      throw new Error(`Expected auto-approved Swiggy visit, got: ${JSON.stringify(autoWalkinData)}`);
    }

    const [guardDecided, res1Auto] = await Promise.all([guardDecidedPromise, res1AutoPromise]);
    await waitForRecordedPushes(1);

    res1Sock.off('walkin:request', onR1Req);
    res2Sock.off('delivery:auto_approved', onR2Any);
    res2Sock.off('walkin:request', onR2Any);

    if (guardDecided.id !== autoVisitId || guardDecided.auto_approved !== true || guardDecided.company !== 'Swiggy') {
      throw new Error(`Guard socket walkin:decided payload unexpected: ${JSON.stringify(guardDecided)}`);
    }
    if (res1Auto.id !== autoVisitId || res1Auto.company !== 'Swiggy') {
      throw new Error(`Resident 1 delivery:auto_approved payload unexpected: ${JSON.stringify(res1Auto)}`);
    }
    if (res1GotWalkinRequest) {
      throw new Error('Resident 1 should NOT receive walkin:request for auto-approved delivery');
    }
    if (res2GotAnyEvent) {
      throw new Error('Resident 2 (other flat) received Flat 1 delivery event!');
    }

    // Check push notifications
    const r1Pushes = recordedPushes.filter((p) => p.endpoint === res1Ep);
    const r2Pushes = recordedPushes.filter((p) => p.endpoint === res2Ep);
    if (r1Pushes.length !== 1 || !r1Pushes[0].payload.body.includes('Swiggy delivery was let in automatically')) {
      throw new Error(`Expected auto-approved push to Flat 1 resident, got: ${JSON.stringify(r1Pushes)}`);
    }
    if (r2Pushes.length !== 0) {
      throw new Error('Resident 2 received Flat 1 auto-approval push!');
    }

    console.log('   ✓ Matching Swiggy rule auto-approves, emits guard + flat1 socket events, pushes flat1 only');

    // C. Resident 2 flat does NOT benefit from Flat 1's Swiggy rule -> normal pending
    const r2SwiggyRes = await fetch(`${BASE_URL}/api/gate/walkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
      body: JSON.stringify({
        visitor_name: 'Swiggy Flat2',
        purpose: 'Delivery',
        company: 'Swiggy',
        flat_id: flat2Id,
      }),
    });
    const r2SwiggyData = await r2SwiggyRes.json();
    createdVisitIds.push(r2SwiggyData.visit.id);
    if (r2SwiggyData.auto_approved || r2SwiggyData.visit.status !== 'pending') {
      throw new Error('Flat 2 benefited from Flat 1 Swiggy rule!');
    }
    console.log('   ✓ Resident 2 flat does not benefit from Resident 1 rule (falls back to pending)');

    // D. Entry works ONCE for auto-approved visit, second entry is rejected
    const entry1Res = await fetch(`${BASE_URL}/api/gate/walkin/${autoVisitId}/entry`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${guardToken}` },
    });
    const entry1Data = await entry1Res.json();
    if (!entry1Res.ok || entry1Data.visit.status !== 'inside' || entry1Data.visit.company !== 'Swiggy' || entry1Data.visit.auto_approved !== true) {
      throw new Error(`Entry 1 failed or missing fields: ${JSON.stringify(entry1Data)}`);
    }

    const entry2Res = await fetch(`${BASE_URL}/api/gate/walkin/${autoVisitId}/entry`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${guardToken}` },
    });
    if (entry2Res.status !== 400) {
      throw new Error(`Expected 400 on second entry for same visit, got ${entry2Res.status}`);
    }

    // Verify Inside Now & Visits History include company & auto_approved
    const insideRes = await fetch(`${BASE_URL}/api/gate/inside`, {
      headers: { Authorization: `Bearer ${guardToken}` },
    });
    const insideData = await insideRes.json();
    const insideRow = (insideData.visits || []).find((v) => v.id === autoVisitId);
    if (!insideRow || insideRow.company !== 'Swiggy' || insideRow.auto_approved !== true) {
      throw new Error(`Inside Now missing company/auto_approved: ${JSON.stringify(insideRow)}`);
    }

    const histRes = await fetch(`${BASE_URL}/api/visits?purpose=Delivery&pageSize=10`, {
      headers: { Authorization: `Bearer ${res1Token}` },
    });
    const histData = await histRes.json();
    const histRow = (histData.items || []).find((v) => v.id === autoVisitId);
    if (!histRow || histRow.company !== 'Swiggy' || histRow.auto_approved !== true) {
      throw new Error(`Visit History missing company/auto_approved: ${JSON.stringify(histRow)}`);
    }
    console.log('   ✓ Entry succeeds once (second rejected); Inside Now & History include company + auto_approved');
  }

  // ---------------------------------------------------------
  // 8. Different Company, "Other", Non-Delivery Purpose, Expired Rule
  // ---------------------------------------------------------
  console.log('\n8. Testing fallback cases (different company, Other, Guest purpose, expired rule)...');
  {
    // Different company (Zomato) -> pending + walkin:request with company
    const r1ReqPromise = waitForEvent(res1Sock, 'walkin:request');
    const zomatoRes = await fetch(`${BASE_URL}/api/gate/walkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
      body: JSON.stringify({
        visitor_name: 'Zomato Rider',
        purpose: 'Delivery',
        company: 'Zomato',
        flat_id: flat1Id,
      }),
    });
    const zomatoData = await zomatoRes.json();
    createdVisitIds.push(zomatoData.visit.id);
    if (zomatoData.auto_approved || zomatoData.visit.status !== 'pending' || zomatoData.visit.company !== 'Zomato') {
      throw new Error(`Expected pending Zomato delivery, got ${JSON.stringify(zomatoData)}`);
    }
    const r1Req = await r1ReqPromise;
    if (r1Req.company !== 'Zomato') {
      throw new Error(`Expected walkin:request to include company 'Zomato', got ${JSON.stringify(r1Req)}`);
    }

    // Check REST pending also includes company
    const pendRes = await fetch(`${BASE_URL}/api/resident/walkins/pending`, {
      headers: { Authorization: `Bearer ${res1Token}` },
    });
    const pendData = await pendRes.json();
    const pendZomato = pendData.walkins.find((w) => w.id === zomatoData.visit.id);
    if (!pendZomato || pendZomato.company !== 'Zomato') {
      throw new Error(`GET /api/resident/walkins/pending missing company: ${JSON.stringify(pendZomato)}`);
    }

    // "Other" company -> pending
    const otherRes = await fetch(`${BASE_URL}/api/gate/walkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
      body: JSON.stringify({
        visitor_name: 'Local Courier',
        purpose: 'Delivery',
        company: 'Other',
        flat_id: flat1Id,
      }),
    });
    const otherData = await otherRes.json();
    createdVisitIds.push(otherData.visit.id);
    if (otherData.auto_approved || otherData.visit.status !== 'pending') {
      throw new Error('Delivery with company "Other" should never auto-approve');
    }

    // Non-Delivery purpose (Guest) even with company='Swiggy' -> ignores company, never auto-approves
    const guestRes = await fetch(`${BASE_URL}/api/gate/walkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
      body: JSON.stringify({
        visitor_name: 'Friend of Swiggy',
        purpose: 'Guest',
        company: 'Swiggy',
        flat_id: flat1Id,
      }),
    });
    const guestData = await guestRes.json();
    createdVisitIds.push(guestData.visit.id);
    if (guestData.auto_approved || guestData.visit.status !== 'pending' || guestData.visit.company !== null) {
      throw new Error(`Non-delivery purpose should ignore company and never auto-approve: ${JSON.stringify(guestData)}`);
    }

    // Expired rule inserted directly in DB -> falls back to pending
    const expRuleRes = await query(
      `INSERT INTO delivery_rules (flat_id, resident_id, company, expires_at, is_active)
       VALUES ($1, $2, 'Blinkit', NOW() - INTERVAL '1 hour', TRUE) RETURNING id`,
      [flat1Id, res1Data.user.id]
    );
    createdRuleIds.push(expRuleRes.rows[0].id);

    const expWalkinRes = await fetch(`${BASE_URL}/api/gate/walkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
      body: JSON.stringify({
        visitor_name: 'Blinkit Expired Test',
        purpose: 'Delivery',
        company: 'Blinkit',
        flat_id: flat1Id,
      }),
    });
    const expWalkinData = await expWalkinRes.json();
    createdVisitIds.push(expWalkinData.visit.id);
    if (expWalkinData.auto_approved || expWalkinData.visit.status !== 'pending') {
      throw new Error('Expired delivery rule auto-approved a visit!');
    }

    console.log('   ✓ Different company, Other, non-Delivery purpose, and expired rule all fall back to pending');
  }

  // ---------------------------------------------------------
  // 9. Concurrent Simultaneous Delivery Requests Both Work
  // ---------------------------------------------------------
  console.log('\n9. Testing two simultaneous delivery requests against active Swiggy rule...');
  {
    const req1 = fetch(`${BASE_URL}/api/gate/walkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
      body: JSON.stringify({
        visitor_name: 'Simultaneous Swiggy 1',
        purpose: 'Delivery',
        company: 'Swiggy',
        flat_id: flat1Id,
      }),
    }).then((r) => r.json());

    const req2 = fetch(`${BASE_URL}/api/gate/walkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
      body: JSON.stringify({
        visitor_name: 'Simultaneous Swiggy 2',
        purpose: 'Delivery',
        company: 'Swiggy',
        flat_id: flat1Id,
      }),
    }).then((r) => r.json());

    const [d1, d2] = await Promise.all([req1, req2]);
    if (d1.visit?.id) createdVisitIds.push(d1.visit.id);
    if (d2.visit?.id) createdVisitIds.push(d2.visit.id);

    if (!d1.auto_approved || !d2.auto_approved || d1.visit?.status !== 'approved' || d2.visit?.status !== 'approved') {
      throw new Error(`Concurrent delivery requests did not both auto-approve: ${JSON.stringify([d1, d2])}`);
    }
    console.log('   ✓ Two simultaneous Swiggy delivery requests both auto-approved cleanly');
  }

  // ---------------------------------------------------------
  // 10. Turning Rule Off Takes Effect Immediately
  // ---------------------------------------------------------
  console.log('\n10. Testing turning off a rule takes effect immediately...');
  {
    const offRes = await fetch(`${BASE_URL}/api/resident/delivery-rules/${swiggyRuleId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${res1Token}` },
    });
    if (!offRes.ok) throw new Error(`Turn off rule failed: ${offRes.status}`);

    // Verify no longer listed
    const listAfterRes = await fetch(`${BASE_URL}/api/resident/delivery-rules`, {
      headers: { Authorization: `Bearer ${res1Token}` },
    });
    const listAfterData = await listAfterRes.json();
    if (listAfterData.rules.some((r) => r.id === swiggyRuleId)) {
      throw new Error('Turned-off rule still returned in GET /api/resident/delivery-rules');
    }

    // Immediate Swiggy delivery must now go to pending
    const postOffRes = await fetch(`${BASE_URL}/api/gate/walkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
      body: JSON.stringify({
        visitor_name: 'Post-Off Swiggy',
        purpose: 'Delivery',
        company: 'Swiggy',
        flat_id: flat1Id,
      }),
    });
    const postOffData = await postOffRes.json();
    createdVisitIds.push(postOffData.visit.id);
    if (postOffData.auto_approved || postOffData.visit.status !== 'pending') {
      throw new Error('Turned-off rule still auto-approved a delivery!');
    }
    console.log('   ✓ Turning off rule immediately reverts subsequent deliveries to normal pending approval');
  }

  console.log('\n======================================================');
  console.log('ALL DELIVERY AUTO-APPROVAL TESTS PASSED SUCCESSFULLY!');
  console.log('======================================================\n');
}

try {
  await runTests();
} catch (err) {
  console.error('\n❌ TEST RUN FAILED:', err);
  process.exitCode = 1;
} finally {
  console.log('Starting cleanup of test rows...');
  try {
    if (createdSubEndpoints.size > 0) {
      const subRes = await query(
        `DELETE FROM push_subscriptions WHERE endpoint = ANY($1::text[])`,
        [Array.from(createdSubEndpoints)]
      );
      console.log(`[Cleanup] Deleted ${subRes.rowCount} test push subscriptions.`);
    }
    if (createdVisitIds.length > 0) {
      const visRes = await query(
        `DELETE FROM visits WHERE id = ANY($1::int[])`,
        [createdVisitIds]
      );
      console.log(`[Cleanup] Deleted ${visRes.rowCount} test visits.`);
    }
    if (createdRuleIds.length > 0) {
      const ruleRes = await query(
        `DELETE FROM delivery_rules WHERE id = ANY($1::int[])`,
        [createdRuleIds]
      );
      console.log(`[Cleanup] Deleted ${ruleRes.rowCount} test delivery rules.`);
    }
  } catch (cleanErr) {
    console.error('Cleanup error:', cleanErr.message);
  }

  resetSendNotificationFn();
  for (const s of openSockets) {
    try { s.disconnect(); } catch {}
  }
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
