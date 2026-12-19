# TaskFlow Enterprise — User Workflows

> **Document Status:** Reconstructed Project Specification (verified against `server/src/controllers/*`, `client/src/pages/*`, and `server/tests/api.test.js`).

## 1. Company Self-Registration & Onboarding Workflow
1. Company representative visits `/register-company` and submits company name, desired slug, business email, contact details, and size (`POST /api/v1/company-registrations`).
2. Registration is stored as `status: 'pending'` in `CompanyRegistration`.
3. Platform Super Admin signs in via `/login` (`Super Admin` tab), opens `/platform/registrations`, and inspects pending requests.
4. **Approval:** Super Admin clicks Approve (`POST /api/v1/platform/registrations/:id/approve`). Backend atomically claims `pending` → `approved` (returning `409 Conflict` on duplicate approval), provisions `Company` (`active`), creates/reuses `User`, creates `CompanyMembership` (`company_admin`), and rolls back any newly created records if a provisioning step fails.
5. **Rejection:** Super Admin supplies a rejection reason (`POST /api/v1/platform/registrations/:id/reject`); no workspace is provisioned.

## 2. Employee Provisioning & First-Login Password Change
1. Company Admin opens `/admin/users` and creates an employee (`POST /api/v1/company/users`) with name, email, role, optional `departmentId`, `jobTitle`, optional custom `employeeId`, and temporary password (`mustChangePassword: true`).
2. Employee signs in at `/login` (`Workspace` tab) using Company Slug + Employee ID + temporary password.
3. ProtectedShell detects `user.mustChangePassword === true` and redirects to `/force-password-change`; backend `requirePasswordChanged` blocks all other workspace routes (`HTTP 403`) until `POST /api/v1/auth/change-password` succeeds.

## 3. Organization & Flexible Multi-Team Membership Workflow
1. Company Admin opens `/admin/organization` to create/edit/deactivate Departments and Teams.
2. Admin adds users to one or more Teams with team-specific `teamRole` (`manager`, `team_lead`, `employee`), supporting multiple Managers and multiple Team Leads per team.
3. Changing a user's team role or deactivating a team membership updates `TeamMembership` (`status: 'inactive'`, `endedAt`) without deleting historical tasks, submissions, or reviews.

## 4. Project & Task Execution Workflow
1. Company Admin or Manager creates a Project (`/projects`), assigns teams and/or direct users (`/projects/:id`), and manages project status/archival.
2. Authorized overseers (`canManageTasks`) create Tasks (`/tasks` or `/projects/:id`) with atomic `taskCode` allocation, priority, and timezone-validated due date.
3. Assigned Employee opens `TaskDetailsDrawer`, updates status (`todo` → `in_progress` or `blocked`) and `progressPercent`, and posts progress notes.

## 5. Work Submission & Team Lead Review Loop
1. Assigned Employee completes work and submits via `TaskDetailsDrawer` (`POST /api/v1/tasks/:id/submissions`) with `workSummary`, `deliverableNotes`, and `deliverableLinks`. Task transitions to `under_review` and `Submission` #1 is recorded.
2. Authorized Team Lead reviews at `/submissions` or inside `TaskDetailsDrawer` (`POST /api/v1/submissions/:id/reviews`):
   - **Request Revision:** Requires feedback comments; creates `Review` (`revision_requested`), updates submission to `revision_requested` and task to `revision_required`, and notifies the employee.
   - **Approve:** Creates `Review` (`approved`), updates submission to `approved` and task to `completed`, and notifies the employee.
3. Employee addresses feedback and submits Revision #2 (`revisionNumber: 2`); Revision #1 and its review history remain intact.

## 6. Team Report Preparation & Concurrent Manager Approval
1. Team Lead opens `/reports` and creates a `draft` report (`POST /api/v1/team-reports`) for a led team and date period; backend captures `metricsSnapshot` in the company timezone.
2. Team Lead may edit (`PATCH /api/v1/team-reports/:id`) while `draft` or `revision_requested`, then submits (`POST /api/v1/team-reports/:id/submit`) to transition to `pending_review`.
3. Authorized Managers of that team view the report and submit `approved` or `revision_requested` (`POST /api/v1/team-reports/:id/reviews`).
4. **Concurrency Guarantee:** The first valid Manager decision atomically updates `{ status: 'pending_review', revisionNumber }`. Any competing concurrent or stale request receives **`HTTP 409 Conflict`**.
5. Approved reports are read-only; further changes require `POST /api/v1/team-reports/:id/amend` to open `revisionNumber + 1` as a new `draft`.
