import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load server .env
dotenv.config({ path: path.resolve(__dirname, '.env') });

process.env.PORT = '5008';

const { default: app } = await import('./src/index.js');
const { pool, query } = await import('./src/db/index.js');

const BASE_URL = 'http://127.0.0.1:5008';

const testPassIds = [];
const testVisitIds = [];

async function runTests() {
  console.log('--- Starting Step 6 Automated Gate Entry & Exit Tests ---');

  // Let server settle
  await new Promise((r) => setTimeout(r, 600));

  let guardToken, guard2Token, residentToken, adminToken;

  // 1. Log in users
  console.log('\n1. Logging in users...');
  const login = async (email, password) => {
    const res = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(`Login failed for ${email}: ${data.message}`);
    return data.token;
  };

  guardToken = await login('guard1@demo.com', 'demo1234');
  guard2Token = await login('guard2@demo.com', 'demo1234');
  residentToken = await login('resident1@demo.com', 'demo1234');
  adminToken = await login('admin@demo.com', 'demo1234');
  console.log('✓ Successfully retrieved tokens for Guard 1, Guard 2, Resident 1, Admin');

  // 2. RBAC Tests: Gate routes must reject non-guards with 403
  console.log('\n2. Testing RBAC on /api/gate endpoints...');
  const residentVerifyRes = await fetch(`${BASE_URL}/api/gate/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${residentToken}`,
    },
    body: JSON.stringify({ code: '123456' }),
  });
  console.log(`Resident access to /api/gate/verify: HTTP ${residentVerifyRes.status} (expected 403)`);
  if (residentVerifyRes.status !== 403) throw new Error('RBAC failed: Resident not blocked with 403');

  const adminVerifyRes = await fetch(`${BASE_URL}/api/gate/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ code: '123456' }),
  });
  console.log(`Admin access to /api/gate/verify: HTTP ${adminVerifyRes.status} (expected 403)`);
  if (adminVerifyRes.status !== 403) throw new Error('RBAC failed: Admin not blocked with 403');

  const adminInsideRes = await fetch(`${BASE_URL}/api/gate/inside`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  console.log(`Admin access to /api/gate/inside: HTTP ${adminInsideRes.status} (expected 403)`);
  if (adminInsideRes.status !== 403) throw new Error('RBAC failed: Admin not blocked with 403 on /inside');

  // 3. Format validation
  console.log('\n3. Testing input format validation...');
  const badFormatRes = await fetch(`${BASE_URL}/api/gate/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${guardToken}`,
    },
    body: JSON.stringify({ code: '123' }),
  });
  const badFormatData = await badFormatRes.json();
  console.log(`3-digit code validation: HTTP ${badFormatRes.status}, reason: ${badFormatData.reason}`);
  if (badFormatRes.status !== 400) throw new Error('Format validation failed for 3-digit code');

  const notFoundRes = await fetch(`${BASE_URL}/api/gate/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${guardToken}`,
    },
    body: JSON.stringify({ code: '999999' }),
  });
  const notFoundData = await notFoundRes.json();
  console.log(`Non-existent code: valid=${notFoundData.valid}, reason=${notFoundData.reason}, pass=${notFoundData.pass}`);
  if (notFoundData.valid !== false || notFoundData.reason !== 'not_found' || notFoundData.pass !== null) {
    throw new Error('Not found test failed');
  }

  // 4. Create test passes directly in DB
  console.log('\n4. Creating temporary test passes in DB...');
  const flatRes = await query("SELECT id FROM flats WHERE number = '101' LIMIT 1");
  const residentRes = await query("SELECT id FROM users WHERE email = 'resident1@demo.com' LIMIT 1");
  const flatId = flatRes.rows[0].id;
  const residentId = residentRes.rows[0].id;

  const now = new Date();
  const pastStart = new Date(now.getTime() - 4 * 3600000).toISOString();
  const pastEnd = new Date(now.getTime() - 2 * 3600000).toISOString();
  const validStart = new Date(now.getTime() - 1 * 3600000).toISOString();
  const validEnd = new Date(now.getTime() + 2 * 3600000).toISOString();
  const futureStart = new Date(now.getTime() + 2 * 3600000).toISOString();
  const futureEnd = new Date(now.getTime() + 5 * 3600000).toISOString();

  // Helper to insert pass
  const createTestPass = async (code, name, status, start, end) => {
    const res = await query(
      `INSERT INTO passes (resident_id, flat_id, visitor_name, visitor_phone, purpose, code, valid_from, valid_to, status)
       VALUES ($1, $2, $3, '9876543210', 'Delivery/Guest', $4, $5, $6, $7)
       RETURNING id, code`,
      [residentId, flatId, name, code, start, end, status]
    );
    testPassIds.push(res.rows[0].id);
    return res.rows[0];
  };

  const codeA = '711101'; // Valid
  const codeB = '711102'; // Future (not_yet_valid)
  const codeC = '711103'; // Expired
  const codeD = '711104'; // Cancelled
  const codeE = '711105'; // For Concurrency Test

  await createTestPass(codeA, 'Pass A Valid', 'active', validStart, validEnd);
  await createTestPass(codeB, 'Pass B Future', 'active', futureStart, futureEnd);
  await createTestPass(codeC, 'Pass C Expired', 'active', pastStart, pastEnd);
  await createTestPass(codeD, 'Pass D Cancelled', 'cancelled', validStart, validEnd);
  await createTestPass(codeE, 'Pass E Concurrency', 'active', validStart, validEnd);
  console.log(`✓ Created 5 test passes: ${testPassIds.join(', ')}`);

  // 5. Test verify responses for all pass states
  console.log('\n5. Testing verifyPass states...');
  const verifyCode = async (c) => {
    const res = await fetch(`${BASE_URL}/api/gate/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${guardToken}`,
      },
      body: JSON.stringify({ code: c }),
    });
    return res.json();
  };

  const vA = await verifyCode(codeA);
  console.log(`Pass A (Valid): valid=${vA.valid}, visitor=${vA.pass?.visitor_name}, flat=${vA.pass?.flat}`);
  if (!vA.valid || !vA.pass?.visitor_name) throw new Error('Verify Pass A failed');

  const vB = await verifyCode(codeB);
  console.log(`Pass B (Future): valid=${vB.valid}, reason=${vB.reason}, message="${vB.message}"`);
  if (vB.valid || vB.reason !== 'not_yet_valid' || !vB.valid_from) throw new Error('Verify Pass B failed');

  const vC = await verifyCode(codeC);
  console.log(`Pass C (Expired): valid=${vC.valid}, reason=${vC.reason}, message="${vC.message}"`);
  if (vC.valid || vC.reason !== 'expired' || !vC.valid_to) throw new Error('Verify Pass C failed');

  const vD = await verifyCode(codeD);
  console.log(`Pass D (Cancelled): valid=${vD.valid}, reason=${vD.reason}, message="${vD.message}"`);
  if (vD.valid || vD.reason !== 'cancelled') throw new Error('Verify Pass D failed');

  // 6. Test entry endpoint with invalid passes
  console.log('\n6. Testing entry endpoint rejection of invalid passes...');
  const entryCode = async (c, token = guardToken) => {
    const res = await fetch(`${BASE_URL}/api/gate/entry`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ code: c }),
    });
    const data = await res.json();
    return { status: res.status, data };
  };

  const eB = await entryCode(codeB);
  console.log(`Entry on Future Pass B: HTTP ${eB.status}, reason: ${eB.data.reason}`);
  if (eB.status !== 400 || eB.data.reason !== 'not_yet_valid') throw new Error('Entry on future pass did not reject');

  const eC = await entryCode(codeC);
  console.log(`Entry on Expired Pass C: HTTP ${eC.status}, reason: ${eC.data.reason}`);
  if (eC.status !== 400 || eC.data.reason !== 'expired') throw new Error('Entry on expired pass did not reject');

  const eD = await entryCode(codeD);
  console.log(`Entry on Cancelled Pass D: HTTP ${eD.status}, reason: ${eD.data.reason}`);
  if (eD.status !== 400 || eD.data.reason !== 'cancelled') throw new Error('Entry on cancelled pass did not reject');

  // 7. Successful Entry for Pass A
  console.log('\n7. Testing successful entry for Pass A...');
  const eA = await entryCode(codeA);
  console.log(`Entry on Valid Pass A: HTTP ${eA.status}, success: ${eA.data.success}, visitId: ${eA.data.visit?.id}`);
  if (eA.status !== 200 || !eA.data.success || !eA.data.visit?.id) throw new Error('Entry on valid pass failed');
  testVisitIds.push(eA.data.visit.id);
  const visitAId = eA.data.visit.id;

  // Verify pass A is now marked used
  const passACheck = await query('SELECT status FROM passes WHERE code = $1', [codeA]);
  console.log(`Pass A DB status after entry: "${passACheck.rows[0].status}" (expected 'used')`);
  if (passACheck.rows[0].status !== 'used') throw new Error('Pass was not marked used');

  // Re-entry attempt with Pass A
  const eA2 = await entryCode(codeA);
  console.log(`Second entry on Pass A: HTTP ${eA2.status}, reason: ${eA2.data.reason}`);
  if (eA2.status !== 400 || eA2.data.reason !== 'used') throw new Error('Second entry was not blocked as used');

  // 8. Concurrency Test on Pass E
  console.log('\n8. Concurrency Test: 2 simultaneous entry requests for Pass E...');
  const [res1, res2] = await Promise.all([
    entryCode(codeE, guardToken),
    entryCode(codeE, guard2Token),
  ]);

  console.log(`Concurrency Results:
    Request 1: HTTP ${res1.status}, success=${res1.data.success}, reason=${res1.data.reason}
    Request 2: HTTP ${res2.status}, success=${res2.data.success}, reason=${res2.data.reason}`);

  const statuses = [res1.status, res2.status].sort();
  if (statuses[0] !== 200 || statuses[1] !== 400) {
    throw new Error(`Concurrency test failed: Expected one 200 and one 400, got ${statuses[0]} and ${statuses[1]}`);
  }

  // Record visit ID from whichever succeeded
  const winningVisit = res1.status === 200 ? res1.data.visit : res2.data.visit;
  testVisitIds.push(winningVisit.id);

  const losingRes = res1.status === 400 ? res1.data : res2.data;
  if (losingRes.reason !== 'used') {
    throw new Error(`Expected losing request to fail with reason 'used', got '${losingRes.reason}'`);
  }
  console.log('✓ Concurrency test PASSED: Exactly 1 entry succeeded, second cleanly rejected with reason "used"');

  // 9. Test GET /api/gate/inside
  console.log('\n9. Testing GET /api/gate/inside...');
  const insideRes = await fetch(`${BASE_URL}/api/gate/inside`, {
    headers: { Authorization: `Bearer ${guardToken}` },
  });
  const insideData = await insideRes.json();
  console.log(`Inside visitors count: ${insideData.visits?.length}`);
  const foundA = insideData.visits?.find((v) => v.id === visitAId);
  if (!foundA) throw new Error('Pass A visit not found in /inside list');
  console.log(`✓ Found Pass A visit in inside list: visitor="${foundA.visitor_name}", flat="${foundA.block}-${foundA.flat_number}", guard="${foundA.guard_name}"`);

  // 10. Test PATCH /api/gate/exit/:visitId
  console.log('\n10. Testing visitor exit...');
  const exitRes = await fetch(`${BASE_URL}/api/gate/exit/${visitAId}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${guardToken}` },
  });
  const exitData = await exitRes.json();
  console.log(`Mark exit visitA: HTTP ${exitRes.status}, status="${exitData.visit?.status}", exit_time="${exitData.visit?.exit_time}"`);
  if (exitRes.status !== 200 || exitData.visit?.status !== 'exited' || !exitData.visit?.exit_time) {
    throw new Error('Mark exit failed');
  }

  // Attempt exit again on already exited visitor
  const exitRes2 = await fetch(`${BASE_URL}/api/gate/exit/${visitAId}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${guardToken}` },
  });
  const exitData2 = await exitRes2.json();
  console.log(`Second mark exit on visitA: HTTP ${exitRes2.status}, message="${exitData2.message}"`);
  if (exitRes2.status !== 400) throw new Error('Second exit attempt was not rejected with 400');

  // 11. Test Rate Limiting on /api/gate/verify (30 req / min per user)
  console.log('\n11. Testing rate limiter on /api/gate/verify (30 req/min)...');
  // Use Guard 2 token who has only made 1 entry call so far (0 verify calls)
  let rateLimited = false;
  let requestsMade = 0;
  for (let i = 1; i <= 35; i++) {
    const r = await fetch(`${BASE_URL}/api/gate/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${guard2Token}`,
      },
      body: JSON.stringify({ code: '711101' }),
    });
    requestsMade++;
    if (r.status === 429) {
      rateLimited = true;
      const data = await r.json();
      console.log(`✓ Rate limit triggered on request #${i}: HTTP 429, reason="${data.reason}"`);
      break;
    }
  }
  if (!rateLimited) {
    throw new Error(`Rate limit did not trigger after ${requestsMade} requests!`);
  }

  console.log('\n=== ALL AUTOMATED TESTS PASSED SUCCESSFULLY! ===');
}

async function cleanup() {
  console.log('\n--- Cleaning up test records ---');
  try {
    if (testVisitIds.length > 0) {
      const delVisits = await query(`DELETE FROM visits WHERE id = ANY($1::int[]) RETURNING id`, [testVisitIds]);
      console.log(`Deleted ${delVisits.rowCount} test visit records: [${testVisitIds.join(', ')}]`);
    }
    if (testPassIds.length > 0) {
      const delPasses = await query(`DELETE FROM passes WHERE id = ANY($1::int[]) RETURNING id`, [testPassIds]);
      console.log(`Deleted ${delPasses.rowCount} test pass records: [${testPassIds.join(', ')}]`);
    }
  } catch (err) {
    console.error('Cleanup error:', err);
  } finally {
    await pool.end();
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
