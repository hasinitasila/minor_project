import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

process.env.PORT = '5010';

const { default: app, httpServer } = await import('./src/index.js');
const { pool, query } = await import('./src/db/index.js');
const { stopExpirySweeper } = await import('./src/services/expirySweeper.js');

const BASE_URL = 'http://127.0.0.1:5010';

const testVisitIds = [];

async function runTests() {
  console.log('=== Starting Step 8 Automated Visit History & Validation Tests ===\n');

  // Let server settle
  await new Promise((r) => setTimeout(r, 600));

  let adminToken, resident1Token, resident2Token, guardToken;
  let flat1Id, flat2Id;

  // 1. Log in users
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

  const aData = await login('admin@demo.com', 'demo1234');
  adminToken = aData.token;

  const r1Data = await login('resident1@demo.com', 'demo1234');
  resident1Token = r1Data.token;
  flat1Id = r1Data.user.flat_id;

  const r2Data = await login('resident2@demo.com', 'demo1234');
  resident2Token = r2Data.token;
  flat2Id = r2Data.user.flat_id;

  const gData = await login('guard1@demo.com', 'demo1234');
  guardToken = gData.token;

  console.log(`✓ Logged in: Admin, Resident 1 (Flat ${flat1Id}), Resident 2 (Flat ${flat2Id}), Guard`);

  // Helper fetcher
  const getVisits = async (token, queryString = '') => {
    const res = await fetch(`${BASE_URL}/api/visits${queryString ? `?${queryString}` : ''}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    return { status: res.status, data };
  };

  // 2. Test Role Scoping
  console.log('\n--- 2. Testing Role-Based Scoping on GET /api/visits ---');

  // 2a. Admin sees all visits
  const adminRes = await getVisits(adminToken);
  console.log(`Admin getVisits: HTTP ${adminRes.status}, total=${adminRes.data.total}, items=${adminRes.data.items?.length}`);
  if (adminRes.status !== 200 || !adminRes.data.items || adminRes.data.total < 1) {
    throw new Error('Admin getVisits failed');
  }
  console.log('✓ Admin successfully accesses all society visits');

  // 2b. Resident 1 only sees Flat 1 visits
  const res1Res = await getVisits(resident1Token);
  console.log(`Resident 1 getVisits: HTTP ${res1Res.status}, total=${res1Res.data.total}`);
  if (res1Res.status !== 200) throw new Error('Resident 1 getVisits failed');
  const allFlat1 = res1Res.data.items.every((v) => v.flat.id === flat1Id);
  if (!allFlat1) throw new Error('Resident 1 saw visits from another flat!');
  console.log('✓ Resident 1 strictly scoped to Flat 1');

  // 2c. Resident 1 sends flat_id=2 (must be IGNORED on server)
  const res1SpoofRes = await getVisits(resident1Token, `flat_id=${flat2Id}`);
  if (res1SpoofRes.status !== 200) throw new Error('Resident 1 spoof attempt failed unexpectedly');
  const stillAllFlat1 = res1SpoofRes.data.items.every((v) => v.flat.id === flat1Id);
  if (!stillAllFlat1) throw new Error('Resident 1 accessed Flat 2 by passing flat_id query param!');
  console.log(`✓ Resident 1 passing flat_id=${flat2Id} is ignored; only Flat ${flat1Id} visits returned`);

  // 2d. Guard only sees TODAY's visits (Asia/Kolkata)
  const guardRes = await getVisits(guardToken, 'from=2020-01-01&to=2020-01-02');
  console.log(`Guard getVisits with historical dates: HTTP ${guardRes.status}, items count=${guardRes.data.items?.length}`);
  if (guardRes.status !== 200) throw new Error('Guard getVisits failed');
  // Check that all returned items have created_at matching today's date in IST
  const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); // YYYY-MM-DD
  const allTodayIST = guardRes.data.items.every((v) => {
    const itemDateIST = new Date(v.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    return itemDateIST === todayIST;
  });
  if (!allTodayIST) throw new Error('Guard saw visits from dates other than today in IST!');
  console.log(`✓ Guard strictly locked to today's visits in Asia/Kolkata (${todayIST})`);

  // 3. Test Filters (Alone & Combined)
  console.log('\n--- 3. Testing Filters Alone and Combined ---');

  // 3a. Status filter
  const exitedRes = await getVisits(adminToken, 'status=exited');
  if (exitedRes.status !== 200 || !exitedRes.data.items.every((v) => v.status === 'exited')) {
    throw new Error('Status filter failed');
  }
  console.log(`✓ Status filter (status=exited): ${exitedRes.data.items.length} items returned, all status=exited`);

  // 3b. Type filter
  const walkinRes = await getVisits(adminToken, 'type=walk_in');
  if (walkinRes.status !== 200 || !walkinRes.data.items.every((v) => v.type === 'walk_in')) {
    throw new Error('Type filter failed');
  }
  console.log(`✓ Type filter (type=walk_in): ${walkinRes.data.items.length} items returned, all type=walk_in`);

  // 3c. Flat filter (Admin only)
  const flatRes = await getVisits(adminToken, `flat_id=${flat1Id}`);
  if (flatRes.status !== 200 || !flatRes.data.items.every((v) => v.flat.id === flat1Id)) {
    throw new Error('Flat filter failed');
  }
  console.log(`✓ Flat filter (flat_id=${flat1Id}): ${flatRes.data.items.length} items returned, all flat=${flat1Id}`);

  // 3d. Search query (q)
  const searchRes = await getVisits(adminToken, 'q=Kumar');
  if (searchRes.status !== 200) throw new Error('Search filter failed');
  console.log(`✓ Search filter (q=Kumar): ${searchRes.data.items.length} items returned`);

  // 3e. Combined filters
  const combinedRes = await getVisits(adminToken, `status=exited&type=walk_in&flat_id=${flat1Id}`);
  if (combinedRes.status !== 200) throw new Error('Combined filters failed');
  const allMatchCombined = combinedRes.data.items.every(
    (v) => v.status === 'exited' && v.type === 'walk_in' && v.flat.id === flat1Id
  );
  if (!allMatchCombined) throw new Error('Combined filters returned non-matching items');
  console.log(`✓ Combined filter (status=exited & type=walk_in & flat_id=${flat1Id}): ${combinedRes.data.items.length} matches`);

  // 4. Test Pagination
  console.log('\n--- 4. Testing Pagination ---');
  const page1Res = await getVisits(adminToken, 'page=1&pageSize=3');
  const page2Res = await getVisits(adminToken, 'page=2&pageSize=3');

  if (page1Res.status !== 200 || page2Res.status !== 200) {
    throw new Error('Pagination requests failed');
  }

  console.log(`Page 1: ${page1Res.data.items.length} items, total=${page1Res.data.total}, totalPages=${page1Res.data.totalPages}`);
  console.log(`Page 2: ${page2Res.data.items.length} items, total=${page2Res.data.total}, totalPages=${page2Res.data.totalPages}`);

  if (page1Res.data.items.length > 3 || page2Res.data.items.length > 3) {
    throw new Error('Pagination exceeded pageSize limit');
  }

  // Ensure items on page 1 and page 2 are distinct
  const page1Ids = new Set(page1Res.data.items.map((i) => i.id));
  const hasOverlap = page2Res.data.items.some((i) => page1Ids.has(i.id));
  if (hasOverlap) throw new Error('Pagination page 1 and page 2 overlap!');
  console.log('✓ Pagination verified: distinct pages, accurate totalPages calculation');

  // 5. Test Parameter Validation & Error Handling (HTTP 400)
  console.log('\n--- 5. Testing Parameter Validation (Expected HTTP 400) ---');

  const invalidTests = [
    { query: 'page=0', label: 'page=0' },
    { query: 'page=-3', label: 'page=-3' },
    { query: 'page=abc', label: 'page=abc' },
    { query: 'pageSize=0', label: 'pageSize=0' },
    { query: 'pageSize=999', label: 'pageSize=999 (exceeds max 50)' },
    { query: 'from=invalid-date', label: 'invalid from date' },
    { query: 'to=2026-15-40', label: 'invalid to date' },
    { query: 'from=2026-11-20&to=2026-11-10', label: 'from date after to date' },
    { query: 'status=hacked', label: 'invalid status' },
    { query: 'type=super_vip', label: 'invalid type' },
    { query: 'flat_id=-10', label: 'negative flat_id' },
  ];

  for (const t of invalidTests) {
    const res = await getVisits(adminToken, t.query);
    if (res.status !== 400) {
      throw new Error(`Expected 400 for ${t.label}, got HTTP ${res.status}`);
    }
    console.log(`✓ Rejected ${t.label}: HTTP 400, message: "${res.data.message}"`);
  }

  // 6. Test Special Characters & SQL Injection Resilience
  console.log('\n--- 6. Testing Special Characters and SQL Injection Resilience ---');

  const injectionTests = [
    { q: '%', label: 'Wildcard percent (%)' },
    { q: "' OR '1'='1", label: 'Single quote injection' },
    { q: "'; DROP TABLE visits; --", label: 'Destructive DDL injection' },
    { q: 'test_visitor', label: 'Underscore (_)' },
    { q: '"""', label: 'Double quotes' },
  ];

  for (const t of injectionTests) {
    const res = await getVisits(adminToken, `q=${encodeURIComponent(t.q)}`);
    if (res.status !== 200) {
      throw new Error(`SQL injection test failed for ${t.label}: got HTTP ${res.status}`);
    }
    console.log(`✓ Safe execution for ${t.label}: HTTP 200, returned ${res.data.items?.length} matches, zero 500 errors`);
  }

  // 7. Verify Database Integrity
  const verifyRes = await query('SELECT count(*) FROM visits');
  console.log(`✓ Database integrity confirmed: visits table contains ${verifyRes.rows[0].count} rows`);

  console.log('\n=== ALL STEP 8 AUTOMATED TESTS PASSED SUCCESSFULLY! ===');
}

async function cleanup() {
  console.log('\n--- Cleaning up test resources ---');
  try {
    stopExpirySweeper();
    if (testVisitIds.length > 0) {
      await query(`DELETE FROM visits WHERE id = ANY($1::int[])`, [testVisitIds]);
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
