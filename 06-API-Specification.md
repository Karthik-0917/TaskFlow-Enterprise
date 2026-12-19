# TaskFlow Enterprise — API Specification

> **Document Status:** Reconstructed Project Specification (verified against `server/src/app.js`, all 10 route modules in `server/src/routes/*.js`, all 4 Zod validator modules in `server/src/validators/*.js`, and controllers, totaling **64 endpoints**).

---

## 1. Conventions, Envelopes & Reusable Schemas

- **Base URL:** `/api/v1`
- **Authentication:** Signed JWT in `HttpOnly`, `SameSite=Lax` cookie (`taskflow_token`) or `Authorization: Bearer <token>`.
- **Success Envelope (`sendSuccess`):**
  ```json
  { "success": true, "data": {}, "message": "...", "meta": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 } }
  ```
- **Error Envelope (`errorHandler.js`):**
  ```json
  { "success": false, "error": { "code": "ERROR_CODE", "message": "...", "details": [{ "field": "...", "message": "..." }] } }
  ```
  - `400`: Zod validation failure, Mongoose `ValidationError`, `CastError` (`INVALID_ID`), or `BAD_REQUEST`
  - `401`: Missing/expired/invalid JWT or revoked `tokenVersion` (`tv`) / `membership.tokenVersion` (`mtv`)
  - `403`: Role/scope forbidden, inactive company (`COMPANY_INACTIVE`), or `PASSWORD_CHANGE_REQUIRED`
  - `404`: Resource not found in tenant scope
  - `409`: Duplicate key, duplicate registration approval, or concurrent/stale Team Report decision
  - `429`: Rate limit (`authRateLimiter`: 40/15m on `/auth/login`; `publicRegistrationLimiter`: 20/1h on `/company-registrations`)

### Reusable Schema & Query Definitions
- **`PaginationQuery`:** `page` (optional integer, default `1`), `limit` (optional integer, default `20`).
- **`DateString`:** String (`YYYY-MM-DD` or valid ISO-8601 datetime) validated by `isValidCalendarDate`.
- **`CompanyStatus`:** `pending | approved | active | rejected | suspended | deactivated`.
- **`ProjectStatus`:** `planned | active | on_hold | completed | archived`.
- **`TaskPriority`:** `low | medium | high | urgent`.
- **`TaskStatus`:** `todo | in_progress | under_review | revision_required | completed | blocked`.

---

## 2. Endpoint Inventory (64 Endpoints)

### 2.1 Health & Public Onboarding (2 Endpoints)

1. **`GET /api/v1/health`**
   - Auth: Public | Params/Query/Body: **None**
   - Response `200`: `{ data: { status: "ok", service: "taskflow-enterprise-api", timestamp } }`
2. **`POST /api/v1/company-registrations`**
   - Auth: Public (`publicRegistrationLimiter`) | Params/Query: **None**
   - Body (`registerCompanySchema`): **Required:** `companyName` (2–120), `desiredSlug` (2–80, `^[a-z0-9-]+$`), `businessEmail` (email), `contactName` (2–100). **Optional:** `phone` (<=40), `industry` (<=80, default `'Technology'`), `companySize` (<=40, default `'10-50'`), `notes` (<=1000).
   - Responses: `201` `{ registration }`; `400` validation; `409` duplicate slug/pending registration; `429`.

### 2.2 Authentication (`/api/v1/auth` — 6 Endpoints)

3. **`POST /api/v1/auth/login`**
   - Auth: Public (`authRateLimiter`) | Body (`loginSchema`): `mode` (`'workspace' | 'platform'`, default `'workspace'`), `password` (min 1, required). Platform mode requires `email`; workspace mode requires `workspaceSlug` + `employeeId`.
   - Responses: `200` `{ user, membership, company, teamMemberships, isPlatformMode }` + `HttpOnly` cookie; `400`/`401`/`403`/`429`.
