# Smart Society Management System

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
The server includes a default `.env` configured for development:
```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/mygate_db
```
Adjust `DATABASE_URL` if connecting to a local PostgreSQL instance.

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
