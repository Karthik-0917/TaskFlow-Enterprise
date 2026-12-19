import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ChevronsRight,
  Calendar,
  User,
  Send,
  Plus,
  MessageSquare,
  History,
  Link as LinkIcon,
} from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { PriorityChip, StatusChip } from './StatusChip';
import {
  focusFirstInContainer,
  registerOverlay,
  trapFocusKeyDown,
} from '../utils/overlayStack';

export function TaskDetailsDrawer({ taskId, onClose, onTaskUpdated }) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);

  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('todo');
  const [blockerReason, setBlockerReason] = useState('');
  const [savingTask, setSavingTask] = useState(false);

  const [eligibleAssignees, setEligibleAssignees] = useState([]);
  const [teams, setTeams] = useState([]);
  const [editScopeOpen, setEditScopeOpen] = useState(false);
  const [editScopeForm, setEditScopeForm] = useState({
    title: '',
    description: '',
    priority: 'medium',
    dueDate: '',
  });
  const [savingScope, setSavingScope] = useState(false);
  const [assignForm, setAssignForm] = useState({ assignedTo: '', teamId: '' });
  const [reassigning, setReassigning] = useState(false);

  const [noteBody, setNoteBody] = useState('');
  const [addingNote, setAddingNote] = useState(false);

  const [workSummary, setWorkSummary] = useState('');
  const [deliverableNotes, setDeliverableNotes] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [links, setLinks] = useState([]);
  const [submittingWork, setSubmittingWork] = useState(false);

  const overlayId = useId();
  const drawerRef = useRef(null);
  const touchStartRef = useRef(null);
  const prevFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const loadTask = async (isCancelled = () => false) => {
    if (!taskId) return;
    setLoading(true);
    try {
      const res = await api.get(`/tasks/${taskId}`);
      if (isCancelled()) return;
      const d = res.data.data;
      setDetail(d);
      setProgress(d.task.progressPercent ?? 0);
      setStatus(d.task.status);
      setBlockerReason(d.task.blockerReason || '');
      setEditScopeForm({
        title: d.task.title || '',
        description: d.task.description || '',
        priority: d.task.priority || 'medium',
        dueDate: d.task.dueDate ? new Date(d.task.dueDate).toISOString().slice(0, 10) : '',
      });
      setAssignForm({
        assignedTo: d.task.assignedTo?._id || '',
        teamId: d.task.teamId?._id || '',
      });
      if (d.permissions?.canManageTasks && d.task.projectId?._id) {
        const [projRes, teamsRes] = await Promise.all([
          api.get(`/projects/${d.task.projectId._id}`).catch(() => null),
          api.get('/teams').catch(() => null),
        ]);
        if (!isCancelled()) {
          setEligibleAssignees(projRes?.data?.data?.eligibleMembers || []);
          setTeams(teamsRes?.data?.data?.teams || []);
        }
      } else {
        setEligibleAssignees([]);
        setTeams([]);
      }
    } catch (err) {
      if (isCancelled()) return;
      showToast(extractErrorMessage(err), 'error');
      onCloseRef.current?.();
    } finally {
      if (!isCancelled()) setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    loadTask(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [taskId]);

  useEffect(() => {
    if (!taskId) return;
    prevFocusRef.current = document.activeElement;

    const unregister = registerOverlay({
      id: overlayId,
      modal: true,
      onEscape: () => onCloseRef.current?.(),
    });

    focusFirstInContainer(drawerRef.current);

    const handleTab = (e) => {
      trapFocusKeyDown(e, drawerRef.current, overlayId);
    };
    document.addEventListener('keydown', handleTab);

    return () => {
      document.removeEventListener('keydown', handleTab);
      unregister();
      if (prevFocusRef.current && typeof prevFocusRef.current.focus === 'function') {
        prevFocusRef.current.focus();
      }
    };
  }, [taskId, overlayId]);

  if (!taskId) return null;

  const handleUpdateProgress = async (e) => {
    e.preventDefault();
    setSavingTask(true);
    try {
      await api.patch(`/tasks/${taskId}`, {
        status,
        progressPercent: Number(progress),
        blockerReason,
      });
      showToast('Task progress saved', 'success');
      await loadTask();
      onTaskUpdated?.();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSavingTask(false);
    }
  };

  const handleSaveScope = async (e) => {
    e.preventDefault();
    setSavingScope(true);
    try {
      await api.patch(`/tasks/${taskId}`, {
        title: editScopeForm.title,
        description: editScopeForm.description,
        priority: editScopeForm.priority,
        dueDate: editScopeForm.dueDate,
      });
      showToast('Task details updated', 'success');
      setEditScopeOpen(false);
      await loadTask();
      onTaskUpdated?.();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSavingScope(false);
    }
  };

  const handleReassignTask = async (e) => {
    e.preventDefault();
    if (!assignForm.assignedTo) return;
    setReassigning(true);
    try {
      await api.post(`/tasks/${taskId}/assign`, {
        assignedTo: assignForm.assignedTo,
        teamId: assignForm.teamId || null,
      });
      showToast('Task reassigned', 'success');
      await loadTask();
      onTaskUpdated?.();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setReassigning(false);
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteBody.trim()) return;
    setAddingNote(true);
    try {
      await api.post(`/tasks/${taskId}/notes`, { body: noteBody });
      setNoteBody('');
      showToast('Progress note added', 'success');
      await loadTask();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setAddingNote(false);
    }
  };

  const handleAddLink = () => {
    if (!linkLabel.trim() || !linkUrl.trim()) return;
    setLinks((prev) => [...prev, { label: linkLabel.trim(), url: linkUrl.trim() }]);
    setLinkLabel('');
    setLinkUrl('');
  };

  const handleSubmitWork = async (e) => {
    e.preventDefault();
    setSubmittingWork(true);
    try {
      await api.post(`/tasks/${taskId}/submissions`, {
        workSummary,
        deliverableNotes,
        deliverableLinks: links,
      });
      setWorkSummary('');
      setDeliverableNotes('');
      setLinks([]);
      showToast('Work submitted for Team Lead review', 'success');
      await loadTask();
      onTaskUpdated?.();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSubmittingWork(false);
    }
  };

  const task = detail?.task;
  const perms = detail?.permissions || {};
  const canEditProgress = perms.isAssignee || perms.canManageTasks;
  const canSubmitWork =
    perms.isAssignee &&
    task &&
    ['todo', 'in_progress', 'revision_required', 'blocked'].includes(task.status);

  const allowedStatuses = perms.canManageTasks
    ? ['todo', 'in_progress', 'under_review', 'revision_required', 'completed', 'blocked']
    : ['todo', 'in_progress', 'blocked'];

  return createPortal(
    <div className="overlay-backdrop" onClick={onClose}>
      <aside
        ref={drawerRef}
        tabIndex={-1}
        className="drawer-panel"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Task Details"
        onTouchStart={(e) => {
          const touch = e.touches?.[0];
          if (touch) touchStartRef.current = { x: touch.clientX, y: touch.clientY };
        }}
        onTouchEnd={(e) => {
          const start = touchStartRef.current;
          const touch = e.changedTouches?.[0];
          touchStartRef.current = null;
          if (!start || !touch) return;
          const dx = touch.clientX - start.x;
          const dy = touch.clientY - start.y;
          if (dx > 65 && Math.abs(dy) < 42) {
            onClose?.();
          }
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            <ChevronsRight size={15} /> Close Drawer
          </button>
          <button type="button" className="btn btn-icon btn-sm" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {loading || !task ? (
          <div style={{ padding: 30, textAlign: 'center', color: 'var(--text-muted)' }}>
            Loading task details...
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                <span className="chip chip-neutral">{task.taskCode}</span>
                <PriorityChip priority={task.priority} />
                <StatusChip status={task.status} />
              </div>
              <h2 style={{ margin: 0, fontSize: 21, lineHeight: 1.3 }}>{task.title}</h2>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 6 }}>
                Project: <strong>{task.projectId?.name}</strong>
                {task.teamId ? ` · Team: ${task.teamId.name}` : ''}
              </div>
            </div>

            <div className="glass-card form-grid-2" style={{ padding: 14, gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <User size={15} color="var(--accent-violet)" />
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Assignee</div>
                  <strong>{task.assignedTo?.name}</strong>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <Calendar size={15} color="var(--accent-cyan)" />
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Due Date</div>
                  <strong>{new Date(task.dueDate).toLocaleDateString()}</strong>
                </div>
              </div>
            </div>

            <div className="glass-card" style={{ padding: 16 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6, color: 'var(--text-secondary)' }}>
                Description
              </div>
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                {task.description || 'No description provided.'}
              </p>
            </div>

            {canEditProgress && (
              <form onSubmit={handleUpdateProgress} className="glass-card" style={{ padding: 16 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 12 }}>
                  Update Progress & Status
                </div>
                <div className="form-grid-2" style={{ gap: 12, marginBottom: 12 }}>
                  <div>
                    <label className="label" htmlFor="drawer-status">
                      Status
                    </label>
                    <select
                      id="drawer-status"
                      className="select"
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                    >
                      {!allowedStatuses.includes(status) && (
                        <option value={status}>{status.replace('_', ' ')}</option>
                      )}
                      {allowedStatuses.map((s) => (
                        <option key={s} value={s}>
                          {s.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="drawer-progress">
                      Progress ({progress}%)
                    </label>
                    <input
                      id="drawer-progress"
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={progress}
                      onChange={(e) => setProgress(Number(e.target.value))}
                      style={{ width: '100%', marginTop: 10 }}
                    />
                  </div>
                </div>
                {status === 'blocked' && (
                  <div style={{ marginBottom: 12 }}>
                    <label className="label" htmlFor="drawer-blocker">
                      Blocker Reason (Required)
                    </label>
                    <input
                      id="drawer-blocker"
                      className="input"
                      value={blockerReason}
                      onChange={(e) => setBlockerReason(e.target.value)}
                      placeholder="Describe what is blocking this task..."
                    />
                  </div>
                )}
                <button type="submit" className="btn btn-primary btn-sm" disabled={savingTask}>
                  {savingTask ? 'Saving...' : 'Save Progress'}
                </button>
              </form>
            )}

            {perms.canManageTasks && (
              <div className="glass-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 700 }}>Lead / Manager Controls</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setEditScopeOpen((o) => !o)}
                  >
                    {editScopeOpen ? 'Hide Scope Editor' : 'Edit Scope & Due Date'}
                  </button>
                </div>

                {editScopeOpen && (
                  <form onSubmit={handleSaveScope} style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 6, borderTop: '1px solid var(--border-glass)' }}>
                    <div>
                      <label className="label" htmlFor="drawer-edit-title">Task Title *</label>
                      <input
                        id="drawer-edit-title"
                        className="input"
                        required
                        minLength={2}
                        value={editScopeForm.title}
                        onChange={(e) => setEditScopeForm({ ...editScopeForm, title: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="label" htmlFor="drawer-edit-desc">Description</label>
                      <textarea
                        id="drawer-edit-desc"
                        className="textarea"
                        rows={2}
                        value={editScopeForm.description}
                        onChange={(e) => setEditScopeForm({ ...editScopeForm, description: e.target.value })}
                      />
                    </div>
                    <div className="form-grid-2">
                      <div>
                        <label className="label" htmlFor="drawer-edit-priority">Priority</label>
                        <select
                          id="drawer-edit-priority"
                          className="select"
                          value={editScopeForm.priority}
                          onChange={(e) => setEditScopeForm({ ...editScopeForm, priority: e.target.value })}
                        >
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                          <option value="urgent">Urgent</option>
                        </select>
                      </div>
                      <div>
                        <label className="label" htmlFor="drawer-edit-due">Due Date *</label>
                        <input
                          id="drawer-edit-due"
                          type="date"
                          className="input"
                          required
                          value={editScopeForm.dueDate}
                          onChange={(e) => setEditScopeForm({ ...editScopeForm, dueDate: e.target.value })}
                        />
                      </div>
                    </div>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={savingScope} style={{ alignSelf: 'flex-start' }}>
                      {savingScope ? 'Saving...' : 'Save Task Details'}
                    </button>
                  </form>
                )}

                {eligibleAssignees.length > 0 && (
                  <form onSubmit={handleReassignTask} style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 8, borderTop: '1px solid var(--border-glass)' }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                      Reassign Task
                    </div>
                    <div className="form-grid-2">
                      <div>
                        <label className="label" htmlFor="drawer-assign-user">Eligible Member</label>
                        <select
                          id="drawer-assign-user"
                          className="select"
                          value={assignForm.assignedTo}
                          onChange={(e) => setAssignForm({ ...assignForm, assignedTo: e.target.value })}
                        >
                          {eligibleAssignees.map((m) => (
                            <option key={m.userId} value={m.userId}>
                              {m.name} ({m.source})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="label" htmlFor="drawer-assign-team">Team Scope</label>
                        <select
                          id="drawer-assign-team"
                          className="select"
                          value={assignForm.teamId}
                          onChange={(e) => setAssignForm({ ...assignForm, teamId: e.target.value })}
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
                    <button type="submit" className="btn btn-sm" disabled={reassigning} style={{ alignSelf: 'flex-start' }}>
                      {reassigning ? 'Reassigning...' : 'Reassign Task'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {canSubmitWork && (
              <form
                onSubmit={handleSubmitWork}
                className="glass-card"
                style={{
                  padding: 16,
                  borderColor: 'rgba(20, 184, 166, 0.45)',
                }}
              >
                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4, color: 'var(--accent-teal)' }}>
                  Submit Completed Work for Review
                </div>
                <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--text-muted)' }}>
                  Submitting sends revision #{(detail.submissions?.length || 0) + 1} to your authorized Team Lead.
                </p>
                <div style={{ marginBottom: 10 }}>
                  <label className="label" htmlFor="work-summary">
                    Work Summary *
                  </label>
                  <textarea
                    id="work-summary"
                    className="textarea"
                    rows={3}
                    required
                    minLength={5}
                    value={workSummary}
                    onChange={(e) => setWorkSummary(e.target.value)}
                    placeholder="Summarize what you completed, verified, or fixed..."
                  />
                </div>
                <div style={{ marginBottom: 10 }}>
                  <label className="label" htmlFor="deliverable-notes">
                    Deliverable Notes
                  </label>
                  <input
                    id="deliverable-notes"
                    className="input"
                    value={deliverableNotes}
                    onChange={(e) => setDeliverableNotes(e.target.value)}
                    placeholder="Optional implementation or verification notes"
                  />
                </div>
                <div style={{ marginBottom: 12 }}>
                  <label className="label">Deliverable Links (optional)</label>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                    <input
                      className="input"
                      placeholder="Label (e.g. PR #42)"
                      value={linkLabel}
                      onChange={(e) => setLinkLabel(e.target.value)}
                    />
                    <input
                      className="input"
                      placeholder="https://..."
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                    />
                    <button type="button" className="btn btn-sm" onClick={handleAddLink}>
                      <Plus size={14} />
                    </button>
                  </div>
                  {links.map((l, idx) => (
                    <div key={idx} style={{ fontSize: 12, color: 'var(--accent-cyan)' }}>
                      <LinkIcon size={11} /> {l.label}: {l.url}
                    </div>
                  ))}
                </div>
                <button type="submit" className="btn btn-teal btn-sm" disabled={submittingWork}>
                  <Send size={14} />
                  {submittingWork ? 'Submitting...' : 'Submit for Team Lead Review'}
                </button>
              </form>
            )}

            {/* Submission & Review History */}
            <div className="glass-card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <History size={16} color="var(--accent-violet)" />
                <strong style={{ fontSize: 14 }}>
                  Submissions & Review History ({detail.submissions?.length || 0})
                </strong>
              </div>
              {detail.submissions?.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  No work submissions yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {detail.submissions.map((sub) => {
                    const subReviews = (detail.reviews || []).filter(
                      (r) => r.submissionId === sub._id
                    );
                    return (
                      <div
                        key={sub._id}
                        style={{
                          padding: 12,
                          borderRadius: 12,
                          border: '1px solid var(--border-glass)',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <strong style={{ fontSize: 13 }}>Revision #{sub.revisionNumber}</strong>
                          <StatusChip status={sub.status} />
                        </div>
                        <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                          {sub.workSummary}
                        </div>
                        {sub.deliverableNotes && (
                          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                            Notes: {sub.deliverableNotes}
                          </div>
                        )}
                        {subReviews.map((rev) => (
                          <div
                            key={rev._id}
                            style={{
                              marginTop: 8,
                              padding: '8px 10px',
                              borderRadius: 8,
                              background: 'var(--accent-violet-soft)',
                              fontSize: 12,
                            }}
                          >
                            <strong>{rev.reviewerId?.name}</strong> ({rev.decision.replace('_', ' ')}):{' '}
                            {rev.comments || 'No comment'}
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Progress Notes */}
            <div className="glass-card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <MessageSquare size={16} color="var(--accent-cyan)" />
                <strong style={{ fontSize: 14 }}>
                  Progress Notes ({task.progressNotes?.length || 0})
                </strong>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                {(task.progressNotes || []).map((n) => (
                  <div
                    key={n._id}
                    style={{
                      padding: 10,
                      borderRadius: 10,
                      border: '1px solid var(--border-glass)',
                      fontSize: 13,
                    }}
                  >
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 3 }}>
                      <strong>{n.authorId?.name || 'Member'}</strong> ·{' '}
                      {new Date(n.createdAt).toLocaleString()}
                    </div>
                    <div>{n.body}</div>
                  </div>
                ))}
              </div>
              <form onSubmit={handleAddNote} style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  placeholder="Add a progress update or note..."
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                />
                <button type="submit" className="btn btn-sm btn-primary" disabled={addingNote}>
                  Post
                </button>
              </form>
            </div>
          </div>
        )}
      </aside>
    </div>,
    document.body
  );
}
