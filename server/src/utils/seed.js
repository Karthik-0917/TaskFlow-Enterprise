import bcrypt from 'bcryptjs';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Company } from '../models/Company.js';
import { CompanyRegistration } from '../models/CompanyRegistration.js';
import { CompanyMembership } from '../models/CompanyMembership.js';
import { Department } from '../models/Department.js';
import { Team } from '../models/Team.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { Project } from '../models/Project.js';
import { ProjectMembership } from '../models/ProjectMembership.js';
import { Task } from '../models/Task.js';
import { Submission } from '../models/Submission.js';
import { Review } from '../models/Review.js';
import { TeamReport } from '../models/TeamReport.js';
import { ReportReview } from '../models/ReportReview.js';
import { Notification } from '../models/Notification.js';
import { AuditLog } from '../models/AuditLog.js';

async function upsertSeedUser({ name, email, passwordHash, isPlatformSuperAdmin = false, themePreference = 'dark' }) {
  const normalizedEmail = email.toLowerCase();
  let user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    user = await User.create({
      name,
      email: normalizedEmail,
      passwordHash,
      isPlatformSuperAdmin,
      status: 'active',
      mustChangePassword: false,
      themePreference,
    });
  }
  return user;
}

export async function seedDatabase({
  reset = false,
  demoPassword = process.env.DEMO_SEED_PASSWORD ?? env.demoSeedPassword,
  superAdminPassword = process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD ?? env.bootstrapSuperAdmin.password,
} = {}) {
  if (reset) {
    await Promise.all([
      Company.deleteMany({}),
      CompanyRegistration.deleteMany({}),
      User.deleteMany({}),
      CompanyMembership.deleteMany({}),
      Department.deleteMany({}),
      Team.deleteMany({}),
      TeamMembership.deleteMany({}),
      Project.deleteMany({}),
      ProjectMembership.deleteMany({}),
      Task.deleteMany({}),
      Submission.deleteMany({}),
      Review.deleteMany({}),
      TeamReport.deleteMany({}),
      ReportReview.deleteMany({}),
      Notification.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);
  }

  const superAdminEmail = env.bootstrapSuperAdmin.email.toLowerCase();
  const [existingSuperAdmin, existingApex, existingHorizon] = await Promise.all([
    User.findOne({ email: superAdminEmail }),
    Company.findOne({ slug: 'apex-systems' }),
    Company.findOne({ slug: 'horizon-biolabs' }),
  ]);

  if (!reset && existingSuperAdmin && existingApex && existingHorizon) {
    console.log('[Seed] Demo baseline already present; skipping (use --reset to rebuild).');
    return {
      skipped: true,
      superAdmin: existingSuperAdmin,
      apex: existingApex,
      horizon: existingHorizon,
    };
  }

  const normalizedDemoPassword = typeof demoPassword === 'string' ? demoPassword.trim() : '';
  if (!normalizedDemoPassword || normalizedDemoPassword.length < 8) {
    throw new Error(
      'DEMO_SEED_PASSWORD environment variable (minimum 8 characters) is required when running seedDatabase(). Configure DEMO_SEED_PASSWORD in server/.env.'
    );
  }
  const normalizedSuperAdminPassword =
    typeof superAdminPassword === 'string' ? superAdminPassword.trim() : '';
  if (!normalizedSuperAdminPassword || normalizedSuperAdminPassword.length < 8) {
    throw new Error(
      'BOOTSTRAP_SUPER_ADMIN_PASSWORD environment variable (minimum 8 characters) is required when seeding Platform Super Admin.'
    );
  }

  const demoPasswordHash = await bcrypt.hash(normalizedDemoPassword, 10);
  const superAdminHash = await bcrypt.hash(normalizedSuperAdminPassword, 10);

  // 1. Platform Super Admin
  const superAdmin = await upsertSeedUser({
    name: env.bootstrapSuperAdmin.name,
    email: superAdminEmail,
    passwordHash: superAdminHash,
    isPlatformSuperAdmin: true,
    themePreference: 'dark',
  });

  let apex = existingApex;
  if (!apex) {
    // 2. Company 1: Apex Systems Inc.
    apex = await Company.create({
      name: 'Apex Systems Inc.',
      slug: 'apex-systems',
      industry: 'Enterprise Software',
      status: 'active',
      statusReason: 'Seeded assessment demo company',
      createdBy: superAdmin._id,
      settings: {
        defaultTheme: 'dark',
        employeeIdPrefix: 'EMP',
      },
    });

    const [maya, liam, elena, noah, sofia, marcus, chloe] = await Promise.all([
      upsertSeedUser({ name: 'Maya Chen', email: 'maya@apex-demo.local', passwordHash: demoPasswordHash, themePreference: 'dark' }),
      upsertSeedUser({ name: 'Liam Vance', email: 'liam@apex-demo.local', passwordHash: demoPasswordHash, themePreference: 'dark' }),
      upsertSeedUser({ name: 'Elena Rostova', email: 'elena@apex-demo.local', passwordHash: demoPasswordHash, themePreference: 'light' }),
      upsertSeedUser({ name: 'Noah Patel', email: 'noah@apex-demo.local', passwordHash: demoPasswordHash, themePreference: 'dark' }),
      upsertSeedUser({ name: 'Sofia Alvarez', email: 'sofia@apex-demo.local', passwordHash: demoPasswordHash, themePreference: 'light' }),
      upsertSeedUser({ name: 'Marcus Reed', email: 'marcus@apex-demo.local', passwordHash: demoPasswordHash, themePreference: 'dark' }),
      upsertSeedUser({ name: 'Chloe Kim', email: 'chloe@apex-demo.local', passwordHash: demoPasswordHash, themePreference: 'light' }),
    ]);

  const [engDept, designDept] = await Department.insertMany([
    { companyId: apex._id, name: 'Product Engineering', description: 'Core platform and API delivery', createdBy: maya._id },
    { companyId: apex._id, name: 'Design & Research', description: 'UX systems and product validation', createdBy: maya._id },
  ]);

  await CompanyMembership.insertMany([
    { companyId: apex._id, userId: maya._id, role: 'company_admin', employeeId: 'ADM-001', jobTitle: 'VP Operations', departmentId: engDept._id },
    { companyId: apex._id, userId: liam._id, role: 'manager', employeeId: 'MGR-001', jobTitle: 'Engineering Manager', departmentId: engDept._id },
    { companyId: apex._id, userId: elena._id, role: 'manager', employeeId: 'MGR-002', jobTitle: 'Delivery Director', departmentId: designDept._id },
    { companyId: apex._id, userId: noah._id, role: 'team_lead', employeeId: 'TL-001', jobTitle: 'Staff Tech Lead', departmentId: engDept._id },
    { companyId: apex._id, userId: sofia._id, role: 'team_lead', employeeId: 'TL-002', jobTitle: 'Platform Lead', departmentId: engDept._id },
    { companyId: apex._id, userId: marcus._id, role: 'employee', employeeId: 'EMP-001', jobTitle: 'Senior Full-Stack Engineer', departmentId: engDept._id },
    { companyId: apex._id, userId: chloe._id, role: 'employee', employeeId: 'EMP-002', jobTitle: 'Product Designer', departmentId: designDept._id },
  ]);

  // Flexible team structure: multiple Managers & Team Leads in Core Platform; Marcus leads Design Studio
  const [coreTeam, designTeam] = await Team.insertMany([
    {
      companyId: apex._id,
      departmentId: engDept._id,
      name: 'Core Platform Team',
      description: 'Multi-tenant backend and workspace infrastructure',
      createdBy: maya._id,
    },
    {
      companyId: apex._id,
      departmentId: designDept._id,
      name: 'Design Studio Team',
      description: 'Glassmorphism UI architecture and accessibility',
      createdBy: maya._id,
    },
  ]);

  await TeamMembership.insertMany([
    { companyId: apex._id, teamId: coreTeam._id, userId: liam._id, teamRole: 'manager' },
    { companyId: apex._id, teamId: coreTeam._id, userId: elena._id, teamRole: 'manager' },
    { companyId: apex._id, teamId: coreTeam._id, userId: noah._id, teamRole: 'team_lead' },
    { companyId: apex._id, teamId: coreTeam._id, userId: sofia._id, teamRole: 'team_lead' },
    { companyId: apex._id, teamId: coreTeam._id, userId: marcus._id, teamRole: 'employee' },
    { companyId: apex._id, teamId: coreTeam._id, userId: chloe._id, teamRole: 'employee' },
    { companyId: apex._id, teamId: designTeam._id, userId: elena._id, teamRole: 'manager' },
    { companyId: apex._id, teamId: designTeam._id, userId: marcus._id, teamRole: 'team_lead' },
    { companyId: apex._id, teamId: designTeam._id, userId: chloe._id, teamRole: 'employee' },
  ]);

  const now = new Date();
  const daysFromNow = (d) => new Date(now.getTime() + d * 24 * 60 * 60 * 1000);

  const [orion, nova, pulse] = await Project.insertMany([
    {
      companyId: apex._id,
      name: 'Orion Cloud Portal',
      code: 'ORION',
      category: 'Engineering',
      description: 'Multi-company tenant workspace routing, API gateway hardening, and audit trail.',
      startDate: daysFromNow(-21),
      dueDate: daysFromNow(14),
      status: 'active',
      ownerId: liam._id,
      taskSeq: 4,
      createdBy: maya._id,
    },
    {
      companyId: apex._id,
      name: 'Nova Design System',
      code: 'NOVA',
      category: 'Design',
      description: 'Translucent glassmorphism token library, light/dark themes, and WCAG contrast verification.',
      startDate: daysFromNow(-14),
      dueDate: daysFromNow(10),
      status: 'active',
      ownerId: elena._id,
      taskSeq: 3,
      createdBy: elena._id,
    },
    {
      companyId: apex._id,
      name: 'Pulse Analytics Engine',
      code: 'PULSE',
      category: 'Data',
      description: 'Transparent operational metrics pipeline for task throughput and SLA tracking.',
      startDate: daysFromNow(-10),
      dueDate: daysFromNow(25),
      status: 'active',
      ownerId: liam._id,
      taskSeq: 2,
      createdBy: liam._id,
    },
  ]);

  await ProjectMembership.insertMany([
    { companyId: apex._id, projectId: orion._id, targetType: 'user', userId: liam._id, projectRole: 'owner', addedBy: maya._id },
    { companyId: apex._id, projectId: orion._id, targetType: 'team', teamId: coreTeam._id, projectRole: 'contributor', addedBy: maya._id },
    { companyId: apex._id, projectId: nova._id, targetType: 'user', userId: elena._id, projectRole: 'owner', addedBy: maya._id },
    { companyId: apex._id, projectId: nova._id, targetType: 'team', teamId: designTeam._id, projectRole: 'contributor', addedBy: maya._id },
    { companyId: apex._id, projectId: nova._id, targetType: 'team', teamId: coreTeam._id, projectRole: 'contributor', addedBy: maya._id },
    { companyId: apex._id, projectId: pulse._id, targetType: 'user', userId: liam._id, projectRole: 'owner', addedBy: liam._id },
    { companyId: apex._id, projectId: pulse._id, targetType: 'team', teamId: coreTeam._id, projectRole: 'contributor', addedBy: liam._id },
  ]);

  const tasks = await Task.insertMany([
    {
      companyId: apex._id,
      projectId: orion._id,
      teamId: coreTeam._id,
      taskCode: 'ORION-1',
      title: 'Implement SSO & Tenant Session Isolation',
      description: 'Enforce strict companyId verification and membership-level session revocation across API routes.',
      assignedTo: marcus._id,
      assignedBy: noah._id,
      priority: 'urgent',
      status: 'completed',
      progressPercent: 100,
      dueDate: daysFromNow(-2),
      completedAt: daysFromNow(-5),
    },
    {
      companyId: apex._id,
      projectId: orion._id,
      teamId: coreTeam._id,
      taskCode: 'ORION-2',
      title: 'Complete API Gateway Rate-Limiting & Approval Lock',
      description: 'Configure conditional approval state transitions so competing Manager decisions return HTTP 409.',
      assignedTo: marcus._id,
      assignedBy: noah._id,
      priority: 'high',
      status: 'under_review',
      progressPercent: 100,
      dueDate: daysFromNow(2),
    },
    {
      companyId: apex._id,
      projectId: orion._id,
      teamId: coreTeam._id,
      taskCode: 'ORION-3',
      title: 'Optimize Audit Log Sanitization & Query Indexing',
      description: 'Strip sensitive credential metadata before persistence and validate compound companyId indexes.',
      assignedTo: chloe._id,
      assignedBy: sofia._id,
      priority: 'medium',
      status: 'in_progress',
      progressPercent: 65,
      dueDate: daysFromNow(4),
    },
    {
      companyId: apex._id,
      projectId: nova._id,
      teamId: designTeam._id,
      taskCode: 'NOVA-1',
      title: 'Modernize Enterprise Customer Portal Navigation',
      description: 'Deliver responsive drawer surfaces, keyboard focus traps, and accessible table navigation.',
      assignedTo: chloe._id,
      assignedBy: marcus._id,
      priority: 'high',
      status: 'revision_required',
      progressPercent: 90,
      dueDate: daysFromNow(3),
    },
    {
      companyId: apex._id,
      projectId: nova._id,
      teamId: designTeam._id,
      taskCode: 'NOVA-2',
      title: 'Audit Multi-Theme Contrast & WCAG AA Compliance',
      description: 'Verify status chip contrast and readable glass panel surfaces in both Light and Dark modes.',
      assignedTo: chloe._id,
      assignedBy: marcus._id,
      priority: 'medium',
      status: 'todo',
      progressPercent: 10,
      dueDate: daysFromNow(7),
    },
    {
      companyId: apex._id,
      projectId: pulse._id,
      teamId: coreTeam._id,
      taskCode: 'PULSE-1',
      title: 'Configure Regional Timezone Analytics Aggregation',
      description: 'Align 7-day operational throughput buckets and deadline checks with each company IANA timezone.',
      assignedTo: marcus._id,
      assignedBy: noah._id,
      priority: 'low',
      status: 'blocked',
      progressPercent: 40,
      blockerReason: 'Awaiting final confirmation on regional DST boundary behavior.',
      dueDate: daysFromNow(-1),
    },
    {
      companyId: apex._id,
      projectId: orion._id,
      teamId: coreTeam._id,
      taskCode: 'ORION-4',
      title: 'Harden Cross-Company Project Membership Guardrails',
      description: 'Validate all project and task assignees belong to the authenticated company workspace.',
      assignedTo: marcus._id,
      assignedBy: noah._id,
      priority: 'high',
      status: 'completed',
      progressPercent: 100,
      dueDate: daysFromNow(-3),
      completedAt: daysFromNow(-4),
    },
    {
      companyId: apex._id,
      projectId: nova._id,
      teamId: designTeam._id,
      taskCode: 'NOVA-3',
      title: 'Refine Responsive Breakpoints for Mobile & Tablet',
      description: 'Validate grid stacking, touch targets, and zero horizontal overflow at 390px and 768px.',
      assignedTo: chloe._id,
      assignedBy: marcus._id,
      priority: 'medium',
      status: 'completed',
      progressPercent: 100,
      dueDate: daysFromNow(-1),
      completedAt: daysFromNow(-2),
    },
    {
      companyId: apex._id,
      projectId: pulse._id,
      teamId: coreTeam._id,
      taskCode: 'PULSE-2',
      title: 'Deploy Project Health & Priority Distribution Metrics',
      description: 'Expose real-time status and priority breakdowns for Manager portfolio dashboards.',
      assignedTo: chloe._id,
      assignedBy: sofia._id,
      priority: 'medium',
      status: 'completed',
      progressPercent: 100,
      dueDate: daysFromNow(1),
      completedAt: daysFromNow(-1),
    },
  ]);

  // Spread historical updatedAt timestamps across the trailing 7-day window without Mongoose overwriting updatedAt=now
  const activityOffsets = [-5, -1, 0, -2, 0, -1, -4, -2, -1];
  await Promise.all(
    tasks.map((taskDoc, idx) => {
      const ts = daysFromNow(activityOffsets[idx] ?? 0);
      return Task.collection.updateOne(
        { _id: taskDoc._id },
        { $set: { createdAt: daysFromNow(-6), updatedAt: ts } }
      );
    })
  );

  const [sub1, sub2, sub3] = await Submission.insertMany([
    {
      companyId: apex._id,
      taskId: tasks[0]._id,
      projectId: orion._id,
      teamId: coreTeam._id,
      employeeId: marcus._id,
      revisionNumber: 1,
      workSummary: 'Implemented authenticate middleware with company status check and tokenVersion verification.',
      deliverableNotes: 'Added negative cross-tenant unit checks.',
      status: 'approved',
      submittedAt: daysFromNow(-3),
    },
    {
      companyId: apex._id,
      taskId: tasks[1]._id,
      projectId: orion._id,
      teamId: coreTeam._id,
      employeeId: marcus._id,
      revisionNumber: 1,
      workSummary: 'Completed atomic findOneAndUpdate guard on TeamReport revisionNumber + status.',
      deliverableNotes: 'Ready for Team Lead verification.',
      status: 'submitted',
      submittedAt: daysFromNow(-1),
    },
    {
      companyId: apex._id,
      taskId: tasks[3]._id,
      projectId: nova._id,
      teamId: designTeam._id,
      employeeId: chloe._id,
      revisionNumber: 1,
      workSummary: 'Initial Task Details glassmorphism drawer component implemented.',
      deliverableNotes: 'Attached layout notes.',
      status: 'revision_requested',
      submittedAt: daysFromNow(-2),
    },
  ]);

  await Review.insertMany([
    {
      companyId: apex._id,
      submissionId: sub1._id,
      taskId: tasks[0]._id,
      reviewerId: noah._id,
      decision: 'approved',
      comments: 'Clean middleware isolation and strong negative test coverage.',
      submissionRevision: 1,
      reviewedAt: daysFromNow(-3),
    },
    {
      companyId: apex._id,
      submissionId: sub3._id,
      taskId: tasks[3]._id,
      reviewerId: marcus._id,
      decision: 'revision_requested',
      comments: 'Please increase border contrast on light theme cards and add keyboard Escape close.',
      submissionRevision: 1,
      reviewedAt: daysFromNow(-1),
    },
  ]);

  const [report1, report2] = await TeamReport.insertMany([
    {
      companyId: apex._id,
      teamId: coreTeam._id,
      createdBy: noah._id,
      title: 'Core Platform — Sprint 14 Progress Report',
      reportPeriodStart: daysFromNow(-7),
      reportPeriodEnd: now,
      revisionNumber: 1,
      content: {
        summary: 'Core tenant middleware approved; atomic report locking submitted for final verification.',
        completedWork: 'ORION-1 Tenant-Scoped JWT Middleware approved and merged.',
        openWork: 'ORION-2 awaiting Team Lead review; ORION-3 at 65%.',
        blockers: 'PULSE-1 blocked pending company timezone standardization.',
        metricsSnapshot: { totalTasks: 4, completedTasks: 1, overdueTasks: 1, approvedSubmissions: 1 },
      },
      status: 'pending_review',
      submittedAt: daysFromNow(-1),
    },
    {
      companyId: apex._id,
      teamId: coreTeam._id,
      createdBy: sofia._id,
      title: 'Core Platform — Sprint 13 Delivery Summary',
      reportPeriodStart: daysFromNow(-14),
      reportPeriodEnd: daysFromNow(-7),
      revisionNumber: 1,
      content: {
        summary: 'Completed database schema indexing and project membership controls.',
        completedWork: 'All Sprint 13 milestones signed off.',
        openWork: 'Transitioned to Sprint 14.',
        blockers: 'None.',
        metricsSnapshot: { totalTasks: 5, completedTasks: 5, overdueTasks: 0, approvedSubmissions: 4 },
      },
      status: 'approved',
      submittedAt: daysFromNow(-8),
      approvedAt: daysFromNow(-7),
      approvedBy: liam._id,
      lastDecisionBy: liam._id,
      lastDecisionAt: daysFromNow(-7),
      lastDecisionComments: 'Solid execution across Sprint 13. Approved.',
    },
  ]);

  await ReportReview.create({
    companyId: apex._id,
    reportId: report2._id,
    reportRevision: 1,
    reviewerId: liam._id,
    decision: 'approved',
    comments: 'Solid execution across Sprint 13. Approved.',
    reviewedAt: daysFromNow(-7),
  });

  await Notification.insertMany([
    {
      companyId: apex._id,
      recipientId: noah._id,
      type: 'submission_received',
      title: 'Submission ready: ORION-2',
      message: 'Marcus Reed submitted revision #1 for "Build Atomic Team Report Approval Lock".',
      resourceType: 'Submission',
      resourceId: sub2._id,
    },
    {
      companyId: apex._id,
      recipientId: liam._id,
      type: 'team_report_submitted',
      title: 'Team report awaiting approval',
      message: 'Noah Patel submitted "Core Platform — Sprint 14 Progress Report" for Manager decision.',
      resourceType: 'TeamReport',
      resourceId: report1._id,
    },
    {
      companyId: apex._id,
      recipientId: chloe._id,
      type: 'submission_revision_requested',
      title: 'Revision requested: NOVA-1',
      message: 'Marcus Reed requested revisions on "Design Glassmorphism Drawer & Modal Surfaces".',
      resourceType: 'Task',
      resourceId: tasks[3]._id,
    },
  ]);

  await AuditLog.insertMany([
    {
      companyId: apex._id,
      actorId: maya._id,
      actorName: maya.name,
      actorRole: 'company_admin',
      action: 'team_membership.added',
      resourceType: 'TeamMembership',
      resourceId: coreTeam._id,
      metadata: { note: 'Configured multi-manager and multi-lead structure for Core Platform Team' },
    },
    {
      companyId: apex._id,
      actorId: noah._id,
      actorName: noah.name,
      actorRole: 'team_lead',
      action: 'submission.reviewed',
      resourceType: 'Submission',
      resourceId: sub1._id,
      metadata: { decision: 'approved', taskCode: 'ORION-1' },
    },
    {
      companyId: apex._id,
      actorId: liam._id,
      actorName: liam.name,
      actorRole: 'manager',
      action: 'team_report.reviewed',
      resourceType: 'TeamReport',
      resourceId: report2._id,
      metadata: { decision: 'approved', reportRevision: 1 },
    },
  ]);
  } // end if (!apex)

  let horizon = existingHorizon;
  if (!horizon) {
    const daysFromNowHorizon = (d) => new Date(Date.now() + d * 24 * 60 * 60 * 1000);
    // 3. Company 2: Horizon BioLabs (for multi-tenant isolation verification)
    horizon = await Company.create({
      name: 'Horizon BioLabs',
      slug: 'horizon-biolabs',
      industry: 'Biotechnology',
      status: 'active',
      statusReason: 'Second tenant workspace for isolation verification',
      createdBy: superAdmin._id,
    });

    const [arthur, priya] = await Promise.all([
      upsertSeedUser({ name: 'Dr. Arthur Wells', email: 'arthur@horizon-demo.local', passwordHash: demoPasswordHash }),
      upsertSeedUser({ name: 'Priya Nair', email: 'priya@horizon-demo.local', passwordHash: demoPasswordHash }),
    ]);

    await CompanyMembership.insertMany([
      { companyId: horizon._id, userId: arthur._id, role: 'company_admin', employeeId: 'ADM-001', jobTitle: 'Lab Director' },
      { companyId: horizon._id, userId: priya._id, role: 'employee', employeeId: 'EMP-001', jobTitle: 'Research Analyst' },
    ]);

    const genoProject = await Project.create({
      companyId: horizon._id,
      name: 'Genomics Pipeline Q4',
      code: 'GENO',
      category: 'Research',
      description: 'Confidential sequencing assay calibration workflow.',
      startDate: daysFromNowHorizon(-5),
      dueDate: daysFromNowHorizon(20),
      status: 'active',
      ownerId: arthur._id,
      taskSeq: 1,
      createdBy: arthur._id,
    });

    await ProjectMembership.create({
      companyId: horizon._id,
      projectId: genoProject._id,
      targetType: 'user',
      userId: priya._id,
      projectRole: 'contributor',
      addedBy: arthur._id,
    });

    await Task.create({
      companyId: horizon._id,
      projectId: genoProject._id,
      taskCode: 'GENO-1',
      title: 'Sequence Assay Calibration',
      description: 'Confidential Horizon BioLabs calibration task.',
      assignedTo: priya._id,
      assignedBy: arthur._id,
      priority: 'high',
      status: 'in_progress',
      progressPercent: 50,
      dueDate: daysFromNowHorizon(5),
    });
  }

  // 4. Pending Company Registration for Platform Super Admin approval queue
  const existingVanguard = await CompanyRegistration.exists({ desiredSlug: 'vanguard-logistics' });
  const existingVanguardCompany = await Company.exists({ slug: 'vanguard-logistics' });
  if (!existingVanguard && !existingVanguardCompany) {
    await CompanyRegistration.create({
      companyName: 'Vanguard Logistics',
      desiredSlug: 'vanguard-logistics',
      businessEmail: 'ops@vanguard-demo.local',
      contactName: 'Jordan Blake',
      contactDetails: {
        phone: '+1-555-0194',
        industry: 'Supply Chain',
        companySize: '50-200',
        notes: 'Requesting multi-team workspace onboarding for regional dispatch hubs.',
      },
      status: 'pending',
    });
  }

  return { skipped: false, superAdmin, apex, horizon };
}

export async function seedIfEmpty() {
  const [userCount, companyCount] = await Promise.all([
    User.countDocuments(),
    Company.countDocuments(),
  ]);
  if (userCount === 0 && companyCount === 0) {
    await seedDatabase({ reset: false });
    console.log('[Seed] Populated fictional assessment demo data');
  }
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]);

if (isDirectRun) {
  const reset = process.argv.includes('--reset');
  connectDatabase()
    .then(() => seedDatabase({ reset }))
    .then(() => {
      console.log('[Seed] Completed successfully.');
      return disconnectDatabase();
    })
    .catch((err) => {
      console.error('[Seed Error]', err);
      process.exit(1);
    });
}
