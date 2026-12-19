import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Table2, Columns3, Calendar as CalendarIcon, Plus, MessageSquare } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AvatarInitials, PriorityChip, StatusChip } from '../components/StatusChip';
import { TaskDetailsDrawer } from '../components/TaskDetailsDrawer';
import { ModalDialog } from '../components/ModalDialog';
import { PaginationBar } from '../components/PaginationBar';
import { TableSkeleton } from '../components/LoadingSkeleton';

const KANBAN_LANES = [
  { key: 'todo', label: 'To Do' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'revision_required', label: 'Revision Required' },
  { key: 'completed', label: 'Completed' },
  { key: 'blocked', label: 'Blocked' },
];

export function TasksPage() {
  const { session } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState('kanban');
  const [tasks, setTasks] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [projects, setProjects] = useState([]);
  const [eligibleMembers, setEligibleMembers] = useState([]);
  const [projectTeams, setProjectTeams] = useState([]);
  const [loadingAssignees, setLoadingAssignees] = useState(false);
  const [loading, setLoading] = useState(true);

  const [projectFilter, setProjectFilter] = useState(searchParams.get('projectId') || '');
  const [priorityFilter, setPriorityFilter] = useState(searchParams.get('priority') || '');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [scopeMine, setScopeMine] = useState(searchParams.get('scope') === 'mine');
  const [searchFilter, setSearchFilter] = useState(searchParams.get('search') || '');

  const [selectedTaskId, setSelectedTaskId] = useState(searchParams.get('taskId') || null);
  const [dragTaskId, setDragTaskId] = useState(null);
  const [dragOverLane, setDragOverLane] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [creatingTask, setCreatingTask] = useState(false);
  const [blockPromptTask, setBlockPromptTask] = useState(null);
  const [blockerReasonInput, setBlockerReasonInput] = useState('');
  const [blockingTask, setBlockingTask] = useState(false);
  const [form, setForm] = useState({
    projectId: '',
    teamId: '',
    title: '',
    description: '',
    assignedTo: '',
    priority: 'medium',
    dueDate: '',
  });

  const caps = session?.capabilities || {};
  const canCreateTasks = caps.isCompanyAdmin || caps.isManager || caps.isTeamLead;

  const loadTasks = async (targetPage = page) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (projectFilter) params.set('projectId', projectFilter);
      if (priorityFilter) params.set('priority', priorityFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (scopeMine) params.set('scope', 'mine');
      if (searchFilter) params.set('search', searchFilter);
      params.set('page', String(targetPage));
      params.set('limit', '30');

      const [tRes, pRes] = await Promise.all([
        api.get(`/tasks?${params.toString()}`),
        api.get('/projects'),
      ]);

      setTasks(tRes.data.data.tasks || []);
      setMeta(tRes.data.meta || null);
      const projList = pRes.data.data.projects || [];
      setProjects(projList);

      if (canCreateTasks && !form.projectId && projList[0]) {
        setForm((prev) => ({
          ...prev,
          projectId: projList[0]._id,
        }));
      }
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setProjectFilter(searchParams.get('projectId') || '');
    setPriorityFilter(searchParams.get('priority') || '');
    setStatusFilter(searchParams.get('status') || '');
    setSearchFilter(searchParams.get('search') || '');
    setScopeMine(searchParams.get('scope') === 'mine');
    const deepTaskId = searchParams.get('taskId');
    if (deepTaskId) setSelectedTaskId(deepTaskId);
  }, [searchParams]);

  useEffect(() => {
    if (!createOpen || !form.projectId) return;
    let cancelled = false;
    setLoadingAssignees(true);
    api
      .get(`/projects/${form.projectId}`)
      .then((res) => {
        if (cancelled) return;
        const data = res.data.data || {};
        const eligible = data.eligibleMembers || [];
        const linkedTeams = (data.memberships || [])
          .filter((m) => m.targetType === 'team' && m.teamId)
          .map((m) => ({ _id: m.teamId._id || m.teamId, name: m.teamId.name || 'Team' }));
        setEligibleMembers(eligible);
        setProjectTeams(linkedTeams);
        setForm((prev) => ({
          ...prev,
          assignedTo: eligible.some((m) => m.userId === prev.assignedTo)
            ? prev.assignedTo
            : eligible[0]?.userId || '',
          teamId: linkedTeams.some((t) => t._id === prev.teamId) ? prev.teamId : '',
        }));
      })
      .catch(() => {
        if (!cancelled) {
          setEligibleMembers([]);
          setProjectTeams([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingAssignees(false);
      });
    return () => {
      cancelled = true;
    };
  }, [createOpen, form.projectId]);

  useEffect(() => {
    loadTasks(page);
  }, [projectFilter, priorityFilter, statusFilter, scopeMine, searchFilter, page]);

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (creatingTask) return;
    setCreatingTask(true);
    try {
      await api.post('/tasks', {
        ...form,
        teamId: form.teamId || null,
      });
      showToast('Task created and assigned', 'success');
      setCreateOpen(false);
      setForm((prev) => ({ ...prev, title: '', description: '', dueDate: '' }));
      loadTasks();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setCreatingTask(false);
    }
  };

  const handleDropToLane = async (targetStatus) => {
    const movingId = dragTaskId;
    setDragTaskId(null);
    setDragOverLane(null);
    if (!movingId) return;
    const targetTask = tasks.find((t) => t._id === movingId);
    if (!targetTask || targetTask.status === targetStatus) return;
    if (targetStatus === 'blocked') {
      setBlockPromptTask(targetTask);
      setBlockerReasonInput(targetTask.blockerReason || '');
      return;
    }
    try {
      await api.patch(`/tasks/${movingId}`, { status: targetStatus });
      showToast(`Moved ${targetTask.taskCode} to ${targetStatus.replace('_', ' ')}`, 'success');
      loadTasks(page);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleConfirmBlockedMove = async (e) => {
    e.preventDefault();
    if (!blockPromptTask || blockingTask) return;
    const reason = blockerReasonInput.trim();
    if (!reason) {
      showToast('Please provide a non-empty blocker reason.', 'error');
      return;
    }
    setBlockingTask(true);
    try {
      await api.patch(`/tasks/${blockPromptTask._id}`, {
        status: 'blocked',
        blockerReason: reason,
      });
      showToast(`Marked ${blockPromptTask.taskCode} as blocked`, 'success');
      setBlockPromptTask(null);
      setBlockerReasonInput('');
      loadTasks(page);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBlockingTask(false);
    }
  };

  // Group tasks by due date for Calendar view
  const tasksByDate = tasks.reduce((acc, t) => {
    const key = new Date(t.dueDate).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
    if (!acc[key]) acc[key] = [];
    acc[key].push(t);
    return acc;
  }, {});

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Top Toolbar (Image 4 inspired) */}
      <div
        className="glass-card"
        style={{
          padding: '14px 18px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'table' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('table')}
          >
            <Table2 size={14} /> Table
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'kanban' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('kanban')}
          >
            <Columns3 size={14} /> Kanban
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'calendar' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('calendar')}
          >
            <CalendarIcon size={14} /> Calendar
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <select
            aria-label="Filter by project"
            className="select"
            style={{ width: 170 }}
            value={projectFilter}
            onChange={(e) => {
              const nextProj = e.target.value;
              setProjectFilter(nextProj);
              setPage(1);
              const next = new URLSearchParams(searchParams);
              if (nextProj) next.set('projectId', nextProj);
              else next.delete('projectId');
              setSearchParams(next, { replace: true });
            }}
          >
            <option value="">Project: All</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            className="select"
            style={{ width: 145 }}
            value={priorityFilter}
            onChange={(e) => {
              const nextPriority = e.target.value;
              setPriorityFilter(nextPriority);
              setPage(1);
              const next = new URLSearchParams(searchParams);
              if (nextPriority) next.set('priority', nextPriority);
              else next.delete('priority');
              setSearchParams(next, { replace: true });
            }}
          >
            <option value="">Priority: All</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <button
            type="button"
            className={`btn btn-sm ${scopeMine ? 'btn-teal' : ''}`}
            onClick={() => {
              const nextScope = !scopeMine;
              setScopeMine(nextScope);
              setPage(1);
              const next = new URLSearchParams(searchParams);
              if (nextScope) next.set('scope', 'mine');
              else next.delete('scope');
              setSearchParams(next, { replace: true });
            }}
          >
            {scopeMine ? 'Showing: My Tasks' : 'My Tasks Only'}
          </button>

          {canCreateTasks && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreateOpen(true)}>
              <Plus size={15} /> Add Task
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={6} />
      ) : viewMode === 'kanban' ? (
        <div className="kanban-board">
          {KANBAN_LANES.filter((l) => !statusFilter || l.key === statusFilter).map((lane) => {
            const laneTasks = tasks.filter((t) => t.status === lane.key);
            const isOver = dragOverLane === lane.key;
            return (
              <div
                key={lane.key}
                className={`kanban-lane ${isOver ? 'kanban-lane--drag-over' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverLane !== lane.key) setDragOverLane(lane.key);
                }}
                onDragLeave={() => {
                  if (dragOverLane === lane.key) setDragOverLane(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropToLane(lane.key);
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 12,
                  }}
                >
                  <StatusChip status={lane.key} />
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>
                    {laneTasks.length}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {laneTasks.length === 0 ? (
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '12px 4px' }}>
                      No tasks in {lane.label}
                    </div>
                  ) : (
                    laneTasks.map((t) => (
                      <button
                        key={t._id}
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          setDragTaskId(t._id);
                          e.dataTransfer?.setData('text/plain', t._id);
                        }}
                        onDragEnd={() => {
                          setDragTaskId(null);
                          setDragOverLane(null);
                        }}
                        onClick={() => setSelectedTaskId(t._id)}
                        className={`glass-card glass-card--interactive kanban-card ${dragTaskId === t._id ? 'kanban-card--dragging' : ''}`}
                        style={{
                          padding: 14,
                          textAlign: 'left',
                          width: '100%',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 9,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span className="chip chip-neutral" style={{ fontSize: 11 }}>
                            {t.projectId?.name}
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>
                            {t.taskCode}
                          </span>
                        </div>

                        <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.35 }}>{t.title}</div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <PriorityChip priority={t.priority} />
                          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            Due {new Date(t.dueDate).toLocaleDateString()}
                          </span>
                        </div>

                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
                            <span>Progress</span>
                            <span>{t.progressPercent || 0}%</span>
                          </div>
                          <div className="progress-track">
                            <div className="progress-fill" style={{ width: `${t.progressPercent || 0}%` }} />
                          </div>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <AvatarInitials name={t.assignedTo?.name} />
                            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                              {t.assignedTo?.name}
                            </span>
                          </div>
                          <span style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <MessageSquare size={12} /> {t.progressNotes?.length || 0}
                          </span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === 'table' ? (
        <div className="glass-card glass-table-wrap">
          <table className="glass-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Task</th>
                <th>Project</th>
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
                  <td>{t.projectId?.name}</td>
                  <td>{t.assignedTo?.name}</td>
                  <td><PriorityChip priority={t.priority} /></td>
                  <td>{new Date(t.dueDate).toLocaleDateString()}</td>
                  <td style={{ width: 120 }}>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${t.progressPercent || 0}%` }} />
                    </div>
                  </td>
                  <td><StatusChip status={t.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid-cards-3">
          {Object.entries(tasksByDate).map(([dateLabel, items]) => (
            <div key={dateLabel} className="glass-card">
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent-cyan)', marginBottom: 10 }}>
                Due {dateLabel}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {items.map((t) => (
                  <button
                    key={t._id}
                    type="button"
                    onClick={() => setSelectedTaskId(t._id)}
                    className="btn"
                    style={{ justifyContent: 'space-between', textAlign: 'left', padding: '10px 12px' }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {t.taskCode}: {t.title}
                    </span>
                    <StatusChip status={t.status} />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <PaginationBar meta={meta} onPageChange={setPage} loading={loading} />

      {/* Create Task Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create & Assign Task"
      >
        <form onSubmit={handleCreateTask} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label className="label">Project *</label>
                <select
                  className="select"
                  required
                  value={form.projectId}
                  onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                >
                  {projects.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} ({p.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Task Title *</label>
                <input
                  className="input"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Description</label>
                <textarea
                  className="textarea"
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div className="form-grid-2">
                <div>
                  <label className="label" htmlFor="create-task-assignee">Assignee *</label>
                  <select
                    id="create-task-assignee"
                    className="select"
                    required
                    disabled={loadingAssignees}
                    value={form.assignedTo}
                    onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
                  >
                    {eligibleMembers.length === 0 ? (
                      <option value="">
                        {loadingAssignees ? 'Loading project members...' : 'No eligible project assignees'}
                      </option>
                    ) : (
                      eligibleMembers.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.name}
                          {m.employeeId ? ` (${m.employeeId})` : m.email ? ` (${m.email})` : ''}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="create-task-team">Team (Optional)</label>
                  <select
                    id="create-task-team"
                    className="select"
                    value={form.teamId}
                    onChange={(e) => setForm({ ...form, teamId: e.target.value })}
                  >
                    <option value="">Any Project Team</option>
                    {projectTeams.map((t) => (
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
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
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
                    value={form.dueDate}
                    onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn" disabled={creatingTask} onClick={() => setCreateOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={creatingTask || eligibleMembers.length === 0}>
                  {creatingTask ? 'Creating...' : 'Create Task'}
                </button>
              </div>
            </form>
      </ModalDialog>

      {/* Blocker Reason Modal for Kanban Drop -> Blocked */}
      <ModalDialog
        open={Boolean(blockPromptTask)}
        onClose={() => {
          if (!blockingTask) {
            setBlockPromptTask(null);
            setBlockerReasonInput('');
          }
        }}
        title={blockPromptTask ? `Block Task ${blockPromptTask.taskCode}` : 'Block Task'}
        maxWidth={440}
      >
        <form onSubmit={handleConfirmBlockedMove} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
            Describe why <strong>{blockPromptTask?.title}</strong> is blocked before moving it to Blocked.
          </p>
          <div>
            <label className="label" htmlFor="kanban-blocker-reason">Blocker Reason *</label>
            <textarea
              id="kanban-blocker-reason"
              className="textarea"
              rows={3}
              required
              value={blockerReasonInput}
              onChange={(e) => setBlockerReasonInput(e.target.value)}
              placeholder="Explain what dependency or issue is blocking progress..."
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button
              type="button"
              className="btn"
              disabled={blockingTask}
              onClick={() => {
                setBlockPromptTask(null);
                setBlockerReasonInput('');
              }}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-danger" disabled={blockingTask}>
              {blockingTask ? 'Blocking...' : 'Mark Blocked'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <TaskDetailsDrawer
        taskId={selectedTaskId}
        onClose={() => {
          setSelectedTaskId(null);
          if (searchParams.has('taskId')) {
            const next = new URLSearchParams(searchParams);
            next.delete('taskId');
            setSearchParams(next, { replace: true });
          }
        }}
        onTaskUpdated={loadTasks}
      />
    </div>
  );
}