4. **`POST /api/v1/auth/logout`** — Auth: `authenticate` | Body: **None** | Response `200`: clears auth cookie.
5. **`GET /api/v1/auth/me`** — Auth: `authenticate` | Body: **None** | Response `200`: `{ user, membership, company, teamMemberships, isPlatformMode }` (`401` if unauthenticated).
6. **`POST /api/v1/auth/change-password`** — Auth: `authenticate` | Body (`changePasswordSchema`): **Required:** `currentPassword` (min 1), `newPassword` (8–128) | Responses: `200` updated user/cookie; `400`/`401`.
7. **`PATCH /api/v1/auth/preferences`** — Auth: `authenticate` | Body (`updatePreferencesSchema`): **Optional:** `themePreference` (`'light' | 'dark'`), `name` (2–100) | Response `200`: `{ user }`.
8. **`POST /api/v1/auth/switch-company`** — Auth: `authenticate`, `requireCompanyContext` | Body (`switchCompanySchema`): **Required:** `workspaceSlug` (min 2) | Responses: `200` switched session + cookie; `403`/`404`.

### 2.3 Platform Super Admin (`/api/v1/platform` — 9 Endpoints)
*All routes require `authenticate` + `requirePlatformSuperAdmin` (`403` for workspace users).*

9. **`GET /api/v1/platform/registrations`** — Query: `PaginationQuery`, `status` (`pending | approved | rejected`) | Body: **None** | Response `200`: `{ registrations }` + `meta`.
10. **`GET /api/v1/platform/registrations/:id`** — Params: `id` | Body: **None** | Responses: `200` `{ registration }`; `404`.
11. **`POST /api/v1/platform/registrations/:id/approve`** — Params: `id` | Body (`approveRegistrationSchema`): **Optional:** `adminEmployeeId` (2–40, default `'ADM-001'`), `temporaryPassword` (8–128), `reviewNotes` (<=500) | Responses: `200` `{ registration, company, adminCredentials }`; `409` if already processed.
12. **`POST /api/v1/platform/registrations/:id/reject`** — Params: `id` | Body (`rejectRegistrationSchema`): **Required:** `reviewNotes` (5–500) | Responses: `200` `{ registration }`; `400`/`409`.
13. **`POST /api/v1/platform/companies`** — Body (`createManualCompanySchema`): **Required:** `name` (2–120), `slug` (2–80, `^[a-z0-9-]+$`), `adminName` (2–100), `adminEmail` (email), `temporaryPassword` (8–128). **Optional:** `industry`, `status` (`active | approved | suspended`, default `'active'`), `adminEmployeeId` (default `'ADM-001'`). | Responses: `201` `{ company, admin }`; `409`.
14. **`GET /api/v1/platform/companies`** — Query: `PaginationQuery`, `status` (`CompanyStatus`), `search` | Body: **None** | Response `200`: `{ companies }` + `meta`.
15. **`GET /api/v1/platform/companies/:id`** — Params: `id` | Body: **None** | Response `200`: `{ company }` (includes `operationalStats` counts only; **no** private tasks/submissions).
16. **`PATCH /api/v1/platform/companies/:id/status`** — Params: `id` | Body (`updateCompanyStatusSchema`): **Required:** `status` (`CompanyStatus`), `reason` (3–500) | Responses: `200` `{ company }`; `400`/`404`.
17. **`GET /api/v1/platform/audit-logs`** — Query: `PaginationQuery`, `resourceType`, `action` | Body: **None** | Response `200`: `{ logs }` + `meta`.

### 2.4 Company Administration (`/api/v1/company` — 8 Endpoints)
*All workspace routes require `authenticate`, `requireCompanyContext`, and `requirePasswordChanged`.*

