# Project Context: Smart Society Management System

A visitor and community management system for gated societies (inspired by MyGate).

## Working Directory
- Strictly inside `D:\mygate`.
- Before any command that installs something globally, deletes files, or changes anything outside `D:\mygate`, prompt and ask the user first.

## How We Will Work
1. **One step at a time**: Execute only the step requested, nothing extra, and never start the next step autonomously.
2. **Step Completion Report**: When a step is finished, stop and output a structured report containing:
   - **What was built or changed**: Listing all files created or modified.
   - **Exact commands**: How to run the app and verify/test this specific step.
   - **Manual steps required**: Accounts, `.env` values, manual installations, permissions, etc.
   - **Known issues or limitations**.
3. **Prompt for next step**: Always finish by asking: `"Ready for the next step prompt?"` and wait for the user to review and reply.
4. **Read this file**: Read `PROJECT_CONTEXT.md` before every future task.

## Project Details

### Roles & Responsibilities
- **Admin**: Manages flats, residents, and security guards.
- **Resident**: Pre-approves visitors, gets QR passes, approves or denies walk-in visitors in real time.
- **Guard**: Scans or enters pass codes, logs entry and exit, requests resident approval for walk-ins.

### Tech Stack
- **Client**: React, Vite, Tailwind CSS, React Router, `lucide-react`, `qrcode`, `html5-qrcode`, `socket.io-client`
- **Server**: Node.js, Express, `cors`, `dotenv`, PostgreSQL (`pg` driver), `jsonwebtoken`, `bcryptjs`, `socket.io`
- **Database**: PostgreSQL

### Design & Theme Specifications
- **Style**: Clean, sleek, minimal, generous spacing.
- **Colors**:
  - Background: `#F7F6F2` (soft warm off-white)
  - Card / Surface: `#FFFFFF` with 1px border `#E5E3DC`, 12px border radius (`rounded-xl`), very soft shadows, no gradients.
  - Sidebar & Primary Headings: Deep teal `#12292E`
  - Primary Action / Accent: Warm orange `#E8873A` (used sparingly)
  - Status Indicators:
    - Approved: Emerald / Green
    - Pending: Amber
    - Denied: Rose / Red
    - Exited: Slate
- **Typography**: Inter font family.

### Code Standards & Best Practices
- Provide complete, self-contained files (never placeholders or truncated snippets).
- Secrets and configs belong strictly in `.env`, and `.env` must always be ignored in `.gitignore`.
- Build small, reusable, well-encapsulated components.
- Mobile-first responsive layout across all views.
- Ensure every screen accounts for loading, empty, and error states.
