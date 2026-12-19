# TaskFlow Enterprise — Database Design

> **Document Status:** Reconstructed Project Specification (verified directly against all 16 Mongoose schemas in `server/src/models/*.js`).

## 1. Multi-Tenant Data Isolation Strategy

- Every company-owned collection carries `companyId` (`ObjectId`, `ref: 'Company'`, `required: true`).
- Compound indexes place `companyId` as the leading key for tenant-scoped queries and uniqueness constraints (e.g., `employeeId` and `taskCode` are unique within a company/project rather than globally).
- All query filters derive `companyId` exclusively from `req.auth.companyId`.

## 2. Entity Relationship Diagram

```mermaid
erDiagram
    Company ||--o{ CompanyMembership : has
    User ||--o{ CompanyMembership : holds
    Company ||--o{ Department : organizes
    Company ||--o{ Team : contains
    Team ||--o{ TeamMembership : assigns
    User ||--o{ TeamMembership : joins
    Company ||--o{ Project : owns
    Project ||--o{ ProjectMembership : grants
    Project ||--o{ Task : tracks
    Task ||--o{ Submission : receives
    Submission ||--o{ Review : audited_by
    Team ||--o{ TeamReport : submits
    TeamReport ||--o{ ReportReview : decided_by
```

## 3. Mongoose Collections (16 Models)