18. **`GET /api/v1/company/profile`** — Role: Any company member | Body: **None** | Response `200`: `{ company }`.
19. **`PATCH /api/v1/company/profile`** — Role: `company_admin` | Body (`updateCompanyProfileSchema`): **Optional:** `name` (2–120), `industry` (<=80), `logoUrl` (<=500), `settings` (`defaultTheme`, valid IANA `timezone`, `employeeIdPrefix` 2–10, `requireSubmissionLinks` boolean). | Responses: `200` `{ company }`; `400`/`403`.
20. **`GET /api/v1/company/directory`** — Role: Company `company_admin`/`manager`/`team_lead`, active team `team_lead`/`manager`, or active direct project `owner`/`manager`/`lead` (`403` for pure employees) | Body: **None** | Response `200`: `{ members }`.
21. **`POST /api/v1/company/users`** — Role: `company_admin` | Body (`createCompanyUserSchema`): **Required:** `name` (2–100), `email`, `temporaryPassword` (8–128). **Optional:** `employeeId` (2–40), `role` (`company_admin | manager | team_lead | employee`, default `'employee'`), `jobTitle` (<=100), `departmentId` (nullable). | Responses: `201` `{ user, membership }`; `409` duplicate `employeeId` or existing company member.
22. **`GET /api/v1/company/users`** — Role: `company_admin` | Query: `PaginationQuery`, `status` (`active | inactive`), `role`, `search` | Body: **None** | Response `200`: `{ users }` + `meta`.
23. **`GET /api/v1/company/users/:id`** — Role: `company_admin` | Params: `id` | Body: **None** | Responses: `200` `{ user, teamMemberships }`; `404`.
24. **`PATCH /api/v1/company/users/:id`** — Role: `company_admin` | Params: `id` | Body (`updateCompanyUserSchema`): **Optional:** `name`, `role`, `employeeId`, `jobTitle`, `departmentId` | Responses: `200` `{ user }`; `409`.
25. **`PATCH /api/v1/company/users/:id/status`** — Role: `company_admin` | Params: `id` | Body (`updateUserStatusSchema`): **Required:** `status` (`active | inactive`) | Response `200`: `{ membership }` (increments `membership.tokenVersion` on deactivation).

### 2.5 Organization (`/api/v1/departments`, `/api/v1/teams` — 10 Endpoints)

26. **`POST /api/v1/departments`** — Role: `company_admin` | Body (`createDepartmentSchema`): **Required:** `name` (2–100). **Optional:** `description` (<=500). | Response `201`: `{ department }`.
27. **`GET /api/v1/departments`** — Role: Any company member | Query: `status` | Body: **None** | Response `200`: `{ departments }`.
28. **`PATCH /api/v1/departments/:id`** — Role: `company_admin` | Params: `id` | Body (`updateDepartmentSchema`): **Optional:** `name`, `description`, `status` (`active | inactive`) | Response `200`: `{ department }`.
29. **`POST /api/v1/teams`** — Role: `company_admin` | Body (`createTeamSchema`): **Required:** `name` (2–100). **Optional:** `description` (<=500), `departmentId` (nullable). | Response `201`: `{ team }`.
30. **`GET /api/v1/teams`** — Role: Any company member | Query: `status` | Body: **None** | Response `200`: `{ teams }`.
31. **`GET /api/v1/teams/:id`** — Role: Any company member | Params: `id` | Body: **None** | Response `200`: `{ team, members }`.
32. **`PATCH /api/v1/teams/:id`** — Role: `company_admin` | Params: `id` | Body (`updateTeamSchema`): **Optional:** `name`, `description`, `departmentId`, `status` (`active | inactive`) | Response `200`: `{ team }`.
33. **`POST /api/v1/teams/:id/members`** — Role: `company_admin` | Params: `id` | Body (`addTeamMemberSchema`): **Required:** `userId`. **Optional:** `teamRole` (`manager | team_lead | employee`, default `'employee'`). | Response `201`: `{ membership }`.
34. **`PATCH /api/v1/teams/:id/members/:membershipId`** — Role: `company_admin` | Params: `id`, `membershipId` | Body (`updateTeamMemberSchema`): **Optional:** `teamRole`, `status` (`active | inactive`) | Response `200`: `{ membership }`.
35. **`DELETE /api/v1/teams/:id/members/:membershipId`** — Role: `company_admin` | Params: `id`, `membershipId` | Body: **None** | Response `200`: soft-deactivates membership (`status: 'inactive'`, `endedAt`).

### 2.6 Projects (`/api/v1/projects` — 6 Endpoints)

