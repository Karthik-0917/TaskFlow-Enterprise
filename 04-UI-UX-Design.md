# TaskFlow Enterprise — UI/UX Design Specification

> **Document Status:** Reconstructed Project Specification (grounded in `client/src/styles/theme.css`, `client/src/components/*`, `client/src/layouts/WorkspaceLayout.jsx`, `client/src/pages/*`, and `screenshots/`).

## 1. Visual Direction & Design System

TaskFlow Enterprise implements a **frosted glassmorphism** enterprise SaaS interface supporting both **Dark** (default) and **Light** themes via CSS custom properties in `client/src/styles/theme.css` (`:root` and `[data-theme="light"]`).

### Core Visual Tokens
- **Brand & Accent Palette:** Primary violet (`--accent-violet: #7c3aed`, `--accent-violet-hover`) paired with accessible cyan (`--accent-cyan`: `#06b6d4` dark / `#0369a1` light).
- **Semantic Status Text Tokens:** `--text-success` (`#34d399` dark / `#047857` light), `--text-danger` (`#fb7185` dark / `#be123c` light), `--text-info` (`#38bdf8` dark / `#0369a1` light).
- **Glass Surfaces & Borders:** `--glass-workspace`, `--glass-card`, `--glass-sidebar`, `--border-glass`, `--input-bg`, `--shadow-soft`, `--shadow-card`.
- **Focus Visibility:** `:focus-visible` outlines using `2px solid var(--accent-cyan)` with `2px` offset.

## 2. Implemented Screens (`client/src/pages/` — 16 Pages)

1. `LoginPage.jsx` (`/login`) — Dual Workspace / Super Admin login with Demo Quick-Fill panel.
2. `RegisterCompanyPage.jsx` (`/register-company`) — Public company onboarding form.
3. `ForcePasswordChangePage.jsx` (`/force-password-change`) — Mandatory first-login password update.
4. `DashboardPage.jsx` (`/dashboard`) — Role-scoped KPI cards, Task Manager, 7-day Activity Throughput chart, Project Progress, Completion Ring, and Recent Activity (admin/manager only).
5. `ProjectsPage.jsx` (`/projects`) — Grid/List project workspace with filters, search, creation modal, and pagination.
6. `ProjectDetailsPage.jsx` (`/projects/:id`) — Project health gauge, edit/archive controls, team/user membership management, and task list with error recovery.
7. `TasksPage.jsx` (`/tasks`) — Table, Kanban, and Calendar task views, task creation modal, filters, and pagination.
8. `SubmissionsPage.jsx` (`/submissions`) — Revision-tracked submissions feed with server-gated Team Lead review actions and pagination.
9. `TeamReportsPage.jsx` (`/reports`) — Draft/revision editing, submission, Manager approval/revision confirmations, `409` conflict handling, and traceable amendments.
10. `OrganizationPage.jsx` (`/admin/organization`, `/teams`) — Departments, Teams, and multi-team role membership management.
11. `AdminUsersPage.jsx` (`/admin/users`) — Employee provisioning, profile/ID editing, and activation/deactivation confirmations.
12. `AnalyticsPage.jsx` (`/analytics`) — Operational status/priority charts, project progress, and transparent metric formulas.
13. `AuditLogsPage.jsx` (`/audit-logs`, `/platform/audit-logs`) — Resource-type/action filtered audit history with pagination.
14. `SettingsPage.jsx` (`/settings`) — Appearance (Dark/Light), Profile, Password Change, and Company Workspace (including Timezone selector).
15. `PlatformRegistrationsPage.jsx` (`/platform/registrations`) — Pending registration review queue and credential modal.
16. `PlatformCompaniesPage.jsx` (`/platform/companies`) — Company provisioning, status toggles, and safe company details inspection modal.

## 3. Shared UI Components (`client/src/components/` & `utils/`)

- `BrandLogo.jsx` + `client/public/{brand-logo-dark,brand-logo-light,brand-mark,favicon}.svg` — Original geometric TF workflow mark and wordmark.
- `NotificationPopover.jsx` — React Portal popover (`z-index: 300`) integrated with `overlayStack.js`, Escape/outside-click dismissal, viewport clamping, read/unread visual state, mark-all-read, and record navigation.
- `ModalDialog.jsx` & `ConfirmDialog.jsx` — Portal dialogs managed by `overlayStack.js` with focus trap, `inert` background isolation, topmost-only Escape dismissal, and focus restoration.
- `TaskDetailsDrawer.jsx` — Slide-over drawer for scope editing, reassignment, status/progress updates, notes, and work submission.
- `PaginationBar.jsx` — Server-driven pagination controls (`page`, `totalPages`, `total`).
- `LoadingSkeleton.jsx` — `SkeletonBlock`, `DashboardSkeleton`, `CardGridSkeleton`, `TableSkeleton` (`role="status"`, `aria-busy="true"`).
- `Charts.jsx` — `GlassBarChart`, `CompletionRing`, `RadialRingGauge`, `SemicircleHealthGauge`.
- `StatusChip.jsx` — Accessible status/priority chips and circular `AvatarInitials`.

## 4. Motion System, Accessibility & Responsive Breakpoints

- **Timing Tokens (`theme.css`):** `--motion-page: 190ms cubic-bezier(0.22, 1, 0.36, 1)`, `--motion-overlay: 200ms cubic-bezier(0.22, 1, 0.36, 1)`, `--transition-fast: 150ms cubic-bezier(0.22, 1, 0.36, 1)`.
- **Transitions:** Route-keyed `.page-transition` (`190ms`), `.btn:active:not(:disabled)` scale (`0.98`), `.glass-card` hover elevation, `.modal-panel` / `.drawer-panel` / `.notif-popover` / `.toast-item` entrance animations, `.nav-item:hover`, `.chart-bar` hover highlight, and `.skeleton-block` shimmer.
- **Reduced Motion:** `@media (prefers-reduced-motion: reduce)` zeroes animation/transition durations and disables `transform` translations/scales across pages, overlays, cards, buttons, bars, and skeletons.
- **Responsive Breakpoints:** Verified at `390px` (mobile drawer, stacked `.form-grid-2`/`.form-grid-3`, wrapping headers), `768px` (tablet), and `1280px` / `1440px` (desktop).
- **References:** Apple HIG Motion & Accessibility, W3C WCAG 2.2 Technique C39 (`prefers-reduced-motion`), web.dev Motion Accessibility.
