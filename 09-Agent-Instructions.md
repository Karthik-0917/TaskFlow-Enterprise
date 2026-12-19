# TaskFlow Enterprise — Agent Instructions

> **Document Status:** Reconstructed Project Specification (grounded in verified repository conventions, security boundaries, and operational safety rules).

## 1. Core Preservation Rules
1. **Inspect Before Editing:** Read the exact target controllers, routes, validators, models, and UI components before making changes.
2. **Preserve Architecture & Approved UI:** Keep the Express/Mongoose layered backend, `/api/v1` envelope, and Light/Dark glassmorphism React UI (`client/src/styles/theme.css`). Do not introduce unrelated modules or broad refactors.
3. **Avoid Duplicate Logic:** Reuse centralized helpers (`permissions.js`, `dates.js`, `audit.js`, `errors.js`, `overlayStack.js`, `LoadingSkeleton.jsx`, `PaginationBar.jsx`).

## 2. Security & Multi-Tenant Rules
- **Never Trust Client Tenant/Role Fields:** Always derive `companyId`, `userId`, and memberships from `req.auth` populated by `authenticate` and `requireCompanyContext`.
- **Distinguish Company vs Team vs Project Roles:** Evaluate team actions via `isTeamRole` / `getUserTeamContext` and project actions via `resolveProjectAccess` — never treat a team-specific role as company-wide authority.
- **Preserve Platform Isolation:** `requirePlatformSuperAdmin` routes must never expose private company tasks, submissions, or team reports.
- **Protect Secrets:** Never log, print, commit, or copy real values from `.env` files (`MONGODB_URI`, `JWT_SECRET`, passwords, or tokens). Keep `**/.env` in `.gitignore`.

## 3. Data Integrity & Concurrency Rules
- **Atomic State Transitions:** Keep atomic `findOneAndUpdate` guards on `TeamReport` decisions (`{ _id, companyId, status: 'pending_review', revisionNumber }`), `CompanyRegistration` approvals (`status: 'pending'`), and `Project.taskSeq` `$inc` allocation.
- **Timezone Consistency:** Use `resolveTimeZone`, `getCompanyTodayUTC`, `toDateOnlyUTC`, and `toTimeZoneDateKey` from `server/src/utils/dates.js` for all company-calendar comparisons.

## 4. Verification, Git & Filesystem Safety Rules
- **Regression Tests Required:** Every bug fix or authorization change must include targeted automated tests (including negative authorization tests) without weakening existing assertions.
- **Evidence-Based Reporting:** Never fabricate test outputs, screenshots, Atlas persistence checks, or Code0 logs.
- **Git & Filesystem Safety:**
  - Never push to GitHub without explicit user authorization.
  - **CRITICAL WINDOWS SAFETY RULE:** Never use `git worktree` combined with NTFS directory junctions (`mklink /J`), and never rely on `file:..` self-referential dependencies inside `node_modules`, as recursive deletion (`git worktree remove` / `rm -rf`) can traverse junctions back into the main project directory.
