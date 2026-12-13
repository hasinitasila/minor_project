# SocietyHub

A visitor and community management system for gated societies (inspired by MyGate), featuring real-time walk-in approvals, QR-based visitor passes, guard desk entry/exit logging, and community administration.

---

## 🛠 Tech Stack

- **Client**: React 18, Vite, Tailwind CSS, React Router, Lucide Icons
- **Server**: Node.js, Express, PostgreSQL (`pg`), CORS, Dotenv
- **Architecture**: Monorepo (`/client` and `/server`)

---

## 📂 Project Structure

```text
D:\mygate
├── client/
│   ├── src/
│   │   ├── components/
│   │   │   ├── layout/       # AppShell (desktop sidebar & mobile bottom nav)
│   │   │   └── ui/           # Reusable UI primitives (Button, Input, Card, Badge, Modal, Toast)
│   │   ├── pages/            # HealthPage (System status & component showcase)
│   │   ├── App.jsx
│   │   ├── index.css         # Tailwind & custom color configurations
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   └── vite.config.js
├── server/
│   ├── src/
│   │   ├── controllers/      # health.controller.js
│   │   ├── db/               # PostgreSQL pool configuration
│   │   ├── middleware/       # errorHandler.js
│   │   ├── routes/           # health.routes.js
│   │   └── index.js          # Express app entrypoint
│   ├── .env
│   ├── .env.example
│   └── package.json
├── .gitignore
├── package.json              # Monorepo root with concurrent scripts
├── PROJECT_CONTEXT.md        # Core project standards and roadmap
└── README.md
```

---

## 🚀 Quick Start Guide

### 1. Prerequisites
- Node.js (v18.0 or later recommended; currently tested on v22.x)
- npm (v9.x or later)

### 2. Install Dependencies
Run the following from the root directory:
```bash
npm run install:all
```
*(Alternatively, install individually: `cd server && npm install`, then `cd ../client && npm install`)*

### 3. Environment Variables
The server reads configuration from environment variables (see `server/.env.example`):
```env
NODE_ENV=development                                              # Environment mode (development / production)
PORT=5000                                                         # HTTP and WebSocket port (bound to 0.0.0.0)
CLIENT_URL=http://localhost:5173                                  # Public app origin allowed in CORS & Socket.io (required in production)
DATABASE_URL=postgresql://user:pass@host:5432/db?sslmode=require  # PostgreSQL connection URI (required in production; Neon SSL verified)
JWT_SECRET=replace_with_at_least_32_character_random_secret       # JWT signing key (required, >=32 chars in production)
JWT_EXPIRES_IN=7d                                                 # Expiration time for authentication tokens
VAPID_PUBLIC_KEY=your_vapid_public_key_here                       # Public VAPID key for Web Push
VAPID_PRIVATE_KEY=your_vapid_private_key_here                     # Private VAPID key for Web Push
VAPID_SUBJECT=mailto:admin@example.com                            # Contact URI or mailto for VAPID push service
LLM_PROVIDER=gemini                                               # Hosted LLM provider for the in-app help assistant (default: gemini)
LLM_API_KEY=your_llm_api_key_here                                 # Server-side API key for the LLM provider (never exposed to client)
LLM_MODEL=gemini-2.5-flash                                        # Model identifier for the configured LLM provider
SEED_PASSWORD=demo1234                                            # Password used by db:seed for demo accounts (defaults to demo1234)
```

Optional client build-time flag:
- `VITE_SHOW_DEMO_LOGINS=true` — shows the "Demo Accounts" quick-fill buttons on `/login` when building the React client (default off when unset).

### 4. Database Setup (Neon PostgreSQL)
Run the following scripts from root (or within `/server`):
```bash
# Apply schema and create tables & indexes
npm run db:migrate

# Seed demo flats, admin, guards, residents, passes, and visits
npm run db:seed

# Full reset: drop all tables, re-migrate, and re-seed
npm run db:reset
```

