# TaskFlow Enterprise

**Multi-Tenant SaaS Project Management, Task Tracking, Work Submission Review & Team Report Approval Platform (MERN)**

TaskFlow Enterprise enables multiple independent organizations to run project delivery, task execution, employee work submissions, Team Lead reviews, and Manager team-report approvals on a shared SaaS platform while enforcing strict backend company-level tenant isolation, flexible multi-team role memberships, and an approved frosted-glassmorphism UI with light and dark themes.

---

## Table of Contents

1. [Technology Stack](#technology-stack)
2. [Core Features](#core-features)
3. [Architecture Overview](#architecture-overview)
4. [Folder Structure](#folder-structure)
5. [User Roles & Permissions](#user-roles--permissions)
6. [Core Workflows](#core-workflows)
7. [Getting Started (Local Setup)](#getting-started-local-setup)
8. [Seed Data & Demo Accounts](#seed-data--demo-accounts)
9. [Running Automated Tests & Builds](#running-automated-tests--builds)
10. [Screenshots](#screenshots)
11. [Known Limitations & Future Improvements](#known-limitations--future-improvements)
12. [AI Development & Code0 Assessment Log](#ai-development--code0-assessment-log)

---

## Technology Stack

- **Frontend:** React 18, Vite 6, React Router DOM 6, Axios, Lucide React, CSS Design Tokens (Light & Dark Glassmorphism)
- **Backend:** Node.js (v22), Express 4, Zod (schema validation), Helmet, CORS, Express Rate Limit, Cookie Parser, Morgan
- **Database & ODM:** MongoDB with Mongoose 8 (`mongodb-memory-server` supported for automated testing and zero-dependency local dev evaluation)
- **Authentication & Security:** `bcryptjs` password hashing, JWT in `HttpOnly` SameSite cookies, server-side `tokenVersion` revocation, tenant-scoped queries
- **Testing:** Node built-in test runner + Supertest + `mongodb-memory-server` (backend); Vitest + React Testing Library (frontend)

---

## Core Features

- **Dual Company Onboarding:**
  - Public self-registration (`POST /api/v1/company-registrations`) creating a `pending` request for Platform Super Admin review.
  - Manual company creation (`POST /api/v1/platform/companies`) with initial Company Admin provisioning.
  - Company lifecycle controls (`pending`, `approved`, `active`, `rejected`, `suspended`, `deactivated`) — suspended/deactivated companies are blocked from protected workspace APIs.
- **Strict Multi-Tenant Security:**
  - Every company-owned collection carries `companyId` with tenant-aware indexes.
  - Server derives identity, company context, and team/project memberships from authenticated tokens and database memberships — never trusting client-supplied roles or company IDs.
  - Platform Super Admin authority is strictly isolated from private company work content (projects, tasks, submissions).
- **Authentication & Account Lifecycle:**
  - Workspace login via **Company Slug + Employee ID + Password** (`POST /api/v1/auth/login`).
  - Platform Super Admin login via **Email + Password**.
  - Multi-company workspace switching (`POST /api/v1/auth/switch-company`).
  - Forced password change on first login when `mustChangePassword` is set.
- **Flexible Organizational Structure:**
  - Optional Departments, Teams, and Team Memberships supporting **multiple Managers**, **multiple Team Leads**, and **multiple Employees** per team.
  - Users can belong to multiple teams simultaneously and hold **different team-specific roles** in each team.
  - Ending a team membership preserves historical tasks, submissions, and review records.
- **End-to-End Work & Approval Workflows:**
  - Projects & Project Memberships (linking teams and/or users).
  - Tasks (`todo`, `in_progress`, `under_review`, `revision_required`, `completed`, `blocked`) with Table, Kanban, Calendar views and a slide-over Task Details Drawer.
  - Employee Work Submissions with revision numbers (`1, 2, ...`) and append-only Team Lead `Review` records (`approved` or `revision_requested` with mandatory feedback).
  - **Team Reports & Concurrent Manager Approval:** Any one authorized Manager of the team can approve or request revisions. Uses an atomic conditional `findOneAndUpdate` on `{ _id, companyId, status: 'pending_review', revisionNumber }` so the first valid decision wins and competing/stale requests return `HTTP 409 Conflict`. Approved reports are locked against silent edits and require opening a traceable amendment revision.
- **Operational Analytics, Notifications & Audit History:**
  - Real-time metrics computed directly from stored database records with transparent metric formulas.
  - In-app notifications and sanitized audit logs (`AuditLog` never stores passwords, hashes, or tokens).
- **Approved Glassmorphism UI:**
  - Frosted-glass panels, ambient radial depth, violet/cyan accents, and persistent **Dark & Light themes**.

---

## Architecture Overview

```text
React SPA (Vite + Router)
   │  HttpOnly Cookie (JWT) + JSON REST (/api/v1)
   ▼
Express API Server
   ├── Rate Limiters & Helmet & CORS
   ├── Validation Middleware (Zod)
   ├── Auth & Tenant Middleware (authenticate, requirePlatformSuperAdmin,
   │                             requireCompanyContext, requirePasswordChanged)
   ├── Permission Helpers (team-role & project-membership checks)
   └── Controllers & Services ──► Mongoose Models ──► MongoDB
```

---

## Folder Structure

```text
TaskFlow_Project_Documentation/
├── 01-PRD.md ... 09-Agent-Instructions.md   # Preserved original planning documents
├── client/                                  # React + Vite frontend
│   ├── src/
│   │   ├── components/                      # Charts, ConfirmDialog, StatusChip, TaskDetailsDrawer
│   │   ├── context/                         # AuthContext, ThemeContext, ToastContext
│   │   ├── layouts/                         # WorkspaceLayout (sidebar, topbar, notifications)
│   │   ├── pages/                           # All role-based & approved screens
│   │   ├── services/                        # Axios API client
│   │   ├── styles/                          # Glassmorphism Dark/Light design tokens (theme.css)
│   │   └── test/                            # Vitest component tests
│   └── package.json
├── server/                                  # Express + Mongoose backend
│   ├── src/
│   │   ├── config/                          # env.js, db.js
│   │   ├── controllers/                     # Route handlers & business workflows
│   │   ├── middleware/                      # auth, errorHandler, rateLimit, validate
│   │   ├── models/                          # 16 Mongoose schemas with tenant indexes
│   │   ├── routes/                          # /api/v1 REST endpoints
│   │   ├── utils/                           # permissions, audit, notify, seed, errors, urls
│   │   └── validators/                      # Zod request schemas
│   ├── tests/                               # Node test runner + Supertest integration tests
│   ├── .env.example                         # Placeholder backend environment template (no secrets)
│   └── server.js
├── screenshots/                             # Verified live browser screenshots
├── .gitignore
├── package.json                             # Root monorepo scripts
└── README.md
```

---

## User Roles & Permissions

| Role | Scope | Key Capabilities |
| :--- | :--- | :--- |
| **Platform Super Admin** | Platform-wide | Review/approve/reject company registrations, manually create companies, suspend/activate/deactivate companies, view platform audit logs. **Cannot** read private company tasks/submissions. |
| **Company Admin** | Single Company | Manage company profile/settings, create/deactivate employee accounts & Employee IDs, assign company roles, create/manage departments, teams, and team memberships, manage projects, view company audit logs. |
| **Manager** | Company + Authorized Teams | Oversee assigned teams & projects, create projects/tasks, monitor analytics, approve or request revisions on pending Team Reports (first valid decision wins). |
| **Team Lead** | Company + Led Teams | Assign/manage tasks in led teams/projects, review employee work submissions (approve or request revisions with feedback), prepare & submit Team Reports. |
| **Employee** | Assigned Projects & Tasks | View assigned projects/tasks, update permitted task progress/status, report blockers, add notes, submit completed work revisions, respond to revision requests. Cannot self-approve or elevate roles. |

---

## Core Workflows

1. **Company Onboarding:** Representative submits `/register-company` → Platform Super Admin reviews at `/platform/registrations` → Approves (idempotent atomic transition provisions Company + Company Admin with forced first-login password change).
2. **Organization Setup:** Company Admin creates optional Departments, Teams, and Employee accounts at `/admin/users` and `/admin/organization`, assigning multiple Managers/Team Leads per team or assigning one user different roles across teams.
3. **Project & Task Delivery:** Authorized Manager/Admin creates a Project and assigns teams → Tasks are created and assigned to eligible project members → Employee updates progress and submits completed work via the Task Details Drawer.
4. **Submission Review Loop:** Authorized Team Lead reviews the submission at `/submissions` → Requests revision (with mandatory feedback) or Approves → Approval updates the submission to `approved` and transitions the task to `completed`.
5. **Team Report Approval:** Team Lead prepares & submits a Team Report at `/reports` → Any one authorized Manager for that team approves or requests revisions → Competing concurrent decisions receive `409 Conflict` → Approved reports are immutable unless opened as a new traceable amendment revision.

---

## Getting Started (Local Setup)

### Prerequisites
- **Node.js** v18+ (verified on v22.20.0)
- **npm** v9+
- **MongoDB** (local MongoDB instance, MongoDB Atlas URI, or set `USE_IN_MEMORY_DB=true` in `server/.env` for zero-setup evaluation)

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure MongoDB Atlas & Environment Variables
1. Create a free **MongoDB Atlas (M0)** cluster at [cloud.mongodb.com](https://www.mongodb.com/atlas).
2. In **Database Access**, create a database user with **Read and write to any database** permission and save the username/password securely.
3. In **Network Access**, allow your current IP address (or `0.0.0.0/0` for temporary local development).
4. In **Database → Connect → Drivers**, copy the Node.js `mongodb+srv://` connection string and append `/taskflow_enterprise` before `?retryWrites=true`.
5. Copy `server/.env.example` into `server/.env` (never commit `.env` files; `client/.env` is optional locally because Vite proxies `/api` to `http://localhost:5000`):

`server/.env`:
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<db_username>:<db_password>@<cluster-host>/taskflow_enterprise?retryWrites=true&w=majority&appName=TaskFlow
USE_IN_MEMORY_DB=false
AUTO_SEED_IF_EMPTY=false
JWT_SECRET=replace-with-a-long-random-secret
JWT_EXPIRES_IN=7d
COOKIE_NAME=taskflow_token
CORS_ORIGIN=http://localhost:5173,http://localhost:5174
BOOTSTRAP_SUPER_ADMIN_NAME=Platform Administrator
BOOTSTRAP_SUPER_ADMIN_EMAIL=superadmin@taskflow-demo.local
BOOTSTRAP_SUPER_ADMIN_PASSWORD=replace-with-strong-superadmin-password
```
> **Ephemeral Fallback Mode:** Only if you need a zero-database quick preview without Atlas, set `USE_IN_MEMORY_DB=true` in `server/.env` (data resets on server restart). For persistent development, keep `USE_IN_MEMORY_DB=false` with your Atlas `MONGODB_URI`.

`client/.env`:
```env
VITE_API_BASE_URL=http://localhost:5000/api/v1
```

### 3. Seed Fictional Demo Data (Idempotent)
```bash
# Idempotent seed (safe to run repeatedly; skips already seeded baseline records)
npm run seed

# Deliberate full reset during development (wipes all collections and re-seeds demo baseline)
npm run seed:reset
```

### 4. Start Development Servers
```bash
npm run dev
```
- Frontend: `http://localhost:5173` (or next available port such as `http://localhost:5174` if `5173` is already occupied; check Vite terminal output and ensure `CORS_ORIGIN` includes the active origin)
- Backend API: `http://localhost:5000/api/v1` (Health check: `GET /api/v1/health`)

---

## Seed Data & Demo Accounts

All seeded users and companies are **100% fictional** for assessment demonstration:

- **Platform Super Admin** (Mode: `Super Admin`):
  - Email: `superadmin@taskflow-demo.local` | Password: `SuperAdmin!2026`
- **Company 1 — `apex-systems` (Apex Systems Inc.)** — Password for all demo users: `Password123!`
  - Company Admin: `ADM-001` (Maya Chen)
  - Manager 1: `MGR-001` (Liam Vance — Core Platform Team)
  - Manager 2: `MGR-002` (Elena Rostova — Core Platform & Design Studio)
  - Team Lead 1: `TL-001` (Noah Patel — Core Platform Team)
  - Team Lead 2: `TL-002` (Sofia Alvarez — Core Platform Team)
  - Employee 1 (Multi-Team): `EMP-001` (Marcus Reed — Employee in Core Platform, **Team Lead** in Design Studio)
  - Employee 2: `EMP-002` (Chloe Kim — Employee in both teams)
- **Company 2 — `horizon-biolabs` (Horizon BioLabs)** — Password: `Password123!`
  - Company Admin: `ADM-001` (Dr. Arthur Wells) | Employee: `EMP-001` (Priya Nair)
- **Pending Registration:** `Vanguard Logistics` (`vanguard-logistics`) awaiting Super Admin approval.

---

## Running Automated Tests & Builds

```bash
# Run backend P0 security, tenant isolation, concurrency & workflow integration tests
npm run test:server

# Run frontend component tests (Vitest + Testing Library)
npm run test:client

# Run all tests
npm test

# Production build check for frontend
npm run build
```

---

## Screenshots

Verified screenshots captured from the running application are stored in `screenshots/`:

- `screenshots/01-login-glassmorphism.png` — Dual-mode Login & Demo Quick-Fill
- `screenshots/02-dashboard-dark-theme.png` — Dark Glassmorphism Workspace Dashboard
- `screenshots/03-projects-dark-theme.png` — Projects Workspace (Dark Theme)
- `screenshots/04-projects-light-theme.png` — Projects Workspace (Light Pastel Glass Theme)
- `screenshots/05-project-details-health.png` — Project Details & Semicircular Health Gauge
- `screenshots/06-tasks-kanban-dark.png` — Task Management Kanban Board
- `screenshots/07-task-details-drawer.png` — Task Details Slide-Over Drawer & Submissions
- `screenshots/08-team-reports-approval.png` — Team Reports & Manager Approval Queue
- `screenshots/09-analytics-dashboard.png` — Operational Analytics & Formula Definitions
- `screenshots/10-platform-super-admin.png` — Platform Super Admin Registration Queue

---

## Known Limitations & Future Improvements

- **Local Storage / In-Memory Dev Option:** File attachment binaries are represented as deliverable links/notes rather than cloud object storage (S3/GCS); binary upload scanning is planned for P2.
- **Email Delivery:** Account setup and temporary passwords are displayed in provisioning confirmation responses rather than dispatched via SMTP/SendGrid.
- **Future Enhancements (P2):** Real-time WebSocket updates, external email digests, CSV/PDF report exports, and CI/CD deployment manifests.

---

## AI Development & Code0 Assessment Log

- Primary coding implementation was built and verified with iterative security, concurrency, accessibility, and QA checkpoints.
- **Note on Assessment Review Activities:** Per local development guidelines, optional external VS Code extension review checks may be performed independently in VS Code. Suggested areas to review:
  1. Security review of `server/src/middleware/auth.js` and `server/src/utils/permissions.js` for IDOR and multi-tenant isolation gaps.
  2. Concurrency & state-transition audit of `server/src/controllers/teamReportController.js`.
  3. Accessibility & responsive CSS review of `client/src/styles/theme.css` and `client/src/components/TaskDetailsDrawer.jsx`.
