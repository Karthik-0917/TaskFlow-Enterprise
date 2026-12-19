import { Project } from '../models/Project.js';
import { ProjectMembership } from '../models/ProjectMembership.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { CompanyMembership } from '../models/CompanyMembership.js';

/**
 * Returns active team IDs and a map of teamId -> teamRole for the authenticated user.
 */
export function getUserTeamContext(auth) {
  const teamRoleMap = new Map();
  const teamIds = [];
  for (const tm of auth.teamMemberships || []) {
    if (tm.status === 'active') {
      const idStr = tm.teamId.toString();
      teamRoleMap.set(idStr, tm.teamRole);
      teamIds.push(tm.teamId);
    }
  }
  return { teamRoleMap, teamIds };
}

export function isTeamRole(auth, teamId, allowedTeamRoles) {
  if (!teamId) return false;
  const { teamRoleMap } = getUserTeamContext(auth);
  const role = teamRoleMap.get(teamId.toString());
  return Boolean(role && allowedTeamRoles.includes(role));
}

export function hasAnyTeamRole(auth, allowedTeamRoles) {
  return (auth.teamMemberships || []).some(
    (tm) => tm.status === 'active' && allowedTeamRoles.includes(tm.teamRole)
  );
}

/**
 * Resolves all project IDs accessible to the user inside their company.
 * Company Admins can access all company projects.
 * Other users access projects where they are owner, direct user member,
 * or belong to an active team linked via ProjectMembership.
 */
export async function getAccessibleProjectIds(auth) {
  const companyId = auth.companyId;
  if (auth.role === 'company_admin') {
    const projects = await Project.find({ companyId }).select('_id').lean();
    return projects.map((p) => p._id);
  }

  const { teamIds } = getUserTeamContext(auth);

  const [ownedProjects, memberships] = await Promise.all([
    Project.find({ companyId, ownerId: auth.user._id }).select('_id').lean(),
    ProjectMembership.find({
      companyId,
      status: 'active',
      $or: [
        { targetType: 'user', userId: auth.user._id },
        ...(teamIds.length > 0 ? [{ targetType: 'team', teamId: { $in: teamIds } }] : []),
      ],
    })
      .select('projectId')
      .lean(),
  ]);

  const idSet = new Set();
  for (const p of ownedProjects) idSet.add(p._id.toString());
  for (const m of memberships) idSet.add(m.projectId.toString());
  return Array.from(idSet);
}

/**
 * Checks whether the user can view a specific project (and returns project + effective permissions).
 */
export async function resolveProjectAccess(auth, projectId) {
  const project = await Project.findOne({ _id: projectId, companyId: auth.companyId });
  if (!project) return null;

  if (auth.role === 'company_admin') {
    return { project, canManageProject: true, canManageTasks: true };
  }

  const { teamIds, teamRoleMap } = getUserTeamContext(auth);
  const isOwner = project.ownerId.toString() === auth.user._id.toString();

  const memberships = await ProjectMembership.find({
    companyId: auth.companyId,
    projectId: project._id,
    status: 'active',
    $or: [
      { targetType: 'user', userId: auth.user._id },
      ...(teamIds.length > 0 ? [{ targetType: 'team', teamId: { $in: teamIds } }] : []),
    ],
  }).lean();

  if (!isOwner && memberships.length === 0) {
    return null;
  }

  const hasDirectManageRole = memberships.some(
    (m) => m.targetType === 'user' && ['owner', 'manager'].includes(m.projectRole)
  );
  const hasTeamLeadOrManagerInProject = memberships.some((m) => {
    if (m.targetType !== 'team' || !m.teamId) return false;
    const tRole = teamRoleMap.get(m.teamId.toString());
    return tRole === 'manager' || tRole === 'team_lead';
  });
  const hasTeamManagerInProject = memberships.some((m) => {
    if (m.targetType !== 'team' || !m.teamId) return false;
    return teamRoleMap.get(m.teamId.toString()) === 'manager';
  });
  const hasDirectLeadRole = memberships.some(
    (m) => m.targetType === 'user' && m.projectRole === 'lead'
  );

  // Company-level Managers retain full authority when they own the project, hold direct
  // project owner/manager role, or manage a linked team; contributor/employee-only
  // assignments do not grant project management capabilities.
  return {
    project,
    canManageProject: isOwner || hasDirectManageRole || hasTeamManagerInProject,
    canManageTasks:
      isOwner ||
      hasDirectManageRole ||
      hasDirectLeadRole ||
      hasTeamLeadOrManagerInProject,
    memberships,
  };
}