36. **`POST /api/v1/projects`** — Role: `company_admin`, company `manager`, or active team `manager` | Body (`createProjectSchema`): **Required:** `name` (2–140). **Optional:** `code` (2–12), `category` (<=60), `description` (<=2000), `startDate` (`DateString`), `dueDate` (`DateString`), `status` (`ProjectStatus`, default `'active'`), `teamIds[]`, `memberUserIds[]`. | Responses: `201` `{ project }`; `400`/`403`.
37. **`GET /api/v1/projects`** — Role: Scoped by `getAccessibleProjectIds` | Query: `PaginationQuery`, `status`, `category`, `search`, `sortBy` (`newest | name` | default dueDate) | Body: **None** | Response `200`: `{ projects }` + `meta`.
38. **`GET /api/v1/projects/:id`** — Role: Project access | Params: `id` | Body: **None** | Responses: `200` `{ project, memberships, tasks, eligibleMembers, permissions }`; `403`/`404`.
39. **`PATCH /api/v1/projects/:id`** — Role: `canManageProject` | Params: `id` | Body (`updateProjectSchema`): **Optional:** `name`, `category`, `description`, `startDate`, `dueDate`, `status` (`ProjectStatus`) | Responses: `200` `{ project }`; `403`/`404`.
40. **`POST /api/v1/projects/:id/members`** — Role: `canManageProject` | Params: `id` | Body (`addProjectMemberSchema`): **Required:** `targetType` (`user | team`) + (`userId` or `teamId`), **Optional:** `projectRole` (`owner | manager | lead | contributor`, default `'contributor'`). | Response `201`: `{ membership }`.
41. **`DELETE /api/v1/projects/:id/members/:membershipId`** — Role: `canManageProject` | Params: `id`, `membershipId` | Body: **None** | Response `200`: removes/deactivates project membership.

### 2.7 Tasks (`/api/v1/tasks` — 7 Endpoints)

42. **`POST /api/v1/tasks`** — Role: `canManageTasks` | Body (`createTaskSchema`): **Required:** `projectId`, `title` (2–180), `assignedTo`, `dueDate` (`DateString`). **Optional:** `teamId` (nullable), `description` (<=3000), `priority` (`TaskPriority`, default `'medium'`). | Responses: `201` `{ task }` (atomic `taskCode`); `400`/`403`.
43. **`GET /api/v1/tasks`** — Role: Accessible projects (employees see assigned tasks unless overseer) | Query: `PaginationQuery`, `projectId`, `scope` (`mine`), `assignedTo`, `status`, `priority`, `teamId`, `overdue` (`'true'`), `search` | Body: **None** | Response `200`: `{ tasks }` + `meta`.
44. **`GET /api/v1/tasks/:id`** — Role: Project access (`submissions` filtered via `canViewSubmission`) | Params: `id` | Body: **None** | Response `200`: `{ task, submissions, permissions }`.
45. **`PATCH /api/v1/tasks/:id`** — Role: Overseer (`canManageTasks`) or `assignedTo` (limited to `todo | in_progress | blocked`, `progressPercent`, `blockerReason`) | Params: `id` | Body (`updateTaskSchema`): **Optional:** `title`, `description`, `priority`, `status` (`TaskStatus`), `progressPercent` (0–100), `blockerReason` (<=1000), `dueDate` (`DateString`), `teamId`. | Responses: `200` `{ task }`; `400`/`403`.
46. **`POST /api/v1/tasks/:id/assign`** — Role: `canManageTasks` | Params: `id` | Body (`assignTaskSchema`): **Required:** `assignedTo`. **Optional:** `teamId` (nullable). | Response `200`: `{ task }`.
47. **`POST /api/v1/tasks/:id/notes`** — Role: Project access | Params: `id` | Body (`addTaskNoteSchema`): **Required:** `body` (1–1500) | Response `201`: `{ task }`.
48. **`POST /api/v1/tasks/:id/submissions`** — Role: `task.assignedTo` only | Params: `id` | Body (`createSubmissionSchema`): **Required:** `workSummary` (5–4000). **Optional:** `deliverableNotes` (<=2000), `deliverableLinks[]` (`{ label, url }`). | Response `201`: `{ submission, task }`.

### 2.8 Submissions (`/api/v1/submissions` — 3 Endpoints)