### 5. Run Both Client & Server Concurrently
From the root directory:
```bash
npm run dev
```

- **Express Server**: [http://localhost:5000](http://localhost:5000)
- **API Health Endpoint**: [http://localhost:5000/api/health](http://localhost:5000/api/health)
- **Vite React Client**: [http://localhost:5173](http://localhost:5173)

---

## 👥 Demo Logins

All demo accounts use the password: `demo1234`

| Role | Name | Email | Flat / Unit |
|---|---|---|---|
| **Admin** | Society Administrator | `admin@demo.com` | N/A (Management) |
| **Guard** | Guard Ramesh Kumar | `guard1@demo.com` | Main Gate |
| **Guard** | Guard Suresh Singh | `guard2@demo.com` | Gate 2 |
| **Resident** | Aarav Sharma | `resident1@demo.com` | Block A - 101 |
| **Resident** | Priya Patel | `resident2@demo.com` | Block A - 102 |
| **Resident** | Rohan Mehta | `resident3@demo.com` | Block A - 103 |
| **Resident** | Ananya Iyer | `resident4@demo.com` | Block A - 104 |
| **Resident** | Vikram Verma | `resident5@demo.com` | Block A - 105 |
| **Resident** | Sneha Reddy | `resident6@demo.com` | Block A - 106 |

---

## 🧪 Testing Step 5 (Resident Visitor Pre-Approval & QR Pass)
1. Run both servers:
   ```bash
   npm run dev
   ```
2. Sign in as Resident (`resident1@demo.com` / `demo1234`).
3. **Resident Home (`/resident`)**:
   - Welcome banner shows flat `Block A - 101`.
   - Active passes summary displays live count.
   - Click quick actions: **Invite Visitor** or **My Passes**.
4. **Invite Visitor (`/resident/invite`)**:
   - Enter Visitor Name (e.g. `Kunal Verma`).
   - Phone is optional (validates 10-digit Indian numbers if entered).
   - Select Purpose (`Guest`, `Delivery`, `Cab`, `Service`, etc.).
   - Use quick duration buttons: **2 Hours**, **Until Midnight**, or **Tomorrow**.
   - Click **Generate Pass & QR Code**: Upon submission, the pass card is displayed immediately with the QR code, 6-digit spaced digits, and time window.
   - Click **Share Pass** (uses Web Share API or copies formatted message to clipboard).
   - Click **Copy Code** (copies just the 6-digit code).
5. **My Passes (`/resident/passes`)**:
   - Filter passes by tabs: **Active**, **Used**, **Expired**, and **Cancelled** with real-time count badges.
   - Click any pass row to view its full QR pass modal.
   - Click **Cancel** on any active pass to verify cancellation and movement to the Cancelled tab.

---

## 🛡️ Testing Step 6 (Guard Gate Entry & Exit)
1. Run both servers:
   ```bash
   npm run dev
   ```
2. Sign in as Guard (`guard1@demo.com` / `demo1234`).
3. **Gate Screen (`/guard`)**:
   - Focus is automatically in the large 6-digit code input.
   - Type a 6-digit code (auto-verifies immediately on the 6th digit or on Enter).
   - Alternatively, tap **Scan QR Pass** to open the camera scanner (`html5-qrcode`).
   - **Valid Pass**: Displays a green confirmation card with visitor name, phone, purpose, flat block and number, resident name, and validity window. Tap **Allow entry** to log visitor into premises.
   - **Invalid Pass**: Displays a clear red card explaining why the pass was rejected (not found, cancelled, already used, not yet valid, or expired).
   - After allowing entry or tapping reset, the form clears and auto-focuses back to the code input.
4. **Visitors Inside Now (`/guard/inside`)**:
   - Live roster of visitors currently on premises, sorted oldest entry first.
   - Live "time inside" counter (e.g. `24m inside` or `1h 15m inside`) updating every minute.
   - Auto-refreshes every 30 seconds with a manual **Refresh** button.
   - Tap **Mark exit** for any visitor: instantly records departure timestamp with zero confirmation prompts and updates the list.

---

## ⚡ Testing Step 7 (Real-Time Walk-in Approval with Socket.io)
1. Run both servers:
   ```bash
   npm run dev
   ```
2. Open two browser windows side by side:
   - **Normal Window (Guard)**: Sign in as Guard (`guard1@demo.com` / `demo1234`). Navigate to **Walk-in** (`/guard/walk-in`).
   - **Incognito Window (Resident)**: Sign in as Resident 1 (`resident1@demo.com` / `demo1234`, assigned to Block A - 101).
3. **Verify Live Connection Indicator**:
   - Both Guard and Resident screens show a green dot with "Live" in the header/sidebar navigation.
4. **Test Walk-in Approval**:
   - On the Guard window, fill the form:
     - Visitor Name: `Kunal Sen`
     - Phone: `9876543210` (or leave empty)
     - Purpose: `Delivery`
     - Flat: `Block A - 101`
     - Click **Send Live Approval Request**.
   - Guard card shows: *"Waiting for resident..."* with a live 60-second countdown.
   - On the Resident window, an alert modal immediately pops up on whatever page they are on. Document title changes to *"🔔 Visitor at the gate"*.
   - On the Resident window, tap **Approve**:
     - The resident popup closes, and a success toast appears. Document title returns to normal.
     - On the Guard window, the card instantly turns emerald green: *"Resident Approved! Approved by Aarav Sharma"*.
   - On the Guard window, click **Allow entry**:
     - A success toast confirms entry.
     - Visit moves into **Inside Now** (`/guard/inside`).
5. **Test Walk-in Denial**:
   - Guard submits another walk-in for `Block A - 101` (Visitor: `Unknown Guy`).
   - Resident sees the popup and taps **Deny**.
   - Resident modal closes. Guard card turns red: *"Resident Denied Entry"*.
6. **Test 60-Second Expiry**:
   - Guard submits a walk-in for `Block A - 101`.
   - Resident ignores the popup for 60 seconds.
   - When the timer reaches 0, the popup automatically dismisses.
   - Guard card turns amber: *"No Response (Expired)"* with a *"Try another request"* button.
7. **Test Page Refreshes**:
   - While a request is pending, refresh the Resident page: the modal re-appears via REST `/api/resident/walkins/pending`.
   - Refresh the Guard page: the active request persists in the "Recent Walk-in Requests" table below.

---

## 🤖 In-App Help Assistant & Data Privacy

SocietyHub includes a read-only in-app help assistant (`POST /api/chat`) powered by a server-side LLM (`LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`). When an authenticated user sends a question, the server attaches a short plain-text summary of **only that user's own recent activity** to help answer app usage and account-status questions:
- **Residents**: your name, flat number, count and next 3 active visitor passes (visitor name and validity window), open complaints (title and status), active delivery auto-approval rules, last 5 flat visits (visitor name, purpose/company, status, and IST timestamp), and unread notice count.
- **Guards**: your name, visitors currently inside count, pending walk-in count, today's visit count (IST), and unread notice count.
- **Admins**: your name, live society stats (flats, residents, guards, visitors today, inside now, open complaints), and the 3 most recent complaints (title and status).

These summaries are sent directly from the Express server to the configured external LLM provider over HTTPS. Phone numbers, email addresses, passwords, and authentication tokens are **never** included in the summary, the LLM key never leaves the server, and chat messages are kept only in browser memory for the active session without being logged or saved to the database.

---

## 🚀 Production Deployment (Render)

SocietyHub deploys as a single Web Service (`NODE_ENV=production`) where Express serves the built React app alongside `/api/*` and `/socket.io/*`. See [DEPLOY.md](./DEPLOY.md) for Render configuration, environment variables, and local production smoke-testing steps.
