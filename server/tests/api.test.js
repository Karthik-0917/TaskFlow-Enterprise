import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-suite-secret-key-for-taskflow-enterprise';
process.env.DEMO_SEED_PASSWORD = 'Password123!';
process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD = 'TestSuperAdmin!2026';

const { env } = await import('../src/config/env.js');
const { connectDatabase, disconnectDatabase } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');
const { seedDatabase } = await import('../src/utils/seed.js');
const { Task } = await import('../src/models/Task.js');
const { Project } = await import('../src/models/Project.js');
const { ProjectMembership } = await import('../src/models/ProjectMembership.js');
const { Company } = await import('../src/models/Company.js');
const { User } = await import('../src/models/User.js');
const { CompanyMembership } = await import('../src/models/CompanyMembership.js');
const { CompanyRegistration } = await import('../src/models/CompanyRegistration.js');
const { Submission } = await import('../src/models/Submission.js');
const { Team } = await import('../src/models/Team.js');
const { TeamMembership } = await import('../src/models/TeamMembership.js');
const { TeamReport } = await import('../src/models/TeamReport.js');
const { Notification } = await import('../src/models/Notification.js');
const { getCompanyTodayUTC, isValidTimeZone, resolveTimeZone, toDateOnlyUTC } = await import(
  '../src/utils/dates.js'
);

let mongod;
let app;

async function loginWorkspace(workspaceSlug, employeeId, password = 'Password123!') {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/v1/auth/login')
    .send({ mode: 'workspace', workspaceSlug, employeeId, password });
  return { agent, res };
}

async function loginPlatform() {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({
    mode: 'platform',
    email: env.bootstrapSuperAdmin.email,
    password: env.bootstrapSuperAdmin.password,
  });
  return { agent, res };
}

before(async () => {
  mongod = await MongoMemoryServer.create();
  await connectDatabase(mongod.getUri());
  await seedDatabase({ reset: true });
  app = createApp();
});

after(async () => {
  await disconnectDatabase();
  if (mongod) await mongod.stop();
});

