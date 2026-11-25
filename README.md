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

## 🧪 Testing Step 4 (Admin Panel: Stats, Flats, and People Directory)
1. Run both servers:
   ```bash
   npm run dev
   ```
2. Sign in as Admin (`admin@demo.com` / `demo1234`).
3. **Live Stats Dashboard (`/admin`)**:
   - Verify live statistics: Total Flats, Total Residents, Total Guards, Visitors Today (Asia/Kolkata timezone), and Currently Inside.
   - Click **Refresh Stats** to verify dynamic fetching.
4. **Flats Management (`/admin/flats`)**:
   - View society flats with assigned resident counts.
   - Click **Add Flat** to register a new flat (e.g. Block B - 201). Duplicate block + number combinations are automatically blocked.
   - Click the pencil icon to edit flat details.
   - Click the trash icon to test deleting a flat: flats with registered residents, passes, or visits are safely blocked with descriptive explanations.
   - Test the live search filter.
5. **People Directory (`/admin/people`)**:
   - Switch between **Residents** and **Security Guards** tabs.
   - Click **Add Resident**: Notice the **Assigned Flat** dropdown dynamically appears for residents and is hidden for guards.
   - Try creating a user with an existing email (`admin@demo.com`) -> Friendly duplicate error toast is displayed.
   - Toggle account status: Click **Deactivate** on a resident, then attempt to log in with that resident to verify immediate login denial.
   - Note that admin accounts cannot be deactivated (disabled on UI and protected with 403 on API).
   - Click **Reset Password** on any user to set a new password.
   - Resize to mobile viewport (<768px) to verify clean responsive stacked card views.
