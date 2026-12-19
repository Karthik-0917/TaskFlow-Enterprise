# TaskFlow Enterprise — Product Requirements Document (PRD)

> **Document Status:** Reconstructed Project Specification (reconstructed from existing codebase, `README.md`, Mongoose models, Express routes, React pages, automated tests, and `screenshots/`). This is not claimed to be the verbatim original file.

## 1. Product Vision & Scope

**TaskFlow Enterprise** is a multi-company SaaS project management, task tracking, employee work submission, Team Lead review, and Manager team-report approval platform built on the MERN stack (MongoDB, Express.js, React.js, Node.js).

### Core Product Goals
1. **Multi-Company Tenant Isolation:** Allow multiple organizations to operate concurrently on a shared platform while strictly isolating each company's private workspace data (`companyId` scoping across queries, routes, and indexes).
2. **Dual Company Onboarding:** Support public company self-registration (`pending` → Platform Super Admin approval/rejection) alongside manual company provisioning by Platform Super Admin.
3. **Flexible Organizational Hierarchy:** Support optional Departments, Teams, and multi-team memberships where a user may hold different team-specific roles (`manager`, `team_lead`, `employee`) across teams, and multiple Managers and Team Leads may belong to the same team.
4. **Traceable Work & Approval Lifecycles:** Separate task execution status from work submission revisions, Team Lead reviews, and Manager team-report approvals with immutable audit trails.
5. **Premium Glassmorphism Experience:** Deliver a consistent Light/Dark translucent glassmorphism workspace across desktop, tablet, and mobile viewports.

## 2. User Roles & Intended Responsibilities

| Role | Scope | Implemented Responsibilities |
| :--- | :--- | :--- |
| **Platform Super Admin** | Platform-wide | Review/approve/reject `CompanyRegistration` requests, manually provision companies, activate/suspend/deactivate companies, inspect safe company metadata, view platform audit logs. **Strictly blocked** from private company work content (projects, tasks, submissions, team reports). |
| **Company Admin** | Single Company | Manage company profile/settings (including workspace timezone), create/edit/deactivate employee accounts and Employee IDs, assign company roles, manage Departments, Teams, and Team Memberships, manage projects, view company audit logs. |
| **Manager** | Company + Authorized Teams/Projects | **Company-level `manager`:** Create/manage projects (`createProject`), oversee assigned teams and projects, monitor operational analytics, view company audit logs (`GET /api/v1/audit-logs`, `recentActivities`), and review/approve Team Reports (`409` on concurrent conflicts) in authorized teams. **Team-level `manager` (`TeamMembership`):** Can also create projects (`hasAnyTeamRole(req.auth, ['manager'])`), manage tasks/projects in assigned teams, and approve Team Reports for their led teams — without gaining company-wide `/audit-logs` or company-wide `recentActivities` access unless also holding company-level `manager` or `company_admin`. |
| **Team Lead** | Company + Led Teams / Direct Project Leads | Create/assign tasks within authorized teams/projects, review employee work submissions (`approved` or `revision_requested` with mandatory feedback; no self-approval), prepare, edit, submit, and open amendments for Team Reports. |
| **Employee** | Assigned Projects & Tasks | View assigned projects/tasks, update permitted task status (`todo`, `in_progress`, `blocked`) and progress, add progress notes, submit work revisions with notes/links, respond to revision requests. Cannot self-approve or elevate roles. |

## 3. Implementation Status Matrix

| Requirement Area | Status | Evidence |
| :--- | :--- | :--- |
| Dual company onboarding & status lifecycle | **Implemented & Verified** | `registrationRoutes.js`, `platformRoutes.js`, `PlatformRegistrationsPage.jsx`, `api.test.js` |
| Multi-tenant `companyId` isolation & `mtv` revocation | **Implemented & Verified** | `auth.js`, `permissions.js`, `api.test.js` |
| Flexible multi-team & hybrid role memberships | **Implemented & Verified** | `TeamMembership.js`, `organizationController.js`, `permissions.js`, `api.test.js` |
| Projects, tasks, atomic `taskCode` & Drawer | **Implemented & Verified** | `projectController.js`, `taskController.js`, `TaskDetailsDrawer.jsx` |
| Work submissions & Team Lead review revisions | **Implemented & Verified** | `Submission.js`, `Review.js`, `submissionController.js`, `SubmissionsPage.jsx` |
| Team reports & atomic `409` Manager approval | **Implemented & Verified** | `TeamReport.js`, `ReportReview.js`, `teamReportController.js`, `TeamReportsPage.jsx` |
| Operational analytics, notifications & audit logs | **Implemented & Verified** | `activityController.js`, `NotificationPopover.jsx`, `AuditLogsPage.jsx`, `AnalyticsPage.jsx` |
| Persistent MongoDB Atlas verification | **Implemented & Verified** | Supported in `server/src/config/db.js` & `db.test.js`; Atlas development mode uses `USE_IN_MEMORY_DB=false` (`taskflow_enterprise`) while automated tests use isolated `USE_IN_MEMORY_DB=true` (`MongoMemoryServer`) |
| Deliverable binary file upload / SMTP email | **Deferred / Planned (P2)** | Represented as deliverable links and provisioning confirmation responses (`README.md`) |

## 4. Cross-References
- Feature specifications: [02-Feature-Specification.md](./02-Feature-Specification.md)
- End-to-end workflows: [03-User-Workflows.md](./03-User-Workflows.md)
- Visual & interaction design: [04-UI-UX-Design.md](./04-UI-UX-Design.md)
- Database schemas: [05-Database-Design.md](./05-Database-Design.md)
- REST API contracts: [06-API-Specification.md](./06-API-Specification.md)
