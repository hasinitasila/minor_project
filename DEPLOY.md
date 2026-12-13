# Deploying SocietyHub on Render (Free Plan)

SocietyHub runs as **one single Node Web Service** in production:
- Express (`server/src/index.js`) binds to `0.0.0.0:$PORT`
- API routes are served at `/api/*` (unknown `/api/*` endpoints always return JSON `404`)
- Real-time sockets run on `/socket.io/*` (WebSocket with HTTP long-polling fallback, behind `trust proxy = 1`)
- Built React frontend (`client/dist`) and root PWA files (`/sw.js`, `/manifest.json`, `/icon-192.png`, `/icon-512.png`, `/apple-touch-icon.png`) are served by Express on the same origin, eliminating cross-origin cookie/CORS issues

---

## 1. Render Web Service Settings

Create a new **Web Service** in the Render Dashboard connected to your Git repository with these exact settings:

| Setting | Value |
|---|---|
| **Language / Runtime** | `Node` (requires Node `>=20.0.0`, set in `package.json` `engines`) |
| **Region** | **Ohio (`us-east`)** — recommended to match Neon's `us-east-2` PostgreSQL region for lowest DB query latency |
| **Branch** | `main` (or your release branch) |
| **Root Directory** | *(leave blank — repository root)* |
| **Build Command** | `npm install && npm run build` |
| **Start Command** | `npm start` |
| **Health Check Path** | `/api/health` |
| **Instance Type** | Free |

> **Note on Build Command:** Root `npm run build` runs `npm install --include=dev --workspace=client && npm run build --workspace=client`, ensuring Vite, Tailwind CSS, and PostCSS install during build even when `NODE_ENV=production` is set in Render's environment.

---

## 2. Environment Variables on Render

Add these environment variables under **Environment** in your Render Web Service before deploying:

### Required in Production (server fails fast on startup if missing)

| Variable | Example / Notes |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Your Neon PostgreSQL URI (`postgresql://...?sslmode=require`). SSL uses `rejectUnauthorized: true`. |
| `JWT_SECRET` | Long random string (**minimum 32 characters**). Example command to generate: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `CLIENT_URL` | Exact public URL of your Render service, e.g. `https://societyhub.onrender.com` (no trailing slash needed; used for CORS & Socket.IO) |

### Feature & Runtime Variables

| Variable | Example / Notes |
|---|---|
| `PORT` | Injected automatically by Render (defaults to `5000` locally) |
| `JWT_EXPIRES_IN` | `7d` |
| `VAPID_PUBLIC_KEY` | Public key generated via `npx web-push generate-vapid-keys` |
| `VAPID_PRIVATE_KEY` | Private key generated via `npx web-push generate-vapid-keys` |
| `VAPID_SUBJECT` | `mailto:admin@yourdomain.com` (or `https://your-service.onrender.com`) |
| `LLM_PROVIDER` | `gemini` |
| `LLM_API_KEY` | Your Gemini API key (server-only; never included in client bundle) |
| `LLM_MODEL` | `gemini-2.5-flash` |
| `SEED_PASSWORD` | Optional; used only when manually running `npm run db:seed` (defaults to `demo1234` when unset, never printed) |

### Optional Build-Time Client Flag (Demo Mode)

| Variable | Default | Notes |
|---|---|---|
| `VITE_SHOW_DEMO_LOGINS` | *(unset / off)* | Set to `true` **only** if you want the "Demo Accounts" quick-fill buttons shown on `/login`. Leave unset for real production deployments. Changing this variable requires triggering a new build (`npm run build`). |

---

## 3. Initial Database Setup (One-Time)

Run schema migration once against your production Neon database (from your local machine with `DATABASE_URL` pointing to production, or in a one-off Render shell):

```bash
npm run db:migrate
```

All migrations in `server/src/db/migrate.js` are additive and idempotent (`CREATE TABLE IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS`).

Only if you are setting up a **demo environment** and want sample flats/users/data:
1. Set `SEED_PASSWORD` to a strong demo password.
2. Manually run `npm run db:seed` (do **not** run on a live database with real user data).

---

## 4. Free-Plan Behavior & Architecture Notes

- **Cold starts / spin-down:** Render Free Web Services sleep after ~15 minutes of no HTTP traffic and wake up automatically on the next incoming request (~30–50 seconds first load).
- **Overdue walk-in cleanup on wake-up:** On boot, `startExpirySweeper(io, 10000)` runs an immediate sweep of PostgreSQL to mark any pending walk-in requests older than 60 seconds as `expired`, so walk-ins never remain stuck in `pending` across restarts or sleep cycles.
- **Graceful shutdown (`SIGTERM`):** When Render restarts or spins down the container, Express stops the expiry sweeper interval, closes Socket.IO and the HTTP server, and cleanly drains the PostgreSQL connection pool.
- **Rate limiters behind Render's proxy:** `app.set('trust proxy', 1)` is configured so `express-rate-limit` reads the real client IP from `X-Forwarded-For`. Note that rate-limit counters live in memory and reset on instance restart.
- **No local file dependency:** All application state (visits, passes, notices, complaints, delivery rules, push subscriptions) lives in PostgreSQL.

---

## 5. Local Production Verification

Before pushing to Render, verify the single-service production build locally:

1. Build the React client bundle:
   ```bash
   npm run build
   ```
   *(To preview with Demo login buttons enabled locally, set `VITE_SHOW_DEMO_LOGINS=true` before running `npm run build`.)*

2. Ensure `server/.env` has valid `DATABASE_URL`, `JWT_SECRET` (>= 32 chars), and set `CLIENT_URL=http://localhost:5000` (or the port you start on) when testing locally.

3. Start the server in production mode (PowerShell / Bash):
   - **PowerShell:**
     ```powershell
     $env:NODE_ENV="production"; $env:CLIENT_URL="http://localhost:5000"; npm start
     ```
   - **Bash / macOS / Linux:**
     ```bash
     NODE_ENV=production CLIENT_URL=http://localhost:5000 npm start
     ```

4. Open `http://localhost:5000` in your browser and verify:
   - App loads from Express (`200 OK`)
   - Refreshing a nested route (e.g. `http://localhost:5000/resident/passes`) loads the React app cleanly
   - `/api/health` returns JSON `200`, and `/api/does-not-exist` returns JSON `404`
   - `/sw.js` returns `Cache-Control: no-cache` and service worker registers in DevTools
   - Login, REST requests, Socket.IO real-time walk-in popup across two browser windows, and login rate limiting all work on port `5000`
