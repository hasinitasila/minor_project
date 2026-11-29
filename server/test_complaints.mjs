import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { io as ClientIO } from 'socket.io-client';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

process.env.PORT = '5013';

const { default: app, httpServer, io: serverIO } = await import('./src/index.js');
const { pool, query } = await import('./src/db/index.js');
const { stopExpirySweeper } = await import('./src/services/expirySweeper.js');

const BASE_URL = 'http://127.0.0.1:5013';

const createdComplaintIds = [];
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
  console.log('=== Starting Step: Complaints Automated Tests ===\n');

  // Settle server
  await new Promise((r) => setTimeout(r, 600));

  let adminToken, resident1Token, resident2Token, guardToken;
  let res1Id, res2Id, flat1Id, flat2Id;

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
  res1Id = r1Data.user.id;
  flat1Id = r1Data.user.flat_id;

  const r2Data = await login('resident2@demo.com', 'demo1234');
  resident2Token = r2Data.token;
  res2Id = r2Data.user.id;
  flat2Id = r2Data.user.flat_id;

  const gData = await login('guard1@demo.com', 'demo1234');
  guardToken = gData.token;

  console.log(`✓ Logged in: Admin, Resident 1 (ID ${res1Id}, Flat ${flat1Id}), Resident 2 (ID ${res2Id}, Flat ${flat2Id}), Guard`);

  // Connect sockets
  const adminSocket = createClientSocket(adminToken);
  const r1Socket = createClientSocket(resident1Token);
  const r2Socket = createClientSocket(resident2Token);

  await Promise.all([
    new Promise((resolve) => adminSocket.on('connect', resolve)),
    new Promise((resolve) => r1Socket.on('connect', resolve)),
    new Promise((resolve) => r2Socket.on('connect', resolve)),
  ]);
  console.log('✓ Connected client sockets for Admin, Resident 1, and Resident 2');

  // 2. RBAC Tests: Guard gets 403 everywhere; Admin cannot create; Resident cannot call admin routes
  console.log('\n--- 2. RBAC & Role Permission Tests ---');

  // Guard calls resident route -> 403
  const guardResPost = await fetch(`${BASE_URL}/api/complaints`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
    body: JSON.stringify({ title: 'Guard Issue', description: 'Guard should not create', category: 'other', priority: 'low' }),
  });
  console.log(`Guard calling POST /api/complaints: HTTP ${guardResPost.status}`);
  if (guardResPost.status !== 403) throw new Error(`Expected 403 for guard, got ${guardResPost.status}`);

  const guardResGet = await fetch(`${BASE_URL}/api/complaints`, {
    headers: { Authorization: `Bearer ${guardToken}` },
  });
  console.log(`Guard calling GET /api/complaints: HTTP ${guardResGet.status}`);
  if (guardResGet.status !== 403) throw new Error(`Expected 403 for guard, got ${guardResGet.status}`);

  // Guard calls admin route -> 403
  const guardAdminGet = await fetch(`${BASE_URL}/api/admin/complaints`, {
    headers: { Authorization: `Bearer ${guardToken}` },
  });
  console.log(`Guard calling GET /api/admin/complaints: HTTP ${guardAdminGet.status}`);
  if (guardAdminGet.status !== 403) throw new Error(`Expected 403 for guard, got ${guardAdminGet.status}`);
  console.log('✓ Guard gets 403 on all complaint routes');

  // Admin cannot create complaint on resident route -> 403
  const adminPost = await fetch(`${BASE_URL}/api/complaints`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ title: 'Admin Issue', description: 'Admin cannot create resident complaint', category: 'other', priority: 'low' }),
  });
  console.log(`Admin calling POST /api/complaints: HTTP ${adminPost.status}`);
  if (adminPost.status !== 403) throw new Error(`Expected 403 for admin creating complaint, got ${adminPost.status}`);
  console.log('✓ Admin blocked from resident complaint creation (403)');

  // Resident cannot call admin status change -> 403
  const residentPatchAdmin = await fetch(`${BASE_URL}/api/admin/complaints/1/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${resident1Token}` },
    body: JSON.stringify({ status: 'resolved' }),
  });
  console.log(`Resident calling PATCH /api/admin/complaints/1/status: HTTP ${residentPatchAdmin.status}`);
  if (residentPatchAdmin.status !== 403) throw new Error(`Expected 403 for resident calling admin patch, got ${residentPatchAdmin.status}`);
  console.log('✓ Resident blocked from admin status route (403)');

  // 3. Validation Tests on Resident Complaint Creation (400 Bad Request)
  console.log('\n--- 3. Input Validation Tests on POST /api/complaints ---');

  const testValidation = async (payload, testName) => {
    const res = await fetch(`${BASE_URL}/api/complaints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${resident1Token}` },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.status !== 400) {
      throw new Error(`Validation failed to reject ${testName}: expected 400, got ${res.status}`);
    }
    console.log(`✓ Rejected invalid ${testName} with 400: "${data.message}"`);
  };

  await testValidation({ title: 'No', description: 'Valid description text here', category: 'plumbing', priority: 'low' }, 'title too short (< 3 chars)');
  await testValidation({ title: 'A'.repeat(125), description: 'Valid description text here', category: 'plumbing', priority: 'low' }, 'title too long (> 120 chars)');
  await testValidation({ title: 'Valid Title', description: 'Short', category: 'plumbing', priority: 'low' }, 'description too short (< 10 chars)');
  await testValidation({ title: 'Valid Title', description: 'A'.repeat(2005), category: 'plumbing', priority: 'low' }, 'description too long (> 2000 chars)');
  await testValidation({ title: 'Valid Title', description: 'Valid description text here', category: 'invalid_cat', priority: 'low' }, 'invalid category');
  await testValidation({ title: 'Valid Title', description: 'Valid description text here', category: 'plumbing', priority: 'urgent' }, 'invalid priority');

  // 4. Creation, Body Spoofing, and Socket Delivery to Admins Only
  console.log('\n--- 4. Complaint Creation & Socket Delivery ---');

  let adminNewReceived = null;
  let r1NewReceived = null;
  let r2NewReceived = null;

  adminSocket.on('complaint:new', (d) => { adminNewReceived = d; });
  r1Socket.on('complaint:new', (d) => { r1NewReceived = d; });
  r2Socket.on('complaint:new', (d) => { r2NewReceived = d; });

  // Resident 1 creates complaint, intentionally sending spoofed flat_id and raised_by in request body
  const createRes = await fetch(`${BASE_URL}/api/complaints`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${resident1Token}` },
    body: JSON.stringify({
      title: 'Water filter leaking under kitchen sink',
      description: 'The RO purifier pipe has a loose valve and water is pooling on the counter.',
      category: 'plumbing',
      priority: 'high',
      flat_id: 99999, // Should be completely IGNORED
      raised_by: 99999, // Should be completely IGNORED
    }),
  });

  const createData = await createRes.json();
  if (createRes.status !== 201 || !createData.complaint?.id) {
    throw new Error(`Failed to create complaint: ${JSON.stringify(createData)}`);
  }

  const testComplaint1 = createData.complaint;
  createdComplaintIds.push(testComplaint1.id);
  console.log(`✓ Resident 1 created complaint ID ${testComplaint1.id}`);

  // Verify flat_id and raised_by came strictly from session
  if (testComplaint1.flat_id !== flat1Id || testComplaint1.raised_by !== res1Id) {
    throw new Error(`Body spoofing succeeded! Expected flat ${flat1Id} and user ${res1Id}, got flat ${testComplaint1.flat_id} and user ${testComplaint1.raised_by}`);
  }
  console.log('✓ flat_id and raised_by in request body were strictly IGNORED and loaded from JWT session');

  // Verify Socket Delivery: complaint:new arrives on adminSocket, NOT on r1Socket or r2Socket
  await new Promise((r) => setTimeout(r, 600));

  if (!adminNewReceived || adminNewReceived.id !== testComplaint1.id) {
    throw new Error('Admin socket did not receive complaint:new event');
  }
  console.log('✓ Admin socket received "complaint:new" event in real-time');

  if (r1NewReceived || r2NewReceived) {
    throw new Error('complaint:new event leaked to resident sockets!');
  }
  console.log('✓ "complaint:new" reached the admin socket only (residents received nothing)');

  // 5. Resident Isolation: Resident 2 cannot read, comment, or reopen Resident 1's complaint (404)
  console.log('\n--- 5. Resident Cross-Access Isolation (404) ---');

  const r2GetRes = await fetch(`${BASE_URL}/api/complaints/${testComplaint1.id}`, {
    headers: { Authorization: `Bearer ${resident2Token}` },
  });
  console.log(`Resident 2 calling GET /api/complaints/${testComplaint1.id}: HTTP ${r2GetRes.status}`);
  if (r2GetRes.status !== 404) throw new Error(`Expected 404 for Resident 2 reading Resident 1's complaint, got ${r2GetRes.status}`);

  const r2CommentRes = await fetch(`${BASE_URL}/api/complaints/${testComplaint1.id}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${resident2Token}` },
    body: JSON.stringify({ message: 'Resident 2 commenting illegally' }),
  });
  console.log(`Resident 2 calling POST /api/complaints/${testComplaint1.id}/comments: HTTP ${r2CommentRes.status}`);
  if (r2CommentRes.status !== 404) throw new Error(`Expected 404 for Resident 2 commenting, got ${r2CommentRes.status}`);

  const r2ReopenRes = await fetch(`${BASE_URL}/api/complaints/${testComplaint1.id}/reopen`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${resident2Token}` },
    body: JSON.stringify({ message: 'Resident 2 reopening illegally' }),
  });
  console.log(`Resident 2 calling POST /api/complaints/${testComplaint1.id}/reopen: HTTP ${r2ReopenRes.status}`);
  if (r2ReopenRes.status !== 404) throw new Error(`Expected 404 for Resident 2 reopening, got ${r2ReopenRes.status}`);
  console.log('✓ Complete resident isolation verified: Resident 2 gets 404 on all actions');

  // 6. Resident Lists & Views Own Complaint
  console.log('\n--- 6. Resident List and Detail View ---');

  const r1ListRes = await (await fetch(`${BASE_URL}/api/complaints`, {
    headers: { Authorization: `Bearer ${resident1Token}` },
  })).json();
  const foundInList = r1ListRes.items?.some((c) => c.id === testComplaint1.id);
  if (!foundInList) throw new Error('Resident 1 could not find own complaint in GET /api/complaints');
  console.log(`✓ Resident 1 lists own complaints (total: ${r1ListRes.total}, open count: ${r1ListRes.counts?.open})`);

  const r1DetailRes = await (await fetch(`${BASE_URL}/api/complaints/${testComplaint1.id}`, {
    headers: { Authorization: `Bearer ${resident1Token}` },
  })).json();
  if (r1DetailRes.complaint?.id !== testComplaint1.id) throw new Error('Resident 1 detail view failed');
  console.log('✓ Resident 1 views full complaint detail and timeline');

  // 7. Status Transitions & Timeline Tracking
  console.log('\n--- 7. Status Transition Rules & Validation ---');

  let r1UpdateReceived = null;
  let r2UpdateReceived = null;
  r1Socket.on('complaint:updated', (d) => { r1UpdateReceived = d; });
  r2Socket.on('complaint:updated', (d) => { r2UpdateReceived = d; });

  const patchStatus = async (complaintId, nextStatus, message, expectedStatus = 200) => {
    const res = await fetch(`${BASE_URL}/api/admin/complaints/${complaintId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: nextStatus, message }),
    });
    const data = await res.json();
    if (res.status !== expectedStatus) {
      throw new Error(`Expected HTTP ${expectedStatus} transitioning to ${nextStatus}, got ${res.status}: ${data.message}`);
    }
    return data;
  };

  // 7a. Allowed: open -> in_progress
  r1UpdateReceived = null;
  await patchStatus(testComplaint1.id, 'in_progress', 'Plumber assigned for inspection');
  console.log('✓ Transition open -> in_progress succeeded');

  await new Promise((r) => setTimeout(r, 600));
  if (!r1UpdateReceived || r1UpdateReceived.new_status !== 'in_progress') {
    throw new Error('Resident 1 did not receive socket complaint:updated for in_progress');
  }
  if (r2UpdateReceived) {
    throw new Error('complaint:updated leaked to Resident 2!');
  }
  console.log('✓ Socket "complaint:updated" delivered strictly to Resident 1 (Resident 2 received nothing)');

  // 7b. Allowed: in_progress -> open
  await patchStatus(testComplaint1.id, 'open', 'Reverted back to open');
  console.log('✓ Transition in_progress -> open succeeded');

  // 7c. Allowed: open -> resolved
  await patchStatus(testComplaint1.id, 'resolved', 'Directly resolved by technician');
  console.log('✓ Transition open -> resolved succeeded');

  // 7d. Allowed: resolved -> closed
  await patchStatus(testComplaint1.id, 'closed', 'Final sign-off by facility manager');
  console.log('✓ Transition resolved -> closed succeeded');

  // 7e. Disallowed: closed -> open (Rejected with 400)
  const invalidTransition = await patchStatus(testComplaint1.id, 'open', 'Attempting illegal transition from closed to open', 400);
  console.log(`✓ Rejected invalid transition closed -> open with 400: "${invalidTransition.message}"`);

  // 7f. Disallowed: closed -> in_progress (Rejected with 400)
  await patchStatus(testComplaint1.id, 'in_progress', 'Illegal transition', 400);
  console.log('✓ Rejected invalid transition closed -> in_progress with 400');

  // 8. Commenting on Closed Complaint is Rejected (Resident & Admin)
  console.log('\n--- 8. Reject Comments on Closed Complaints ---');

  const resClosedComment = await fetch(`${BASE_URL}/api/complaints/${testComplaint1.id}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${resident1Token}` },
    body: JSON.stringify({ message: 'Resident comment on closed complaint' }),
  });
  const resClosedCommentData = await resClosedComment.json();
  if (resClosedComment.status !== 400) throw new Error(`Expected 400 for resident comment on closed complaint, got ${resClosedComment.status}`);
  console.log(`✓ Resident comment on closed complaint rejected with 400: "${resClosedCommentData.message}"`);

  const adminClosedComment = await fetch(`${BASE_URL}/api/admin/complaints/${testComplaint1.id}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ message: 'Admin comment on closed complaint' }),
  });
  const adminClosedCommentData = await adminClosedComment.json();
  if (adminClosedComment.status !== 400) throw new Error(`Expected 400 for admin comment on closed complaint, got ${adminClosedComment.status}`);
  console.log(`✓ Admin comment on closed complaint rejected with 400: "${adminClosedCommentData.message}"`);

  // 9. Reopening a Resolved Complaint
  console.log('\n--- 9. Resident Reopen Workflow ---');

  // Create complaint 2 for reopen test
  const c2Res = await fetch(`${BASE_URL}/api/complaints`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${resident1Token}` },
    body: JSON.stringify({
      title: 'Corridor bulb flickering near door',
      description: 'The light fixture buzzes and flickers constantly outside flat entrance.',
      category: 'electrical',
      priority: 'low',
    }),
  });
  const c2Data = await c2Res.json();
  const testComplaint2 = c2Data.complaint;
  createdComplaintIds.push(testComplaint2.id);

  // Resident cannot reopen an 'open' complaint
  const badReopen = await fetch(`${BASE_URL}/api/complaints/${testComplaint2.id}/reopen`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${resident1Token}` },
  });
  if (badReopen.status !== 400) throw new Error('Expected 400 when reopening non-resolved complaint');
  console.log('✓ Resident cannot reopen complaint that is currently "open" (400)');

  // Move complaint 2 to resolved
  await patchStatus(testComplaint2.id, 'in_progress', 'Technician fixing bulb');
  await patchStatus(testComplaint2.id, 'resolved', 'Bulb replaced');

  // Resident reopens resolved complaint
  let adminReopenReceived = null;
  adminSocket.on('complaint:updated', (d) => { adminReopenReceived = d; });

  const reopenRes = await fetch(`${BASE_URL}/api/complaints/${testComplaint2.id}/reopen`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${resident1Token}` },
    body: JSON.stringify({ message: 'The new bulb flickers again when door closes.' }),
  });
  const reopenData = await reopenRes.json();
  if (reopenRes.status !== 200 || reopenData.complaint.status !== 'open') {
    throw new Error(`Reopen failed: ${JSON.stringify(reopenData)}`);
  }
  console.log('✓ Resident successfully reopened resolved complaint back to "open"');

  await new Promise((r) => setTimeout(r, 600));
  if (!adminReopenReceived || adminReopenReceived.id !== testComplaint2.id || adminReopenReceived.new_status !== 'open') {
    throw new Error('Admin socket did not receive complaint:updated when resident reopened');
  }
  console.log('✓ Admin socket received "complaint:updated" for resident reopen in real-time');

  // 10. Plain-Text & Zero-XSS Injection Test
  console.log('\n--- 10. Plain-Text & Zero-XSS Injection Test ---');

  const xssPayload = '<script>alert("XSS")</script><img src=x onerror=alert(1)>';
  const xssRes = await fetch(`${BASE_URL}/api/complaints`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${resident1Token}` },
    body: JSON.stringify({
      title: 'XSS Test: ' + xssPayload,
      description: 'Multi-line description with tags: ' + xssPayload,
      category: 'other',
      priority: 'low',
    }),
  });
  const xssData = await xssRes.json();
  if (xssRes.status !== 201) throw new Error('XSS complaint creation failed');
  const xssComplaintId = xssData.complaint.id;
  createdComplaintIds.push(xssComplaintId);

  const fetchXss = await (await fetch(`${BASE_URL}/api/complaints/${xssComplaintId}`, {
    headers: { Authorization: `Bearer ${resident1Token}` },
  })).json();
  if (!fetchXss.complaint.title.includes('<script>alert("XSS")</script>')) {
    throw new Error('Title altered or not stored as plain text');
  }
  console.log('✓ Script tags stored and returned as safe literal plain-text strings');

  // 11. Rate Limiting Test (10 per hour per user)
  console.log('\n--- 11. Rate Limiting Test (10 requests/hour limit) ---');

  // We already created 3 complaints with resident 1. Let's make 8 more to exceed the 10 limit.
  let rateLimitHit = false;
  for (let i = 0; i < 9; i++) {
    const res = await fetch(`${BASE_URL}/api/complaints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${resident1Token}` },
      body: JSON.stringify({
        title: `Rate limit test complaint ${i + 1}`,
        description: `Description for rate limit test complaint ${i + 1}`,
        category: 'cleaning',
        priority: 'low',
      }),
    });
    if (res.status === 201) {
      const data = await res.json();
      createdComplaintIds.push(data.complaint.id);
    } else if (res.status === 429) {
      rateLimitHit = true;
      const data = await res.json();
      console.log(`✓ Rate limit triggered on request #${i + 4} with HTTP 429: "${data.message}"`);
      break;
    }
  }

  if (!rateLimitHit) {
    throw new Error('Expected rate limiter to trigger HTTP 429 after 10 requests');
  }

  console.log('\n======================================================');
  console.log('ALL COMPLAINTS AUTOMATED TESTS PASSED SUCCESSFULLY!');
  console.log('======================================================\n');
}

try {
  await runTests();
} catch (err) {
  console.error('\n❌ TEST RUN FAILED:', err);
} finally {
  // Always clean up created test rows
  try {
    if (createdComplaintIds.length > 0) {
      const deleteResult = await query(
        `DELETE FROM complaints WHERE id = ANY($1::int[])`,
        [createdComplaintIds]
      );
      console.log(`[Cleanup] Deleted ${deleteResult.rowCount} test complaints (IDs: ${createdComplaintIds.join(', ')})`);
    }
  } catch (cleanErr) {
    console.error('Error during cleanup:', cleanErr.message);
  }

  for (const s of openSockets) {
    try { s.disconnect(); } catch {}
  }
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
