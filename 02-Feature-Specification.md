# TaskFlow Enterprise — Feature Specification

> **Document Status:** Reconstructed Project Specification (grounded in `server/src/controllers/*`, `server/src/utils/permissions.js`, `server/src/validators/*`, and `client/src/pages/*`).

## 1. Authentication & Company Onboarding

- **Workspace Login (`POST /api/v1/auth/login`, `mode: 'workspace'`):** Authenticates via `workspaceSlug` + `employeeId` + `password`, issuing a signed JWT stored in an `HttpOnly`, `SameSite=Lax` cookie (`taskflow_token`).
- **Platform Super Admin Login (`mode: 'platform'`):** Authenticates via `email` + `password` (`isPlatformSuperAdmin: true`), issuing a token with `pm: true` that is rejected by workspace tenant routes.
- **Forced First-Login Password Change:** Accounts created with `mustChangePassword: true` are blocked by `requirePasswordChanged` middleware and redirected to `/force-password-change` until updated via `POST /api/v1/auth/change-password`.
- **Multi-Company Switching (`POST /api/v1/auth/switch-company`):** Re-issues a session cookie scoped to another active `CompanyMembership` of the same `User`, preserving independent `membership.tokenVersion` (`mtv`) isolation.
- **Company Self-Registration & Provisioning:** Public `POST /api/v1/company-registrations` (rate-limited via `publicRegistrationLimiter`) creates a `pending` `CompanyRegistration`. Platform Super Admin approval atomically transitions status (`pending` → `approved`), creates `Company`, `User` (if new), and `CompanyMembership`, with rollback on provisioning failure that preserves pre-existing `User` records.
- **Company Statuses:** `pending`, `approved`, `active`, `rejected`, `suspended`, `deactivated`. Suspended/deactivated companies are blocked from workspace APIs by `requireCompanyContext`.

## 2. Organizational Structure & Employee Provisioning

- **Company Users (`/api/v1/company/users`):** Company Admin creates employees with auto-generated or custom unique-per-company `employeeId` and temporary password; edits name, `employeeId`, `jobTitle`, and `departmentId`; activates/deactivates memberships (incrementing `CompanyMembership.tokenVersion` without revoking unrelated company sessions). Employee self-registration is prohibited.
- **Departments (Optional):** Company Admin creates, lists, and edits/deactivates Departments (`/api/v1/departments`).
- **Teams & Flexible Memberships (`/api/v1/teams`):** Supports multiple `manager`, multiple `team_lead`, and multiple `employee` members per team. A user may belong to multiple teams with different `teamRole` values. Ending a membership sets `status: 'inactive'` and `endedAt` while preserving historical tasks, submissions, and reviews.
- **Scoped Member Directory (`GET /api/v1/company/directory`):** Accessible to users with company-level oversight (`company_admin`, `manager`, `team_lead`), active `team_lead`/`manager` `TeamMembership`, or active direct `ProjectMembership` oversight (`owner`/`manager`/`lead`). Pure single-role `employee` accounts receive `HTTP 403`.

## 3. Project & Task Management

- **Projects (`/api/v1/projects`):** Supports creation, editing, archiving (`status`), start/due dates, team/user `ProjectMembership` additions/removals, search, filtering, and pagination. Access is scoped to `company_admin`, project owners, direct user members, and members of assigned teams.
- **Tasks (`/api/v1/tasks`):**
  - Atomic sequential `taskCode` (`<PROJECT_CODE>-<seq>`) allocated via `Project.findOneAndUpdate(..., { $inc: { taskSeq: 1 } })` with `$max` recovery for sparse/legacy projects.
  - Statuses: `todo`, `in_progress`, `under_review`, `revision_required`, `completed`, `blocked`.
  - Priorities: `low`, `medium`, `high`, `urgent`.
  - Strict calendar-date validation (`YYYY-MM-DD` / ISO-8601) against the authoritative company timezone (`company.settings.timezone`, defaulting deterministically to `UTC`), while permitting updates to already-overdue tasks where authorized.
  - Progress notes (`POST /api/v1/tasks/:id/notes`), task scope editing (`PATCH /api/v1/tasks/:id`), and eligible-assignee reassignment (`POST /api/v1/tasks/:id/assign`).

## 4. Work Submissions & Team Lead Reviews

- **Submissions (`POST /api/v1/tasks/:id/submissions`, `GET /api/v1/submissions`):** Only the `assignedTo` user may submit work, creating immutable revisioned `Submission` documents (`revisionNumber: 1, 2, ...`) storing `teamId` snapshot from the task at submission time.
- **Review Authorization (`canReviewTaskSubmission`):**
  - Self-approval is strictly blocked.
  - When `submission.teamId` is set, only an active `team_lead` of that exact team may review.
  - When `submission.teamId` is `null`, only an active direct `ProjectMembership` `lead` on that project may review.
  - `GET /api/v1/submissions` computes `canReview` per item server-side, and `GET /api/v1/tasks/:id` filters nested `submissions` using `canViewSubmission` to prevent horizontal IDOR.

## 5. Team Reports & Manager Approval

- **Team Reports (`/api/v1/team-reports`):**
  - Active `team_lead` creates `draft` reports with `reportPeriodStart`/`reportPeriodEnd` validation and automatic `metricsSnapshot` (`totalTasks`, `completedTasks`, `overdueTasks`, `approvedSubmissions`) resolved in the company timezone.
  - Draft and `revision_requested` reports can be edited (`PATCH`) and submitted (`POST /:id/submit`), incrementing `revisionNumber` on resubmission.
  - **Concurrent Approval Rule:** Any one active `manager` of the report's team may approve or request revisions (`POST /:id/reviews`). Execution uses atomic `TeamReport.findOneAndUpdate({ _id, companyId, status: 'pending_review', revisionNumber }, ...)`; the first valid decision wins and conflicting/stale requests return **`HTTP 409 Conflict`**.
  - Approved reports cannot be silently edited; amendments require `POST /:id/amend` to open a new traceable `draft` revision.

## 6. Analytics, Notifications & Audit History

- **Operational Analytics (`GET /api/v1/analytics/dashboard`):** Aggregates task status/priority counts, overdue counts, project progress, 7-day `dailyThroughput` bucketed in `companyTz`, and `recentActivities` (strictly gated to `company_admin` and `manager`; empty `[]` for other roles).
- **Notifications (`/api/v1/notifications`):** Recipient-isolated per `companyId` and `recipientId`, supporting unread badge counts, single mark-read, mark-all-read, and record navigation.
- **Audit Logs (`/api/v1/audit-logs`, `/api/v1/platform/audit-logs`):** Filtered and paginated audit trail with `sanitizeMetadata` stripping sensitive keys (`password`, `passwordHash`, `newPassword`, `currentPassword`, `temporaryPassword`, `token`, `jwt`, `secret`).
