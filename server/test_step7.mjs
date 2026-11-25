import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { io as ClientIO } from 'socket.io-client';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load server .env
dotenv.config({ path: path.resolve(__dirname, '.env') });

process.env.PORT = '5009';

const { default: app, httpServer, io: serverIO } = await import('./src/index.js');
const { pool, query } = await import('./src/db/index.js');
const { sweepExpiredWalkins, stopExpirySweeper } = await import('./src/services/expirySweeper.js');

const BASE_URL = 'http://127.0.0.1:5009';

const testVisitIds = [];
const openSockets = [];

function createClientSocket(token = null) {
  const options = {
    transports: ['websocket', 'polling'],
    reconnection: false,
    timeout: 5000,
  };
  if (token) {
    options.auth = { token };
  }
  const s = ClientIO(BASE_URL, options);
  openSockets.push(s);
  return s;
}

async function runTests() {
  console.log('=== Starting Step 7 Automated Real-Time Walk-in Socket & API Tests ===\n');

  // Let server settle
  await new Promise((r) => setTimeout(r, 600));

  // Ensure visitor_phone is nullable on visits as per Step 7 optional phone requirement
  await query('ALTER TABLE visits ALTER COLUMN visitor_phone DROP NOT NULL');

  let guardToken, resident1Token, resident2Token, adminToken;
  let flat1Id, flat2Id;

  // 0. Log in test users
  console.log('0. Logging in test users...');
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

  const gData = await login('guard1@demo.com', 'demo1234');
  guardToken = gData.token;

  const r1Data = await login('resident1@demo.com', 'demo1234');
  resident1Token = r1Data.token;
  flat1Id = r1Data.user.flat_id;

  const r2Data = await login('resident2@demo.com', 'demo1234');
  resident2Token = r2Data.token;
  flat2Id = r2Data.user.flat_id;

  const aData = await login('admin@demo.com', 'demo1234');
  adminToken = aData.token;

  console.log(`✓ Logged in: Guard1, Resident1 (Flat ${flat1Id}), Resident2 (Flat ${flat2Id}), Admin`);

  // TEST 1: Socket without token is rejected
  console.log('\n--- TEST 1: Socket connection without token must be rejected ---');
  await new Promise((resolve, reject) => {
    const unauthSocket = createClientSocket(null);
    unauthSocket.on('connect_error', (err) => {
      console.log(`✓ Unauthenticated socket rejected with: "${err.message}"`);
      if (err.message.includes('Authentication error')) {
        unauthSocket.close();
        resolve();
      } else {
        reject(new Error(`Unexpected connect_error message: ${err.message}`));
      }
    });
    unauthSocket.on('connect', () => {
      reject(new Error('Unauthenticated socket connected unexpectedly!'));
    });
  });

  // TEST 2: Guard, Resident 1, and Resident 2 connect with tokens
  console.log('\n--- TEST 2: Authorized sockets connect successfully ---');
  const guardSocket = createClientSocket(guardToken);
  const res1Socket = createClientSocket(resident1Token);
  const res2Socket = createClientSocket(resident2Token);

  await Promise.all([
    new Promise((resolve) => guardSocket.on('connect', resolve)),
    new Promise((resolve) => res1Socket.on('connect', resolve)),
    new Promise((resolve) => res2Socket.on('connect', resolve)),
  ]);
  console.log('✓ Guard, Resident 1, and Resident 2 sockets all connected and joined respective rooms');

  // TEST 3: Creating a walk-in for Flat 1 delivers "walkin:request" to Resident 1 but NOT to Resident 2
  console.log('\n--- TEST 3: Walk-in request delivered to target flat room only ---');
  let res1ReceivedRequest = null;
  let res2ReceivedRequest = null;

  res1Socket.on('walkin:request', (data) => {
    res1ReceivedRequest = data;
  });
  res2Socket.on('walkin:request', (data) => {
    res2ReceivedRequest = data;
  });

  const createRes = await fetch(`${BASE_URL}/api/gate/walkin`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${guardToken}`,
    },
    body: JSON.stringify({
      visitor_name: 'Test Visitor 1',
      visitor_phone: '9876543210',
      purpose: 'Delivery',
      flat_id: flat1Id,
    }),
  });

  const createData = await createRes.json();
  if (createRes.status !== 201 || !createData.visit?.id) {
    throw new Error(`Failed to create walk-in: ${createData.message}`);
  }
  const visit1Id = createData.visit.id;
  testVisitIds.push(visit1Id);
  console.log(`✓ Guard created walk-in visit ID ${visit1Id} for Flat ${flat1Id}`);

  // Wait 300ms for socket events
  await new Promise((r) => setTimeout(r, 300));

  if (!res1ReceivedRequest || res1ReceivedRequest.id !== visit1Id) {
    throw new Error('Resident 1 did NOT receive walkin:request!');
  }
  console.log(`✓ Resident 1 received "walkin:request": visitor="${res1ReceivedRequest.visitor_name}", seconds=${res1ReceivedRequest.seconds_remaining}`);

  if (res2ReceivedRequest !== null) {
    throw new Error('Resident 2 (different flat) received walkin:request unexpectedly!');
  }
  console.log('✓ Resident 2 (different flat) did NOT receive the request (room isolation verified)');

  // TEST 4: Resident 2 cannot decide on Flat 1 visit (returns 404)
  console.log('\n--- TEST 4: Resident of another flat cannot decide on request (404) ---');
  const r2DecisionRes = await fetch(`${BASE_URL}/api/resident/walkins/${visit1Id}/decision`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${resident2Token}`,
    },
    body: JSON.stringify({ decision: 'approved' }),
  });
  console.log(`Resident 2 decision response: HTTP ${r2DecisionRes.status} (expected 404)`);
  if (r2DecisionRes.status !== 404) {
    throw new Error(`Expected 404 when deciding on another flat's visit, got ${r2DecisionRes.status}`);
  }
  console.log('✓ Other resident received 404 without leaking request existence');

  // TEST 5: Resident 1 approves and Guard socket receives "walkin:decided", Flat receives "walkin:resolved"
  console.log('\n--- TEST 5: Resident 1 approves -> Guard gets "walkin:decided", Flat gets "walkin:resolved" ---');
  let guardReceivedDecided = null;
  let res1ReceivedResolved = null;

  guardSocket.once('walkin:decided', (data) => {
    guardReceivedDecided = data;
  });
  res1Socket.once('walkin:resolved', (data) => {
    res1ReceivedResolved = data;
  });

  const r1DecisionRes = await fetch(`${BASE_URL}/api/resident/walkins/${visit1Id}/decision`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${resident1Token}`,
    },
    body: JSON.stringify({ decision: 'approved' }),
  });

  const r1DecisionData = await r1DecisionRes.json();
  console.log(`Resident 1 decision response: HTTP ${r1DecisionRes.status}, status=${r1DecisionData.visit?.status}`);
  if (r1DecisionRes.status !== 200 || r1DecisionData.visit?.status !== 'approved') {
    throw new Error('Resident 1 approval failed');
  }

  await new Promise((r) => setTimeout(r, 300));

  if (!guardReceivedDecided || guardReceivedDecided.id !== visit1Id || guardReceivedDecided.decision !== 'approved') {
    throw new Error('Guard socket did not receive walkin:decided!');
  }
  console.log(`✓ Guard socket received "walkin:decided": id=${guardReceivedDecided.id}, status=${guardReceivedDecided.status}, decided_by=${guardReceivedDecided.decided_by}`);

  if (!res1ReceivedResolved || res1ReceivedResolved.id !== visit1Id) {
    throw new Error('Resident 1 socket did not receive walkin:resolved!');
  }
  console.log(`✓ Resident 1 socket received "walkin:resolved" to close open popups`);

  // TEST 6: Second decision on same request is rejected
  console.log('\n--- TEST 6: Second decision on same request must be rejected ---');
  const secondDecisionRes = await fetch(`${BASE_URL}/api/resident/walkins/${visit1Id}/decision`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${resident1Token}`,
    },
    body: JSON.stringify({ decision: 'denied' }),
  });
  const secondDecisionData = await secondDecisionRes.json();
  console.log(`Second decision response: HTTP ${secondDecisionRes.status}, message: "${secondDecisionData.message}"`);
  if (secondDecisionRes.status !== 400) {
    throw new Error('Second decision on already decided visit was not rejected with 400');
  }
  console.log('✓ Second decision cleanly rejected');

  // TEST 7: Entry works after approval
  console.log('\n--- TEST 7: Guard logs entry for approved walk-in ---');
  const entryRes = await fetch(`${BASE_URL}/api/gate/walkin/${visit1Id}/entry`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${guardToken}`,
    },
  });
  const entryData = await entryRes.json();
  console.log(`Walk-in entry response: HTTP ${entryRes.status}, status=${entryData.visit?.status}, entry_time=${entryData.visit?.entry_time}`);
  if (entryRes.status !== 200 || entryData.visit?.status !== 'inside') {
    throw new Error('Entry on approved walk-in failed');
  }
  console.log('✓ Visitor marked inside successfully');

  // TEST 8: Entry on a pending, denied, or expired request is rejected
  console.log('\n--- TEST 8: Entry rejected for pending, denied, or expired visits ---');
  // 8a: Create pending visit
  const pVisitRes = await query(
    `INSERT INTO visits (flat_id, visitor_name, purpose, type, status, logged_by, created_at)
     VALUES ($1, 'Pending Visitor', 'Guest', 'walk_in', 'pending', $2, CURRENT_TIMESTAMP)
     RETURNING id`,
    [flat1Id, gData.user.id]
  );
  const pVisitId = pVisitRes.rows[0].id;
  testVisitIds.push(pVisitId);

  const pEntryRes = await fetch(`${BASE_URL}/api/gate/walkin/${pVisitId}/entry`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${guardToken}` },
  });
  const pEntryData = await pEntryRes.json();
  console.log(`Entry on Pending visit: HTTP ${pEntryRes.status}, message: "${pEntryData.message}"`);
  if (pEntryRes.status !== 400) throw new Error('Entry on pending visit did not reject with 400');

  // 8b: Create denied visit
  const dVisitRes = await query(
    `INSERT INTO visits (flat_id, visitor_name, purpose, type, status, logged_by, created_at)
     VALUES ($1, 'Denied Visitor', 'Guest', 'walk_in', 'denied', $2, CURRENT_TIMESTAMP)
     RETURNING id`,
    [flat1Id, gData.user.id]
  );
  const dVisitId = dVisitRes.rows[0].id;
  testVisitIds.push(dVisitId);

  const dEntryRes = await fetch(`${BASE_URL}/api/gate/walkin/${dVisitId}/entry`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${guardToken}` },
  });
  const dEntryData = await dEntryRes.json();
  console.log(`Entry on Denied visit: HTTP ${dEntryRes.status}, message: "${dEntryData.message}"`);
  if (dEntryRes.status !== 400) throw new Error('Entry on denied visit did not reject with 400');

  // 8c: Create expired visit
  const xVisitRes = await query(
    `INSERT INTO visits (flat_id, visitor_name, purpose, type, status, logged_by, created_at)
     VALUES ($1, 'Expired Visitor', 'Guest', 'walk_in', 'expired', $2, CURRENT_TIMESTAMP)
     RETURNING id`,
    [flat1Id, gData.user.id]
  );
  const xVisitId = xVisitRes.rows[0].id;
  testVisitIds.push(xVisitId);

  const xEntryRes = await fetch(`${BASE_URL}/api/gate/walkin/${xVisitId}/entry`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${guardToken}` },
  });
  const xEntryData = await xEntryRes.json();
  console.log(`Entry on Expired visit: HTTP ${xEntryRes.status}, message: "${xEntryData.message}"`);
  if (xEntryRes.status !== 400) throw new Error('Entry on expired visit did not reject with 400');
  console.log('✓ All invalid state entries rejected with clear explanations');

  // TEST 9: Request older than 60s expires and emits "walkin:expired" to both rooms
  console.log('\n--- TEST 9: Sweeper expires pending walk-ins older than 60s and emits "walkin:expired" ---');
  const expVisitRes = await query(
    `INSERT INTO visits (flat_id, visitor_name, purpose, type, status, logged_by, created_at)
     VALUES ($1, 'Timeout Visitor', 'Cab', 'walk_in', 'pending', $2, NOW() - INTERVAL '70 seconds')
     RETURNING id`,
    [flat1Id, gData.user.id]
  );
  const expVisitId = expVisitRes.rows[0].id;
  testVisitIds.push(expVisitId);

  let guardGotExpired = null;
  let res1GotExpired = null;

  guardSocket.once('walkin:expired', (data) => {
    guardGotExpired = data;
  });
  res1Socket.once('walkin:expired', (data) => {
    res1GotExpired = data;
  });

  // Run sweeper
  await sweepExpiredWalkins(serverIO);
  await new Promise((r) => setTimeout(r, 300));

  if (!guardGotExpired || guardGotExpired.id !== expVisitId) {
    throw new Error('Guard did not receive walkin:expired for timed-out visit!');
  }
  if (!res1GotExpired || res1GotExpired.id !== expVisitId) {
    throw new Error('Resident did not receive walkin:expired for timed-out visit!');
  }
  console.log(`✓ Both Guard and Resident received "walkin:expired" for visit ${expVisitId}`);

  // TEST 10: Late decision on expired request is rejected
  console.log('\n--- TEST 10: Late decision on expired request is rejected ---');
  const lateDecisionRes = await fetch(`${BASE_URL}/api/resident/walkins/${expVisitId}/decision`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${resident1Token}`,
    },
    body: JSON.stringify({ decision: 'approved' }),
  });
  const lateDecisionData = await lateDecisionRes.json();
  console.log(`Late decision response: HTTP ${lateDecisionRes.status}, message: "${lateDecisionData.message}"`);
  if (lateDecisionRes.status !== 400) {
    throw new Error('Late decision on expired request was not rejected with 400');
  }
  console.log('✓ Late decision on expired visit rejected');

  // TEST 11: Two simultaneous decisions on one request result in exactly one success
  console.log('\n--- TEST 11: Concurrency test - two simultaneous decisions on one request ---');
  const concVisitRes = await query(
    `INSERT INTO visits (flat_id, visitor_name, purpose, type, status, logged_by, created_at)
     VALUES ($1, 'Concurrency Visitor', 'Service', 'walk_in', 'pending', $2, CURRENT_TIMESTAMP)
     RETURNING id`,
    [flat1Id, gData.user.id]
  );
  const concVisitId = concVisitRes.rows[0].id;
  testVisitIds.push(concVisitId);

  const [cRes1, cRes2] = await Promise.all([
    fetch(`${BASE_URL}/api/resident/walkins/${concVisitId}/decision`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${resident1Token}`,
      },
      body: JSON.stringify({ decision: 'approved' }),
    }),
    fetch(`${BASE_URL}/api/resident/walkins/${concVisitId}/decision`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${resident1Token}`,
      },
      body: JSON.stringify({ decision: 'denied' }),
    }),
  ]);

  const cStatus1 = cRes1.status;
  const cStatus2 = cRes2.status;
  console.log(`Simultaneous decisions: Decision 1 HTTP ${cStatus1}, Decision 2 HTTP ${cStatus2}`);

  const sortedStatuses = [cStatus1, cStatus2].sort();
  if (sortedStatuses[0] !== 200 || sortedStatuses[1] !== 400) {
    throw new Error(`Expected exactly one 200 and one 400, got ${cStatus1} and ${cStatus2}`);
  }
  console.log('✓ Concurrency test PASSED: Exactly 1 decision succeeded, duplicate attempt rejected with 400');

  // TEST 12: RBAC checks: Resident/Admin tokens get 403 on guard routes, Guard gets 403 on resident routes
  console.log('\n--- TEST 12: RBAC checks across guard and resident endpoints ---');
  const resOnGuardRes = await fetch(`${BASE_URL}/api/gate/walkin`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${resident1Token}`,
    },
    body: JSON.stringify({ visitor_name: 'Test', flat_id: flat1Id }),
  });
  console.log(`Resident on POST /api/gate/walkin: HTTP ${resOnGuardRes.status} (expected 403)`);
  if (resOnGuardRes.status !== 403) throw new Error('Resident access to gate route did not return 403');

  const admOnGuardRes = await fetch(`${BASE_URL}/api/gate/walkin`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ visitor_name: 'Test', flat_id: flat1Id }),
  });
  console.log(`Admin on POST /api/gate/walkin: HTTP ${admOnGuardRes.status} (expected 403)`);
  if (admOnGuardRes.status !== 403) throw new Error('Admin access to gate route did not return 403');

  const guardOnResRes = await fetch(`${BASE_URL}/api/resident/walkins/pending`, {
    headers: { Authorization: `Bearer ${guardToken}` },
  });
  console.log(`Guard on GET /api/resident/walkins/pending: HTTP ${guardOnResRes.status} (expected 403)`);
  if (guardOnResRes.status !== 403) throw new Error('Guard access to resident route did not return 403');
  console.log('✓ Cross-role blocking strictly enforced with 403 Forbidden');

  // TEST 13: Refreshed resident sees pending requests through REST call
  console.log('\n--- TEST 13: Refreshed resident sees pending requests via REST call ---');
  const restPendingVisitRes = await query(
    `INSERT INTO visits (flat_id, visitor_name, purpose, type, status, logged_by, created_at)
     VALUES ($1, 'Refreshed Page Visitor', 'Other', 'walk_in', 'pending', $2, CURRENT_TIMESTAMP)
     RETURNING id`,
    [flat1Id, gData.user.id]
  );
  const restPendingId = restPendingVisitRes.rows[0].id;
  testVisitIds.push(restPendingId);

  const pendingListRes = await fetch(`${BASE_URL}/api/resident/walkins/pending`, {
    headers: { Authorization: `Bearer ${resident1Token}` },
  });
  const pendingListData = await pendingListRes.json();
  console.log(`Resident pending count: ${pendingListData.walkins?.length}`);
  const foundPending = pendingListData.walkins?.find((w) => w.id === restPendingId);
  if (!foundPending) {
    throw new Error('Pending walkin not found in resident REST call');
  }
  console.log(`✓ Found pending walkin: id=${foundPending.id}, visitor="${foundPending.visitor_name}", seconds_remaining=${foundPending.seconds_remaining}`);

  console.log('\n=== ALL STEP 7 AUTOMATED TESTS PASSED SUCCESSFULLY! ===');
}

async function cleanup() {
  console.log('\n--- Cleaning up test records and connections ---');
  try {
    for (const s of openSockets) {
      if (s.connected) s.disconnect();
    }

    stopExpirySweeper();

    if (testVisitIds.length > 0) {
      const delRes = await query(
        `DELETE FROM visits WHERE id = ANY($1::int[]) RETURNING id`,
        [testVisitIds]
      );
      console.log(`Deleted ${delRes.rowCount} test visits: [${testVisitIds.join(', ')}]`);
    }
  } catch (err) {
    console.error('Cleanup error:', err);
  } finally {
    await pool.end();
    if (httpServer) {
      httpServer.close();
    }
    process.exit(0);
  }
}

try {
  await runTests();
} catch (err) {
  console.error('\n❌ Test run failed:', err);
} finally {
  await cleanup();
}