49. **`GET /api/v1/submissions`** — Role: Scoped (`mine` or oversight scope) | Query: `PaginationQuery`, `status` (`submitted | approved | revision_requested`), `taskId`, `scope` (`mine`) | Body: **None** | Response `200`: `{ submissions }` (includes `canReview` & `reviews[]`) + `meta`.
50. **`GET /api/v1/submissions/:id`** — Role: `canViewSubmission` (blocks horizontal IDOR) | Params: `id` | Body: **None** | Responses: `200` `{ submission, reviews }`; `403`/`404`.
51. **`POST /api/v1/submissions/:id/reviews`** — Role: `canReviewTaskSubmission` (never self-review) | Params: `id` | Body (`reviewDecisionSchema`): **Required:** `decision` (`approved | revision_requested`), `comments` (required >=5 chars when `revision_requested`, <=2000). | Responses: `200` `{ submission, review, task }`; `400`/`403`/`409`.

### 2.9 Team Reports (`/api/v1/team-reports` — 8 Endpoints)

52. **`POST /api/v1/team-reports`** — Role: Active `team_lead` for `teamId` | Body (`createTeamReportSchema`): **Required:** `teamId`, `title` (3–160), `reportPeriodStart` (`DateString`), `reportPeriodEnd` (`DateString`), `content.summary` (10–4000). **Optional:** `content.completedWork`, `content.openWork`, `content.blockers`. | Response `201`: `{ report }`.
53. **`GET /api/v1/team-reports`** — Role: `company_admin` or user's teams | Query: `PaginationQuery`, `teamId`, `status` (`draft | pending_review | approved | revision_requested`) | Body: **None** | Response `200`: `{ reports }` + `meta`.
54. **`GET /api/v1/team-reports/:id`** — Role: `company_admin` or team member | Params: `id` | Body: **None** | Response `200`: `{ report, reviews }`.
55. **`PATCH /api/v1/team-reports/:id`** — Role: Active `team_lead` (`draft` or `revision_requested` only; `approved` is locked) | Params: `id` | Body (`updateTeamReportSchema`): **Optional:** `title`, `reportPeriodStart`, `reportPeriodEnd`, `content.*` | Responses: `200` `{ report }`; `403`/`409`.
56. **`POST /api/v1/team-reports/:id/amend`** — Role: Active `team_lead` (`approved` reports only) | Params: `id` | Body: **None** | Response `200`: `{ report }` (opens `revisionNumber + 1` as `draft`).
57. **`POST /api/v1/team-reports/:id/submit`** — Role: Active `team_lead` (`draft` or `revision_requested`) | Params: `id` | Body: **None** | Response `200`: `{ report }` (`pending_review`).
58. **`POST /api/v1/team-reports/:id/reviews`** — Role: Active `manager` for `report.teamId` | Params: `id` | Body (`reviewReportSchema`): **Required:** `decision` (`approved | revision_requested`), `comments` (>=5 chars if `revision_requested`). **Optional:** `expectedRevision` (int >=1). | Responses: `200` `{ report, review }`; **`409` Conflict** on concurrent/stale revision decision.
59. **`GET /api/v1/team-reports/:id/reviews`** — Role: `company_admin` or team member | Params: `id` | Body: **None** | Response `200`: `{ reviews }`.

### 2.10 Notifications, Audit Logs & Analytics (`/api/v1` — 5 Endpoints)

60. **`GET /api/v1/notifications`** — Role: Any company member (recipient-isolated) | Query: `PaginationQuery`, `unreadOnly` (`'true'`) | Body: **None** | Response `200`: `{ notifications, unreadCount }` + `meta`.
61. **`PATCH /api/v1/notifications/read-all`** — Role: Any company member | Body: **None** | Response `200`: marks all recipient unread notifications read.
62. **`PATCH /api/v1/notifications/:id/read`** — Role: Recipient only | Params: `id` | Body: **None** | Response `200`: `{ notification }`.
63. **`GET /api/v1/audit-logs`** — Role: Company `company_admin` or `manager` (`403` otherwise) | Query: `PaginationQuery`, `resourceType`, `action` | Body: **None** | Response `200`: `{ logs }` + `meta`.
64. **`GET /api/v1/analytics/dashboard`** — Role: Any company member (scoped by role/teams/projects) | Body: **None** | Response `200`: `{ summary, statusBreakdown, priorityBreakdown, projectProgress, dailyThroughput, myTasks, upcomingTasks, recentActivities, metricDefinitions }` (`recentActivities` populated only for `company_admin` and `manager`; `[]` otherwise).
