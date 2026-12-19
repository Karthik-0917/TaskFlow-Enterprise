import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, Archive, ArrowLeft, Edit3, Plus, RefreshCw, Trash2, Users, UserPlus } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { PriorityChip, StatusChip } from '../components/StatusChip';
import { SemicircleHealthGauge } from '../components/Charts';
import { TaskDetailsDrawer } from '../components/TaskDetailsDrawer';
import { ModalDialog } from '../components/ModalDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DashboardSkeleton } from '../components/LoadingSkeleton';

export function ProjectDetailsPage() {
  const { id } = useParams();
  const { showToast } = useToast();

  const [detail, setDetail] = useState(null);
  const [teams, setTeams] = useState([]);
  const [directory, setDirectory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const activeReqRef = useRef(0);

  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [creatingTask, setCreatingTask] = useState(false);
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [savingProject, setSavingProject] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [removeMemberTarget, setRemoveMemberTarget] = useState(null);
  const [removingMember, setRemovingMember] = useState(false);

  const [editProjectForm, setEditProjectForm] = useState({
    name: '',
    category: 'Engineering',
    description: '',
    startDate: '',
    dueDate: '',
    status: 'active',
  });

  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    assignedTo: '',
    teamId: '',
    priority: 'medium',
    dueDate: '',
  });
  const [memberForm, setMemberForm] = useState({
    targetType: 'team',
    teamId: '',
    userId: '',
    projectRole: 'contributor',
  });

  const loadProject = useCallback(async () => {
    const reqId = activeReqRef.current + 1;
    activeReqRef.current = reqId;
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/projects/${id}`);
      if (activeReqRef.current !== reqId) return;
      const d = res.data.data;
      setDetail(d);
      if (d.eligibleMembers?.length > 0) {
        setTaskForm((prev) =>
          prev.assignedTo ? prev : { ...prev, assignedTo: d.eligibleMembers[0].userId }
        );
      }
      if (d.permissions?.canManageProject || d.permissions?.canManageTasks) {
        const [tRes, dirRes] = await Promise.all([
          api.get('/teams'),
          api.get('/company/directory').catch(() => ({ data: { data: { members: [] } } })),
        ]);
        if (activeReqRef.current !== reqId) return;
        setTeams(tRes.data.data.teams || []);
        setDirectory(dirRes.data.data.members || []);
      }
    } catch (err) {
      if (activeReqRef.current !== reqId) return;
      const msg = extractErrorMessage(err, 'Unable to load project details.');
      setDetail(null);
      setError(msg);
    } finally {
      if (activeReqRef.current === reqId) {
        setLoading(false);
      }
    }
  }, [id]);

  useEffect(() => {
    loadProject();
    return () => {
      activeReqRef.current += 1;
    };
  }, [loadProject]);

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (creatingTask) return;
    setCreatingTask(true);
    try {
      await api.post('/tasks', {
        projectId: id,
        teamId: taskForm.teamId || null,
        title: taskForm.title,
        description: taskForm.description,
        assignedTo: taskForm.assignedTo,
        priority: taskForm.priority,
        dueDate: taskForm.dueDate,
      });
      showToast('Task created and assigned', 'success');
      setTaskModalOpen(false);
      setTaskForm((prev) => ({ ...prev, title: '', description: '', dueDate: '' }));
      loadProject();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setCreatingTask(false);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (addingMember) return;
    setAddingMember(true);
    try {
      await api.post(`/projects/${id}/members`, memberForm);
      showToast('Project access updated', 'success');
      setMemberModalOpen(false);
      loadProject();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setAddingMember(false);
    }
  };

  const openEditProject = () => {
    if (!detail?.project) return;
    const p = detail.project;
    setEditProjectForm({
      name: p.name || '',
      category: p.category || 'Engineering',
      description: p.description || '',
      startDate: p.startDate ? new Date(p.startDate).toISOString().slice(0, 10) : '',
      dueDate: p.dueDate ? new Date(p.dueDate).toISOString().slice(0, 10) : '',
      status: p.status || 'active',
    });
    setEditProjectOpen(true);
  };

  const handleSaveProject = async (e) => {
    e.preventDefault();
    setSavingProject(true);
    try {
      await api.patch(`/projects/${id}`, {
        name: editProjectForm.name,
        category: editProjectForm.category,
        description: editProjectForm.description,
        startDate: editProjectForm.startDate || null,
        dueDate: editProjectForm.dueDate || null,
        status: editProjectForm.status,
      });
      showToast('Project details updated', 'success');
      setEditProjectOpen(false);
      loadProject();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSavingProject(false);
    }
  };

  const handleArchiveProject = async () => {
    setArchiving(true);
    try {
      await api.patch(`/projects/${id}`, { status: 'archived' });
      showToast('Project archived', 'success');
      setArchiveConfirmOpen(false);
      loadProject();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setArchiving(false);
    }
  };

  const handleRemoveMember = async () => {
    if (!removeMemberTarget) return;
    setRemovingMember(true);
    try {
      await api.delete(`/projects/${id}/members/${removeMemberTarget._id}`);
      showToast('Project access removed', 'success');
      setRemoveMemberTarget(null);
      loadProject();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setRemovingMember(false);
    }
  };

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (error || !detail) {
    return (
      <div
        className="glass-card"
        role="alert"
        style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 560, margin: '24px auto' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <AlertCircle size={20} style={{ color: 'var(--status-danger-text)', flexShrink: 0 }} />
          <h2 style={{ margin: 0, fontSize: 18 }}>Unable to load project</h2>
        </div>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.55 }}>
          {error || 'This project could not be found or you do not have permission to view it.'}
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/projects" className="btn btn-sm">
            <ArrowLeft size={14} /> Back to Projects
          </Link>
          <button type="button" className="btn btn-primary btn-sm" onClick={loadProject}>
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      </div>
    );
  }

  const { project, permissions, memberships, eligibleMembers, tasks, metrics } = detail;
  const healthLabel =
    metrics.overdueTasks === 0 ? 'On Track' : metrics.overdueTasks <= 2 ? 'Needs Attention' : 'At Risk';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <Link to="/projects" className="btn btn-sm">
          <ArrowLeft size={14} /> Back to Projects
        </Link>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {permissions.canManageProject && (
            <>
              <button type="button" className="btn btn-sm" onClick={openEditProject}>
                <Edit3 size={14} /> Edit Project
              </button>
              {project.status !== 'archived' && (
                <button type="button" className="btn btn-danger btn-sm" onClick={() => setArchiveConfirmOpen(true)}>
                  <Archive size={14} /> Archive
                </button>
              )}
              <button type="button" className="btn btn-sm" onClick={() => setMemberModalOpen(true)}>
                <UserPlus size={15} /> Grant Access
              </button>
            </>
          )}
          {permissions.canManageTasks && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setTaskModalOpen(true)}>
              <Plus size={15} /> Add Project Task
            </button>
          )}
        </div>
      </div>

      {/* Overview Grid (Image 9 inspired) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 18 }}>
        <div className="glass-card animate-fade-up stagger-1" style={{ gridColumn: 'span 1' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span className="chip chip-violet">{project.code}</span>
            <StatusChip status={project.status} />
          </div>
          <h2 style={{ margin: '0 0 8px', fontSize: 22 }}>{project.name}</h2>
          <p style={{ margin: '0 0 14px', fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            {project.description || 'No description provided.'}
          </p>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            Owner: <strong>{project.ownerId?.name}</strong> · Due:{' '}
            <strong>{project.dueDate ? new Date(project.dueDate).toLocaleDateString() : 'TBD'}</strong>
          </div>
        </div>

        <div className="glass-card animate-fade-up stagger-2" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <h3 style={{ margin: '0 0 8px', fontSize: 15 }}>Project Health</h3>
          <SemicircleHealthGauge percent={metrics.progressPercent} statusLabel={healthLabel} />
          <div style={{ display: 'flex', gap: 18, marginTop: 12, fontSize: 12.5 }}>
            <span>
              Total: <strong>{metrics.totalTasks}</strong>
            </span>
            <span>
              Done: <strong>{metrics.completedTasks}</strong>
            </span>
            <span style={{ color: metrics.overdueTasks > 0 ? 'var(--status-danger-text)' : 'inherit' }}>
              Overdue: <strong>{metrics.overdueTasks}</strong>
            </span>
          </div>
        </div>

        <div className="glass-card animate-fade-up stagger-3">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Users size={17} color="var(--accent-cyan)" />
            <h3 style={{ margin: 0, fontSize: 15 }}>Participating Teams & Members</h3>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 170, overflowY: 'auto' }}>
            {memberships.map((m) => (
              <div
                key={m._id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '8px 10px',
                  borderRadius: 10,
                  border: '1px solid var(--border-glass)',
                  fontSize: 13,
                }}
              >
                <span>
                  {m.targetType === 'team' ? `Team: ${m.teamId?.name}` : m.userId?.name}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className="chip chip-neutral">{m.projectRole}</span>
                  {permissions.canManageProject && m.projectRole !== 'owner' && (
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      style={{ width: 26, height: 26 }}
                      onClick={() => setRemoveMemberTarget(m)}
                      aria-label={`Remove ${m.targetType === 'team' ? m.teamId?.name : m.userId?.name} from project`}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Project Tasks List */}
      <div className="glass-card">
        <h3 style={{ margin: '0 0 14px', fontSize: 16 }}>Project Tasks ({tasks.length})</h3>
        {tasks.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 13.5 }}>No tasks created for this project yet.</div>
        ) : (
          <div className="glass-table-wrap">
            <table className="glass-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Title</th>
                  <th>Assignee</th>
                  <th>Priority</th>
                  <th>Due Date</th>
                  <th>Progress</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => (
                  <tr key={t._id}>
                    <td>
                      <button
                        type="button"
                        className="table-row-trigger"
                        onClick={() => setSelectedTaskId(t._id)}
                        aria-label={`Open task ${t.taskCode}: ${t.title}`}
                      >
                        <strong>{t.taskCode}</strong>
                      </button>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="table-row-trigger"
                        onClick={() => setSelectedTaskId(t._id)}
                      >
                        {t.title}
                      </button>
                    </td>
                    <td>{t.assignedTo?.name}</td>
                    <td>
                      <PriorityChip priority={t.priority} />
                    </td>
                    <td>{new Date(t.dueDate).toLocaleDateString()}</td>
                    <td style={{ width: 120 }}>
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${t.progressPercent || 0}%` }} />
                      </div>
                    </td>
                    <td>
                      <StatusChip status={t.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Task Modal */}
      <ModalDialog
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        title="Create Project Task"
      >
        <form onSubmit={handleCreateTask} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label className="label">Task Title *</label>
                <input
                  className="input"
                  required
                  value={taskForm.title}
                  onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Description</label>
                <textarea
                  className="textarea"
                  rows={3}
                  value={taskForm.description}
                  onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                />
              </div>
              <div className="form-grid-2">
                <div>
                  <label className="label">Eligible Assignee *</label>
                  <select
                    className="select"
                    required
                    value={taskForm.assignedTo}
                    onChange={(e) => setTaskForm({ ...taskForm, assignedTo: e.target.value })}
                  >
                    {eligibleMembers.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.name} ({m.source})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Team Scope (Optional)</label>
                  <select
                    className="select"
                    value={taskForm.teamId}
                    onChange={(e) => setTaskForm({ ...taskForm, teamId: e.target.value })}
                  >
                    <option value="">Any Project Team</option>
                    {teams.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="form-grid-2">
                <div>
                  <label className="label">Priority</label>
                  <select
                    className="select"
                    value={taskForm.priority}
                    onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="label">Due Date *</label>
                  <input
                    type="date"
                    className="input"
                    required
                    value={taskForm.dueDate}
                    onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button type="button" className="btn" onClick={() => setTaskModalOpen(false)} disabled={creatingTask}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={creatingTask}>
                  {creatingTask ? 'Creating...' : 'Create Task'}
                </button>
              </div>
            </form>
      </ModalDialog>

      {/* Grant Project Access Modal */}
      <ModalDialog
        open={memberModalOpen}
        onClose={() => setMemberModalOpen(false)}
        title="Grant Project Access"
        maxWidth={460}
      >
        <form onSubmit={handleAddMember} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label className="label">Target Type</label>
                <select
                  className="select"
                  value={memberForm.targetType}
                  onChange={(e) => setMemberForm({ ...memberForm, targetType: e.target.value })}
                >
                  <option value="team">Add Team</option>
                  <option value="user">Add Individual Member</option>
                </select>
              </div>
              {memberForm.targetType === 'team' ? (
                <div>
                  <label className="label">Select Team</label>
                  <select
                    className="select"
                    required
                    value={memberForm.teamId}
                    onChange={(e) => setMemberForm({ ...memberForm, teamId: e.target.value })}
                  >
                    <option value="">Choose team...</option>
                    {teams.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <>
                  <div>
                    <label className="label">Select Company Member</label>
                    <select
                      className="select"
                      required
                      value={memberForm.userId}
                      onChange={(e) => setMemberForm({ ...memberForm, userId: e.target.value })}
                    >
                      <option value="">Choose member...</option>
                      {directory.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.name} ({m.employeeId})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label">Project Role</label>
                    <select
                      className="select"
                      value={memberForm.projectRole}
                      onChange={(e) => setMemberForm({ ...memberForm, projectRole: e.target.value })}
                    >
                      <option value="contributor">Contributor</option>
                      <option value="lead">Lead</option>
                      <option value="manager">Manager</option>
                    </select>
                  </div>
                </>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn" onClick={() => setMemberModalOpen(false)} disabled={addingMember}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={addingMember}>
                  {addingMember ? 'Adding...' : 'Add to Project'}
                </button>
              </div>
            </form>
      </ModalDialog>

      <TaskDetailsDrawer
        taskId={selectedTaskId}
        onClose={() => setSelectedTaskId(null)}
        onTaskUpdated={loadProject}
      />

      <ModalDialog
        open={editProjectOpen}
        onClose={() => setEditProjectOpen(false)}
        title="Edit Project Details"
      >
        <form onSubmit={handleSaveProject} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label className="label">Project Name *</label>
            <input
              className="input"
              required
              minLength={2}
              value={editProjectForm.name}
              onChange={(e) => setEditProjectForm({ ...editProjectForm, name: e.target.value })}
            />
          </div>
          <div className="form-grid-2">
            <div>
              <label className="label">Category</label>
              <select
                className="select"
                value={editProjectForm.category}
                onChange={(e) => setEditProjectForm({ ...editProjectForm, category: e.target.value })}
              >
                <option value="Engineering">Engineering</option>
                <option value="Design">Design</option>
                <option value="Data">Data</option>
                <option value="Operations">Operations</option>
              </select>
            </div>
            <div>
              <label className="label">Status</label>
              <select
                className="select"
                value={editProjectForm.status}
                onChange={(e) => setEditProjectForm({ ...editProjectForm, status: e.target.value })}
              >
                <option value="planned">Planned</option>
                <option value="active">Active</option>
                <option value="on_hold">On Hold</option>
                <option value="completed">Completed</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>
          <div className="form-grid-2">
            <div>
              <label className="label">Start Date</label>
              <input
                type="date"
                className="input"
                value={editProjectForm.startDate}
                onChange={(e) => setEditProjectForm({ ...editProjectForm, startDate: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Due Date</label>
              <input
                type="date"
                className="input"
                value={editProjectForm.dueDate}
                onChange={(e) => setEditProjectForm({ ...editProjectForm, dueDate: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="label">Description</label>
            <textarea
              className="textarea"
              rows={3}
              value={editProjectForm.description}
              onChange={(e) => setEditProjectForm({ ...editProjectForm, description: e.target.value })}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn" onClick={() => setEditProjectOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingProject}>
              {savingProject ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={archiveConfirmOpen}
        title="Archive Project"
        message={`Archive "${project.name}"? Archived projects remain auditable in history.`}
        confirmLabel="Archive Project"
        danger
        loading={archiving}
        onConfirm={handleArchiveProject}
        onCancel={() => setArchiveConfirmOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(removeMemberTarget)}
        title="Remove Project Access"
        message={`Remove ${
          removeMemberTarget?.targetType === 'team'
            ? `team "${removeMemberTarget?.teamId?.name}"`
            : `"${removeMemberTarget?.userId?.name}"`
        } from this project?`}
        confirmLabel="Remove Access"
        danger
        loading={removingMember}
        onConfirm={handleRemoveMember}
        onCancel={() => setRemoveMemberTarget(null)}
      />
    </div>
  );
}
