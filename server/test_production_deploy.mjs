import assert from 'node:assert/strict';
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import pg from 'pg';
import { io as createSocketClient } from 'socket.io-client';

dotenv.config({ path: path.resolve('server/.env') });

const TEST_PORT = 5099;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

const results = [];
const record = (name, passed, detail = '') => {
  results.push({ name, passed, detail });
  console.log(`${passed ? 'PASS' : 'FAIL'}: ${name}${detail ? ` — ${detail}` : ''}`);
};

const runCmdExpectFail = (envOverrides, expectedText) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, ['server/src/index.js'], {
      cwd: process.cwd(),
      env: { ...process.env, ...envOverrides },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', (d) => { output += d.toString(); });
    child.stderr.on('data', (d) => { output += d.toString(); });

    const timer = setTimeout(() => {
      child.kill();
      resolve({ ok: false, code: null, output: 'Timed out waiting for startup failure' });
    }, 5000);

    child.on('exit', (code) => {
      clearTimeout(timer);
      resolve({
        ok: code !== 0 && output.includes(expectedText),
        code,
        output: output.trim(),
      });
    });
  });

const waitForHealth = async (url, timeoutMs = 15000) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return await res.json();
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Server did not become healthy in time');
};

async function main() {
  const createdVisitIds = [];
  let serverProc = null;

  try {
    // 1. Fail-fast startup validation checks (NODE_ENV=production)
    const emptyEnvChecks = [
      {
        label: 'Missing DATABASE_URL fails fast in production',
        env: {
          NODE_ENV: 'production',
          PORT: '5098',
          DATABASE_URL: '',
          JWT_SECRET: 'a'.repeat(32),
          CLIENT_URL: 'https://example.onrender.com',
        },
        expectText: 'DATABASE_URL',
      },
      {
        label: 'Missing JWT_SECRET fails fast in production',
        env: {
          NODE_ENV: 'production',
          PORT: '5098',
          DATABASE_URL: process.env.DATABASE_URL,
          JWT_SECRET: '',
          CLIENT_URL: 'https://example.onrender.com',
        },
        expectText: 'JWT_SECRET',
      },
      {
        label: 'Short JWT_SECRET (<32 chars) fails fast in production',
        env: {
          NODE_ENV: 'production',
          PORT: '5098',
          DATABASE_URL: process.env.DATABASE_URL,
          JWT_SECRET: 'too_short_secret',
          CLIENT_URL: 'https://example.onrender.com',
        },
        expectText: '32 characters',
      },
      {
        label: 'Missing CLIENT_URL fails fast in production',
        env: {
          NODE_ENV: 'production',
          PORT: '5098',
          DATABASE_URL: process.env.DATABASE_URL,
          JWT_SECRET: 'a'.repeat(32),
          CLIENT_URL: '',
        },
        expectText: 'CLIENT_URL',
      },
    ];

    for (const check of emptyEnvChecks) {
      const r = await runCmdExpectFail(check.env, check.expectText);
      record(check.label, r.ok, `exit=${r.code}`);
      assert.ok(r.ok, `${check.label} failed: ${r.output}`);
    }

    // 2. Start server via `npm start` in NODE_ENV=production
    const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    serverProc = spawn(npmCmd, ['start'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: String(TEST_PORT),
        CLIENT_URL: BASE_URL,
      },
      shell: process.platform === 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let serverLogs = '';
    serverProc.stdout.on('data', (d) => { serverLogs += d.toString(); });
    serverProc.stderr.on('data', (d) => { serverLogs += d.toString(); });

    const health = await waitForHealth(BASE_URL);
    record(
      'GET /api/health in production mode',
      health.status === 'healthy' && health.environment === 'production' && health.database?.connected === true,
      `status=${health.status}, env=${health.environment}, latency=${health.database?.latencyMs}ms`
    );

    // 3. Static HTML at root & deep-link SPA fallback
    const rootRes = await fetch(`${BASE_URL}/`);
    const rootHtml = await rootRes.text();
    record(
      'GET / serves built client HTML',
      rootRes.status === 200 &&
        (rootRes.headers.get('content-type') || '').includes('text/html') &&
        rootHtml.includes('SocietyHub'),
      `status=${rootRes.status}`
    );

    const deepRes = await fetch(`${BASE_URL}/resident/passes`);
    const deepHtml = await deepRes.text();
    record(
      'GET /resident/passes (deep link) falls back to index.html',
      deepRes.status === 200 &&
        (deepRes.headers.get('content-type') || '').includes('text/html') &&
        deepHtml.includes('SocietyHub'),
      `status=${deepRes.status}`
    );

    // 4. Unknown /api routes return JSON 404, never HTML
    const api404Res = await fetch(`${BASE_URL}/api/does-not-exist`);
    const api404Body = await api404Res.json();
    const apiRoot404Res = await fetch(`${BASE_URL}/api`);
    const apiRoot404Body = await apiRoot404Res.json();
    record(
      'Unknown /api routes return JSON 404 (not HTML)',
      api404Res.status === 404 &&
        (api404Res.headers.get('content-type') || '').includes('application/json') &&
        api404Body.message === 'API endpoint not found' &&
        apiRoot404Res.status === 404 &&
        (apiRoot404Res.headers.get('content-type') || '').includes('application/json'),
      `statuses=${api404Res.status}/${apiRoot404Res.status}`
    );

    // 5. Root PWA files & cache headers
    const swRes = await fetch(`${BASE_URL}/sw.js`);
    record(
      'GET /sw.js serves JS with Cache-Control: no-cache',
      swRes.status === 200 &&
        (swRes.headers.get('content-type') || '').includes('javascript') &&
        (swRes.headers.get('cache-control') || '').includes('no-cache'),
      `ct=${swRes.headers.get('content-type')}, cc=${swRes.headers.get('cache-control')}`
    );

    const manifestRes = await fetch(`${BASE_URL}/manifest.json`);
    const manifestJson = await manifestRes.json();
    record(
      'GET /manifest.json serves manifest with correct content type',
      manifestRes.status === 200 &&
        (manifestRes.headers.get('content-type') || '').includes('manifest+json') &&
        manifestJson.short_name === 'SocietyHub',
      `ct=${manifestRes.headers.get('content-type')}`
    );

    const iconRes = await fetch(`${BASE_URL}/icon-192.png`);
    record(
      'GET /icon-192.png serves PNG from root',
      iconRes.status === 200 && (iconRes.headers.get('content-type') || '').includes('image/png'),
      `ct=${iconRes.headers.get('content-type')}`
    );

    // 6. Hashed /assets caching & Demo buttons hidden by default
    const assetsDir = path.resolve('client/dist/assets');
    const jsAsset = fs.readdirSync(assetsDir).find((f) => f.endsWith('.js'));
    assert.ok(jsAsset, 'Expected compiled JS asset in client/dist/assets');
    const assetRes = await fetch(`${BASE_URL}/assets/${jsAsset}`);
    const assetText = await assetRes.text();
    const assetCc = assetRes.headers.get('cache-control') || '';
    record(
      'Hashed /assets/* served with long-term immutable Cache-Control',
      assetRes.status === 200 && assetCc.includes('max-age=31536000') && assetCc.includes('immutable'),
      `cc=${assetCc}`
    );
    record(
      'Demo accounts UI is hidden when VITE_SHOW_DEMO_LOGINS is unset',
      !assetText.includes('Demo Accounts (Click to Autofill)'),
      `checked ${jsAsset}`
    );

    // 7. Login & REST
    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.10' },
      body: JSON.stringify({ email: 'resident1@demo.com', password: process.env.SEED_PASSWORD || 'demo1234' }),
    });
    const loginData = await loginRes.json();
    assert.equal(loginRes.status, 200, `Resident login failed: ${JSON.stringify(loginData)}`);

    const guardLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.11' },
      body: JSON.stringify({ email: 'guard1@demo.com', password: process.env.SEED_PASSWORD || 'demo1234' }),
    });
    const guardLoginData = await guardLoginRes.json();
    assert.equal(guardLoginRes.status, 200, `Guard login failed: ${JSON.stringify(guardLoginData)}`);

    const passesRes = await fetch(`${BASE_URL}/api/passes`, {
      headers: { Authorization: `Bearer ${loginData.token}` },
    });
    assert.equal(passesRes.status, 200);
    record('Login + REST API (/api/passes) work in production mode', true);

    // 8. Socket.IO (websocket & polling fallback) + walk-in popup end-to-end
    const resSocket = createSocketClient(BASE_URL, {
      auth: { token: loginData.token },
      transports: ['websocket', 'polling'],
    });
    const guardSocket = createSocketClient(BASE_URL, {
      auth: { token: guardLoginData.token },
      transports: ['polling'], // explicitly verify polling fallback behind proxy setup
    });

    await Promise.all([
      new Promise((resolve, reject) => {
        resSocket.on('connect', resolve);
        resSocket.on('connect_error', reject);
      }),
      new Promise((resolve, reject) => {
        guardSocket.on('connect', resolve);
        guardSocket.on('connect_error', reject);
      }),
    ]);

    const walkinReqPromise = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Timed out waiting for walkin:request')), 5000);
      resSocket.once('walkin:request', (payload) => {
        clearTimeout(t);
        resolve(payload);
      });
    });

    const walkinDecidedPromise = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Timed out waiting for walkin:decided')), 5000);
      guardSocket.once('walkin:decided', (payload) => {
        clearTimeout(t);
        resolve(payload);
      });
    });

    const walkinCreateRes = await fetch(`${BASE_URL}/api/gate/walkin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${guardLoginData.token}`,
      },
      body: JSON.stringify({
        visitor_name: 'Deploy Check Visitor',
        purpose: 'Guest',
        flat_id: loginData.user.flat_id,
      }),
    });
    const walkinCreated = await walkinCreateRes.json();
    assert.equal(walkinCreateRes.status, 201);
    createdVisitIds.push(walkinCreated.visit.id);

    const receivedReq = await walkinReqPromise;
    assert.equal(receivedReq.id, walkinCreated.visit.id);

    const decideRes = await fetch(`${BASE_URL}/api/resident/walkins/${walkinCreated.visit.id}/decision`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginData.token}`,
      },
      body: JSON.stringify({ decision: 'approved' }),
    });
    assert.equal(decideRes.status, 200);
    const receivedDecided = await walkinDecidedPromise;
    assert.equal(receivedDecided.status, 'approved');

    resSocket.disconnect();
    guardSocket.disconnect();
    record(
      'Socket.IO same-origin (websocket + polling fallback) walk-in flow works',
      true,
      `visitId=${walkinCreated.visit.id}`
    );

    // 9. Trust proxy rate limiter check (X-Forwarded-For isolation)
    let hit429 = false;
    for (let i = 0; i < 11; i++) {
      const r = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '203.0.113.50',
        },
        body: JSON.stringify({ email: 'nobody@example.com', password: 'wrongpassword' }),
      });
      if (r.status === 429) {
        hit429 = true;
        break;
      }
    }
    const otherIpRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '203.0.113.51',
      },
      body: JSON.stringify({ email: 'nobody@example.com', password: 'wrongpassword' }),
    });
    record(
      'Rate limiter respects trust proxy X-Forwarded-For per client IP',
      hit429 && otherIpRes.status === 401,
      `ip1_429=${hit429}, ip2_status=${otherIpRes.status}`
    );

    // 10. Production logs check: no localhost printed in startup log
    const noLocalhostLog = !serverLogs.includes('http://localhost:');
    record('Server startup log in production contains no localhost URL', noLocalhostLog);
  } finally {
    if (serverProc && serverProc.pid) {
      try {
        if (process.platform === 'win32') {
          execSync(`taskkill /PID ${serverProc.pid} /T /F`, { stdio: 'ignore' });
        } else {
          serverProc.kill('SIGTERM');
        }
      } catch {
        // already exited
      }
      serverProc.stdout?.destroy();
      serverProc.stderr?.destroy();
    }

    // 11. Verify SIGTERM graceful shutdown handler completes with exit 0
    try {
      const sigRes = await new Promise((resolve) => {
        const inlineCode = `
          import('./server/src/index.js').then(async () => {
            for (let i = 0; i < 40; i++) {
              try {
                const r = await fetch('http://127.0.0.1:5097/api/health');
                if (r.ok) break;
              } catch {}
              await new Promise(r => setTimeout(r, 200));
            }
            process.emit('SIGTERM');
          });
        `;
        const child = spawn(process.execPath, ['--input-type=module', '-e', inlineCode], {
          cwd: process.cwd(),
          env: {
            ...process.env,
            NODE_ENV: 'production',
            PORT: '5097',
            CLIENT_URL: 'http://127.0.0.1:5097',
          },
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        let out = '';
        child.stdout.on('data', (d) => { out += d.toString(); });
        child.stderr.on('data', (d) => { out += d.toString(); });
        const timer = setTimeout(() => {
          child.kill();
          resolve({ ok: false, code: null, out: 'SIGTERM shutdown timed out: ' + out });
        }, 12000);
        child.on('exit', (code) => {
          clearTimeout(timer);
          resolve({
            ok: code === 0 && out.includes('Database pool closed.'),
            code,
            out,
          });
        });
      });
      record('Graceful SIGTERM shutdown closes sweeper, HTTP server, and PG pool', sigRes.ok, `exit=${sigRes.code}`);
    } catch (e) {
      record('Graceful SIGTERM shutdown closes sweeper, HTTP server, and PG pool', false, e.message);
    }

    // Cleanup only created test rows
    if (createdVisitIds.length > 0) {
      const pool = new pg.Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: true },
      });
      await pool.query('DELETE FROM visits WHERE id = ANY($1::int[])', [createdVisitIds]);
      await pool.end();
      console.log(`Cleaned up ${createdVisitIds.length} test visit row(s): ${createdVisitIds.join(', ')}`);
    }
  }

  const failed = results.filter((r) => !r.passed);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Test runner error:', err);
  process.exit(1);
});
