# TaskFlow Enterprise — Testing Strategy

> **Document Status:** Reconstructed Project Specification (grounded in `server/tests/api.test.js`, `server/tests/db.test.js`, `client/src/test/App.test.jsx`, and `package.json` scripts).

## 1. Test Tooling & Execution Commands

- **Backend (`npm test --prefix server` / `npm run test:server`):** Node.js built-in test runner (`node --test tests/*.test.js`) with `supertest` and isolated `mongodb-memory-server` instances.
- **Frontend (`npm test --prefix client` / `npm run test:client`):** Vitest + React Testing Library + `jsdom` (`client/src/test/setup.js`).
- **Frontend Production Build (`npm run build --prefix client`):** Vite 6 production bundle verification.

## 2. Existing Test Suites

### Backend Integration & Security (`server/tests/api.test.js` — 7 suites)
1. **Company Onboarding & Lifecycle:** Self-registration validation, single-use approval (`409` duplicate check), forced temporary password change, manual company creation & suspension blocking.
2. **Authentication, Permissions & Tenant Isolation:** Generic `401` on bad credentials, Employee role-escalation block, Platform Super Admin isolation from private company work, cross-company read/write isolation.
3. **Flexible Team Structure, Submissions & Review Loop:** Multi-team distinct roles and unauthorized/self-review prevention.
4. **Team Reports & Concurrent Manager Approval:** First-valid Manager decision wins (`409` on concurrent conflict), historical task preservation on membership end, CORS preflight checks, registration rejection.
5. **Security & Data Integrity Hardening:** Horizontal submission IDOR (`GET /submissions/:id`, `GET /tasks/:id`), null-team isolation, membership-level `mtv` revocation across companies, registration approval rollback preserving existing users, atomic `taskCode` concurrency + sparse legacy `$max` recovery, strict calendar dates & company-timezone midnight boundaries (`UTC`, `Asia/Kolkata`, negative UTC offsets), null-team direct-lead notification scoping, and historical submission team ownership.
6. **Workflow APIs & Hybrid Role Boundaries:** Draft report editing, approved report immutability, project member removal, duplicate Employee ID `409`, audit-log filtering/RBAC, safe platform company details, and hybrid `employee` + `team_lead` directory/task creation boundaries.
7. **Analytics & Timezone Remediation (`ISS-001`, `ISS-002`, `ISS-003`):** Dashboard `recentActivities` gating, consistent `overdueTasks` snapshot across create/update/submit (`UTC`, `Asia/Kolkata`, `America/New_York`), and timezone/DST-safe 7-day `dailyThroughput` bucketing.

### Backend Persistence (`server/tests/db.test.js` — 5 tests)
- Credential masking in MongoDB URIs, placeholder Atlas URI rejection, unreachable DB error masking, idempotent seeding (`--reset` vs skip), and persistence across simulated disconnect/reconnect.

### Frontend Component & Integration Tests (`client/src/test/App.test.jsx` — 18 tests)
- Dual-mode login, `BrandLogo`, `NotificationPopover` portal behavior (Escape, outside-click, mark-read, mark-all-read, navigation), `WorkspaceLayout` notification integration, `ModalDialog`/`TaskDetailsDrawer`/`ConfirmDialog` focus trap & topmost Escape stacking, semantic table buttons, `ProjectDetailsPage` error recovery, `TeamReportsPage` draft editing & `409` conflict handling, `TaskDetailsDrawer` RBAC editing/reassignment, `AdminUsersPage`/`PlatformCompaniesPage` workflows, `LoadingSkeleton` accessibility, `SettingsPage` timezone persistence, and `SubmissionsPage` pagination & `canReview` gating.

## 3. Known Testing Gaps & Manual Verification Requirements
- **Live MongoDB Atlas Persistence:** Automated `db.test.js` uses `MongoMemoryServer` / mock URIs; real Atlas restart persistence must be verified manually with `USE_IN_MEMORY_DB=false`.
- **Linting / Type Checking:** No ESLint or TypeScript check scripts are currently configured.
- **Assistive Screen Readers & Load Testing:** Screen-reader (NVDA/JAWS) and high-volume (`>10k` docs) load tests are outside automated coverage.