/**
 * Checks whether a candidate assignee is an active company member AND has access to the project.
 */
export async function isEligibleProjectAssignee(companyId, project, targetUserId) {
  const companyMember = await CompanyMembership.findOne({
    companyId,
    userId: targetUserId,
    status: 'active',
  }).lean();
  if (!companyMember) return false;

  if (companyMember.role === 'company_admin') return true;
  if (project.ownerId.toString() === targetUserId.toString()) return true;

  const userTeams = await TeamMembership.find({
    companyId,
    userId: targetUserId,
    status: 'active',
  })
    .select('teamId')
    .lean();
  const teamIds = userTeams.map((t) => t.teamId);

  const projectMember = await ProjectMembership.findOne({
    companyId,
    projectId: project._id,
    status: 'active',
    $or: [
      { targetType: 'user', userId: targetUserId },
      ...(teamIds.length > 0 ? [{ targetType: 'team', teamId: { $in: teamIds } }] : []),
    ],
  }).lean();

  return Boolean(projectMember);
}

/**
 * Returns project IDs where the user holds explicit direct project-level oversight
 * (project owner or direct user ProjectMembership with owner/manager/lead role).
 */
export async function getDirectOversightProjectIds(auth) {
  const companyId = auth.companyId;
  const [ownedProjects, directMemberships] = await Promise.all([
    Project.find({ companyId, ownerId: auth.user._id }).select('_id').lean(),
    ProjectMembership.find({
      companyId,
      status: 'active',
      targetType: 'user',
      userId: auth.user._id,
      projectRole: { $in: ['owner', 'manager', 'lead'] },
    })
      .select('projectId')
      .lean(),
  ]);
  const ids = new Set();
  for (const p of ownedProjects) ids.add(p._id.toString());
  for (const m of directMemberships) ids.add(m.projectId.toString());
  return Array.from(ids);
}

/**
 * Enforces strict visibility for a single submission:
 * - Company Admin in same company
 * - Submitting employee themselves (with project access)
 * - Active Team Lead or Manager of submission.teamId (when teamId is set)
 * - Explicit direct project owner/manager/lead ONLY when submission.teamId is null
 */
export async function canViewSubmission(auth, submission) {
  if (!submission || submission.companyId.toString() !== auth.companyId.toString()) {
    return false;
  }

  const projectId = submission.projectId?._id || submission.projectId;
  const access = await resolveProjectAccess(auth, projectId);
  if (!access) return false;

  if (auth.role === 'company_admin') return true;

  const subEmployeeId = submission.employeeId?._id || submission.employeeId;
  if (subEmployeeId && subEmployeeId.toString() === auth.user._id.toString()) {
    return true;
  }

  const teamId = submission.teamId?._id || submission.teamId;
  if (teamId) {
    return isTeamRole(auth, teamId, ['team_lead', 'manager']);
  }

  // Null teamId never grants broad team-wide fallback; requires explicit project-level oversight
  const isOwner = access.project.ownerId.toString() === auth.user._id.toString();
  const hasDirectOversight = (access.memberships || []).some(
    (m) =>
      m.targetType === 'user' &&
      ['owner', 'manager', 'lead'].includes(m.projectRole)
  );
  return isOwner || hasDirectOversight;
}

/**
 * Determines whether the authenticated user can review a submission for a given task.
 * Evaluates the submission's immutable teamId (captured at submission time, falling back to task.teamId
 * when no submission is passed) so reassigning a task's team never exposes historical submissions
 * to an unrelated team or drops historical team-lead accountability.
 * NEVER permits self-approval.
 */
export async function canReviewTaskSubmission(auth, task, submissionEmployeeId, submission = null) {
  if (auth.user._id.toString() === submissionEmployeeId.toString()) {
    return false;
  }

  const effectiveTeamId = submission ? submission.teamId : task.teamId;

  // Submission/task linked to a team: must hold active team_lead role in that exact team
  if (effectiveTeamId) {
    return isTeamRole(auth, effectiveTeamId, ['team_lead']);
  }

  // Null teamId: require explicit direct project lead membership (no broad team fallback)
  const directProjectLead = await ProjectMembership.findOne({
    companyId: auth.companyId,
    projectId: task.projectId,
    status: 'active',
    targetType: 'user',
    userId: auth.user._id,
    projectRole: 'lead',
  }).lean();

  return Boolean(directProjectLead);
}
