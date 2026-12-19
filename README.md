# TaskFlow Enterprise

**Multi-Tenant MERN SaaS Platform for Project Delivery, Work Submissions, Team Lead Reviews, and Atomic Team Report Approvals**

[![React](https://img.shields.io/badge/React-18.3-61DAFB?style=flat-square&logo=react&logoColor=000)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-6.4.6-646CFF?style=flat-square&logo=vite&logoColor=fff)](https://vite.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-22.x-339933?style=flat-square&logo=nodedotjs&logoColor=fff)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4.21-000000?style=flat-square&logo=express&logoColor=fff)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%208.9-47A248?style=flat-square&logo=mongodb&logoColor=fff)](https://mongoosejs.com/)
[![Validation](https://img.shields.io/badge/Validation-Zod%203.24-3E67B1?style=flat-square)](https://zod.dev/)
[![Tests](https://img.shields.io/badge/Tests-66%20Verified%20(40%20API%20%2B%2026%20UI)-10B981?style=flat-square)](#verified-testing-results)

Enterprise-oriented, full-stack multi-tenant SaaS application. A full-stack, multi-tenant SaaS platform for enterprise project management, team collaboration, task tracking, work submissions, approval workflows, and operational analytics. Built with the MERN stack, featuring five-role access control, tenant isolation, and concurrency-safe workflows.

---

## Table of Contents

- [Project Overview](#project-overview)
- [Technology Stack](#technology-stack)
- [Core Features & Five-Role RBAC](#core-features--five-role-rbac)
- [System Architecture](#system-architecture)
- [Screenshots](#screenshots)
- [Installation & Local Setup](#installation--local-setup)
- [Security & Demo Environment Guidance](#security--demo-environment-guidance)
- [Verified Testing Results](#verified-testing-results)
- [Limitations & Future Improvements](#limitations--future-improvements)
- [Project Documentation](#project-documentation)
- [AI-Assisted Development & Code0 Experience](#ai-assisted-development--code0-experience)

---

## Project Overview

Built as a complete full-stack multi-tenant application, TaskFlow Enterprise separates platform governance from isolated company workspaces:

- **Multi-Company Tenant Isolation:** Every business collection scopes queries and indexes by server-derived `companyId`, preventing cross-tenant reads or mutations.
- **Five Distinct Roles:** Platform Super Admin, Company Admin, Manager, Team Lead, and Employee, combined with flexible team-specific and project-specific roles.
- **Projects, Tasks & Atomic Sequencing:** Full project lifecycles (`planned`, `active`, `on_hold`, `completed`, `archived`), Table/Kanban/Calendar task views, slide-over task drawer, blocker reasons, and concurrency-safe incremental task codes (`<PROJECT_CODE>-<seq>`).
- **Submissions & Review Revisions:** Assigned employees submit revisioned deliverables (`revisionNumber: 1, 2, ...`) with `http:`/`https:` link validation, optional company-enforced deliverable links (`requireSubmissionLinks`), and Team Lead approval or revision feedback loops.
- **Concurrent Team Report Approvals:** Team Leads author and submit team reports with timezone-aware metric snapshots; any authorized Manager for that team can decide once via atomic `findOneAndUpdate`, returning `HTTP 409 Conflict` on stale or competing decisions.
- **Analytics, Notifications & Audit Trails:** Recipient-isolated in-app notifications, sanitized `AuditLog` tracking, company-timezone analytics, and persistent Light/Dark themes.

---

## Technology Stack

| Layer | Technologies & Actual Package Versions |
| :--- | :--- |
| **Frontend** | React (`^18.3.1`), Vite (`^6.0.7`), React Router DOM (`^6.28.2`), Axios (`^1.7.9`), Lucide React (`^0.469.0`), Custom Glassmorphism CSS (`client/src/styles/theme.css`) |
| **Backend** | Node.js (`v22.20.0`, `v18+` supported), Express (`^4.21.2`), Zod (`^3.24.1`), Helmet (`^8.0.0`), CORS (`^2.8.5`), Express Rate Limit (`^7.5.0`), Cookie Parser (`^1.4.7`), Morgan (`^1.10.0`), `dotenv` (`^16.4.7`) |
| **Database & ODM** | MongoDB (Atlas or local `mongod`), Mongoose (`^8.9.5`) |
| **Authentication** | `jsonwebtoken` (`^9.0.2`), `bcryptjs` (`^2.4.3`), `HttpOnly` `SameSite=Lax` cookies, dual user (`tv`) and per-company membership (`mtv`) token-version revocation |
| **Testing & Tooling** | Node built-in test runner (`node --test`), Supertest (`^7.0.0`), `mongodb-memory-server` (`^10.1.4`), Vitest (`^2.1.8`), React Testing Library (`^16.1.0`), `jsdom` (`^25.0.1`), `concurrently` (`^9.1.2`) |

---

## Core Features & Five-Role RBAC

### Role & Permission Matrix

| Role | Scope | Core Capabilities & Access Boundaries |
| :--- | :--- | :--- |
| **Platform Super Admin** | Platform-wide (`pm: true`) | Reviews, approves (with rollback/transaction safety), or rejects company registrations; manually provisions companies; manages company status (`active`, `suspended`, `deactivated`); inspects safe operational counts and `/platform/audit-logs`. **Blocked** from private tenant projects, tasks, submissions, and reports. |
| **Company Admin** | Single Tenant (`company_admin`) | Configures workspace profile, timezone, Employee ID prefix, and `requireSubmissionLinks` policy; provisions and activates/deactivates users; manages Departments, Teams, and Team Memberships; holds full oversight across company projects, tasks, submissions, team reports, and `/audit-logs`. |
| **Manager** | Company + Managed Teams/Projects | Creates and oversees projects where assigned as owner, direct project manager, or team manager; approves/requests revisions on pending Team Reports (`409` concurrency guard); views analytics and company audit history (`company_admin` / company `manager`). |
| **Team Lead** | Led Teams & Direct Project Leads | Creates, assigns, and updates tasks inside authorized team/project scopes (`canManageTasks`); reviews employee submissions within team scope or direct-lead null-team projects (never self-review); drafts, edits, submits, and opens amendments for Team Reports. |
| **Employee** | Assigned Projects & Tasks | Views accessible projects and assigned tasks; updates execution statuses (`todo`, `in_progress`, `blocked`) and progress percentages; posts progress notes; submits work revisions (`assignedTo` only); views **only own** submissions (horizontal IDOR protected). |

### Multi-Tenant Isolation & Flexible Team Memberships

- **Tenant Boundary:** Every workspace request passes through `authenticate` and `requireCompanyContext`, binding `req.auth.companyId` and `req.auth.membership` from the database rather than request payloads. Deactivating a user's membership in Company A increments only that membership's `tokenVersion` (`mtv`), revoking Company A tokens without breaking active sessions in Company B.
- **Flexible Team Structure:** A team may contain multiple Managers, multiple Team Leads, and multiple Employees, and a single user can hold different `teamRole` values across different teams (for example, `employee` in Company/Team A and `team_lead` in Team B). Ending a membership soft-deactivates it (`status: 'inactive'`, `endedAt`) so historical tasks, submissions, and reviews remain intact.
- **Project Capability Consistency (`permissions.js`):** Project management (`canManageProject`) requires project ownership, direct `owner`/`manager` project membership, or active `manager` team role on a linked team—preventing contributor-only or employee-level assignments from granting project archival or membership edits.

---

## System Architecture

```mermaid
flowchart LR
    UI["React 18 Frontend (Vite 6 SPA)"] -->|"JSON REST + HttpOnly Cookie (/api/v1)"| API["Express 4 REST API (CORS + Helmet + Rate Limit)"]
    API -->|"JWT + User tv + Membership mtv"| AUTH["Authentication & Tenant Middleware (auth.js + permissions.js)"]
    AUTH -->|"Zod Request Schemas"| CTRL["10 Domain Controllers (Atomic Transitions + Audit + Notify)"]
    CTRL -->|"Mongoose 8 ODM (16 Schemas)"| DB[("MongoDB Atlas / MongoMemoryServer")]
```

### Key Security & Data-Flow Principles

- **Zero Client-Trusted Authority:** `companyId`, `userId`, `role`, and `teamMemberships` are always resolved server-side from verified JWTs and live MongoDB state (`Company.status === 'active'`, `CompanyMembership.status === 'active'`).
- **Atomic Concurrency Guarantees:**
  - `Project.taskSeq` uses atomic `$inc` with legacy `$max` suffix recovery to avoid duplicate `taskCode` collisions.
  - `createSubmission` atomically transitions `Task` from non-under-review states before inserting the `Submission` (rolling back `Task` status if insertion fails).
  - `TeamReport` approvals use conditional `findOneAndUpdate({ _id, companyId, status: 'pending_review', revisionNumber })` so competing decisions return `HTTP 409 Conflict`.
  - `approveRegistration` and `createManualCompany` protect provisioning via MongoDB transactions on replica sets/Atlas or staged compensating rollback on standalone instances.
- **Strict Input & Output Hygiene:** Calendar-only date parsing against the company's IANA timezone (`server/src/utils/dates.js`), strict `http:`/`https:` protocol filtering (`server/src/utils/urls.js`) on deliverable links and company logos, and automatic key redaction in `AuditLog` metadata (`server/src/utils/audit.js`).

---

## Screenshots

| View | Preview | View | Preview |
| :--- | :---: | :--- | :---: |
| **Dual-Mode Login (Glassmorphism)** | ![Dual-Mode Login](./screenshots/01-login-glassmorphism.png) | **Workspace Dashboard (Dark Theme)** | ![Workspace Dashboard Dark](./screenshots/02-dashboard-dark-theme.png) |
| **Projects Portfolio (Dark Theme)** | ![Projects Dark Theme](./screenshots/03-projects-dark-theme.png) | **Projects Portfolio (Light Theme)** | ![Projects Light Theme](./screenshots/04-projects-light-theme.png) |
| **Project Details & Health Gauge** | ![Project Details Health](./screenshots/05-project-details-health.png) | **Task Kanban Board (Dark Theme)** | ![Task Kanban Dark](./screenshots/06-tasks-kanban-dark.png) |
| **Task Details Drawer & Submissions** | ![Task Details Drawer](./screenshots/07-task-details-drawer.png) | **Team Reports & Approval Queue** | ![Team Reports Approval](./screenshots/08-team-reports-approval.png) |
| **Operational Analytics** | ![Operational Analytics](./screenshots/09-analytics-dashboard.png) | **Platform Super Admin Queue** | ![Platform Super Admin](./screenshots/10-platform-super-admin.png) |

---

## Installation & Local Setup

### Prerequisites
- **Node.js** `v18+` (verified on `v22.20.0`)
- **npm** `v9+` (verified on `v10.9.3`)
- **MongoDB** (MongoDB Atlas cluster or local `mongod`; optional in-memory mode available via `USE_IN_MEMORY_DB=true` for ephemeral local preview)

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Variables
Copy the backend environment template [server/.env.example](./server/.env.example) to `server/.env` and populate your own values (never commit `server/.env`):

- `PORT=5000`
- `NODE_ENV=development`
- `MONGODB_URI=` your own MongoDB Atlas or local connection string targeting `/taskflow_enterprise`
- `USE_IN_MEMORY_DB=false` (set `true` only if running without a persistent MongoDB database)
- `AUTO_SEED_IF_EMPTY=false` (set `true` only when you want an empty local dev database seeded automatically)
- `JWT_SECRET=` a strong random secret (required when `NODE_ENV=production`)
- `CORS_ORIGIN=http://localhost:5173,http://localhost:5174`
- `BOOTSTRAP_SUPER_ADMIN_EMAIL` / `BOOTSTRAP_SUPER_ADMIN_PASSWORD`: configure unique local bootstrap credentials in `server/.env` before seeding (required when `NODE_ENV=production`)
- `DEMO_SEED_PASSWORD`: required in `server/.env` (min 8 characters) when explicitly invoking `npm run seed` or `npm run seed:reset`

`client/.env` is optional for local development because [client/vite.config.js](./client/vite.config.js) proxies `/api` requests to `http://localhost:5000`. If deploying frontend and backend on separate origins, set `VITE_API_BASE_URL` in your frontend build environment.

### 3. Optional Local Demo Seed
```bash
# Idempotent seed (only populates missing baseline entities; safe to re-run)
npm run seed

# Destructive local reset for ephemeral/dev environments ONLY (drops collections and re-seeds)
npm run seed:reset
```

### 4. Run Backend & Frontend Servers
```bash
npm run dev
```
- **Frontend SPA:** `http://localhost:5173` (or `http://localhost:5174` if `5173` is already in use; verify terminal output)
- **Backend REST API:** `http://localhost:5000/api/v1`
- **Health Check:** `GET http://localhost:5000/api/v1/health` (`HTTP 200` returning `{ "success": true, "data": { "status": "ok", "service": "taskflow-enterprise-api", "timestamp": "..." } }`)

### 5. Run Tests & Production Build
```bash
# Run both suites
npm test

# Individual suites (isolated MongoMemoryServer / jsdom)
npm run test:server
npm run test:client

# Frontend Vite production build
npm run build
```

---

## Security & Demo Environment Guidance

- **No Secrets or Hardcoded Demo Passwords:** `.env`, `**/.env`, `.env.*`, `*.bak`, `node_modules/`, and `dist/` are excluded via [.gitignore](./.gitignore). Only placeholder templates appear in [server/.env.example](./server/.env.example), and zero shared demo passwords are hardcoded in backend or frontend source code.
- **Environment-Configured Demo Seed Credentials ([server/src/utils/seed.js](./server/src/utils/seed.js)):** Demo user seeding requires `DEMO_SEED_PASSWORD` (minimum 8 characters) to be explicitly configured in `server/.env`. If `DEMO_SEED_PASSWORD` or `BOOTSTRAP_SUPER_ADMIN_PASSWORD` is missing when seeding is invoked, seeding fails safely with a clear error message rather than falling back to a publicly known password.
- **Protected Bootstrap Configuration ([server/src/config/env.js](./server/src/config/env.js)):** Production mode (`NODE_ENV=production`) requires both `JWT_SECRET` and `BOOTSTRAP_SUPER_ADMIN_PASSWORD` (minimum 8 characters) at startup and rejects missing values with no unsafe default credentials.
- **Environment-Scoped Login Quick-Fill ([client/src/pages/LoginPage.jsx](./client/src/pages/LoginPage.jsx)):** The `"Try a demo account"` modal is gated behind `import.meta.env.DEV`, strips fixed demo passwords from source and `npm run build` production bundles, and pre-fills only local account identifiers unless an optional local developer `.env.local` override is supplied.
- **Safe Database & Credential Rotation Policy:** Never run `npm run seed:reset` against shared, Atlas, or production databases, as `--reset` drops and rebuilds collections. If an existing persistent database (such as an earlier local or Atlas setup) was seeded before this update, rotate those account passwords manually as a separate administrative security action.

---

## Verified Testing Results

*(Snapshot of the latest completed local verification cycle executed prior to repository publication—not live automated CI status.)*

| Verification Check | Command / Target | Result |
| :--- | :--- | :--- |
| **Backend Integration & DB Suite** | `npm test --prefix server` (`MongoMemoryServer`) | **40 passed, 0 failed, 0 skipped** (`10` suites) |
| **Frontend Component & Regression Suite** | `npm test --prefix client` (`Vitest` + `Testing Library`) | **26 passed, 0 failed, 0 skipped** (`2` files, `0` warnings) |
| **Frontend Production Build** | `npm run build --prefix client` (`Vite v6.4.6`) | **Passed** (`1673` modules transformed) |
| **Five-Role Smoke Verification** | Live browser (`Platform Super Admin`, `Company Admin`, `Manager`, `Team Lead`, `Employee`) | **Passed** (role nav, route guards, tenant isolation) |
| **Responsive Browser Verification** | Live browser (`1440x900` desktop & `390x844` mobile) | **Passed** (`0` console errors, `0` horizontal overflow) |

---

## Limitations & Future Improvements

### Implemented vs. Planned
- **Deliverable Attachments:** Deliverable references currently use validated `http:`/`https:` URLs (`deliverableLinks`) and notes; **binary file upload & cloud object storage (S3/GCS)** is not implemented.
- **Email Notifications:** Provisioned temporary credentials and status alerts are surfaced in API/UI workflows and in-app notifications; **SMTP / transactional email delivery** is planned.
- **Real-Time Transport:** Notifications and dashboards fetch via REST requests; **WebSocket/SSE push updates** are planned.
- **Exports & CI/CD:** Team reports and analytics render in-app; **CSV/PDF exports** and **automated GitHub Actions CI workflows** are planned future enhancements.

---

## Project Documentation

Detailed technical specifications live alongside the source code:
- [01-PRD.md](./01-PRD.md) — Product requirements & role responsibilities
- [02-Feature-Specification.md](./02-Feature-Specification.md) — Functional specifications
- [03-User-Workflows.md](./03-User-Workflows.md) — End-to-end operational workflows
- [04-UI-UX-Design.md](./04-UI-UX-Design.md) — Visual & accessibility design rules
- [05-Database-Design.md](./05-Database-Design.md) — 16 Mongoose models, indexes & relations
- [06-API-Specification.md](./06-API-Specification.md) — 64 REST endpoints & envelopes
- [07-Technical-Architecture.md](./07-Technical-Architecture.md) — Middleware & overlay architecture
- [08-Testing-Strategy.md](./08-Testing-Strategy.md) — Automated test suites & boundaries
- [09-Agent-Instructions.md](./09-Agent-Instructions.md) — Engineering & safety conventions

---

## AI-Assisted Development & Code0 Experience

### A. AI-Assisted Development

This project was developed with assistance from **Antigravity** across iterative implementation, troubleshooting, and verification workflows, including:

- Full-stack application implementation.
- React frontend development.
- Node.js and Express backend development.
- MongoDB integration.
- Authentication and role-based access control.
- Multi-tenant security implementation.
- API development and validation.
- Debugging and refactoring.
- Automated testing and browser-based verification.
- Documentation improvements.

### B. Code0 Extension Attempt

- The **Code0 VS Code Extension** ([frigga.code0](https://marketplace.visualstudio.com/items?itemName=frigga.code0)) was identified as the required AI development extension in the assessment instructions.
- An attempt was made to install and authenticate the extension during development.
- Authentication issues prevented successful access and normal operation of the extension.
- Consequently, Code0 could not be reliably used for implementation, debugging, testing, or refactoring activities.
- No Code0-generated code or successful Code0 development activities are claimed in this repository.

### C. Independent Verification

AI-assisted implementation was reviewed through automated testing, code review, production build checks, and browser-based verification.

- Backend integration and database testing.
- Frontend component and regression testing.
- Production build verification.
- API validation and error-handling checks.
- Role-based access and tenant-isolation checks.
- Browser-based functional and responsive verification.
- Security-related source-code review.

Verified results documented in [Verified Testing Results](#verified-testing-results):

- **Backend:** 40 tests passed.
- **Frontend:** 26 tests passed.
- **Production build:** passed.
- **Five-role smoke verification:** passed.
- **Responsive browser verification:** passed.

### D. Development Tool Transparency

All AI-assisted code and documentation changes were reviewed and validated through automated test suites, production build checks, and live browser-based verification. I recognize the responsibility to understand, validate, and independently explain the application's architecture, security model, and implementation details.
