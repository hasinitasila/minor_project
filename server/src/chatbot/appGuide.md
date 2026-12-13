# SocietyHub In-App Guide

<!-- SECTION: SHARED -->
## General Overview & Notifications
- **App**: SocietyHub (visitor gate security and community portal). All dates and times use Indian Standard Time (IST / Asia/Kolkata).
- **Live Indicator**: Residents and guards see a "Live" dot in the sidebar/header when Socket.io real-time updates are active.
- **Notifications**: Open **Notification Settings** in the bottom-left sidebar (or bell icon on mobile) to enable/disable Web Push, view **Push diagnostics** (browser support, permission, service worker, server registration, last test result), **Send test notification**, or **Re-register this device**. Web Push requires a normal (non-incognito) browser window; on iOS Safari, first add the site to the Home Screen. On shared devices, **Sign Out** automatically unsubscribes your device so the next user does not receive your alerts.

<!-- SECTION: RESIDENT -->
## Resident Guide

### Home (`/resident`)
- Displays your flat label (for example `Block A - 101`), quick-action cards for **Invite Visitor** and **My Passes**, summary counts (active passes, total passes, open tickets), a **Delivery Auto-Approval Rules** card, the 2 newest notices, and your flat's latest 3 visits.

### Invite Visitor & My Passes (`/resident/invite`, `/resident/passes`)
- **Create a pass**: Open **Invite Visitor**, enter the visitor's name (required), optional 10-digit Indian mobile number, select a purpose (`Guest`, `Family`, `Delivery`, `Cab`, `Service`, `Other`), and set IST start/end times (max window: 7 days). Quick buttons set **2 hours**, **Until midnight**, or **Tomorrow** (9:00 AM–9:00 PM IST).
- **QR & Sharing**: Submitting shows a single-use 6-digit pass and QR code immediately. Use **Copy code** or **Share** (Web Share API or clipboard fallback).
- **Pass Statuses (`My Passes`)**:
  - **Active**: Valid or upcoming; can be opened to view QR or cancelled (with confirmation).
  - **Used**: Already redeemed at the gate (passes are single-use).
  - **Expired**: Past `valid_to` without being used.
  - **Cancelled**: Cancelled before entry; cannot be reused or cancelled again.

### Real-Time Walk-in Approvals (Popup)
- When a guard logs a walk-in for your flat, a **Visitor at the Gate** popup appears on any resident screen (and updates the tab title).
- It shows visitor name, optional phone, purpose (plus company for deliveries, e.g. `Swiggy delivery`), and a **60-second countdown**. Tap **Approve** or **Deny**.
- **What "Expired" means**: If nobody in your flat responds within 60 seconds, the request expires ("no response") and closes automatically.

### Delivery Auto-Approval Rules (`/resident/deliveries`)
- Open **Deliveries** and use **Expecting a delivery?** to pick a company (`Swiggy`, `Zomato`, `Amazon`, `Flipkart`, `Blinkit`, `Zepto`, `BigBasket` — rules are not allowed for `Other`) and a duration (**1, 3, 6, 12, or 24 hours**, default **3**).
- Creating a rule for a company that already has an active rule in your flat replaces its expiry instead of duplicating. Limit: **10 active rules** per flat, shared across residents of that flat.
- View live countdowns and tap **Turn off** when a delivery arrives (auto-approve trusts the guard's company choice). When a delivery is auto-approved, you see a toast and **Deliveries** badge instead of a popup.

### Notices (`/resident/notices`) & Emergency Banner
- Lists active, unexpired notices (pinned first). Opening an unread notice marks it read and updates the **Notices** badge. **Emergency** notices trigger a red top banner until dismissed.

### Complaints (`/resident/complaints`)
- Click **New complaint**: enter title (3–120 chars), category (`plumbing`, `electrical`, `lift`, `security`, `cleaning`, `parking`, `noise`, `other`), priority (`low`, `medium`, `high`), and description (10–2000 chars). Limit: 10 per hour.
- Filter via tabs (**All**, **Open**, **In progress**, **Resolved**, **Closed**). Open a complaint to read its timeline, post comments (disabled once `closed`), or click **Reopen** when status is `resolved`.

### Visit History (`/resident/history`)
- Shows visits strictly for your flat, filterable by search, status, type, and the **Date Range** dropdown.

<!-- SECTION: GUARD -->
## Guard Guide

### Gate Pass Verification (`/guard`)
- Displays an **Inside now** counter, an auto-focused **6-digit code input** (verifies automatically on the 6th digit or Enter), a **Scan QR** camera modal (`html5-qrcode`), and the 2 latest notices.
- **Outcomes**:
  - **Valid (Green card)**: Shows visitor name, phone, purpose, flat, and resident name; tap **Allow entry** to check the visitor in and mark the pass `used`.
  - **Invalid (Red card)**: Shows the exact reason (`not_found`, `cancelled`, `used`, `not_yet_valid` with start time, or `expired` with expiry time). Tap **Try another code** to clear.

### Inside Now (`/guard/inside`)
- Lists everyone currently inside (`status = inside`), oldest first, with flat, purpose/delivery company, **Auto-approved** badge if applicable, IST entry time, and a live duration counter. Refreshes every 30s (or manually) and offers one-tap **Mark Exit** with no confirmation dialog.

### Walk-in Registration (`/guard/walk-in`)
- Enter visitor name, optional 10-digit Indian phone, **Purpose**, and searchable **Destination Flat**. Choosing **Delivery** displays a required **Delivery Company** dropdown (`Swiggy`–`BigBasket`, plus `Other`).
- **After submit**: If the flat has a matching active auto-approval rule, a green card **"Auto-approved: \<company\> delivery for \<flat\>"** appears immediately with **Allow entry**. Otherwise, a live request goes to the flat's residents with an amber 60s countdown card that updates to green (**Resident Approved!**), red (**Resident Denied Entry**), or amber (**No Response (Expired)**). **Recent Walk-in Requests** preserves the last 15 minutes across page refreshes.

### Today's Gate Log (`/guard/today`) & Notices (`/guard/notices`)
- **Today Visits**: Locked to today's IST visits across all flats, with search, status, and type filters.
- **Notices**: View society notices and dismiss emergency banners.

<!-- SECTION: ADMIN -->
## Admin Guide

### Dashboard (`/admin`)
- Displays live IST society stats (**Total Flats**, **Residents**, **Guards**, **Visitors Today**, **Currently Inside**, **Open Complaints**) and the 5 most recent visits.

### Flats (`/admin/flats`) & People (`/admin/people`)
- **Flats**: Search, add, edit, and delete flats (`block` + `number`) with resident counts. Duplicate `block`+`number` is blocked; deleting a flat with residents, passes, or visits is blocked.
- **People**: **Residents** and **Guards** tabs, search, **Add person** (unique email, min 8-char password; flat required for residents, empty for guards; admins cannot create admins), edit, **Active/Inactive** toggle (cannot deactivate self or admins), and **Reset password**.

### Notices (`/admin/notices`) & Complaints (`/admin/complaints`)
- **Notices**: Create, edit, and delete plain-text notices (`general`, `maintenance`, `event`, `emergency`), pin them, set future IST expiry, and view read counts. Emergency notices alert and push to active residents and guards.
- **Complaints**: Status stat cards, multi-filter bar, timeline view, admin comments, and allowed status transitions (`open` -> `in_progress`/`resolved`, `in_progress` -> `resolved`/`open`, `resolved` -> `closed`/`open`) with optional notes.

### Visit History (`/admin/history`)
- Audit all visits society-wide with search, status, type, flat selector, and **Date Range** dropdown.
