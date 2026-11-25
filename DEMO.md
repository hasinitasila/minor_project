# SmartSociety Demo Script (5-Minute Walkthrough)

A guided, click-by-click prototype demonstration of the **Smart Society Management System** (visitor and community management inspired by MyGate).

---

## 📋 Pre-Demo Checklist

Before starting your demonstration, ensure the following steps are prepared:
1. **Reset Database (Clean State)**:
   ```bash
   npm run db:reset
   ```
2. **Wake up Neon PostgreSQL**:
   Open [http://localhost:5000/api/health](http://localhost:5000/api/health) one minute early so the cloud Neon serverless database wakes up from idle state.
3. **Start the Development Servers**:
   ```bash
   npm run dev
   ```
4. **Prepare Two Browser Windows (Side-by-Side)**:
   - **Window 1 (Normal Window)**: [http://localhost:5173/login](http://localhost:5173/login) (Used for Admin and Guard).
   - **Window 2 (Incognito / Private Window)**: [http://localhost:5173/login](http://localhost:5173/login) (Used for Resident).
5. **Camera Permission**:
   If demonstrating physical QR camera scanning at the gate, allow browser webcam permissions when prompted.

---

## 🔑 Pre-Seeded Demo Pass Codes

The database seed provides fixed, documented 6-digit pass codes for instant demonstration without pre-creating entries:

| Code | Status | Flat | Visitor | What it Demonstrates |
|---|---|---|---|---|
| **`111111`** | **Active (Valid)** | Block A - 101 | Rahul Verma | Valid pre-approved entry. Displays green card with visitor info, allows gate entry, marks pass as `'used'`. |
| **`222222`** | **Active (Valid)** | Block A - 102 | Pooja Sharma | Additional valid active pass (delivery/courier). |
| **`333333`** | **Cancelled** | Block A - 103 | Vikram Malhotra | Guard gate rejection: *"This pass has been cancelled by the resident."* |
| **`444444`** | **Expired** | Block A - 104 | Sunil Kumar | Guard gate rejection: *"This pass expired at [Time]."* |
| **`555555`** | **Future** | Block A - 105 | Anita Desai | Guard gate rejection: *"This pass is not valid until tomorrow at [Time]."* |
| **`666666`** | **Used** | Block A - 106 | Kavita Das | Single-use rejection: *"This pass has already been used."* |

---

## 🎬 Click-by-Click Demo Walkthrough (5 Minutes)

### Minute 1: Admin Overview & Adding a Resident
1. In **Window 1**, open `http://localhost:5173/login`.
2. Click the quick-fill button **Admin** (`admin@demo.com`) and click **Sign in**.
3. **Dashboard Overview**:
   - Point out the 5 live society stat cards (*Total Flats, Residents, Guards, Visitors Today in IST, and Currently Inside*).
   - Point out the **Recent Society Visits** table showing the latest 5 entries across the society.
4. **Flats & People Management**:
   - In the sidebar, click **People** (`/admin/people`).
   - Click **Add Resident**.
   - Enter:
     - Name: `Aditya Singhania`
     - Email: `aditya@demo.com`
     - Phone: `9876543299`
     - Flat: Select `Block A - 101`
     - Temporary Password: `password123`
   - Click **Create Account**. A success toast confirms creation.
   - Click **Sign Out** from the bottom of the sidebar.

---

### Minute 2: Resident Creates an Invite & Generates QR Pass
1. In **Window 2 (Incognito)**, open `http://localhost:5173/login`.
2. Click the quick-fill button **Resident (A-101)** (`resident1@demo.com`) and click **Sign in**.
3. Point out the top header:
   - Green pulsing dot indicating real-time WebSocket connection (**Live**).
   - Welcome banner indicating unit: `Block A - 101`.
   - **Recent Flat Visitors** showing the 3 latest entries for this specific flat.
4. Click **Invite Visitor** (`/resident/invite`).
5. Fill the form:
   - Visitor Name: `Karan Malhotra`
   - Purpose: `Guest`
   - Quick Duration: Click **Until Midnight**.
   - Click **Generate Pass & QR Code**.
6. The digital pass modal immediately pops up displaying:
   - High-contrast digital QR code.
   - Spaced 6-digit access code (e.g. `839 201`).
   - Click **Copy Code** to copy the digits.

---

### Minute 3: Guard Gate Verification & Entry / Exit Logging
1. In **Window 1 (Normal)**, log in using the quick-fill button **Guard (Main Gate)** (`guard1@demo.com`).
2. You land on the **Gate Screen** (`/guard`). The 6-digit input is already focused.
3. **Demonstrate Rejections**:
   - Type `333333`: Red card immediately appears — *"This pass has been cancelled by the resident."*
   - Type `444444`: Red card appears — *"This pass expired..."*
   - Type `555555`: Red card appears — *"This pass is not valid until tomorrow..."*
4. **Demonstrate Valid Entry**:
   - Type `111111` (or the code created in Minute 2).
   - Verification runs automatically on the 6th digit.
   - An emerald green card appears showing visitor details, destination flat `Block A - 101`, and host resident `Aarav Sharma`.
   - Click **Allow entry**.
   - Success toast appears. Input automatically clears and re-focuses.
   - Top banner updates: **Inside now: 3** (or N).
5. **Demonstrate Single-Use Protection**:
   - Re-enter `111111`: Red card appears — *"This pass has already been used."*
6. **Mark Exit**:
   - Click **Inside Now** (`/guard/inside`) in the navigation.
   - Point out the live counter (e.g. `1m inside`) updating every minute.
   - Click the one-tap **Mark exit** button on `Rahul Verma`.
   - The visitor is immediately checked out and removed from the active roster with zero confirmation modals.

---

### Minute 4: Real-Time Walk-in Approval (Two Windows)
1. Position **Window 1 (Guard)** and **Window 2 (Resident 1)** side-by-side.
2. In Window 1 (Guard), click **Walk-in** (`/guard/walk-in`).
3. Fill the registration form:
   - Visitor Name: `Priya Courier`
   - Phone: `9876543210`
   - Purpose: `Delivery`
   - Destination Flat: `Block A - 101`
   - Click **Send Live Approval Request**.
4. **Real-Time Alert**:
   - Window 1 shows an amber card: *"Waiting for resident... (60s countdown)"*.
   - In Window 2 (Resident), an urgent approval modal pops up immediately on whatever page the resident is on, and the browser tab flashes `"🔔 Visitor at the gate"`.
5. **Decision**:
   - In Window 2, click **Approve**.
   - Resident modal closes with a success toast.
   - In Window 1 (Guard), the card instantly turns emerald green: *"Resident Approved! Approved by Aarav Sharma"*.
6. Click **Allow entry**:
   - Entry is recorded, and the form resets.

---

### Minute 5: Visit History & Comprehensive Audit Filters
1. In Window 1, sign out and log back in as **Admin** (`admin@demo.com`).
2. In sidebar, click **Visit History** (`/admin/history`).
3. **Showcase Filters**:
   - **Search Box**: Type `Swiggy` or `Uber` (debounced search updates results without a page reload).
   - **Status Dropdown**: Filter by `Inside Now` or `Denied`.
   - **Type Dropdown**: Filter by `Walk-in` vs `Pre-approved`.
   - **Flat Dropdown**: Select `Block A - 101` (Admin-only filter).
   - **Active Filter Chips**: Point out the removable chips and click **Clear filters**.
   - **Timestamps & Durations**: Point out friendly Indian Standard Time (IST) formatting (`25 Nov, 4:35 PM`) and computed duration minutes (`18m`, `3h 0m`).
4. **Demonstrate Scoping**:
   - In Window 2 (Resident), click **Visit History** (`/resident/history`).
   - Confirm Resident 1 sees **only** visits for `Block A - 101` (flat isolation enforced by server).
   - In Window 1, switch to Guard (`guard1@demo.com`) and click **Today Visits** (`/guard/today`).
   - Confirm Guard sees **only today's** gate movements in IST.

---

## 🛠 Troubleshooting & Recovery

| Issue | Likely Cause | Solution |
|---|---|---|
| **API request hangs or fails on first login** | Remote Neon serverless PostgreSQL was idle/asleep. | Wait 3-5 seconds and retry, or refresh `http://localhost:5000/api/health` once to wake up the cloud database. |
| **Live dot shows "Connecting..." or "Reconnecting"** | WebSocket connection handshake delayed or server restarted. | Refresh the page. The app will re-authenticate with the stored JWT automatically. |
| **QR Camera Scanner displays error** | Browser blocked webcam permissions or accessed over insecure HTTP IP. | Click the camera icon in browser address bar and grant access. Use `http://localhost:5173` (browsers require HTTPS or localhost for camera APIs). |
| **Walk-in modal did not pop up** | Resident logged into a different flat than the one selected by guard. | Ensure Guard selected `Block A - 101` and Resident is logged in as `resident1@demo.com` (Flat 101). |
| **Pass code says "expired" unexpectedly** | System clock drift. | Seed dates are calculated relative to `new Date()`. Run `npm run db:reset` to re-synchronize seed timestamps. |
