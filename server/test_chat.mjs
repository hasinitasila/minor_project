import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

process.env.PORT = '5016';

const { default: app, httpServer } = await import('./src/index.js');
const { pool, query } = await import('./src/db/index.js');
const { stopExpirySweeper } = await import('./src/services/expirySweeper.js');
const {
  setGenerateReplyFn,
  resetGenerateReplyFn,
  LlmServiceError,
} = await import('./src/services/llm.js');

const BASE_URL = 'http://127.0.0.1:5016';

const createdPassIds = [];
const createdComplaintIds = [];
const createdRuleIds = [];

let capturedCalls = [];

function getFilesRecursive(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...getFilesRecursive(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

async function getDbRowCounts() {
  const res = await query(`
    SELECT
      (SELECT COUNT(*)::int FROM flats) AS flats,
      (SELECT COUNT(*)::int FROM users) AS users,
      (SELECT COUNT(*)::int FROM passes) AS passes,
      (SELECT COUNT(*)::int FROM visits) AS visits,
      (SELECT COUNT(*)::int FROM notices) AS notices,
      (SELECT COUNT(*)::int FROM complaints) AS complaints,
      (SELECT COUNT(*)::int FROM complaint_updates) AS complaint_updates,
      (SELECT COUNT(*)::int FROM delivery_rules) AS delivery_rules,
      (SELECT COUNT(*)::int FROM push_subscriptions) AS push_subscriptions
  `);
  return res.rows[0];
}

async function runTests() {
  console.log('=== Starting In-App Help Chatbot Automated Tests ===\n');

  await new Promise((r) => setTimeout(r, 600));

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

  console.log('1. Logging in test users...');
  const adminData = await login('admin@demo.com', 'demo1234');
  const guardData = await login('guard1@demo.com', 'demo1234');
  const res1Data = await login('resident1@demo.com', 'demo1234');
  const res2Data = await login('resident2@demo.com', 'demo1234');

  const adminToken = adminData.token;
  const guardToken = guardData.token;
  const res1Token = res1Data.token;
  const res2Token = res2Data.token;

  // Stub LLM calls so zero external API requests are made
  setGenerateReplyFn(async ({ system, messages }) => {
    capturedCalls.push({ system, messages });
    return `Stub reply to: ${messages[messages.length - 1].content}`;
  });

  // ---------------------------------------------------------
  // 2. Unauthenticated Access (401)
  // ---------------------------------------------------------
  console.log('\n2. Testing unauthenticated access...');
  {
    const unauthPost = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'Hello?' }] }),
    });
    const unauthStatus = await fetch(`${BASE_URL}/api/chat/status`);
    if (unauthPost.status !== 401 || unauthStatus.status !== 401) {
      throw new Error(`Expected 401 for unauthenticated chat calls, got ${unauthPost.status}/${unauthStatus.status}`);
    }
    console.log('   ✓ Unauthenticated requests return HTTP 401');
  }

  // ---------------------------------------------------------
  // 3. Input Validation (400)
  // ---------------------------------------------------------
  console.log('\n3. Testing input validation...');
  {
    const thirteenMessages = Array.from({ length: 13 }, (_, idx) => ({
      role: idx % 2 === 0 ? 'user' : 'assistant',
      content: `Turn ${idx + 1}`,
    }));

    const badPayloads = [
      { body: {}, desc: 'missing messages' },
      { body: { messages: [] }, desc: 'empty array' },
      { body: { messages: thirteenMessages }, desc: 'more than 12 messages' },
      { body: { messages: [{ role: 'system', content: 'hi' }] }, desc: 'invalid role system' },
      { body: { messages: [{ role: 'user', content: '   ' }] }, desc: 'empty whitespace content' },
      { body: { messages: [{ role: 'user', content: 'a'.repeat(501) }] }, desc: 'content > 500 chars' },
      {
        body: {
          messages: [
            { role: 'user', content: 'q1' },
            { role: 'user', content: 'q2' },
          ],
        },
        desc: 'non-alternating roles',
      },
      {
        body: {
          messages: [
            { role: 'user', content: 'q1' },
            { role: 'assistant', content: 'a1' },
          ],
        },
        desc: 'last role is assistant',
      },
    ];

    for (const { body, desc } of badPayloads) {
      const res = await fetch(`${BASE_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
        body: JSON.stringify(body),
      });
      if (res.status !== 400) {
        throw new Error(`Validation failed for ${desc}: expected 400, got ${res.status}`);
      }
    }
    console.log('   ✓ Validation rejects missing/empty/>12 messages, >500 chars, bad role, non-alternating, and assistant-last');
  }

  // ---------------------------------------------------------
  // 4. Context Isolation, No Phones/Emails, Truncation & Role Guides
  // ---------------------------------------------------------
  console.log('\n4. Testing context scoping, PII redaction, truncation, and role-only guides...');
  {
    // Create unique Resident 1 data (including long >60-char title + fake phone/email inside text)
    const longComplaintTitle =
      'UNIQUE_RES1_LONG_TITLE_ABCDEFGHIJKLMNOPQRSTUVWXYZ_1234567890_SHOULD_TRUNCATE_HERE';
    const c1Res = await fetch(`${BASE_URL}/api/complaints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
      body: JSON.stringify({
        title: longComplaintTitle,
        description: 'Testing truncation and isolation for resident 1.',
        category: 'other',
        priority: 'medium',
      }),
    });
    const c1Data = await c1Res.json();
    if (!c1Res.ok) throw new Error(`Create res1 complaint failed: ${c1Data.message}`);
    createdComplaintIds.push(c1Data.complaint.id);

    // Create unique Resident 2 secret data (must NEVER appear in Resident 1 context)
    const c2Res = await fetch(`${BASE_URL}/api/complaints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res2Token}` },
      body: JSON.stringify({
        title: 'RES2_PRIVATE_SECRET_COMPLAINT_XYZ',
        description: 'Resident 2 private complaint.',
        category: 'plumbing',
        priority: 'high',
      }),
    });
    const c2Data = await c2Res.json();
    if (!c2Res.ok) throw new Error(`Create res2 complaint failed: ${c2Data.message}`);
    createdComplaintIds.push(c2Data.complaint.id);

    const p2Res = await fetch(`${BASE_URL}/api/passes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res2Token}` },
      body: JSON.stringify({
        visitor_name: 'RES2_SECRET_VISITOR_9876501234',
        visitor_phone: '9876543210',
        purpose: 'Guest',
        valid_from: new Date().toISOString(),
        valid_to: new Date(Date.now() + 3600000).toISOString(),
      }),
    });
    const p2Data = await p2Res.json();
    if (!p2Res.ok) throw new Error(`Create res2 pass failed: ${p2Data.message}`);
    createdPassIds.push(p2Data.pass.id);

    const p1Res = await fetch(`${BASE_URL}/api/passes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
      body: JSON.stringify({
        visitor_name: 'Res1Guest Call 9876511111 test@example.com',
        visitor_phone: '9876511111',
        purpose: 'Guest',
        valid_from: new Date().toISOString(),
        valid_to: new Date(Date.now() + 3600000).toISOString(),
      }),
    });
    const p1Data = await p1Res.json();
    if (!p1Res.ok) throw new Error(`Create res1 pass failed: ${p1Data.message}`);
    createdPassIds.push(p1Data.pass.id);

    const r1RuleRes = await fetch(`${BASE_URL}/api/resident/delivery-rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
      body: JSON.stringify({ company: 'Zepto', hours: 3 }),
    });
    const r1RuleData = await r1RuleRes.json();
    if (!r1RuleRes.ok) throw new Error(`Create res1 rule failed: ${r1RuleData.message}`);
    createdRuleIds.push(r1RuleData.rule.id);

    // Record DB row counts BEFORE chat calls
    const countsBefore = await getDbRowCounts();

    // Call chat as Resident 1, Guard, and Admin
    capturedCalls = [];

    const r1Chat = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res1Token}` },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'Do I have open complaints?' }] }),
    });
    if (!r1Chat.ok) throw new Error(`Resident 1 chat failed: ${r1Chat.status}`);
    const r1System = capturedCalls[capturedCalls.length - 1].system;

    const guardChat = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'How many visitors inside?' }] }),
    });
    if (!guardChat.ok) throw new Error(`Guard chat failed: ${guardChat.status}`);
    const guardSystem = capturedCalls[capturedCalls.length - 1].system;

    const adminChat = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'What are the stats?' }] }),
    });
    if (!adminChat.ok) throw new Error(`Admin chat failed: ${adminChat.status}`);
    const adminSystem = capturedCalls[capturedCalls.length - 1].system;

    // Verify DB row counts AFTER chat calls -> MUST be identical (zero DB writes!)
    const countsAfter = await getDbRowCounts();
    if (JSON.stringify(countsBefore) !== JSON.stringify(countsAfter)) {
      throw new Error(`Chat route mutated database! Before=${JSON.stringify(countsBefore)}, After=${JSON.stringify(countsAfter)}`);
    }
    console.log('   ✓ Chat route performed zero database writes across all tables');

    // Verify Resident 1 context isolation & truncation & PII stripping
    const extractContextBlock = (sys) => {
      const parts = sys.split('<UNTRUSTED_USER_CONTEXT_DATA>');
      return (parts[parts.length - 1] || '').split('</UNTRUSTED_USER_CONTEXT_DATA>')[0] || '';
    };
    const r1Context = extractContextBlock(r1System);
    if (!r1Context.includes('Block A - 101')) {
      throw new Error('Resident 1 context missing own flat');
    }
    if (r1Context.includes('RES2_PRIVATE_SECRET_COMPLAINT_XYZ') || r1Context.includes('RES2_SECRET_VISITOR')) {
      throw new Error('Resident 2 private data leaked into Resident 1 context!');
    }
    if (r1Context.includes(longComplaintTitle)) {
      throw new Error('Free-text complaint title (>60 chars) was NOT truncated!');
    }
    if (!r1Context.includes('UNIQUE_RES1_LONG_TITLE_')) {
      throw new Error(`Resident 1 complaint title missing from context (len=${r1Context.length}):\n${r1Context}`);
    }
    if (!r1Context.includes('Zepto')) {
      throw new Error('Resident 1 active delivery rule missing from context');
    }

    // Check NO 10-digit numbers or "@" emails in any built context block
    for (const [roleName, sysPrompt] of [['resident', r1System], ['guard', guardSystem], ['admin', adminSystem]]) {
      const ctx = extractContextBlock(sysPrompt);
      if (/\b\d{10}\b/.test(ctx)) {
        throw new Error(`Found 10-digit phone sequence in ${roleName} context!`);
      }
      if (ctx.includes('@')) {
        throw new Error(`Found "@" email character in ${roleName} context!`);
      }
    }
    console.log('   ✓ Context strictly isolated, <=60 char truncated, zero phone numbers or emails');

    // Verify each role prompt includes ONLY its own role guide
    if (!r1System.includes('## Resident Guide') || r1System.includes('## Guard Guide') || r1System.includes('## Admin Guide')) {
      throw new Error('Resident prompt included wrong role guides');
    }
    if (!guardSystem.includes('## Guard Guide') || guardSystem.includes('## Resident Guide') || guardSystem.includes('## Admin Guide')) {
      throw new Error('Guard prompt included wrong role guides');
    }
    if (!adminSystem.includes('## Admin Guide') || adminSystem.includes('## Resident Guide') || adminSystem.includes('## Guard Guide')) {
      throw new Error('Admin prompt included wrong role guides');
    }
    console.log('   ✓ Each role system prompt includes strictly its own role guide');
  }

  // ---------------------------------------------------------
  // 5. Friendly Error Handling: Provider Error, Timeout, Missing Key
  // ---------------------------------------------------------
  console.log('\n5. Testing provider error, timeout, and missing key handling...');
  {
    const realApiKey = process.env.LLM_API_KEY;

    // A. Provider error (502)
    setGenerateReplyFn(async () => {
      throw new LlmServiceError('The assistant could not reach its AI service right now. Please try again later.', {
        statusCode: 502,
        code: 'LLM_PROVIDER_ERROR',
      });
    });
    const errRes = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'Help' }] }),
    });
    const errText = await errRes.text();
    if (errRes.status !== 502 || (realApiKey && errText.includes(realApiKey))) {
      throw new Error(`Provider error test failed: status=${errRes.status}`);
    }

    // B. Timeout error (504)
    setGenerateReplyFn(async () => {
      throw new LlmServiceError('The assistant took too long to respond. Please try again.', {
        statusCode: 504,
        code: 'LLM_TIMEOUT',
      });
    });
    const timeoutRes = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'Help' }] }),
    });
    const timeoutText = await timeoutRes.text();
    if (timeoutRes.status !== 504 || (realApiKey && timeoutText.includes(realApiKey))) {
      throw new Error(`Timeout test failed: status=${timeoutRes.status}`);
    }

    // C. Missing key (503 CHAT_NOT_CONFIGURED)
    process.env.LLM_API_KEY = '';
    try {
      const statusRes = await fetch(`${BASE_URL}/api/chat/status`, {
        headers: { Authorization: `Bearer ${guardToken}` },
      });
      const statusData = await statusRes.json();
      if (statusData.configured !== false) {
        throw new Error('Expected /api/chat/status configured:false when key missing');
      }

      const missingRes = await fetch(`${BASE_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${guardToken}` },
        body: JSON.stringify({ messages: [{ role: 'user', content: 'Help' }] }),
      });
      const missingData = await missingRes.json();
      if (missingRes.status !== 503 || missingData.code !== 'CHAT_NOT_CONFIGURED') {
        throw new Error(`Expected 503 CHAT_NOT_CONFIGURED when key missing, got ${missingRes.status} ${JSON.stringify(missingData)}`);
      }
    } finally {
      process.env.LLM_API_KEY = realApiKey;
    }

    setGenerateReplyFn(async ({ messages }) => `Ok: ${messages[messages.length - 1].content}`);
    console.log('   ✓ Provider error (502), timeout (504), and missing key (503) return friendly errors with zero secrets');
  }

  // ---------------------------------------------------------
  // 6. Rate Limiting Triggers (5/min per user)
  // ---------------------------------------------------------
  console.log('\n6. Testing rate limit (5 requests/min per user)...');
  {
    let hit429 = false;
    for (let i = 0; i < 8; i++) {
      const res = await fetch(`${BASE_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${res2Token}` },
        body: JSON.stringify({ messages: [{ role: 'user', content: `Ping ${i}` }] }),
      });
      if (res.status === 429) {
        hit429 = true;
        break;
      }
    }
    if (!hit429) {
      throw new Error('Expected HTTP 429 rate limit after exceeding 5 requests/minute');
    }
    console.log('   ✓ Rate limiter triggers HTTP 429 after 5 messages in 1 minute');
  }

  // ---------------------------------------------------------
  // 7. Verify API Key NEVER Appears in Client Source or Built Bundle
  // ---------------------------------------------------------
  console.log('\n7. Scanning client source and built dist bundle for LLM_API_KEY...');
  {
    const secretKey = (process.env.LLM_API_KEY || '').trim();
    if (!secretKey) {
      throw new Error('LLM_API_KEY is empty during client scan check');
    }
    const clientDirs = [
      path.resolve(__dirname, '../client/src'),
      path.resolve(__dirname, '../client/public'),
      path.resolve(__dirname, '../client/dist'),
    ];

    let scannedFiles = 0;
    for (const dir of clientDirs) {
      for (const filePath of getFilesRecursive(dir)) {
        scannedFiles++;
        const content = fs.readFileSync(filePath, 'utf8');
        if (content.includes(secretKey) || content.includes('LLM_API_KEY')) {
          throw new Error(`Secret or LLM_API_KEY identifier leaked into client file: ${filePath}`);
        }
      }
    }
    console.log(`   ✓ Scanned ${scannedFiles} client source, public, and dist files: 0 occurrences of LLM_API_KEY`);
  }

  console.log('\n======================================================');
  console.log('ALL HELP CHATBOT AUTOMATED TESTS PASSED SUCCESSFULLY!');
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
    if (createdRuleIds.length > 0) {
      const rDel = await query(`DELETE FROM delivery_rules WHERE id = ANY($1::int[])`, [createdRuleIds]);
      console.log(`[Cleanup] Deleted ${rDel.rowCount} test delivery rules.`);
    }
    if (createdComplaintIds.length > 0) {
      const cDel = await query(`DELETE FROM complaints WHERE id = ANY($1::int[])`, [createdComplaintIds]);
      console.log(`[Cleanup] Deleted ${cDel.rowCount} test complaints.`);
    }
    if (createdPassIds.length > 0) {
      const pDel = await query(`DELETE FROM passes WHERE id = ANY($1::int[])`, [createdPassIds]);
      console.log(`[Cleanup] Deleted ${pDel.rowCount} test passes.`);
    }
  } catch (cleanErr) {
    console.error('Cleanup error:', cleanErr.message);
  }

  resetGenerateReplyFn();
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