describe('TaskFlow Enterprise — P0 Backend Security & Workflow Suite', () => {
  describe('1. Company Onboarding & Lifecycle', () => {
    let pendingRegId;

    it('creates a pending registration for valid self-registration and rejects invalid payloads', async () => {
      const badRes = await request(app).post('/api/v1/company-registrations').send({
        companyName: 'A',
        desiredSlug: 'INVALID SLUG!',
        businessEmail: 'not-an-email',
        contactName: 'X',
      });
      assert.equal(badRes.status, 400);
      assert.equal(badRes.body.success, false);
      assert.ok(Array.isArray(badRes.body.error.details));

      const goodRes = await request(app).post('/api/v1/company-registrations').send({
        companyName: 'Cobalt Cloud',
        desiredSlug: 'cobalt-cloud',
        businessEmail: 'admin@cobalt-demo.local',
        contactName: 'Dana Brooks',
        industry: 'Cloud Infrastructure',
      });
      assert.equal(goodRes.status, 201);
      assert.equal(goodRes.body.data.registration.status, 'pending');
      pendingRegId = goodRes.body.data.registration.id;
    });

    it('Platform Super Admin approves once and repeated approval returns 409 Conflict', async () => {
      const { agent, res: loginRes } = await loginPlatform();
      assert.equal(loginRes.status, 200);

      const firstApprove = await agent
        .post(`/api/v1/platform/registrations/${pendingRegId}/approve`)
        .send({ adminEmployeeId: 'ADM-001', temporaryPassword: 'TempPass!2026' });
      assert.equal(firstApprove.status, 201);
      assert.equal(firstApprove.body.data.company.slug, 'cobalt-cloud');

      // Duplicate approval attempt must not create another company or admin
      const secondApprove = await agent
        .post(`/api/v1/platform/registrations/${pendingRegId}/approve`)
        .send({ adminEmployeeId: 'ADM-001' });
      assert.equal(secondApprove.status, 409);
    });

    it('enforces temporary password change on first login', async () => {
      const { agent, res } = await loginWorkspace('cobalt-cloud', 'ADM-001', 'TempPass!2026');
      assert.equal(res.status, 200);
      assert.equal(res.body.data.user.mustChangePassword, true);

      // Blocked from workspace endpoints until password is changed
      const blockedRes = await agent.get('/api/v1/projects');
      assert.equal(blockedRes.status, 403);
      assert.equal(blockedRes.body.error.code, 'PASSWORD_CHANGE_REQUIRED');

      const changeRes = await agent.post('/api/v1/auth/change-password').send({
        currentPassword: 'TempPass!2026',
        newPassword: 'NewSecurePassword!99',
      });
      assert.equal(changeRes.status, 200);

      const allowedRes = await agent.get('/api/v1/projects');
      assert.equal(allowedRes.status, 200);
    });

    it('Platform Super Admin can manually create and suspend a company, blocking workspace APIs', async () => {
      const { agent: superAgent } = await loginPlatform();
      const createRes = await superAgent.post('/api/v1/platform/companies').send({
        name: 'TempCo Labs',
        slug: 'tempco-labs',
        adminName: 'Sam Lee',
        adminEmail: 'sam@tempco-demo.local',
        adminEmployeeId: 'ADM-001',
        temporaryPassword: 'TempPassword!123',
      });
      assert.equal(createRes.status, 201);
      const companyId = createRes.body.data.company._id;

      const suspendRes = await superAgent
        .patch(`/api/v1/platform/companies/${companyId}/status`)
        .send({ status: 'suspended', reason: 'Compliance verification hold' });
      assert.equal(suspendRes.status, 200);
      assert.equal(suspendRes.body.data.company.status, 'suspended');

      const { res: blockedLogin } = await loginWorkspace(
        'tempco-labs',
        'ADM-001',
        'TempPassword!123'
      );
      assert.equal(blockedLogin.status, 403);
    });
  });

  describe('2. Authentication, Permissions & Tenant Isolation', () => {
    it('returns generic 401 on invalid credentials without leaking Employee ID existence', async () => {
      const { res: badSlug } = await loginWorkspace('nonexistent', 'EMP-001', 'Password123!');
      const { res: badEmp } = await loginWorkspace('apex-systems', 'NOPE-999', 'Password123!');
      const { res: badPass } = await loginWorkspace('apex-systems', 'EMP-001', 'WrongPass!');

      assert.equal(badSlug.status, 401);
      assert.equal(badEmp.status, 401);
      assert.equal(badPass.status, 401);
      assert.equal(badEmp.body.error.message, badPass.body.error.message);
    });

    it('prevents Employee from creating accounts or elevating their role', async () => {
      const { agent } = await loginWorkspace('apex-systems', 'EMP-001');
      const createRes = await agent.post('/api/v1/company/users').send({
        name: 'Rogue Admin',
        email: 'rogue@apex-demo.local',
        role: 'company_admin',
        temporaryPassword: 'Password123!',
      });
      assert.equal(createRes.status, 403);
    });

    it('blocks Platform Super Admin from reading private company work content', async () => {
      const { agent: superAgent } = await loginPlatform();
      const projRes = await superAgent.get('/api/v1/projects');
      const taskRes = await superAgent.get('/api/v1/tasks');
      assert.equal(projRes.status, 403);
      assert.equal(taskRes.status, 403);
    });

    it('prevents Company A users from listing, reading, or mutating Company B resources', async () => {
      const { agent: apexAdmin } = await loginWorkspace('apex-systems', 'ADM-001');
      const horizonCompany = await Company.findOne({ slug: 'horizon-biolabs' }).lean();
      const horizonProject = await Project.findOne({ companyId: horizonCompany._id }).lean();
      const horizonTask = await Task.findOne({ companyId: horizonCompany._id }).lean();

      // List projects: must never contain Horizon project
      const listRes = await apexAdmin.get('/api/v1/projects');
      assert.equal(listRes.status, 200);
      const ids = listRes.body.data.projects.map((p) => p._id);
      assert.ok(!ids.includes(horizonProject._id.toString()));

      // Direct IDOR read/write attempts on Horizon BioLabs resources
      const getProjRes = await apexAdmin.get(`/api/v1/projects/${horizonProject._id}`);
      assert.equal(getProjRes.status, 403);

      const getTaskRes = await apexAdmin.get(`/api/v1/tasks/${horizonTask._id}`);
      assert.equal(getTaskRes.status, 404);

      const patchTaskRes = await apexAdmin
        .patch(`/api/v1/tasks/${horizonTask._id}`)
        .send({ title: 'Tampered Cross-Tenant Title' });
      assert.equal(patchTaskRes.status, 404);
    });
  });

  describe('3. Flexible Team Structure, Submissions & Review Loop', () => {
    it('supports multi-team user roles and prevents unauthorized/self review', async () => {
      // Marcus is EMP in Core Platform, TL in Design Studio
      const { agent: marcusAgent } = await loginWorkspace('apex-systems', 'EMP-001');
      const { agent: chloeAgent } = await loginWorkspace('apex-systems', 'EMP-002');
      const { agent: noahAgent } = await loginWorkspace('apex-systems', 'TL-001');

      const apex = await Company.findOne({ slug: 'apex-systems' }).lean();
      const orion = await Project.findOne({ companyId: apex._id, code: 'ORION' }).lean();
      const orionTasks = await Task.find({ companyId: apex._id, projectId: orion._id }).lean();
      const orion2 = orionTasks.find((t) => t.taskCode === 'ORION-2');

      // Chloe cannot submit work for Marcus's task (ORION-2)
      const chloeSubmitOther = await chloeAgent
        .post(`/api/v1/tasks/${orion2._id}/submissions`)
        .send({ workSummary: 'Trying to submit someone else task' });
      assert.equal(chloeSubmitOther.status, 403);

      // Marcus cannot approve his own ORION-2 submission
      const subListRes = await noahAgent.get(`/api/v1/submissions?taskId=${orion2._id}`);
      assert.equal(subListRes.status, 200);
      const subId = subListRes.body.data.submissions[0]._id;

      const selfReviewRes = await marcusAgent
        .post(`/api/v1/submissions/${subId}/reviews`)
        .send({ decision: 'approved', comments: 'Self approve attempt' });
      assert.equal(selfReviewRes.status, 403);

      // Noah (Team Lead of Core Platform) requests revision -> requires feedback
      const noCommentReject = await noahAgent
        .post(`/api/v1/submissions/${subId}/reviews`)
        .send({ decision: 'revision_requested', comments: '' });
      assert.equal(noCommentReject.status, 400);

      const revReqRes = await noahAgent.post(`/api/v1/submissions/${subId}/reviews`).send({
        decision: 'revision_requested',
        comments: 'Add unit test verification note in deliverable summary.',
      });
      assert.equal(revReqRes.status, 200);
      assert.equal(revReqRes.body.data.taskStatus, 'revision_required');

      // Marcus revises & resubmits -> revisionNumber #2
      const resubRes = await marcusAgent.post(`/api/v1/tasks/${orion2._id}/submissions`).send({
        workSummary: 'Updated atomic report lock and verified 409 conflict integration test.',
      });
      assert.equal(resubRes.status, 201);
      assert.equal(resubRes.body.data.submission.revisionNumber, 2);

      // Noah approves revision #2 -> task becomes completed
      const approveRes = await noahAgent
        .post(`/api/v1/submissions/${resubRes.body.data.submission._id}/reviews`)
        .send({ decision: 'approved', comments: 'Verified and approved.' });
      assert.equal(approveRes.status, 200);
      assert.equal(approveRes.body.data.taskStatus, 'completed');
    });
  });

  describe('4. Team Reports & Concurrent Manager Approval', () => {
    it('allows any one authorized Manager to approve and returns 409 on concurrent conflicting decision', async () => {
      const { agent: noahAgent } = await loginWorkspace('apex-systems', 'TL-001');
      const { agent: liamAgent } = await loginWorkspace('apex-systems', 'MGR-001');
      const { agent: elenaAgent } = await loginWorkspace('apex-systems', 'MGR-002');
      const { agent: marcusAgent } = await loginWorkspace('apex-systems', 'EMP-001');

      const teamsRes = await noahAgent.get('/api/v1/teams');
      const coreTeam = teamsRes.body.data.teams.find((t) => t.name === 'Core Platform Team');

      // Create & submit a fresh team report
      const createRes = await noahAgent.post('/api/v1/team-reports').send({
        teamId: coreTeam._id,
        title: 'Sprint 15 Concurrency Verification Report',
        reportPeriodStart: new Date(Date.now() - 7 * 86400000).toISOString(),
        reportPeriodEnd: new Date().toISOString(),
        content: {
          summary: 'All tenant security checks passed and task submissions reviewed.',
          completedWork: 'ORION-1 and ORION-2 completed.',
          openWork: 'ORION-3 in progress.',
          blockers: 'None.',
        },
      });
      assert.equal(createRes.status, 201);
      const reportId = createRes.body.data.report._id;

      const submitRes = await noahAgent.post(`/api/v1/team-reports/${reportId}/submit`);
      assert.equal(submitRes.status, 200);
      assert.equal(submitRes.body.data.report.status, 'pending_review');

      // Employee / unauthorized user cannot review report
      const unauthReview = await marcusAgent.post(`/api/v1/team-reports/${reportId}/reviews`).send({
        decision: 'approved',
        expectedRevision: 1,
        comments: 'Unauthorized attempt',
      });
      assert.equal(unauthReview.status, 403);

      // Two authorized Managers (Liam & Elena) submit conflicting decisions concurrently
      const [liamResp, elenaResp] = await Promise.all([
        liamAgent.post(`/api/v1/team-reports/${reportId}/reviews`).send({
          decision: 'approved',
          expectedRevision: 1,
          comments: 'Looks solid, approved.',
        }),
        elenaAgent.post(`/api/v1/team-reports/${reportId}/reviews`).send({
          decision: 'revision_requested',
          expectedRevision: 1,
          comments: 'Need extra detail on blockers.',
        }),
      ]);

      const statuses = [liamResp.status, elenaResp.status].sort((a, b) => a - b);
      assert.deepEqual(statuses, [200, 409]);

      // Approved/decided report cannot be silently edited if approved
      if (liamResp.status === 200) {
        const silentEdit = await noahAgent.patch(`/api/v1/team-reports/${reportId}`).send({
          title: 'Silently Edited Approved Report',
        });
        assert.equal(silentEdit.status, 409);

        // Opening an amendment increments revisionNumber to 2 and preserves prior Review history
        const amendRes = await noahAgent.post(`/api/v1/team-reports/${reportId}/amend`);
        assert.equal(amendRes.status, 200);
        assert.equal(amendRes.body.data.report.revisionNumber, 2);
        assert.equal(amendRes.body.data.report.status, 'draft');

        const historyRes = await liamAgent.get(`/api/v1/team-reports/${reportId}/reviews`);
        assert.equal(historyRes.status, 200);
        assert.equal(historyRes.body.data.reviews.length, 1);
      }
    });

    it('preserves historical tasks when team membership ends and revokes access when user deactivated', async () => {
      const { agent: adminAgent } = await loginWorkspace('apex-systems', 'ADM-001');
      const { agent: noahAgent } = await loginWorkspace('apex-systems', 'TL-001');

      const usersRes = await adminAgent.get('/api/v1/company/users');
      const chloe = usersRes.body.data.users.find((u) => u.employeeId === 'EMP-002');
      assert.ok(chloe);

      // Deactivate Chloe's company membership
      const deactRes = await adminAgent
        .patch(`/api/v1/company/users/${chloe.id}/status`)
        .send({ status: 'inactive' });
      assert.equal(deactRes.status, 200);

      // Chloe can no longer log in
      const { res: blockedLogin } = await loginWorkspace('apex-systems', 'EMP-002');
      assert.equal(blockedLogin.status, 403);

      // Historical tasks assigned to Chloe remain intact for Team Lead/Admin visibility
      const tasksRes = await noahAgent.get('/api/v1/tasks');
      assert.equal(tasksRes.status, 200);
      assert.ok(tasksRes.body.data.tasks.some((t) => t.taskCode === 'ORION-3'));

      // Reactivate Chloe so demo seed remains healthy if reused
      await adminAgent
        .patch(`/api/v1/company/users/${chloe.id}/status`)
        .send({ status: 'active' });
    });

    it('handles CORS preflight and 401/200 responses for localhost:5174 while blocking untrusted origins', async () => {
      const preflight = await request(app)
        .options('/api/v1/auth/login')
        .set('Origin', 'http://localhost:5174')
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'Content-Type, Authorization');
      assert.equal(preflight.status, 204);
      assert.equal(preflight.headers['access-control-allow-origin'], 'http://localhost:5174');
      assert.equal(preflight.headers['access-control-allow-credentials'], 'true');

      const unauthMe = await request(app)
        .get('/api/v1/auth/me')
        .set('Origin', 'http://localhost:5174');
      assert.equal(unauthMe.status, 401);
      assert.equal(unauthMe.headers['access-control-allow-origin'], 'http://localhost:5174');
      assert.equal(unauthMe.headers['access-control-allow-credentials'], 'true');

      const blockedOrigin = await request(app)
        .get('/api/v1/auth/me')
        .set('Origin', 'https://untrusted-origin.example');
      assert.equal(blockedOrigin.status, 401);
      assert.equal(blockedOrigin.headers['access-control-allow-origin'], undefined);
    });

    it('rejects registration with reason and does not provision a workspace', async () => {
      const regRes = await request(app).post('/api/v1/company-registrations').send({
        companyName: 'Invalid Ventures',
        desiredSlug: 'invalid-ventures',
        businessEmail: 'ceo@invalid-demo.local',
        contactName: 'Taylor Grant',
      });
      assert.equal(regRes.status, 201);
      const regId = regRes.body.data.registration.id;

      const { agent: superAgent } = await loginPlatform();
      const rejectRes = await superAgent
        .post(`/api/v1/platform/registrations/${regId}/reject`)
        .send({ reviewNotes: 'Unable to verify business domain registration.' });
      assert.equal(rejectRes.status, 200);
      assert.equal(rejectRes.body.data.registration.status, 'rejected');

      const rejectedCompany = await Company.findOne({ slug: 'invalid-ventures' }).lean();
      assert.equal(rejectedCompany, null);
    });
  });

  describe('5. Batch 2 Security & Data Integrity Hardening', () => {
    it('blocks horizontal submission IDOR between employees on a shared project (GET /submissions/:id)', async () => {
      const { agent: chloeAgent } = await loginWorkspace('apex-systems', 'EMP-002');
      const { agent: marcusAgent } = await loginWorkspace('apex-systems', 'EMP-001');
      const { agent: noahAgent } = await loginWorkspace('apex-systems', 'TL-001');

      const apex = await Company.findOne({ slug: 'apex-systems' }).lean();
      const orion1 = await Task.findOne({ companyId: apex._id, taskCode: 'ORION-1' }).lean();
      const marcusSubmission = await Submission.findOne({
        companyId: apex._id,
        taskId: orion1._id,
      }).lean();
      assert.ok(marcusSubmission);

      // Chloe belongs to Core Platform Team (same project ORION), but must NOT read Marcus's submission
      const idorRes = await chloeAgent.get(`/api/v1/submissions/${marcusSubmission._id}`);
      assert.equal(idorRes.status, 403);

      // P0 IDOR fix: Chloe calling GET /tasks/:id must NOT leak Marcus's submissions or reviews
      const taskIdorRes = await chloeAgent.get(`/api/v1/tasks/${orion1._id}`);
      assert.equal(taskIdorRes.status, 200);
      assert.equal(taskIdorRes.body.data.submissions.length, 0);
      assert.equal(taskIdorRes.body.data.reviews.length, 0);

      // Marcus (author) and Noah (Core Platform Team Lead) CAN view it on both endpoints
      const ownerRes = await marcusAgent.get(`/api/v1/submissions/${marcusSubmission._id}`);
      assert.equal(ownerRes.status, 200);
      const leadRes = await noahAgent.get(`/api/v1/submissions/${marcusSubmission._id}`);
      assert.equal(leadRes.status, 200);
      const leadTaskRes = await noahAgent.get(`/api/v1/tasks/${orion1._id}`);
      assert.equal(leadTaskRes.status, 200);
      assert.equal(leadTaskRes.body.data.submissions.length, 1);
      assert.equal(leadTaskRes.body.data.reviews.length, 1);
    });

    it('prevents null-team submission leakage and requires explicit project lead role to review null-team tasks', async () => {
      const { agent: adminAgent } = await loginWorkspace('apex-systems', 'ADM-001');
      const { agent: chloeAgent } = await loginWorkspace('apex-systems', 'EMP-002');
      const { agent: sofiaAgent } = await loginWorkspace('apex-systems', 'TL-002');

      const teamsRes = await adminAgent.get('/api/v1/teams');
      const coreTeam = teamsRes.body.data.teams.find((t) => t.name === 'Core Platform Team');
      const designTeam = teamsRes.body.data.teams.find((t) => t.name === 'Design Studio Team');

      const dirRes = await adminAgent.get('/api/v1/company/directory');
      const chloe = dirRes.body.data.members.find((m) => m.employeeId === 'EMP-002');
      const sofia = dirRes.body.data.members.find((m) => m.employeeId === 'TL-002');

      // Project with both teams assigned
      const projRes = await adminAgent.post('/api/v1/projects').send({
        name: 'Shared Security Sandbox',
        code: 'SEC',
        teamIds: [coreTeam._id, designTeam._id],
      });
      assert.equal(projRes.status, 201);
      const projId = projRes.body.data.project._id;

      // Task created with teamId: null assigned to Chloe
      const futureDue = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
      const taskRes = await adminAgent.post('/api/v1/tasks').send({
        projectId: projId,
        teamId: null,
        title: 'Null-Team Isolated Task',
        assignedTo: chloe.userId,
        priority: 'high',
        dueDate: futureDue,
      });
      assert.equal(taskRes.status, 201);

      const subRes = await chloeAgent
        .post(`/api/v1/tasks/${taskRes.body.data.task._id}/submissions`)
        .send({ workSummary: 'Completed null-team task deliverable for verification.' });
      assert.equal(subRes.status, 201);
      const subId = subRes.body.data.submission._id;

      // Sofia (Team Lead on Core Platform Team, NOT a direct project lead on SEC) must NOT see or review it
      const listRes = await sofiaAgent.get(`/api/v1/submissions?taskId=${taskRes.body.data.task._id}`);
      assert.equal(listRes.status, 200);
      assert.equal(listRes.body.data.submissions.length, 0);

      const getRes = await sofiaAgent.get(`/api/v1/submissions/${subId}`);
      assert.equal(getRes.status, 403);

      const reviewRes = await sofiaAgent
        .post(`/api/v1/submissions/${subId}/reviews`)
        .send({ decision: 'approved', comments: 'Unauthorized cross-team fallback attempt' });
      assert.equal(reviewRes.status, 403);

      // Explicit direct project lead grant authorizes Sofia cleanly
      const grantRes = await adminAgent.post(`/api/v1/projects/${projId}/members`).send({
        targetType: 'user',
        userId: sofia.userId,
        projectRole: 'lead',
      });
      assert.equal(grantRes.status, 201);

      const authReview = await sofiaAgent
        .post(`/api/v1/submissions/${subId}/reviews`)
        .send({ decision: 'approved', comments: 'Approved as explicit project lead.' });
      assert.equal(authReview.status, 200);
    });

    it('isolates session revocation per company membership when one membership is deactivated', async () => {
      const { agent: apexAdmin } = await loginWorkspace('apex-systems', 'ADM-001');

      // Enroll Priya (already active in horizon-biolabs) into apex-systems too
      const enrollRes = await apexAdmin.post('/api/v1/company/users').send({
        name: 'Priya Nair',
        email: 'priya@horizon-demo.local',
        employeeId: 'EMP-900',
        role: 'employee',
        temporaryPassword: 'TempPassword!900',
      });
      assert.equal(enrollRes.status, 201);
      const apexMembershipId = enrollRes.body.data.member.id;

      // Sign Priya into BOTH companies concurrently
      const { agent: horizonAgent, res: hLogin } = await loginWorkspace('horizon-biolabs', 'EMP-001');
      const { agent: apexAgent, res: aLogin } = await loginWorkspace('apex-systems', 'EMP-900');
      assert.equal(hLogin.status, 200);
      assert.equal(aLogin.status, 200);

      // Deactivate Priya's Apex membership only
      const deactRes = await apexAdmin
        .patch(`/api/v1/company/users/${apexMembershipId}/status`)
        .send({ status: 'inactive' });
      assert.equal(deactRes.status, 200);

      // Apex session is immediately blocked
      const apexMeAfter = await apexAgent.get('/api/v1/auth/me');
      assert.equal(apexMeAfter.status, 403);

      // Horizon BioLabs session MUST remain valid and uninterrupted
      const horizonMeAfter = await horizonAgent.get('/api/v1/auth/me');
      assert.equal(horizonMeAfter.status, 200);
      assert.equal(horizonMeAfter.body.data.company.slug, 'horizon-biolabs');

      // Even if Apex membership is later reactivated, the old Apex session token stays revoked (mtv mismatch)
      await apexAdmin
        .patch(`/api/v1/company/users/${apexMembershipId}/status`)
        .send({ status: 'active' });
      const staleApexMe = await apexAgent.get('/api/v1/auth/me');
      assert.equal(staleApexMe.status, 401);
    });

    it('rolls back registration approval cleanly after Company and User creation without deleting existing users', async (t) => {
      // Case A: Brand-new user — fail at CompanyMembership.create and verify Company, User & Registration rollback
      const regNewRes = await request(app).post('/api/v1/company-registrations').send({
        companyName: 'Rollback New Corp',
        desiredSlug: 'rollback-new-corp',
        businessEmail: 'newowner@rollback-demo.local',
        contactName: 'Rollback New Owner',
      });
      assert.equal(regNewRes.status, 201);
      const regNewId = regNewRes.body.data.registration.id;

      const { agent: superAgent } = await loginPlatform();

      const membershipMock = t.mock.method(CompanyMembership, 'create', async () => {
        throw new Error('Simulated membership provisioning failure');
      });

      const failedApproveNew = await superAgent
        .post(`/api/v1/platform/registrations/${regNewId}/approve`)
        .send({ adminEmployeeId: 'ADM-001' });
      assert.equal(failedApproveNew.status, 500);

      // Both Company & newly created User must be rolled back and Registration reverted to pending
      assert.equal(await Company.findOne({ slug: 'rollback-new-corp' }).lean(), null);
      assert.equal(await User.findOne({ email: 'newowner@rollback-demo.local' }).lean(), null);
      const regAfterNewFail = await CompanyRegistration.findById(regNewId).lean();
      assert.equal(regAfterNewFail.status, 'pending');
      assert.equal(regAfterNewFail.provisionedCompanyId, null);

      // Case B: Existing user registering a second company — rollback must NEVER delete pre-existing User
      const existingPriya = await User.findOne({ email: 'priya@horizon-demo.local' }).lean();
      assert.ok(existingPriya);

      const regExistingRes = await request(app).post('/api/v1/company-registrations').send({
        companyName: 'Priya Second Lab',
        desiredSlug: 'priya-second-lab',
        businessEmail: 'priya@horizon-demo.local',
        contactName: 'Priya Nair',
      });
      assert.equal(regExistingRes.status, 201);
      const regExistingId = regExistingRes.body.data.registration.id;

      const failedApproveExisting = await superAgent
        .post(`/api/v1/platform/registrations/${regExistingId}/approve`)
        .send({ adminEmployeeId: 'ADM-001' });
      assert.equal(failedApproveExisting.status, 500);

      assert.equal(await Company.findOne({ slug: 'priya-second-lab' }).lean(), null);
      const regAfterExistingFail = await CompanyRegistration.findById(regExistingId).lean();
      assert.equal(regAfterExistingFail.status, 'pending');
      // Pre-existing User MUST still exist
      assert.ok(await User.findById(existingPriya._id).lean());

      // Restore mock and confirm clean approval now succeeds
      membershipMock.mock.restore();
      const cleanApprove = await superAgent
        .post(`/api/v1/platform/registrations/${regNewId}/approve`)
        .send({ adminEmployeeId: 'ADM-001' });
      assert.equal(cleanApprove.status, 201);
    });

    it('generates strictly unique sequential taskCodes under concurrent creation', async () => {
      const { agent: adminAgent } = await loginWorkspace('apex-systems', 'ADM-001');
      const dirRes = await adminAgent.get('/api/v1/company/directory');
      const marcus = dirRes.body.data.members.find((m) => m.employeeId === 'EMP-001');

      const projRes = await adminAgent.post('/api/v1/projects').send({
        name: 'Concurrency Stress Project',
        code: 'CONC',
        memberUserIds: [marcus.userId],
      });
      assert.equal(projRes.status, 201);
      const projId = projRes.body.data.project._id;
      const dueDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

      const results = await Promise.all(
        [1, 2, 3, 4, 5].map((n) =>
          adminAgent.post('/api/v1/tasks').send({
            projectId: projId,
            title: `Concurrent Task #${n}`,
            assignedTo: marcus.userId,
            priority: 'medium',
            dueDate,
          })
        )
      );

      for (const r of results) {
        assert.equal(r.status, 201);
      }
      const codes = results.map((r) => r.body.data.task.taskCode).sort();
      assert.deepEqual(codes, ['CONC-1', 'CONC-2', 'CONC-3', 'CONC-4', 'CONC-5']);
    });

    it('recovers taskSeq safely on legacy sparse projects with high suffixes and low task counts', async () => {
      const { agent: adminAgent } = await loginWorkspace('apex-systems', 'ADM-001');
      const dirRes = await adminAgent.get('/api/v1/company/directory');
      const marcus = dirRes.body.data.members.find((m) => m.employeeId === 'EMP-001');
      const apex = await Company.findOne({ slug: 'apex-systems' }).lean();

      const projRes = await adminAgent.post('/api/v1/projects').send({
        name: 'Sparse Legacy Project',
        code: 'SPRS',
        memberUserIds: [marcus.userId],
      });
      assert.equal(projRes.status, 201);
      const projId = projRes.body.data.project._id;

      // Simulate legacy project where taskSeq=0 and only SPRS-1 & SPRS-15 exist (count=2, maxSuffix=15)
      const due = new Date(Date.now() + 7 * 86400000);
      await Task.insertMany([
        {
          companyId: apex._id,
          projectId: projId,
          taskCode: 'SPRS-1',
          title: 'Legacy Task 1',
          assignedTo: marcus.userId,
          assignedBy: marcus.userId,
          dueDate: due,
        },
        {
          companyId: apex._id,
          projectId: projId,
          taskCode: 'SPRS-15',
          title: 'Legacy Task 15',
          assignedTo: marcus.userId,
          assignedBy: marcus.userId,
          dueDate: due,
        },
      ]);

      const newTaskRes = await adminAgent.post('/api/v1/tasks').send({
        projectId: projId,
        title: 'Post-Migration Task',
        assignedTo: marcus.userId,
        dueDate: due.toISOString().slice(0, 10),
      });
      assert.equal(newTaskRes.status, 201);
      assert.equal(newTaskRes.body.data.task.taskCode, 'SPRS-16');

      const updatedProj = await Project.findById(projId).lean();
      assert.equal(updatedProj.taskSeq, 16);
    });

    it('enforces strict calendar dates, timezone-safe today boundary, and date-only PATCH validation', async () => {
      const { agent: adminAgent } = await loginWorkspace('apex-systems', 'ADM-001');
      const { agent: noahAgent } = await loginWorkspace('apex-systems', 'TL-001');

      const dirRes = await adminAgent.get('/api/v1/company/directory');
      const marcus = dirRes.body.data.members.find((m) => m.employeeId === 'EMP-001');

      const startIn10 = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
      const dueIn20 = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
      const projRes = await adminAgent.post('/api/v1/projects').send({
        name: 'Strict Date Project',
        code: 'DATE',
        startDate: startIn10,
        dueDate: dueIn20,
        memberUserIds: [marcus.userId],
      });
      assert.equal(projRes.status, 201);
      const projId = projRes.body.data.project._id;

      // Reject calendar overflow & numeric strings
      for (const badDate of ['2026-02-31', '2026-13-01', '12345', 'not-a-date']) {
        const resBad = await adminAgent.post('/api/v1/tasks').send({
          projectId: projId,
          title: 'Malformed Date Task',
          assignedTo: marcus.userId,
          dueDate: badDate,
        });
        assert.equal(resBad.status, 400);
      }

      // Reject partial PATCH /projects/:id inverting startDate & dueDate
      const invProjPatch = await adminAgent
        .patch(`/api/v1/projects/${projId}`)
        .send({ dueDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10) });
      assert.equal(invProjPatch.status, 400);

      // Authoritative UTC today boundary (exact UTC day, no UTC-12 tolerance)
      const todayProjRes = await adminAgent.post('/api/v1/projects').send({
        name: 'Today Timezone Project',
        code: 'TZP',
        memberUserIds: [marcus.userId],
      });
      assert.equal(todayProjRes.status, 201);

      const utcToday = new Date().toISOString().slice(0, 10);
      const todayTaskRes = await adminAgent.post('/api/v1/tasks').send({
        projectId: todayProjRes.body.data.project._id,
        title: 'UTC Today Task',
        assignedTo: marcus.userId,
        dueDate: utcToday,
      });
      assert.equal(todayTaskRes.status, 201);
      assert.equal(todayTaskRes.body.data.task.dueDate, `${utcToday}T00:00:00.000Z`);

      // Reject strictly past due date (>2 days ago)
      const pastDueTask = await adminAgent.post('/api/v1/tasks').send({
        projectId: projId,
        title: 'Past Due Task',
        assignedTo: marcus.userId,
        dueDate: '2020-01-01',
      });
      assert.equal(pastDueTask.status, 400);

      // Reject task due before project startDate
      const in2Days = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
      const beforeStartTask = await adminAgent.post('/api/v1/tasks').send({
        projectId: projId,
        title: 'Before Project Start',
        assignedTo: marcus.userId,
        dueDate: in2Days,
      });
      assert.equal(beforeStartTask.status, 400);

      // Reject malformed & inverted report dates, and allow same-day ISO->date-only PATCH
      const teamsRes = await noahAgent.get('/api/v1/teams');
      const coreTeam = teamsRes.body.data.teams.find((t) => t.name === 'Core Platform Team');

      const badReport = await noahAgent.post('/api/v1/team-reports').send({
        teamId: coreTeam._id,
        title: 'Inverted Dates Report',
        reportPeriodStart: '2026-12-20',
        reportPeriodEnd: '2026-12-10',
        content: { summary: 'Summary with inverted reporting dates.' },
      });
      assert.equal(badReport.status, 400);

      const goodReport = await noahAgent.post('/api/v1/team-reports').send({
        teamId: coreTeam._id,
        title: 'Same-Day Boundary Report',
        reportPeriodStart: '2026-12-10T14:30:00.000Z',
        reportPeriodEnd: '2026-12-18T14:30:00.000Z',
        content: { summary: 'Valid reporting period summary text.' },
      });
      assert.equal(goodReport.status, 201);

      const sameDayPatch = await noahAgent
        .patch(`/api/v1/team-reports/${goodReport.body.data.report._id}`)
        .send({ reportPeriodEnd: '2026-12-10' });
      assert.equal(sameDayPatch.status, 200);

      const badPatch = await noahAgent
        .patch(`/api/v1/team-reports/${goodReport.body.data.report._id}`)
        .send({ reportPeriodEnd: '2026-12-01' });
      assert.equal(badPatch.status, 400);
    });

    it('uses authoritative company timezone (UTC, Asia/Kolkata, western TZ) around midnight while preserving overdue task updates', async (t) => {
      // Pure helper checks across deterministic UTC fallback and boundary timestamps
      assert.equal(resolveTimeZone(undefined), 'UTC');
      assert.equal(resolveTimeZone('Invalid/Zone'), 'UTC');
      assert.equal(isValidTimeZone('Asia/Kolkata'), true);
      assert.equal(isValidTimeZone('Invalid/Zone'), false);

      const kolkataMidnightBeforeUtc = new Date('2026-12-18T20:00:00.000Z'); // 2026-12-19 01:30 IST
      assert.equal(getCompanyTodayUTC('UTC', kolkataMidnightBeforeUtc).toISOString(), '2026-12-18T00:00:00.000Z');
      assert.equal(getCompanyTodayUTC(null, kolkataMidnightBeforeUtc).toISOString(), '2026-12-18T00:00:00.000Z');
      assert.equal(
        getCompanyTodayUTC('Asia/Kolkata', kolkataMidnightBeforeUtc).toISOString(),
        '2026-12-19T00:00:00.000Z'
      );

      const laAfterUtcMidnight = new Date('2026-12-19T02:00:00.000Z'); // 2026-12-18 18:00 PST
      assert.equal(getCompanyTodayUTC('UTC', laAfterUtcMidnight).toISOString(), '2026-12-19T00:00:00.000Z');
      assert.equal(
        getCompanyTodayUTC('America/Los_Angeles', laAfterUtcMidnight).toISOString(),
        '2026-12-18T00:00:00.000Z'
      );
      assert.equal(
        toDateOnlyUTC('2026-12-18T20:00:00-08:00', 'America/Los_Angeles').toISOString(),
        '2026-12-18T00:00:00.000Z'
      );
      assert.equal(
        toDateOnlyUTC('2026-12-18T20:00:00.000Z', 'Asia/Kolkata').toISOString(),
        '2026-12-19T00:00:00.000Z'
      );

      const { agent: adminAgent } = await loginWorkspace('apex-systems', 'ADM-001');
      const { agent: liamAgent } = await loginWorkspace('apex-systems', 'MGR-001');
      const dirRes = await adminAgent.get('/api/v1/company/directory');
      const marcus = dirRes.body.data.members.find((m) => m.employeeId === 'EMP-001');

      const badTzRes = await adminAgent
        .patch('/api/v1/company/profile')
        .send({ settings: { timezone: 'Mars/Olympus' } });
      assert.equal(badTzRes.status, 400);

      const projRes = await adminAgent.post('/api/v1/projects').send({
        name: 'Timezone Authority Project',
        code: 'TZAP',
        memberUserIds: [marcus.userId],
      });
      assert.equal(projRes.status, 201);
      const projId = projRes.body.data.project._id;

      const realNow = new Date();
      const baseDayMs = Date.UTC(realNow.getUTCFullYear(), realNow.getUTCMonth(), realNow.getUTCDate());
      const dayStr = (offsetDays) => new Date(baseDayMs + offsetDays * 86400000).toISOString().slice(0, 10);

      try {
        // 1. Asia/Kolkata (UTC+05:30) at 20:00Z on day0 -> already 01:30 on day+1 in Kolkata
        const setIstRes = await adminAgent
          .patch('/api/v1/company/profile')
          .send({ settings: { timezone: 'Asia/Kolkata' } });
        assert.equal(setIstRes.status, 200);

        t.mock.timers.enable({ apis: ['Date'], now: baseDayMs + 20 * 3600000 });

        const istYesterdayTask = await adminAgent.post('/api/v1/tasks').send({
          projectId: projId,
          title: 'Yesterday in IST Task',
          assignedTo: marcus.userId,
          dueDate: dayStr(0),
        });
        assert.equal(istYesterdayTask.status, 400);

        const istTodayTask = await adminAgent.post('/api/v1/tasks').send({
          projectId: projId,
          title: 'Today in IST Task',
          assignedTo: marcus.userId,
          dueDate: dayStr(1),
        });
        assert.equal(istTodayTask.status, 201);
        assert.equal(istTodayTask.body.data.task.dueDate, `${dayStr(1)}T00:00:00.000Z`);

        // 2. Default UTC at 02:00Z on day+1 -> day0 is yesterday in UTC and must be rejected (no UTC-12 tolerance)
        await Company.updateOne({ slug: 'apex-systems' }, { $unset: { 'settings.timezone': '' } });
        t.mock.timers.setTime(baseDayMs + 26 * 3600000);

        const utcYesterdayTask = await adminAgent.post('/api/v1/tasks').send({
          projectId: projId,
          title: 'Yesterday in UTC Task',
          assignedTo: marcus.userId,
          dueDate: dayStr(0),
        });
        assert.equal(utcYesterdayTask.status, 400);

        const utcTodayTask = await adminAgent.post('/api/v1/tasks').send({
          projectId: projId,
          title: 'Today in UTC Task',
          assignedTo: marcus.userId,
          dueDate: dayStr(1),
        });
        assert.equal(utcTodayTask.status, 201);
        assert.equal(utcTodayTask.body.data.task.dueDate, `${dayStr(1)}T00:00:00.000Z`);

        // 3. Western timezone (America/Los_Angeles) at 02:00Z on day+1 -> still day0 in LA
        const setLaRes = await adminAgent
          .patch('/api/v1/company/profile')
          .send({ settings: { timezone: 'America/Los_Angeles' } });
        assert.equal(setLaRes.status, 200);

        const laYesterdayTask = await adminAgent.post('/api/v1/tasks').send({
          projectId: projId,
          title: 'Yesterday in LA Task',
          assignedTo: marcus.userId,
          dueDate: dayStr(-1),
        });
        assert.equal(laYesterdayTask.status, 400);

        const laTodayTask = await adminAgent.post('/api/v1/tasks').send({
          projectId: projId,
          title: 'Today in LA Task',
          assignedTo: marcus.userId,
          dueDate: dayStr(0),
        });
        assert.equal(laTodayTask.status, 201);
        assert.equal(laTodayTask.body.data.task.dueDate, `${dayStr(0)}T00:00:00.000Z`);

        // Task due today in LA must not be marked overdue, and ISO persistence stays consistent with PATCH comparison
        const overdueListRes = await adminAgent.get('/api/v1/tasks?overdue=true');
        assert.equal(overdueListRes.status, 200);
        const overdueIds = overdueListRes.body.data.tasks.map((task) => task._id.toString());
        assert.equal(overdueIds.includes(laTodayTask.body.data.task._id.toString()), false);

        const laIsoProj = await adminAgent.post('/api/v1/projects').send({
          name: 'LA ISO Consistency Project',
          code: 'LAISO',
          startDate: `${dayStr(0)}T18:00:00-08:00`,
          dueDate: dayStr(0),
        });
        assert.equal(laIsoProj.status, 201);
        assert.equal(laIsoProj.body.data.project.startDate, `${dayStr(0)}T00:00:00.000Z`);
        assert.equal(laIsoProj.body.data.project.dueDate, `${dayStr(0)}T00:00:00.000Z`);

        const laPatchSameDay = await adminAgent
          .patch(`/api/v1/projects/${laIsoProj.body.data.project._id}`)
          .send({ dueDate: dayStr(0) });
        assert.equal(laPatchSameDay.status, 200);

        // 4. Preserve ability for Managers to update already-overdue tasks
        const existingOverdue = await Task.findOne({ taskCode: 'ORION-3' }).lean();
        assert.ok(existingOverdue);
        const updateOverdueRes = await liamAgent.patch(`/api/v1/tasks/${existingOverdue._id}`).send({
          priority: 'urgent',
          progressPercent: 80,
          dueDate: dayStr(-1),
        });
        assert.equal(updateOverdueRes.status, 200);
        assert.equal(updateOverdueRes.body.data.task.priority, 'urgent');
        assert.equal(updateOverdueRes.body.data.task.dueDate, `${dayStr(-1)}T00:00:00.000Z`);
      } finally {
        t.mock.timers.reset();
        await Company.updateOne({ slug: 'apex-systems' }, { $set: { 'settings.timezone': 'UTC' } });
      }
    });

    it('restricts null-team submission notifications to direct project leads and preserves historical submission team ownership on task reassignment', async () => {
      const { agent: adminAgent } = await loginWorkspace('apex-systems', 'ADM-001');
      const { agent: noahAgent } = await loginWorkspace('apex-systems', 'TL-001');
      const { agent: chloeAgent } = await loginWorkspace('apex-systems', 'EMP-002');
      const { agent: marcusAgent } = await loginWorkspace('apex-systems', 'EMP-001');

      const apex = await Company.findOne({ slug: 'apex-systems' }).lean();
      const teamsRes = await adminAgent.get('/api/v1/teams');
      const coreTeam = teamsRes.body.data.teams.find((t) => t.name === 'Core Platform Team');
      const designTeam = teamsRes.body.data.teams.find((t) => t.name === 'Design Studio Team');

      const dirRes = await adminAgent.get('/api/v1/company/directory');
      const chloe = dirRes.body.data.members.find((m) => m.employeeId === 'EMP-002');
      const sofia = dirRes.body.data.members.find((m) => m.employeeId === 'TL-002');
      const noah = dirRes.body.data.members.find((m) => m.employeeId === 'TL-001');

      // Null-team notification scoping: project has Core Platform Team (Noah is TL) + Sofia as direct project lead
      const projRes = await adminAgent.post('/api/v1/projects').send({
        name: 'Notification Scope Project',
        code: 'NTFS',
        teamIds: [coreTeam._id, designTeam._id],
      });
      assert.equal(projRes.status, 201);
      const projId = projRes.body.data.project._id;

      await adminAgent.post(`/api/v1/projects/${projId}/members`).send({
        targetType: 'user',
        userId: sofia.userId,
        projectRole: 'lead',
      });

      const due = new Date(Date.now() + 6 * 86400000).toISOString().slice(0, 10);
      const nullTeamTaskRes = await adminAgent.post('/api/v1/tasks').send({
        projectId: projId,
        teamId: null,
        title: 'Direct Lead Only Notification Task',
        assignedTo: chloe.userId,
        dueDate: due,
      });
      assert.equal(nullTeamTaskRes.status, 201);
      const nullTaskId = nullTeamTaskRes.body.data.task._id;

      const nullSubRes = await chloeAgent
        .post(`/api/v1/tasks/${nullTaskId}/submissions`)
        .send({ workSummary: 'Null-team deliverable summary for direct lead.' });
      assert.equal(nullSubRes.status, 201);
      const nullSubId = nullSubRes.body.data.submission._id;

      // Sofia (direct project lead) MUST receive notification; Noah (team lead of Core Platform only) must NOT
      const sofiaNotif = await Notification.findOne({
        companyId: apex._id,
        recipientId: sofia.userId,
        resourceId: nullSubId,
      }).lean();
      const noahNotif = await Notification.findOne({
        companyId: apex._id,
        recipientId: noah.userId,
        resourceId: nullSubId,
      }).lean();
      assert.ok(sofiaNotif);
      assert.equal(noahNotif, null);

      // Historical submission team ownership across task team reassignment:
      // 1) Task starts in Core Platform Team; Chloe submits -> submission.teamId = Core Platform Team
      const teamTaskRes = await adminAgent.post('/api/v1/tasks').send({
        projectId: projId,
        teamId: coreTeam._id,
        title: 'Team Transfer Task',
        assignedTo: chloe.userId,
        dueDate: due,
      });
      assert.equal(teamTaskRes.status, 201);
      const teamTaskId = teamTaskRes.body.data.task._id;

      const subCoreRes = await chloeAgent
        .post(`/api/v1/tasks/${teamTaskId}/submissions`)
        .send({ workSummary: 'Work completed under Core Platform Team.' });
      assert.equal(subCoreRes.status, 201);
      const oldSubId = subCoreRes.body.data.submission._id;

      // 2) Reassign task to Design Studio Team (where Marcus is Team Lead, NOT Core Platform Team Lead)
      const reassignRes = await adminAgent.post(`/api/v1/tasks/${teamTaskId}/assign`).send({
        assignedTo: chloe.userId,
        teamId: designTeam._id,
      });
      assert.equal(reassignRes.status, 200);

      // Marcus (Design Studio Team Lead) must NOT view or review the historical Core Platform submission
      const marcusViewOld = await marcusAgent.get(`/api/v1/submissions/${oldSubId}`);
      assert.equal(marcusViewOld.status, 403);
      const marcusReviewOld = await marcusAgent
        .post(`/api/v1/submissions/${oldSubId}/reviews`)
        .send({ decision: 'revision_requested', comments: 'Attempted cross-team historical review' });
      assert.equal(marcusReviewOld.status, 403);

      // Noah (Core Platform Team Lead) CAN still view & decide the historical Core Platform submission
      const noahReviewOld = await noahAgent
        .post(`/api/v1/submissions/${oldSubId}/reviews`)
        .send({ decision: 'revision_requested', comments: 'Historical Core Platform feedback.' });
      assert.equal(noahReviewOld.status, 200);

      // 3) Chloe resubmits AFTER reassignment -> new submission belongs to Design Studio Team; Marcus reviews it, Noah cannot
      const subDesignRes = await chloeAgent
        .post(`/api/v1/tasks/${teamTaskId}/submissions`)
        .send({ workSummary: 'Resubmitted under Design Studio Team.' });
      assert.equal(subDesignRes.status, 201);
      const newSubId = subDesignRes.body.data.submission._id;

      const noahReviewNew = await noahAgent
        .post(`/api/v1/submissions/${newSubId}/reviews`)
        .send({ decision: 'approved', comments: 'Noah should not review Design Studio submission' });
      assert.equal(noahReviewNew.status, 403);

      const marcusReviewNew = await marcusAgent
        .post(`/api/v1/submissions/${newSubId}/reviews`)
        .send({ decision: 'approved', comments: 'Approved by Design Studio Team Lead.' });
      assert.equal(marcusReviewNew.status, 200);
    });
  });

  describe('6. Batch 4 Workflow APIs (Reports, Members, Users, Audit, Platform Details)', () => {
    it('supports report editing, blocks editing approved reports, removes project members, validates employee updates, filters audit logs, and returns safe platform company details', async () => {
      const { agent: adminAgent } = await loginWorkspace('apex-systems', 'ADM-001');
      const { agent: empAgent } = await loginWorkspace('apex-systems', 'EMP-001');
      const { agent: platformAgent } = await loginPlatform();

      // 1) Project member removal
      const dirRes = await adminAgent.get('/api/v1/company/directory');
      const chloe = dirRes.body.data.members.find((m) => m.employeeId === 'EMP-002');
      const projRes = await adminAgent.post('/api/v1/projects').send({
        name: 'Member Removal Project',
        code: 'MRMV',
      });
      assert.equal(projRes.status, 201);
      const projId = projRes.body.data.project._id;

      const addMemRes = await adminAgent.post(`/api/v1/projects/${projId}/members`).send({
        targetType: 'user',
        userId: chloe.userId,
        projectRole: 'contributor',
      });
      assert.equal(addMemRes.status, 201);
      const membershipId = addMemRes.body.data.membership._id;

      const delMemRes = await adminAgent.delete(`/api/v1/projects/${projId}/members/${membershipId}`);
      assert.equal(delMemRes.status, 200);

      // 2) Employee update & duplicate Employee ID rejection (409)
      const usersRes = await adminAgent.get('/api/v1/company/users?search=EMP-002');
      const chloeMember = usersRes.body.data.users.find((u) => u.employeeId === 'EMP-002');
      assert.ok(chloeMember);

      const dupEmpIdRes = await adminAgent
        .patch(`/api/v1/company/users/${chloeMember.id}`)
        .send({ employeeId: 'EMP-001' });
      assert.equal(dupEmpIdRes.status, 409);

      const updEmpRes = await adminAgent
        .patch(`/api/v1/company/users/${chloeMember.id}`)
        .send({ jobTitle: 'Lead Product Designer' });
      assert.equal(updEmpRes.status, 200);

      // 3) Audit log filtering & RBAC
      const empAuditRes = await empAgent.get('/api/v1/audit-logs');
      assert.equal(empAuditRes.status, 403);

      const filteredAuditRes = await adminAgent.get('/api/v1/audit-logs?resourceType=ProjectMembership&page=1&limit=5');
      assert.equal(filteredAuditRes.status, 200);
      assert.ok(filteredAuditRes.body.data.logs.every((l) => l.resourceType === 'ProjectMembership'));

      // 4) Platform company details without private work content
      const companiesRes = await platformAgent.get('/api/v1/platform/companies');
      const apexRow = companiesRes.body.data.companies.find((c) => c.slug === 'apex-systems');
      const detailRes = await platformAgent.get(`/api/v1/platform/companies/${apexRow._id}`);
      assert.equal(detailRes.status, 200);
      assert.equal(detailRes.body.data.company.slug, 'apex-systems');
      assert.ok(detailRes.body.data.company.operationalStats);
      assert.equal(detailRes.body.data.tasks, undefined);
      assert.equal(detailRes.body.data.submissions, undefined);
    });

    it('enforces hybrid company-employee vs team-lead boundaries on directory and task creation', async () => {
      // EMP-001 (Marcus) has company role "employee", "employee" on Core Platform Team, and "team_lead" on Design Studio Team
      const { agent: marcusAgent } = await loginWorkspace('apex-systems', 'EMP-001');
      // EMP-002 (Chloe) has company role "employee" and no team_lead/manager or direct project oversight role
      const { agent: chloeAgent } = await loginWorkspace('apex-systems', 'EMP-002');

      // Pure employee cannot access company directory or create tasks
      const chloeDirRes = await chloeAgent.get('/api/v1/company/directory');
      assert.equal(chloeDirRes.status, 403);

      // Hybrid team_lead CAN access directory to assign tasks within their led team's projects
      const marcusDirRes = await marcusAgent.get('/api/v1/company/directory');
      assert.equal(marcusDirRes.status, 200);
      const chloeMember = marcusDirRes.body.data.members.find((m) => m.employeeId === 'EMP-002');
      assert.ok(chloeMember);

      // Locate a Design Studio project (where Marcus is team_lead) vs Core Platform project (where Marcus is employee only)
      const projRes = await marcusAgent.get('/api/v1/projects');
      assert.equal(projRes.status, 200);
      const novaProj = projRes.body.data.projects.find((p) => p.code === 'NOVA');
      const pulseProj = projRes.body.data.projects.find((p) => p.code === 'PULSE');
      assert.ok(novaProj && pulseProj);

      // Allowed on NOVA (Design Studio Team where Marcus is team_lead)
      const futureDue = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
      const allowedTaskRes = await marcusAgent.post('/api/v1/tasks').send({
        projectId: novaProj._id,
        title: 'Design Studio Lead Task',
        description: 'Created by hybrid team lead within led team scope',
        assignedTo: chloeMember.userId,
        priority: 'medium',
        dueDate: futureDue,
      });
      assert.equal(allowedTaskRes.status, 201);

      // Forbidden on PULSE (Core Platform Team where Marcus is only employee)
      const forbiddenTaskRes = await marcusAgent.post('/api/v1/tasks').send({
        projectId: pulseProj._id,
        title: 'Unauthorized Core Platform Task',
        description: 'Must be rejected because team_lead role is not company-wide',
        assignedTo: chloeMember.userId,
        priority: 'medium',
        dueDate: futureDue,
      });
      assert.equal(forbiddenTaskRes.status, 403);

      // Pure employee cannot create tasks even in their own project
      const chloeTaskRes = await chloeAgent.post('/api/v1/tasks').send({
        projectId: novaProj._id,
        title: 'Pure Employee Task',
        description: 'Must be rejected',
        assignedTo: chloeMember.userId,
        priority: 'low',
        dueDate: futureDue,
      });
      assert.equal(chloeTaskRes.status, 403);
    });
  });

  describe('7. Phase 3 Remediation — ISS-001, ISS-002, ISS-003', () => {
    it('ISS-001: restricts recentActivities audit records on /analytics/dashboard to Company Admin and Manager only', async () => {
      const { agent: adminAgent } = await loginWorkspace('apex-systems', 'ADM-001');
      const { agent: mgrAgent } = await loginWorkspace('apex-systems', 'MGR-001');
      const { agent: leadAgent } = await loginWorkspace('apex-systems', 'TL-001');
      const { agent: empAgent } = await loginWorkspace('apex-systems', 'EMP-002');

      const [adminDash, mgrDash, leadDash, empDash] = await Promise.all([
        adminAgent.get('/api/v1/analytics/dashboard'),
        mgrAgent.get('/api/v1/analytics/dashboard'),
        leadAgent.get('/api/v1/analytics/dashboard'),
        empAgent.get('/api/v1/analytics/dashboard'),
      ]);

      assert.equal(adminDash.status, 200);
      assert.equal(mgrDash.status, 200);
      assert.equal(leadDash.status, 200);
      assert.equal(empDash.status, 200);

      // Authorized roles receive audit activity and standard dashboard summary
      assert.ok(Array.isArray(adminDash.body.data.recentActivities));
      assert.ok(adminDash.body.data.recentActivities.length > 0);
      assert.ok(Array.isArray(mgrDash.body.data.recentActivities));
      assert.ok(mgrDash.body.data.recentActivities.length > 0);

      // Unauthorized roles receive empty recentActivities while preserving permitted analytics
      assert.deepEqual(leadDash.body.data.recentActivities, []);
      assert.ok(leadDash.body.data.summary);
      assert.ok(Array.isArray(leadDash.body.data.dailyThroughput));

      assert.deepEqual(empDash.body.data.recentActivities, []);
      assert.ok(empDash.body.data.summary);
      assert.ok(Array.isArray(empDash.body.data.dailyThroughput));
    });

    it('ISS-002: computes consistent overdueTasks snapshot across report create, update, and submit in UTC, Asia/Kolkata, and America/New_York', async (t) => {
      const { agent: adminAgent } = await loginWorkspace('apex-systems', 'ADM-001');
      const { agent: leadAgent } = await loginWorkspace('apex-systems', 'TL-001');

      const teamsRes = await adminAgent.get('/api/v1/teams');
      const coreTeam = teamsRes.body.data.teams.find((tm) => tm.name === 'Core Platform Team');
      const projRes = await adminAgent.get('/api/v1/projects');
      const pulseProj = projRes.body.data.projects.find((p) => p.code === 'PULSE');
      const dirRes = await adminAgent.get('/api/v1/company/directory');
      const marcus = dirRes.body.data.members.find((m) => m.employeeId === 'EMP-001');
      const noah = dirRes.body.data.members.find((m) => m.employeeId === 'TL-001');
      assert.ok(coreTeam && pulseProj && marcus && noah);

      // Isolate ISS-002 in a dedicated team so seeded tasks with relative dueDates never affect snapshot counts
      const isolatedTeam = await Team.create({
        companyId: coreTeam.companyId,
        name: 'TZ Isolation Team',
        description: 'Isolated team for deterministic ISS-002 timezone testing',
        createdBy: noah.userId,
      });
      const isolatedLeadMembership = await TeamMembership.create({
        companyId: coreTeam.companyId,
        teamId: isolatedTeam._id,
        userId: noah.userId,
        teamRole: 'team_lead',
        status: 'active',
      });

      // Create a controlled open task due 2026-12-18 under Asia/Kolkata (after 2026-12-18T20:00Z it is Dec 19 IST)
      const boundaryDue = new Date(Date.UTC(2026, 11, 18, 0, 0, 0));
      const controlledTask = await Task.create({
        companyId: coreTeam.companyId,
        projectId: pulseProj._id,
        teamId: isolatedTeam._id,
        taskCode: 'PULSE-TZ99',
        title: 'Boundary TZ Snapshot Task',
        description: 'Controlled task for ISS-002',
        createdBy: marcus.userId,
        assignedBy: marcus.userId,
        assignedTo: marcus.userId,
        priority: 'medium',
        status: 'in_progress',
        dueDate: boundaryDue,
      });

      const createdReportIds = [];
      try {
        // Freeze wall clock at 2026-12-18T20:00:00Z (Dec 18 in UTC & America/New_York, Dec 19 01:30 in Asia/Kolkata)
        t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 18, 20, 0, 0) });

        const checkSnapshotForTz = async (tz, label) => {
          const tzRes = await adminAgent
            .patch('/api/v1/company/profile')
            .send({ settings: { timezone: tz } });
          assert.equal(tzRes.status, 200);

          const createRes = await leadAgent.post('/api/v1/team-reports').send({
            teamId: isolatedTeam._id,
            title: `TZ Report ${label}`,
            reportPeriodStart: '2026-12-01',
            reportPeriodEnd: '2026-12-18',
            content: { summary: 'Initial summary' },
          });
          assert.equal(createRes.status, 201);
          const reportId = createRes.body.data.report._id;
          createdReportIds.push(reportId);
          const createOverdue = createRes.body.data.report.content.metricsSnapshot.overdueTasks;

          const updateRes = await leadAgent.patch(`/api/v1/team-reports/${reportId}`).send({
            content: { summary: 'Updated summary' },
          });
          assert.equal(updateRes.status, 200);
          const updateOverdue = updateRes.body.data.report.content.metricsSnapshot.overdueTasks;

          const submitRes = await leadAgent.post(`/api/v1/team-reports/${reportId}/submit`).send({});
          assert.equal(submitRes.status, 200);
          const submitOverdue = submitRes.body.data.report.content.metricsSnapshot.overdueTasks;

          assert.equal(updateOverdue, createOverdue, `${label}: update overdueTasks should match create`);
          assert.equal(submitOverdue, createOverdue, `${label}: submit overdueTasks should match create`);
          return createOverdue;
        };

        const utcOverdue = await checkSnapshotForTz('UTC', 'UTC');
        const nyOverdue = await checkSnapshotForTz('America/New_York', 'NY');
        const istOverdue = await checkSnapshotForTz('Asia/Kolkata', 'IST');

        assert.equal(utcOverdue, 0);
        assert.equal(nyOverdue, utcOverdue);
        assert.equal(istOverdue, utcOverdue + 1);
      } finally {
        t.mock.timers.reset();
        await TeamReport.deleteMany({ _id: { $in: createdReportIds } });
        await Task.deleteOne({ _id: controlledTask._id });
        await TeamMembership.deleteOne({ _id: isolatedLeadMembership._id });
        await Team.deleteOne({ _id: isolatedTeam._id });
        await adminAgent.patch('/api/v1/company/profile').send({ settings: { timezone: 'UTC' } });
      }
    });

    it('ISS-003: buckets 7-day dailyThroughput using company timezone across UTC, Asia/Kolkata, America/New_York, and DST transitions', async (t) => {
      const { agent: adminAgent } = await loginWorkspace('apex-systems', 'ADM-001');
      const teamsRes = await adminAgent.get('/api/v1/teams');
      const coreTeam = teamsRes.body.data.teams.find((tm) => tm.name === 'Core Platform Team');
      const projRes = await adminAgent.get('/api/v1/projects');
      const pulseProj = projRes.body.data.projects.find((p) => p.code === 'PULSE');
      const dirRes = await adminAgent.get('/api/v1/company/directory');
      const marcus = dirRes.body.data.members.find((m) => m.employeeId === 'EMP-001');

      // Controlled completed tasks for boundary & DST checks
      const tDecBoundary = await Task.create({
        companyId: coreTeam.companyId,
        projectId: pulseProj._id,
        teamId: coreTeam._id,
        taskCode: 'PULSE-TP01',
        title: 'Midnight Boundary Completion',
        description: 'Controlled completion at 2026-12-18T20:00Z',
        createdBy: marcus.userId,
        assignedBy: marcus.userId,
        assignedTo: marcus.userId,
        priority: 'medium',
        status: 'completed',
        dueDate: new Date(Date.UTC(2026, 11, 20)),
        completedAt: new Date(Date.UTC(2026, 11, 18, 20, 0, 0)),
      });

      const tDstPre = await Task.create({
        companyId: coreTeam.companyId,
        projectId: pulseProj._id,
        teamId: coreTeam._id,
        taskCode: 'PULSE-DST1',
        title: 'Pre-DST Completion',
        description: '2026-03-08T04:30Z = 2026-03-07 23:30 EST in NY',
        createdBy: marcus.userId,
        assignedBy: marcus.userId,
        assignedTo: marcus.userId,
        priority: 'low',
        status: 'completed',
        dueDate: new Date(Date.UTC(2026, 2, 10)),
        completedAt: new Date(Date.UTC(2026, 2, 8, 4, 30, 0)),
      });

      const tDstPost = await Task.create({
        companyId: coreTeam.companyId,
        projectId: pulseProj._id,
        teamId: coreTeam._id,
        taskCode: 'PULSE-DST2',
        title: 'Post-DST Completion',
        description: '2026-03-08T07:30Z = 2026-03-08 03:30 EDT in NY',
        createdBy: marcus.userId,
        assignedBy: marcus.userId,
        assignedTo: marcus.userId,
        priority: 'low',
        status: 'completed',
        dueDate: new Date(Date.UTC(2026, 2, 10)),
        completedAt: new Date(Date.UTC(2026, 2, 8, 7, 30, 0)),
      });

      try {
        // 1) 2026-12-18T20:00:00Z -> Dec 18 in UTC & NY, Dec 19 in Asia/Kolkata
        t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 18, 20, 0, 0) });

        await adminAgent.patch('/api/v1/company/profile').send({ settings: { timezone: 'UTC' } });
        const utcAnalytics = await adminAgent.get('/api/v1/analytics/dashboard');
        const utcLast = utcAnalytics.body.data.dailyThroughput[6];
        assert.equal(utcLast.label, 'Dec 18');
        assert.ok(utcLast.completed >= 1);

        await adminAgent.patch('/api/v1/company/profile').send({ settings: { timezone: 'Asia/Kolkata' } });
        const istAnalytics = await adminAgent.get('/api/v1/analytics/dashboard');
        const istLast = istAnalytics.body.data.dailyThroughput[6];
        assert.equal(istLast.label, 'Dec 19');
        assert.ok(istLast.completed >= 1);

        await adminAgent.patch('/api/v1/company/profile').send({ settings: { timezone: 'America/New_York' } });
        const nyAnalytics = await adminAgent.get('/api/v1/analytics/dashboard');
        const nyLast = nyAnalytics.body.data.dailyThroughput[6];
        assert.equal(nyLast.label, 'Dec 18');
        assert.ok(nyLast.completed >= 1);

        // 2) DST spring-forward check on 2026-03-08 in America/New_York
        t.mock.timers.setTime(Date.UTC(2026, 2, 8, 12, 0, 0));
        const dstAnalytics = await adminAgent.get('/api/v1/analytics/dashboard');
        const buckets = dstAnalytics.body.data.dailyThroughput;
        const mar7 = buckets.find((b) => b.label === 'Mar 7');
        const mar8 = buckets.find((b) => b.label === 'Mar 8');
        assert.ok(mar7 && mar8);
        assert.equal(mar7.completed, 1);
        assert.equal(mar8.completed, 1);
      } finally {
        t.mock.timers.reset();
        await Task.deleteMany({ _id: { $in: [tDecBoundary._id, tDstPre._id, tDstPost._id] } });
        await adminAgent.patch('/api/v1/company/profile').send({ settings: { timezone: 'UTC' } });
      }
    });
  });

  describe('8. Complete Defect Remediation Regression Suite (DEF-001 through DEF-010)', () => {
    it('DEF-001: enforces Platform Super Admin exclusion and full rollback across every createManualCompany failure stage', async (t) => {
      const { agent: superAgent } = await loginPlatform();

      // Reject enrolling Platform Super Admin email
      const superRes = await superAgent.post('/api/v1/platform/companies').send({
        name: 'Super Forbidden Co',
        slug: 'super-forbidden-co',
        adminName: 'Super Admin',
        adminEmail: env.bootstrapSuperAdmin.email,
        temporaryPassword: 'Password123!',
      });
      assert.equal(superRes.status, 400);
      assert.equal(await Company.findOne({ slug: 'super-forbidden-co' }).lean(), null);

      // Failure at Company.create leaves zero orphaned records
      const companyFailMock = t.mock.method(Company, 'create', async () => {
        throw new Error('Simulated Company failure');
      });
      const failCompRes = await superAgent.post('/api/v1/platform/companies').send({
        name: 'Fail Comp Stage',
        slug: 'fail-comp-stage',
        adminName: 'Stage One Admin',
        adminEmail: 'stage1@fail-manual.local',
        temporaryPassword: 'Password123!',
      });
      assert.equal(failCompRes.status, 500);
      assert.equal(await Company.findOne({ slug: 'fail-comp-stage' }).lean(), null);
      assert.equal(await User.findOne({ email: 'stage1@fail-manual.local' }).lean(), null);
      companyFailMock.mock.restore();

      // Failure at User.create rolls back created Company
      const userFailMock = t.mock.method(User, 'create', async () => {
        throw new Error('Simulated User failure');
      });
      const failUserRes = await superAgent.post('/api/v1/platform/companies').send({
        name: 'Fail User Stage',
        slug: 'fail-user-stage',
        adminName: 'Stage Two Admin',
        adminEmail: 'stage2@fail-manual.local',
        temporaryPassword: 'Password123!',
      });
      assert.equal(failUserRes.status, 500);
      assert.equal(await Company.findOne({ slug: 'fail-user-stage' }).lean(), null);
      assert.equal(await User.findOne({ email: 'stage2@fail-manual.local' }).lean(), null);
      userFailMock.mock.restore();

      // Failure at CompanyMembership.create rolls back new Company & new User, and preserves pre-existing shared User
      const existingPriya = await User.findOne({ email: 'priya@horizon-demo.local' }).lean();
      assert.ok(existingPriya);
      const priyaMembershipsBefore = await CompanyMembership.countDocuments({ userId: existingPriya._id });

      const memberFailMock = t.mock.method(CompanyMembership, 'create', async () => {
        throw new Error('Simulated Membership failure');
      });
      const failNewMemRes = await superAgent.post('/api/v1/platform/companies').send({
        name: 'Fail Mem New',
        slug: 'fail-mem-new',
        adminName: 'Stage Three New',
        adminEmail: 'stage3@fail-manual.local',
        temporaryPassword: 'Password123!',
      });
      assert.equal(failNewMemRes.status, 500);
      assert.equal(await Company.findOne({ slug: 'fail-mem-new' }).lean(), null);
      assert.equal(await User.findOne({ email: 'stage3@fail-manual.local' }).lean(), null);

      const failExistingMemRes = await superAgent.post('/api/v1/platform/companies').send({
        name: 'Fail Mem Existing',
        slug: 'fail-mem-existing',
        adminName: 'Priya Nair',
        adminEmail: 'priya@horizon-demo.local',
        temporaryPassword: 'Password123!',
      });
      assert.equal(failExistingMemRes.status, 500);
      assert.equal(await Company.findOne({ slug: 'fail-mem-existing' }).lean(), null);
      assert.ok(await User.findById(existingPriya._id).lean());
      assert.equal(
        await CompanyMembership.countDocuments({ userId: existingPriya._id }),
        priyaMembershipsBefore
      );
      memberFailMock.mock.restore();

      // Clean manual company creation succeeds
      const okRes = await superAgent.post('/api/v1/platform/companies').send({
        name: 'Clean Manual Provision',
        slug: 'clean-manual-provision',
        adminName: 'Clean Admin',
        adminEmail: 'clean@manual-provision.local',
        temporaryPassword: 'Password123!',
      });
      assert.equal(okRes.status, 201);
      assert.equal(okRes.body.data.company.slug, 'clean-manual-provision');
      assert.equal(okRes.body.data.initialAdmin.email, 'clean@manual-provision.local');
    });

    it('DEF-002: aligns project management & task management permissions without granting contributor/employee assignments project oversight', async () => {
      const { agent: adminAgent } = await loginWorkspace('apex-systems', 'ADM-001');
      const { agent: horizonAgent } = await loginWorkspace('horizon-biolabs', 'ADM-001');

      // Create disposable company users for isolated role combinations
      const createUser = async (name, email, role, empId) => {
        const res = await adminAgent.post('/api/v1/company/users').send({
          name,
          email,
          role,
          employeeId: empId,
          temporaryPassword: 'Password123!',
        });
        assert.equal(res.status, 201);
        const loginRes = await request(app).post('/api/v1/auth/login').send({
          mode: 'workspace',
          workspaceSlug: 'apex-systems',
          employeeId: empId,
          password: 'Password123!',
        });
        // Complete forced password change
        const userAgent = request.agent(app);
        await userAgent.post('/api/v1/auth/login').send({
          mode: 'workspace',
          workspaceSlug: 'apex-systems',
          employeeId: empId,
          password: 'Password123!',
        });
        assert.equal(loginRes.status, 200);
        await userAgent.post('/api/v1/auth/change-password').send({
          currentPassword: 'Password123!',
          newPassword: 'Password456!',
        });
        return { member: res.body.data.member, agent: userAgent };
      };

      const mgrContrib = await createUser('Mgr Contrib', 'mgrcontrib@apex-demo.local', 'manager', 'MGR-C1');
      const mgrEmpTeam = await createUser('Mgr TeamEmp', 'mgrteamemp@apex-demo.local', 'manager', 'MGR-E1');
      const empProjMgr = await createUser('Emp ProjMgr', 'empprojmgr@apex-demo.local', 'employee', 'EMP-PM1');
      const empTeamMgr = await createUser('Emp TeamMgr', 'empteammgr@apex-demo.local', 'employee', 'EMP-TM1');
      const empPlain = await createUser('Emp Plain', 'empplain@apex-demo.local', 'employee', 'EMP-PL1');

      // Teams for role verification
      const empTeamRes = await adminAgent.post('/api/v1/teams').send({ name: 'Perm Employee Team' });
      const mgrTeamRes = await adminAgent.post('/api/v1/teams').send({ name: 'Perm Manager Team' });
      const leadTeamRes = await adminAgent.post('/api/v1/teams').send({ name: 'Perm Lead Team' });
      assert.equal(empTeamRes.status, 201);
      assert.equal(mgrTeamRes.status, 201);
      assert.equal(leadTeamRes.status, 201);

      const empTeamId = empTeamRes.body.data.team._id;
      const mgrTeamId = mgrTeamRes.body.data.team._id;
      const leadTeamId = leadTeamRes.body.data.team._id;

      await adminAgent.post(`/api/v1/teams/${empTeamId}/members`).send({
        userId: mgrEmpTeam.member.userId,
        teamRole: 'employee',
      });
      await adminAgent.post(`/api/v1/teams/${mgrTeamId}/members`).send({
        userId: empTeamMgr.member.userId,
        teamRole: 'manager',
      });

      const dirRes = await adminAgent.get('/api/v1/company/directory');
      const noah = dirRes.body.data.members.find((m) => m.employeeId === 'TL-001');
      await adminAgent.post(`/api/v1/teams/${leadTeamId}/members`).send({
        userId: noah.userId,
        teamRole: 'team_lead',
      });
      const { agent: noahAgent } = await loginWorkspace('apex-systems', 'TL-001');

      // Create target project owned by Company Admin
      const projRes = await adminAgent.post('/api/v1/projects').send({
        name: 'RBAC Alignment Project',
        code: 'RBAC',
        teamIds: [empTeamId, mgrTeamId, leadTeamId],
        memberUserIds: [mgrContrib.member.userId, empPlain.member.userId],
      });
      assert.equal(projRes.status, 201);
      const projId = projRes.body.data.project._id;

      await adminAgent.post(`/api/v1/projects/${projId}/members`).send({
        targetType: 'user',
        userId: empProjMgr.member.userId,
        projectRole: 'manager',
      });

      // 1. Company Manager with contributor-only membership -> both false & PATCH blocked
      const contribView = await mgrContrib.agent.get(`/api/v1/projects/${projId}`);
      assert.equal(contribView.status, 200);
      assert.equal(contribView.body.data.permissions.canManageProject, false);
      assert.equal(contribView.body.data.permissions.canManageTasks, false);
      const contribPatch = await mgrContrib.agent.patch(`/api/v1/projects/${projId}`).send({ name: 'Hack' });
      assert.equal(contribPatch.status, 403);

      // 2. Company Manager with employee-level team membership -> both false
      const teamEmpView = await mgrEmpTeam.agent.get(`/api/v1/projects/${projId}`);
      assert.equal(teamEmpView.status, 200);
      assert.equal(teamEmpView.body.data.permissions.canManageProject, false);
      assert.equal(teamEmpView.body.data.permissions.canManageTasks, false);

      // 3. Company-wide Manager who creates/owns a project (Liam MGR-001) -> both true
      const { agent: liamAgent } = await loginWorkspace('apex-systems', 'MGR-001');
      const liamCreate = await liamAgent.post('/api/v1/projects').send({ name: 'Liam Owned Project', code: 'LIAM' });
      assert.equal(liamCreate.status, 201);
      const liamView = await liamAgent.get(`/api/v1/projects/${liamCreate.body.data.project._id}`);
      assert.equal(liamView.body.data.permissions.canManageProject, true);
      assert.equal(liamView.body.data.permissions.canManageTasks, true);

      // 4. Direct Project Manager (even with company role employee) -> both true
      const projMgrView = await empProjMgr.agent.get(`/api/v1/projects/${projId}`);
      assert.equal(projMgrView.body.data.permissions.canManageProject, true);
      assert.equal(projMgrView.body.data.permissions.canManageTasks, true);

      // 5. Team Manager -> both true
      const teamMgrView = await empTeamMgr.agent.get(`/api/v1/projects/${projId}`);
      assert.equal(teamMgrView.body.data.permissions.canManageProject, true);
      assert.equal(teamMgrView.body.data.permissions.canManageTasks, true);

      // 6. Team Lead -> canManageTasks true, canManageProject false
      const leadView = await noahAgent.get(`/api/v1/projects/${projId}`);
      assert.equal(leadView.body.data.permissions.canManageProject, false);
      assert.equal(leadView.body.data.permissions.canManageTasks, true);

      // 7. Plain Employee -> both false
      const plainView = await empPlain.agent.get(`/api/v1/projects/${projId}`);
      assert.equal(plainView.body.data.permissions.canManageProject, false);
      assert.equal(plainView.body.data.permissions.canManageTasks, false);

      // 8. Cross-company user -> 403/404
      const crossRes = await horizonAgent.get(`/api/v1/projects/${projId}`);
      assert.ok([403, 404].includes(crossRes.status));
    });

    it('DEF-004: performs company-scoped case-insensitive user search before pagination with accurate totals and meta.summary', async () => {
      const { agent: adminAgent } = await loginWorkspace('apex-systems', 'ADM-001');

      // Ensure > 2 users match across multiple pages
      const page1 = await adminAgent.get('/api/v1/company/users?page=1&limit=2&search=MGR');
      assert.equal(page1.status, 200);
      assert.ok(page1.body.data.users.length <= 2);
      assert.ok(page1.body.meta.total >= 2);
      assert.equal(page1.body.meta.totalPages, Math.ceil(page1.body.meta.total / 2));
      assert.ok(page1.body.meta.summary);

      // Case-insensitive search + role filter
      const roleSearch = await adminAgent.get('/api/v1/company/users?page=1&limit=20&search=maya&role=company_admin');
      assert.equal(roleSearch.status, 200);
      assert.equal(roleSearch.body.data.users.length, 1);
      assert.equal(roleSearch.body.meta.total, 1);
      assert.equal(roleSearch.body.data.users[0].employeeId, 'ADM-001');

      // No matching results
      const emptyRes = await adminAgent.get('/api/v1/company/users?search=nonexistent-xyz-999');
      assert.equal(emptyRes.status, 200);
      assert.equal(emptyRes.body.data.users.length, 0);
      assert.equal(emptyRes.body.meta.total, 0);

      // Cross-company isolation: Horizon user name/email never returned to Apex
      const crossSearch = await adminAgent.get('/api/v1/company/users?search=arthur@horizon-demo.local');
      assert.equal(crossSearch.status, 200);
      assert.equal(crossSearch.body.data.users.length, 0);
    });

    it('DEF-005 & DEF-010H: logout clears auth cookie cleanly even with expired or malformed tokens while protected routes remain enforced', async () => {
      const jwt = (await import('jsonwebtoken')).default;

      // Normal logout clears cookie and subsequent /auth/me returns 401
      const { agent } = await loginWorkspace('apex-systems', 'EMP-002');
      const okLogout = await agent.post('/api/v1/auth/logout');
      assert.equal(okLogout.status, 200);
      const afterMe = await agent.get('/api/v1/auth/me');
      assert.equal(afterMe.status, 401);

      // Expired JWT cookie -> logout still returns 200 and clears cookie
      const expiredToken = jwt.sign(
        { sub: '000000000000000000000001', tv: 0 },
        process.env.JWT_SECRET,
        { expiresIn: -10 }
      );
      const expiredLogout = await request(app)
        .post('/api/v1/auth/logout')
        .set('Cookie', `${env.cookieName}=${expiredToken}`);
      assert.equal(expiredLogout.status, 200);
      const setCookies = expiredLogout.headers['set-cookie'] || [];
      assert.ok(setCookies.some((c) => c.startsWith(`${env.cookieName}=;`) || c.includes('Max-Age=0') || c.includes('Expires=Thu, 01 Jan 1970')));

      // Malformed cookie -> logout returns 200, protected route still 401
      const invalidLogout = await request(app)
        .post('/api/v1/auth/logout')
        .set('Cookie', `${env.cookieName}=malformed.jwt.token`);
      assert.equal(invalidLogout.status, 200);

      const protectedWithInvalid = await request(app)
        .get('/api/v1/projects')
        .set('Cookie', `${env.cookieName}=malformed.jwt.token`);
      assert.equal(protectedWithInvalid.status, 401);
    });

    it('DEF-006: prevents concurrent duplicate submissions, rolls back failed creations, and enforces Company.settings.requireSubmissionLinks', async (t) => {
      const { agent: adminAgent } = await loginWorkspace('apex-systems', 'ADM-001');
      const { agent: leadAgent } = await loginWorkspace('apex-systems', 'TL-001');
      const { agent: empAgent } = await loginWorkspace('apex-systems', 'EMP-002');

      const dirRes = await adminAgent.get('/api/v1/company/directory');
      const chloe = dirRes.body.data.members.find((m) => m.employeeId === 'EMP-002');
      const teamsRes = await adminAgent.get('/api/v1/teams');
      const coreTeam = teamsRes.body.data.teams.find((t) => t.name === 'Core Platform Team');

      const projRes = await adminAgent.post('/api/v1/projects').send({
        name: 'Submission Concurrency Proj',
        code: 'SUBC',
        teamIds: [coreTeam._id],
        memberUserIds: [chloe.userId],
      });
      const projId = projRes.body.data.project._id;
      const dueDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

      const taskRes = await adminAgent.post('/api/v1/tasks').send({
        projectId: projId,
        teamId: coreTeam._id,
        title: 'Concurrency & Links Task',
        assignedTo: chloe.userId,
        dueDate,
      });
      assert.equal(taskRes.status, 201);
      const taskId = taskRes.body.data.task._id;

      try {
        // 1. requireSubmissionLinks = true blocks submission without links
        await adminAgent
          .patch('/api/v1/company/profile')
          .send({ settings: { requireSubmissionLinks: true } });

        const missingLinksRes = await empAgent.post(`/api/v1/tasks/${taskId}/submissions`).send({
          workSummary: 'Completed code without any deliverable URLs attached.',
          deliverableLinks: [],
        });
        assert.equal(missingLinksRes.status, 400);
        assert.equal((await Task.findById(taskId).lean()).status, 'todo');

        // 2. Simulated Submission.create failure rolls back Task status to prior state
        const subFailMock = t.mock.method(Submission, 'create', async () => {
          throw new Error('Simulated DB insert error');
        });
        const rollbackSubRes = await empAgent.post(`/api/v1/tasks/${taskId}/submissions`).send({
          workSummary: 'Submitting with link when DB creation fails mid-flight.',
          deliverableLinks: [{ label: 'PR', url: 'https://example.com/pr/1' }],
        });
        assert.equal(rollbackSubRes.status, 500);
        assert.equal((await Task.findById(taskId).lean()).status, 'todo');
        subFailMock.mock.restore();

        // 3. Simultaneous concurrent submissions -> exactly one 201 & one 409, 1 Submission in DB
        const [r1, r2] = await Promise.all([
          empAgent.post(`/api/v1/tasks/${taskId}/submissions`).send({
            workSummary: 'Concurrent submission request alpha',
            deliverableLinks: [{ label: 'Repo', url: 'https://example.com/pr/alpha' }],
          }),
          empAgent.post(`/api/v1/tasks/${taskId}/submissions`).send({
            workSummary: 'Concurrent submission request beta',
            deliverableLinks: [{ label: 'Repo', url: 'https://example.com/pr/beta' }],
          }),
        ]);
        const statuses = [r1.status, r2.status].sort();
        assert.deepEqual(statuses, [201, 409]);

        const persistedSubs = await Submission.find({ taskId }).lean();
        assert.equal(persistedSubs.length, 1);
        assert.equal(persistedSubs[0].revisionNumber, 1);
        assert.equal((await Task.findById(taskId).lean()).status, 'under_review');

        // 4. Request revision, turn off requireSubmissionLinks, verify no-link resubmission succeeds with rev #2
        const revRes = await leadAgent
          .post(`/api/v1/submissions/${persistedSubs[0]._id}/reviews`)
          .send({ decision: 'revision_requested', comments: 'Please refine test notes before final approval.' });
        assert.equal(revRes.status, 200);

        await adminAgent
          .patch('/api/v1/company/profile')
          .send({ settings: { requireSubmissionLinks: false } });

        const noLinkResubmit = await empAgent.post(`/api/v1/tasks/${taskId}/submissions`).send({
          workSummary: 'Resubmission #2 without links while company setting is disabled.',
          deliverableLinks: [],
        });
        assert.equal(noLinkResubmit.status, 201);
        assert.equal(noLinkResubmit.body.data.submission.revisionNumber, 2);
      } finally {
        await adminAgent
          .patch('/api/v1/company/profile')
          .send({ settings: { requireSubmissionLinks: false } });
      }
    });

    it('DEF-007 & DEF-010G: enforces http/https URLs and verifies task teamId belongs to projectId and company', async () => {
      const { agent: adminAgent } = await loginWorkspace('apex-systems', 'ADM-001');
      const { agent: empAgent } = await loginWorkspace('apex-systems', 'EMP-002');
      const { agent: horizonAgent } = await loginWorkspace('horizon-biolabs', 'ADM-001');

      // Company logoUrl validation (http/https/empty allowed; javascript:/data:/malformed rejected)
      const okEmptyLogo = await adminAgent.patch('/api/v1/company/profile').send({ logoUrl: '' });
      assert.equal(okEmptyLogo.status, 200);
      const okHttpsLogo = await adminAgent.patch('/api/v1/company/profile').send({ logoUrl: 'https://cdn.example.com/logo.png' });
      assert.equal(okHttpsLogo.status, 200);
      for (const badUrl of ['javascript:alert(1)', 'data:text/html,<h1>x</h1>', 'ftp://files.example.com/a.png', 'not-a-url']) {
        const badLogoRes = await adminAgent.patch('/api/v1/company/profile').send({ logoUrl: badUrl });
        assert.equal(badLogoRes.status, 400);
      }

      // Create two teams, link only Team One to project
      const t1Res = await adminAgent.post('/api/v1/teams').send({ name: 'TaskScope Team A' });
      const t2Res = await adminAgent.post('/api/v1/teams').send({ name: 'TaskScope Team B' });
      const dirRes = await adminAgent.get('/api/v1/company/directory');
      const chloe = dirRes.body.data.members.find((m) => m.employeeId === 'EMP-002');

      const projRes = await adminAgent.post('/api/v1/projects').send({
        name: 'Team Validation Proj',
        code: 'TVAL',
        teamIds: [t1Res.body.data.team._id],
        memberUserIds: [chloe.userId],
      });
      const projId = projRes.body.data.project._id;
      const dueDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

      // DEF-010G: reject task creation with Team B (same company, not on project)
      const badTeamCreate = await adminAgent.post('/api/v1/tasks').send({
        projectId: projId,
        teamId: t2Res.body.data.team._id,
        title: 'Invalid Project Team Task',
        assignedTo: chloe.userId,
        dueDate,
      });
      assert.equal(badTeamCreate.status, 400);

      // Reject cross-company teamId
      const hTeamRes = await horizonAgent.post('/api/v1/teams').send({ name: 'Horizon Cross Team' });
      assert.equal(hTeamRes.status, 201);
      const crossTeamCreate = await adminAgent.post('/api/v1/tasks').send({
        projectId: projId,
        teamId: hTeamRes.body.data.team._id,
        title: 'Cross Company Team Task',
        assignedTo: chloe.userId,
        dueDate,
      });
      assert.equal(crossTeamCreate.status, 400);

      // Valid task with Team One
      const okTask = await adminAgent.post('/api/v1/tasks').send({
        projectId: projId,
        teamId: t1Res.body.data.team._id,
        title: 'Valid Team & Link Test Task',
        assignedTo: chloe.userId,
        dueDate,
      });
      assert.equal(okTask.status, 201);
      const taskId = okTask.body.data.task._id;

      // Reject assigning/updating to unlinked Team B
      const badTeamPatch = await adminAgent
        .patch(`/api/v1/tasks/${taskId}`)
        .send({ teamId: t2Res.body.data.team._id });
      assert.equal(badTeamPatch.status, 400);

      const badTeamAssign = await adminAgent
        .post(`/api/v1/tasks/${taskId}/assign`)
        .send({ assignedTo: chloe.userId, teamId: t2Res.body.data.team._id });
      assert.equal(badTeamAssign.status, 400);

      // Reject unsafe submission link schemes, accept http:// and https://
      for (const badLink of ['javascript:alert(1)', 'data:text/html,<script>1</script>', 'ftp://example.com/file', 'bad-url']) {
        const badSub = await empAgent.post(`/api/v1/tasks/${taskId}/submissions`).send({
          workSummary: 'Attempting unsafe protocol link submission.',
          deliverableLinks: [{ label: 'Bad', url: badLink }],
        });
        assert.equal(badSub.status, 400);
      }

      const validHttpSub = await empAgent.post(`/api/v1/tasks/${taskId}/submissions`).send({
        workSummary: 'Submitting valid http and https deliverable links.',
        deliverableLinks: [
          { label: 'HTTP Spec', url: 'http://example.com/spec' },
          { label: 'HTTPS PR', url: 'https://example.com/pr/42' },
        ],
      });
      assert.equal(validHttpSub.status, 201);
    });
  });
});
