import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { io as ClientIO } from 'socket.io-client';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

process.env.PORT = '5012';

const { default: app, httpServer, io: serverIO } = await import('./src/index.js');
const { pool, query } = await import('./src/db/index.js');
const { stopExpirySweeper } = await import('./src/services/expirySweeper.js');

const BASE_URL = 'http://127.0.0.1:5012';

const createdNoticeIds = [];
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
  console.log('=== Starting Step: Notice Board Automated Tests ===\n');

  // Settle server
  await new Promise((r) => setTimeout(r, 600));

  let adminToken, resident1Token, resident2Token, guardToken;

  // 1. Log in test users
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

  const r2Data = await login('resident2@demo.com', 'demo1234');
  resident2Token = r2Data.token;

  const gData = await login('guard1@demo.com', 'demo1234');
  guardToken = gData.token;

  console.log('✓ Successfully authenticated: Admin, Resident 1, Resident 2, and Guard');

  // 2. RBAC Tests on Admin routes
  console.log('\n--- 2. RBAC & Route Protection Tests ---');

  // 2a. Resident calling admin notice creation -> 403
  const resForbidden = await fetch(`${BASE_URL}/api/admin/notices`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${resident1Token}`,
    },
    body: JSON.stringify({
      title: 'Illegal Resident Notice',
      body: 'Resident should not create notices',
      category: 'general',
    }),
  });
  console.log(`Resident calling POST /api/admin/notices: HTTP ${resForbidden.status}`);
  if (resForbidden.status !== 403) throw new Error(`Expected 403 for resident, got ${resForbidden.status}`);
  console.log('✓ Resident blocked with 403 Forbidden');

  // 2b. Guard calling admin notice creation -> 403
  const guardForbidden = await fetch(`${BASE_URL}/api/admin/notices`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${guardToken}`,
    },
    body: JSON.stringify({
      title: 'Illegal Guard Notice',
      body: 'Guard should not create notices',
      category: 'general',
    }),
  });
  console.log(`Guard calling POST /api/admin/notices: HTTP ${guardForbidden.status}`);
  if (guardForbidden.status !== 403) throw new Error(`Expected 403 for guard, got ${guardForbidden.status}`);
  console.log('✓ Guard blocked with 403 Forbidden');

  // 2c. Unauthenticated calling admin notice creation -> 401
  const unauthRes = await fetch(`${BASE_URL}/api/admin/notices`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Unauth', body: 'Unauth' }),
  });
  console.log(`Unauthenticated calling POST /api/admin/notices: HTTP ${unauthRes.status}`);
  if (unauthRes.status !== 401) throw new Error(`Expected 401, got ${unauthRes.status}`);
  console.log('✓ Unauthenticated blocked with 401 Unauthorized');

  // 2d. Unauthenticated calling GET /api/notices -> 401
  const unauthNotices = await fetch(`${BASE_URL}/api/notices`);
  console.log(`Unauthenticated calling GET /api/notices: HTTP ${unauthNotices.status}`);
  if (unauthNotices.status !== 401) throw new Error(`Expected 401, got ${unauthNotices.status}`);
  console.log('✓ Unauthenticated GET /api/notices blocked with 401 Unauthorized');

  // 3. Validation Tests on Notice Creation (400 Bad Request)
  console.log('\n--- 3. Input Validation Tests on POST /api/admin/notices ---');

  const testValidation = async (payload, testName) => {
    const res = await fetch(`${BASE_URL}/api/admin/notices`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.status !== 400) {
      throw new Error(`Validation failed to reject ${testName}: expected 400, got ${res.status}`);
    }
    console.log(`✓ Rejected invalid ${testName} with 400: "${data.message}"`);
  };

  await testValidation({ title: 'AB', body: 'Valid body', category: 'general' }, 'title too short (< 3 chars)');
  await testValidation({ title: 'A'.repeat(125), body: 'Valid body', category: 'general' }, 'title too long (> 120 chars)');
  await testValidation({ title: 'Valid Title', body: '', category: 'general' }, 'empty body');
  await testValidation({ title: 'Valid Title', body: 'Valid body', category: 'super_alert' }, 'invalid category');
  await testValidation({
    title: 'Valid Title',
    body: 'Valid body',
    category: 'general',
    expires_at: '2020-01-01T10:00:00.000Z',
  }, 'expiration in the past');

  // 4. Real-time Socket and Notice Lifecycle Tests
  console.log('\n--- 4. Real-Time Socket.io & Notice Lifecycle Tests ---');

  // Connect sockets for Resident 1 and Guard
  const r1Socket = createClientSocket(resident1Token);
  const guardSocket = createClientSocket(guardToken);
  const adminSocket = createClientSocket(adminToken);

  await Promise.all([
    new Promise((resolve) => r1Socket.on('connect', resolve)),
    new Promise((resolve) => guardSocket.on('connect', resolve)),
    new Promise((resolve) => adminSocket.on('connect', resolve)),
  ]);
  console.log('✓ Connected client sockets for Resident 1, Guard, and Admin');

  // Set up listeners for notice:new
  let r1NoticeReceived = null;
  let guardNoticeReceived = null;
  let adminNoticeReceived = null;

  r1Socket.on('notice:new', (notice) => { r1NoticeReceived = notice; });
  guardSocket.on('notice:new', (notice) => { guardNoticeReceived = notice; });
  adminSocket.on('notice:new', (notice) => { adminNoticeReceived = notice; });

  // Admin creates an emergency notice
  const futureExpiry = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
  const createNoticeRes = await fetch(`${BASE_URL}/api/admin/notices`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      title: 'Water Supply Disruption Alert',
      body: 'Maintenance work on municipal pipeline from 2 PM to 5 PM today.',
      category: 'emergency',
      is_pinned: true,
      expires_at: futureExpiry,
    }),
  });

  const createNoticeData = await createNoticeRes.json();
  if (createNoticeRes.status !== 201 || !createNoticeData.notice?.id) {
    throw new Error(`Notice creation failed: ${JSON.stringify(createNoticeData)}`);
  }
  const testNoticeId = createNoticeData.notice.id;
  createdNoticeIds.push(testNoticeId);
  console.log(`✓ Admin created notice ID ${testNoticeId} (pinned: true, category: emergency)`);

  // Wait for sockets to receive event
  await new Promise((r) => setTimeout(r, 600));

  if (!r1NoticeReceived || r1NoticeReceived.id !== testNoticeId) {
    throw new Error('Resident socket did not receive notice:new event');
  }
  console.log('✓ Resident socket received "notice:new" event in real-time');

  if (!guardNoticeReceived || guardNoticeReceived.id !== testNoticeId) {
    throw new Error('Guard socket did not receive notice:new event');
  }
  console.log('✓ Guard socket received "notice:new" event in real-time');

  // Verify socket event payload has category and title
  if (r1NoticeReceived.category !== 'emergency' || !r1NoticeReceived.is_pinned) {
    throw new Error('Notice event payload missing category or pinned status');
  }

  // 5. Read Tracking & Unread Count Tests
  console.log('\n--- 5. Per-User Read Tracking & Unread Counts ---');

  // 5a. Resident 1 unread count
  const r1UnreadBefore = await (await fetch(`${BASE_URL}/api/notices/unread-count`, {
    headers: { Authorization: `Bearer ${resident1Token}` },
  })).json();
  console.log(`Resident 1 unread count before reading: ${r1UnreadBefore.unread_count}`);
  if (r1UnreadBefore.unread_count < 1) throw new Error('Unread count should be >= 1');

  // 5b. Resident 1 list notices -> is_read should be false
  const r1ListBefore = await (await fetch(`${BASE_URL}/api/notices`, {
    headers: { Authorization: `Bearer ${resident1Token}` },
  })).json();
  const r1NoticeItemBefore = r1ListBefore.items.find((n) => n.id === testNoticeId);
  if (!r1NoticeItemBefore || r1NoticeItemBefore.is_read !== false) {
    throw new Error(`Notice is_read should be false before reading, got ${r1NoticeItemBefore?.is_read}`);
  }
  console.log('✓ Notice appears as unread (is_read: false) for Resident 1');

  // 5c. Resident 1 marks notice as read
  const markReadRes = await fetch(`${BASE_URL}/api/notices/${testNoticeId}/read`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${resident1Token}` },
  });
  const markReadData = await markReadRes.json();
  if (markReadRes.status !== 200 || !markReadData.success) {
    throw new Error(`Mark notice read failed: ${JSON.stringify(markReadData)}`);
  }
  console.log('✓ Resident 1 marked notice as read');

  // 5d. Idempotency check: Resident 1 marks read again
  const markReadAgain = await fetch(`${BASE_URL}/api/notices/${testNoticeId}/read`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${resident1Token}` },
  });
  if (markReadAgain.status !== 200) throw new Error('Mark notice read is not idempotent');
  console.log('✓ Repeated mark-read call is idempotent (HTTP 200)');

  // 5e. Resident 1 unread count should decrease by 1
  const r1UnreadAfter = await (await fetch(`${BASE_URL}/api/notices/unread-count`, {
    headers: { Authorization: `Bearer ${resident1Token}` },
  })).json();
  console.log(`Resident 1 unread count after reading: ${r1UnreadAfter.unread_count}`);
  if (r1UnreadAfter.unread_count !== r1UnreadBefore.unread_count - 1) {
    throw new Error(`Expected unread count to decrement from ${r1UnreadBefore.unread_count} to ${r1UnreadBefore.unread_count - 1}`);
  }
  console.log('✓ Resident 1 unread count correctly decremented');

  // 5f. Resident 1 list notices -> is_read should be true
  const r1ListAfter = await (await fetch(`${BASE_URL}/api/notices`, {
    headers: { Authorization: `Bearer ${resident1Token}` },
  })).json();
  const r1NoticeItemAfter = r1ListAfter.items.find((n) => n.id === testNoticeId);
  if (!r1NoticeItemAfter || r1NoticeItemAfter.is_read !== true) {
    throw new Error('Notice is_read should be true for Resident 1');
  }
  console.log('✓ Notice is_read is now true for Resident 1');

  // 5g. Independent user read state: Resident 2 should still see is_read: false
  const r2List = await (await fetch(`${BASE_URL}/api/notices`, {
    headers: { Authorization: `Bearer ${resident2Token}` },
  })).json();
  const r2NoticeItem = r2List.items.find((n) => n.id === testNoticeId);
  if (!r2NoticeItem || r2NoticeItem.is_read !== false) {
    throw new Error('Notice should still be unread (is_read: false) for Resident 2');
  }
  console.log('✓ Isolation verified: Resident 2 still sees notice as unread (is_read: false)');

  // 6. Admin Notice Management: List with read_count, Update, Delete
  console.log('\n--- 6. Admin List (read_count), Update, & Delete ---');

  // 6a. Admin lists notices and verifies read_count
  const adminNoticesRes = await (await fetch(`${BASE_URL}/api/admin/notices`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  })).json();
  const adminNoticeItem = adminNoticesRes.notices.find((n) => n.id === testNoticeId);
  if (!adminNoticeItem) throw new Error('Admin notices list missing created notice');
  console.log(`Admin notices list read_count: ${adminNoticeItem.read_count}`);
  if (adminNoticeItem.read_count < 1) throw new Error('Expected read_count >= 1 for notice read by Resident 1');
  console.log('✓ Admin view correctly computes read_count');

  // 6b. Admin updates notice and verifies socket event
  let r1UpdateReceived = null;
  r1Socket.on('notice:updated', (notice) => { r1UpdateReceived = notice; });

  const updateRes = await fetch(`${BASE_URL}/api/admin/notices/${testNoticeId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      title: 'Water Supply Disruption Alert [UPDATED]',
      body: 'Maintenance work extended until 6 PM.',
      category: 'emergency',
      is_pinned: false,
      expires_at: futureExpiry,
    }),
  });
  const updateData = await updateRes.json();
  if (updateRes.status !== 200 || updateData.notice.title !== 'Water Supply Disruption Alert [UPDATED]') {
    throw new Error(`Notice update failed: ${JSON.stringify(updateData)}`);
  }
  console.log('✓ Admin successfully updated notice details');

  await new Promise((r) => setTimeout(r, 600));
  if (!r1UpdateReceived || r1UpdateReceived.id !== testNoticeId) {
    throw new Error('Resident socket did not receive notice:updated event');
  }
  console.log('✓ Socket event "notice:updated" successfully delivered to clients');

  // 7. Expired Notice Filtering Test
  console.log('\n--- 7. Expired Notice Filtering Test ---');

  // Insert an expired notice directly into DB
  const pastDate = new Date(Date.now() - 3600 * 1000).toISOString();
  const expiredInsert = await query(
    `INSERT INTO notices (title, body, category, is_pinned, expires_at, created_by)
     VALUES ($1, $2, $3, $4, $5, (SELECT id FROM users WHERE role = 'admin' LIMIT 1))
     RETURNING id`,
    ['Old Expired Notice', 'This notice has expired.', 'general', false, pastDate]
  );
  const expiredId = expiredInsert.rows[0].id;
  createdNoticeIds.push(expiredId);
  console.log(`Inserted expired notice ID ${expiredId} (expires_at in past)`);

  // Admin should see expired notices
  const adminNoticesWithExpired = await (await fetch(`${BASE_URL}/api/admin/notices`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  })).json();
  const adminFoundExpired = adminNoticesWithExpired.notices.some((n) => n.id === expiredId);
  if (!adminFoundExpired) throw new Error('Admin should see expired notices');
  console.log('✓ Expired notice IS visible in Admin panel');

  // Resident / Guard should NOT see expired notices
  const residentNotices = await (await fetch(`${BASE_URL}/api/notices`, {
    headers: { Authorization: `Bearer ${resident1Token}` },
  })).json();
  const residentFoundExpired = residentNotices.items.some((n) => n.id === expiredId);
  if (residentFoundExpired) throw new Error('Expired notice must NOT be returned in GET /api/notices');
  console.log('✓ Expired notice is automatically HIDDEN from resident/guard feed');

  // 8. Plain text & XSS Safety Test
  console.log('\n--- 8. Plain-Text & Zero-XSS Injection Test ---');
  const xssPayload = '<script>alert("XSS")</script><img src="x" onerror="alert(1)">';
  const xssNoticeRes = await fetch(`${BASE_URL}/api/admin/notices`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      title: 'Safety Test: ' + xssPayload,
      body: 'Multi-line body\nwith html tags: ' + xssPayload,
      category: 'general',
      is_pinned: false,
    }),
  });
  const xssData = await xssNoticeRes.json();
  if (xssNoticeRes.status !== 201) throw new Error('XSS notice creation failed');
  const xssNoticeId = xssData.notice.id;
  createdNoticeIds.push(xssNoticeId);

  // Read back as resident
  const readXssNotice = await (await fetch(`${BASE_URL}/api/notices`, {
    headers: { Authorization: `Bearer ${resident1Token}` },
  })).json();
  const foundXssNotice = readXssNotice.items.find((n) => n.id === xssNoticeId);
  if (!foundXssNotice || !foundXssNotice.title.includes('<script>alert("XSS")</script>')) {
    throw new Error('Notice title altered or missing exact plain text');
  }
  console.log('✓ HTML/Script tags are stored and returned as safe literal plain text strings');

  // 9. Notice Deletion & Socket Event
  console.log('\n--- 9. Notice Deletion & Sockets ---');
  let r1DeleteReceived = null;
  r1Socket.on('notice:deleted', (data) => { r1DeleteReceived = data; });

  const deleteRes = await fetch(`${BASE_URL}/api/admin/notices/${testNoticeId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  if (deleteRes.status !== 200) throw new Error(`Delete notice failed: ${deleteRes.status}`);
  console.log(`✓ Admin successfully deleted notice ID ${testNoticeId}`);

  await new Promise((r) => setTimeout(r, 600));
  if (!r1DeleteReceived || r1DeleteReceived.id !== testNoticeId) {
    throw new Error('Resident socket did not receive notice:deleted event');
  }
  console.log('✓ Socket event "notice:deleted" successfully received by clients');

  // 10. Clean up test rows
  console.log('\n--- 10. Cleaning up created test rows ---');
  if (createdNoticeIds.length > 0) {
    const deleteResult = await query(
      `DELETE FROM notices WHERE id = ANY($1::int[])`,
      [createdNoticeIds]
    );
    console.log(`✓ Cleaned up ${deleteResult.rowCount} test notices (IDs: ${createdNoticeIds.join(', ')})`);
  }

  console.log('\n======================================================');
  console.log('ALL NOTICE BOARD AUTOMATED TESTS PASSED SUCCESSFULLY!');
  console.log('======================================================\n');
}

try {
  await runTests();
} catch (err) {
  console.error('\n❌ TEST RUN FAILED:', err);
} finally {
  // Always clean up any created test rows
  try {
    if (createdNoticeIds.length > 0) {
      await query(`DELETE FROM notices WHERE id = ANY($1::int[])`, [createdNoticeIds]);
      console.log(`[Cleanup] Deleted test notice IDs: ${createdNoticeIds.join(', ')}`);
    }
    // Also clean up any notice with title containing test prefixes
    await query(`DELETE FROM notices WHERE title LIKE 'Water Supply Disruption Alert%' OR title LIKE 'Safety Test:%' OR title = 'Old Expired Notice'`);
  } catch (cleanErr) {
    console.error('Error in test cleanup:', cleanErr.message);
  }

  // Disconnect sockets
  for (const s of openSockets) {
    try { s.disconnect(); } catch {}
  }
  // Stop sweeper & close server
  try { stopExpirySweeper(); } catch {}
  try {
    httpServer.close(() => {
      pool.end();
      process.exit(0);
    });
  } catch {
    process.exit(0);
  }
}
