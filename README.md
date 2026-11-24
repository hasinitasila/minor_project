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

## 🧪 Testing Step 2
1. Run `npm run db:migrate` and `npm run db:seed`.
2. Confirm the row count output:
   - `flats`: 6 rows
   - `users`: 9 rows
   - `passes`: 6 rows
   - `visits`: 15 rows
3. Run `npm run dev` and navigate to [http://localhost:5173](http://localhost:5173) or [http://localhost:5000/api/health](http://localhost:5000/api/health).
4. Verify the **Database (Neon)** card reflects connected status with round-trip latency in milliseconds.
   - Click **Refresh Status** to trigger a fresh `/api/health` call and a success Toast.
   - Test UI primitives in the component playground:
     - Click **Open Modal Dialog** to verify the backdrop and modal behavior.
     - Click Toast trigger buttons to see notifications.
     - Test Button spinners and input error toggles.
   - Resize your browser window to mobile width (<768px) to confirm the responsive layout shifts from the desktop sidebar to the top header and mobile bottom navigation bar.