| Collection / Model | Key Fields | Indexes & Constraints |
| :--- | :--- | :--- |
| **`User`** (`User.js`) | `name`, `email`, `passwordHash`, `isPlatformSuperAdmin`, `status` (`active`/`inactive`/`suspended`), `mustChangePassword`, `themePreference` (`light`/`dark`), `tokenVersion`, `lastLoginAt` | `{ email: 1 }` (unique), `{ isPlatformSuperAdmin: 1, status: 1 }` |
| **`Company`** (`Company.js`) | `name`, `slug`, `logoUrl`, `industry`, `status` (`pending`/`approved`/`active`/`rejected`/`suspended`/`deactivated`), `statusReason`, `settings` (`defaultTheme`, `timezone`, `employeeIdPrefix`, `requireSubmissionLinks`), `createdBy` | `{ slug: 1 }` (unique), `{ status: 1 }` |
| **`CompanyRegistration`** (`CompanyRegistration.js`) | `companyName`, `desiredSlug`, `businessEmail`, `contactName`, `contactDetails` (`phone`, `industry`, `companySize`, `notes`), `status` (`pending`/`approved`/`rejected`), `reviewedBy`, `reviewedAt`, `reviewNotes`, `provisionedCompanyId` | `{ status: 1, createdAt: -1 }`, `{ desiredSlug: 1, status: 1 }`, `{ businessEmail: 1, status: 1 }` |
| **`CompanyMembership`** (`CompanyMembership.js`) | `companyId`, `userId`, `role` (`company_admin`/`manager`/`team_lead`/`employee`), `employeeId`, `jobTitle`, `departmentId`, `status` (`active`/`inactive`), `tokenVersion` | `{ companyId: 1, userId: 1 }` (unique), `{ companyId: 1, employeeId: 1 }` (unique), `{ userId: 1, status: 1 }` |
| **`Department`** (`Department.js`) | `companyId`, `name`, `description`, `status` (`active`/`inactive`), `createdBy` | `{ companyId: 1, name: 1 }` (unique), `{ companyId: 1, status: 1 }` |
| **`Team`** (`Team.js`) | `companyId`, `departmentId`, `name`, `description`, `status` (`active`/`inactive`), `createdBy` | `{ companyId: 1, name: 1 }` (unique), `{ companyId: 1, status: 1 }` |
| **`TeamMembership`** (`TeamMembership.js`) | `companyId`, `teamId`, `userId`, `teamRole` (`manager`/`team_lead`/`employee`), `status` (`active`/`inactive`), `joinedAt`, `endedAt` | `{ companyId: 1, teamId: 1, userId: 1 }` (unique), `{ companyId: 1, userId: 1, status: 1 }`, `{ companyId: 1, teamId: 1, teamRole: 1, status: 1 }` |
| **`Project`** (`Project.js`) | `companyId`, `name`, `code`, `category`, `description`, `startDate`, `dueDate`, `status` (`planned` / `active` / `on_hold` / `completed` / `archived`, default `active`), `ownerId`, `taskSeq`, `createdBy` | `{ companyId: 1, status: 1 }`, `{ companyId: 1, dueDate: 1 }`, `{ companyId: 1, ownerId: 1 }` |
| **`ProjectMembership`** (`ProjectMembership.js`) | `companyId`, `projectId`, `targetType` (`user`/`team`), `userId`, `teamId`, `projectRole` (`owner`/`manager`/`lead`/`contributor`), `status` (`active`/`inactive`), `addedBy` | `{ companyId: 1, projectId: 1, status: 1 }`, partial unique on `(companyId, projectId, userId)` & `(companyId, projectId, teamId)` |
| **`Task`** (`Task.js`) | `companyId`, `projectId`, `teamId`, `taskCode`, `title`, `description`, `assignedTo`, `assignedBy`, `priority` (`low`/`medium`/`high`/`urgent`), `status` (`todo`/`in_progress`/`under_review`/`revision_required`/`completed`/`blocked`), `progressPercent`, `blockerReason`, `dueDate`, `completedAt`, `progressNotes[]` (`_id`, `authorId` [ObjectId ref `User`, required], `body` [String, required, trim, max `1500`], `createdAt` [Date, default `Date.now`]) | `{ companyId: 1, projectId: 1, status: 1 }`, `{ companyId: 1, projectId: 1, taskCode: 1 }` (unique), `{ companyId: 1, assignedTo: 1, status: 1 }`, `{ companyId: 1, dueDate: 1 }`, `{ companyId: 1, teamId: 1, status: 1 }` |
| **`Submission`** (`Submission.js`) | `companyId`, `taskId`, `projectId`, `teamId`, `employeeId`, `revisionNumber`, `workSummary`, `deliverableNotes`, `deliverableLinks[]`, `status` (`submitted`/`approved`/`revision_requested`), `submittedAt` | `{ companyId: 1, taskId: 1, revisionNumber: 1 }` (unique), `{ companyId: 1, employeeId: 1, submittedAt: -1 }`, `{ companyId: 1, status: 1, submittedAt: -1 }`, `{ companyId: 1, teamId: 1, submittedAt: -1 }` |
| **`Review`** (`Review.js`) | `companyId`, `submissionId`, `taskId`, `reviewerId`, `decision` (`approved`/`revision_requested`), `comments`, `submissionRevision`, `reviewedAt` | `{ companyId: 1, submissionId: 1, reviewedAt: -1 }`, `{ companyId: 1, taskId: 1, reviewedAt: -1 }` |
| **`TeamReport`** (`TeamReport.js`) | `companyId`, `teamId`, `createdBy`, `title`, `reportPeriodStart`, `reportPeriodEnd`, `revisionNumber`, `content` (`summary`, `completedWork`, `openWork`, `blockers`, `metricsSnapshot`), `status` (`draft`/`pending_review`/`approved`/`revision_requested`), `submittedAt`, `approvedAt`, `approvedBy`, `lastDecisionBy`, `lastDecisionAt`, `lastDecisionComments` | `{ companyId: 1, teamId: 1, status: 1 }`, `{ companyId: 1, submittedAt: -1 }`, `{ companyId: 1, _id: 1, status: 1, revisionNumber: 1 }` |
| **`ReportReview`** (`ReportReview.js`) | `companyId`, `reportId`, `reportRevision`, `reviewerId`, `decision` (`approved`/`revision_requested`), `comments`, `reviewedAt` | `{ companyId: 1, reportId: 1, reportRevision: 1, reviewedAt: -1 }` |
| **`Notification`** (`Notification.js`) | `companyId`, `recipientId`, `type`, `title`, `message`, `resourceType`, `resourceId`, `readAt` | `{ companyId: 1, recipientId: 1, readAt: 1, createdAt: -1 }` |
| **`AuditLog`** (`AuditLog.js`) | `companyId`, `actorId`, `actorName`, `actorRole`, `action`, `resourceType`, `resourceId`, `metadata` | `{ companyId: 1, createdAt: -1 }`, `{ actorId: 1, createdAt: -1 }`, `{ action: 1, createdAt: -1 }`, `{ companyId: 1, resourceType: 1, action: 1, createdAt: -1 }` |
