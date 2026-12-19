import { useEffect, useState } from 'react';
import {
  Plus,
  Send,
  CheckCircle2,
  RotateCcw,
  ClipboardList,
  Edit3,
  History,
} from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { CardGridSkeleton } from '../components/LoadingSkeleton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusChip } from '../components/StatusChip';
import { ModalDialog } from '../components/ModalDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PaginationBar } from '../components/PaginationBar';

export function TeamReportsPage() {
  const { session } = useAuth();
  const { showToast } = useToast();

  const [reports, setReports] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({
    title: '',
    reportPeriodStart: '',
    reportPeriodEnd: '',
    summary: '',
    completedWork: '',
    openWork: '',
    blockers: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDecision, setConfirmDecision] = useState(null);
  const [commentsById, setCommentsById] = useState({});
  const [historyById, setHistoryById] = useState({});
  const [busyId, setBusyId] = useState(null);

  const [form, setForm] = useState({
    teamId: '',
    title: '',
    reportPeriodStart: new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10),
    reportPeriodEnd: new Date().toISOString().slice(0, 10),
    summary: '',
    completedWork: '',
    openWork: '',
    blockers: '',
  });

  const leadTeams = (session?.teamMemberships || [])
    .filter((tm) => tm.teamRole === 'team_lead')
    .map((tm) => ({ id: (tm.teamId?._id || tm.teamId)?.toString(), name: tm.teamId?.name || 'Team' }));
  const managerTeamIds = new Set(
    (session?.teamMemberships || [])
      .filter((tm) => tm.teamRole === 'manager')
      .map((tm) => (tm.teamId?._id || tm.teamId)?.toString())
  );

  const loadReports = async (targetPage = page) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), limit: '10' });
      if (statusFilter) params.set('status', statusFilter);
      const [repRes, tmRes] = await Promise.all([
        api.get(`/team-reports?${params.toString()}`),
        api.get('/teams'),
      ]);
      setReports(repRes.data.data.reports || []);
      setMeta(repRes.data.meta || null);
      setTeams(tmRes.data.data.teams || []);
      if (!form.teamId && leadTeams[0]) {
        setForm((prev) => ({ ...prev, teamId: leadTeams[0].id }));
      }
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports(page);
  }, [page, statusFilter]);

  const handleCreateReport = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      await api.post('/team-reports', {
        teamId: form.teamId,
        title: form.title,
        reportPeriodStart: form.reportPeriodStart,
        reportPeriodEnd: form.reportPeriodEnd,
        content: {
          summary: form.summary,
          completedWork: form.completedWork,
          openWork: form.openWork,
          blockers: form.blockers,
        },
      });
      showToast('Team report draft created', 'success');
      setCreateOpen(false);
      setForm((prev) => ({ ...prev, title: '', summary: '', completedWork: '', openWork: '', blockers: '' }));
      loadReports(1);
      setPage(1);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (rep) => {
    setEditTarget(rep);
    setEditForm({
      title: rep.title || '',
      reportPeriodStart: rep.reportPeriodStart ? new Date(rep.reportPeriodStart).toISOString().slice(0, 10) : '',
      reportPeriodEnd: rep.reportPeriodEnd ? new Date(rep.reportPeriodEnd).toISOString().slice(0, 10) : '',
      summary: rep.content?.summary || '',
      completedWork: rep.content?.completedWork || '',
      openWork: rep.content?.openWork || '',
      blockers: rep.content?.blockers || '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    setSavingEdit(true);
    try {
      await api.patch(`/team-reports/${editTarget._id}`, {
        title: editForm.title,
        reportPeriodStart: editForm.reportPeriodStart,
        reportPeriodEnd: editForm.reportPeriodEnd,
        content: {
          summary: editForm.summary,
          completedWork: editForm.completedWork,
          openWork: editForm.openWork,
          blockers: editForm.blockers,
        },
      });
      showToast('Team report updated', 'success');
      setEditTarget(null);
      loadReports(page);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSubmitForReview = async (reportId) => {
    setBusyId(reportId);
    try {
      await api.post(`/team-reports/${reportId}/submit`);
      showToast('Team report submitted for Manager approval', 'success');
      loadReports(page);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenAmendment = async (reportId) => {
    setBusyId(reportId);
    try {
      await api.post(`/team-reports/${reportId}/amend`);
      showToast('Opened new amendment revision for editing', 'success');
      loadReports(page);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const requestDecisionConfirmation = (report, decision) => {
    const comments = commentsById[report._id] || '';
    if (decision === 'revision_requested' && comments.trim().length < 5) {
      showToast('Please provide feedback (min 5 characters) when requesting revisions.', 'error');
      return;
    }
    setConfirmDecision({ report, decision });
  };

  const handleConfirmManagerDecision = async () => {
    if (!confirmDecision) return;
    const { report, decision } = confirmDecision;
    const comments = commentsById[report._id] || '';
    setBusyId(report._id);
    try {
      await api.post(`/team-reports/${report._id}/reviews`, {
        decision,
        expectedRevision: report.revisionNumber,
        comments: comments.trim() || 'Team report approved.',
      });
      showToast(
        decision === 'approved' ? 'Team report approved!' : 'Revision requested from Team Lead',
        'success'
      );
      setConfirmDecision(null);
      loadReports(page);
    } catch (err) {
      const msg =
        err?.response?.status === 409
          ? `Decision conflict: ${extractErrorMessage(err)} Report list refreshed.`
          : extractErrorMessage(err);
      showToast(msg, 'error');
      setConfirmDecision(null);
      loadReports(page);
    } finally {
      setBusyId(null);
    }
  };

  const toggleHistory = async (reportId) => {
    if (historyById[reportId]) {
      setHistoryById((prev) => {
        const copy = { ...prev };
        delete copy[reportId];
        return copy;
      });
      return;
    }
    try {
      const res = await api.get(`/team-reports/${reportId}/reviews`);
      setHistoryById((prev) => ({ ...prev, [reportId]: res.data.data.reviews || [] }));
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const hasServerSummary = Boolean(meta?.summary);
  const pageScopeNote = !hasServerSummary && (meta?.total ?? reports.length) > reports.length ? ' (current page)' : '';
  const pendingCount = meta?.summary?.pendingCount ?? reports.filter((r) => r.status === 'pending_review').length;
  const approvedCount = meta?.summary?.approvedCount ?? reports.filter((r) => r.status === 'approved').length;
  const revisionCount = meta?.summary?.revisionCount ?? reports.filter((r) => r.status === 'revision_requested').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="grid-kpi">
        <div className="glass-card animate-fade-up stagger-1" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Team Reports</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{meta?.total ?? reports.length}</div>
          <div style={{ fontSize: 11.5, color: 'var(--accent-cyan)', marginTop: 2 }}>Accessible sprint reports</div>
        </div>
        <div className="glass-card animate-fade-up stagger-2" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Pending Approval{pageScopeNote}</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4, color: 'var(--accent-cyan)' }}>{pendingCount}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>First valid Manager wins</div>
        </div>
        <div className="glass-card animate-fade-up stagger-3" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Approved{pageScopeNote}</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4, color: 'var(--status-success-text)' }}>{approvedCount}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>Locked (amendment required)</div>
        </div>
        <div className="glass-card animate-fade-up stagger-4" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Revision Requested{pageScopeNote}</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4, color: revisionCount > 0 ? 'var(--status-danger-text)' : 'var(--text-primary)' }}>{revisionCount}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>Returned to Team Lead</div>
        </div>
      </div>

      <div className="glass-card" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 17 }}>Team Reports & Manager Approvals</h2>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            Policy: Any one authorized Manager for the team can approve a pending revision. First valid decision wins (HTTP 409 on stale/competing decisions).
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            aria-label="Filter reports by status"
            className="select"
            style={{ width: 170 }}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Status: All</option>
            <option value="draft">Draft</option>
            <option value="pending_review">Pending Review</option>
            <option value="revision_requested">Revision Requested</option>
            <option value="approved">Approved</option>
          </select>
          {leadTeams.length > 0 && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreateOpen(true)}>
              <Plus size={15} /> Prepare Team Report
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <CardGridSkeleton count={3} />
      ) : reports.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: 40 }}>
          <ClipboardList size={36} color="var(--accent-violet)" style={{ marginBottom: 10 }} />
          <h3 style={{ margin: '0 0 6px' }}>No Team Reports Yet</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: 13.5, margin: 0 }}>
            {leadTeams.length > 0
              ? 'Create a team report to summarize sprint progress and submit for Manager approval.'
              : 'Team reports prepared by your Team Leads will appear here.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {reports.map((rep) => {
            const teamIdStr = (rep.teamId?._id || rep.teamId)?.toString();
            const isLeadOfTeam = leadTeams.some((lt) => lt.id === teamIdStr);
            const isManagerOfTeam = managerTeamIds.has(teamIdStr);
            const canSubmit = isLeadOfTeam && ['draft', 'revision_requested'].includes(rep.status);
            const canAmend = isLeadOfTeam && rep.status === 'approved';
            const canDecide = isManagerOfTeam && rep.status === 'pending_review';
            const snap = rep.content?.metricsSnapshot || {};

            return (
              <div key={rep._id} className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="chip chip-info">{rep.teamId?.name}</span>
                      <span className="chip chip-neutral">Revision #{rep.revisionNumber}</span>
                      <StatusChip status={rep.status} />
                    </div>
                    <h3 style={{ margin: '8px 0 3px', fontSize: 17 }}>{rep.title}</h3>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Prepared by <strong>{rep.createdBy?.name}</strong> · Period:{' '}
                      {new Date(rep.reportPeriodStart).toLocaleDateString()} –{' '}
                      {new Date(rep.reportPeriodEnd).toLocaleDateString()}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-sm" onClick={() => toggleHistory(rep._id)}>
                      <History size={14} /> Review History
                    </button>
                    {canSubmit && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={busyId === rep._id}
                        onClick={() => openEditModal(rep)}
                      >
                        <Edit3 size={14} /> Edit Report
                      </button>
                    )}
                    {canSubmit && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={busyId === rep._id}
                        onClick={() => handleSubmitForReview(rep._id)}
                      >
                        <Send size={14} /> Submit for Approval
                      </button>
                    )}
                    {canAmend && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={busyId === rep._id}
                        onClick={() => handleOpenAmendment(rep._id)}
                      >
                        <Edit3 size={14} /> Open Amendment
                      </button>
                    )}
                  </div>
                </div>

                {/* Live operational metrics snapshot */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                    gap: 10,
                    padding: 12,
                    borderRadius: 12,
                    background: 'var(--input-bg)',
                    fontSize: 12.5,
                  }}
                >
                  <div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Team Tasks</div>
                    <strong>{snap.totalTasks ?? 0}</strong>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Completed</div>
                    <strong>{snap.completedTasks ?? 0}</strong>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Overdue</div>
                    <strong>{snap.overdueTasks ?? 0}</strong>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Approved Submissions</div>
                    <strong>{snap.approvedSubmissions ?? 0}</strong>
                  </div>
                </div>

                <div style={{ fontSize: 13.5, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                  <div><strong>Summary:</strong> {rep.content?.summary}</div>
                  {rep.content?.completedWork && <div><strong>Completed:</strong> {rep.content.completedWork}</div>}
                  {rep.content?.openWork && <div><strong>Open Work:</strong> {rep.content.openWork}</div>}
                  {rep.content?.blockers && <div><strong>Blockers:</strong> {rep.content.blockers}</div>}
                </div>

                {rep.lastDecisionBy && (
                  <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--accent-violet-soft)', fontSize: 12.5 }}>
                    Last Manager Decision by <strong>{rep.lastDecisionBy.name}</strong> ({new Date(rep.lastDecisionAt).toLocaleString()}):{' '}
                    {rep.lastDecisionComments || 'Recorded'}
                  </div>
                )}

                {historyById[rep._id] && (
                  <div style={{ padding: 12, borderRadius: 12, border: '1px solid var(--border-glass)', fontSize: 12.5 }}>
                    <strong style={{ display: 'block', marginBottom: 6 }}>Append-Only Review Audit History</strong>
                    {historyById[rep._id].length === 0 ? (
                      <span style={{ color: 'var(--text-muted)' }}>No review decisions recorded yet.</span>
                    ) : (
                      historyById[rep._id].map((hr) => (
                        <div key={hr._id} style={{ padding: '4px 0', borderBottom: '1px solid var(--border-glass)' }}>
                          Rev #{hr.reportRevision} · <strong>{hr.reviewerId?.name}</strong> →{' '}
                          <strong>{hr.decision.replace('_', ' ')}</strong> ({new Date(hr.reviewedAt).toLocaleString()}): {hr.comments}
                        </div>
                      ))
                    )}
                  </div>
                )}

                {canDecide && (
                  <div style={{ paddingTop: 10, borderTop: '1px solid var(--border-glass)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <textarea
                      className="textarea"
                      rows={2}
                      placeholder="Manager decision feedback (required when requesting revisions)..."
                      value={commentsById[rep._id] || ''}
                      onChange={(e) => setCommentsById((prev) => ({ ...prev, [rep._id]: e.target.value }))}
                    />
                    <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={busyId === rep._id}
                        onClick={() => requestDecisionConfirmation(rep, 'revision_requested')}
                      >
                        <RotateCcw size={14} /> Request Revision
                      </button>
                      <button
                        type="button"
                        className="btn btn-teal btn-sm"
                        disabled={busyId === rep._id}
                        onClick={() => requestDecisionConfirmation(rep, 'approved')}
                      >
                        <CheckCircle2 size={14} /> Approve Report
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <PaginationBar meta={meta} onPageChange={setPage} loading={loading} />

      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Prepare Team Report"
      >
        <form onSubmit={handleCreateReport} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label className="label">Team (You Lead) *</label>
                <select
                  className="select"
                  required
                  value={form.teamId}
                  onChange={(e) => setForm({ ...form, teamId: e.target.value })}
                >
                  {leadTeams.map((lt) => (
                    <option key={lt.id} value={lt.id}>
                      {teams.find((t) => t._id === lt.id)?.name || lt.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Report Title *</label>
                <input
                  className="input"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Core Platform — Sprint 15 Summary"
                />
              </div>
              <div className="form-grid-2">
                <div>
                  <label className="label">Period Start *</label>
                  <input
                    type="date"
                    className="input"
                    required
                    value={form.reportPeriodStart}
                    onChange={(e) => setForm({ ...form, reportPeriodStart: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Period End *</label>
                  <input
                    type="date"
                    className="input"
                    required
                    value={form.reportPeriodEnd}
                    onChange={(e) => setForm({ ...form, reportPeriodEnd: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="label">Executive Summary *</label>
                <textarea
                  className="textarea"
                  rows={3}
                  required
                  minLength={10}
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Completed Work</label>
                <textarea
                  className="textarea"
                  rows={2}
                  value={form.completedWork}
                  onChange={(e) => setForm({ ...form, completedWork: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Open Work & Next Steps</label>
                <textarea
                  className="textarea"
                  rows={2}
                  value={form.openWork}
                  onChange={(e) => setForm({ ...form, openWork: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Blockers</label>
                <input
                  className="input"
                  value={form.blockers}
                  onChange={(e) => setForm({ ...form, blockers: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn" onClick={() => setCreateOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={creating}>
                  {creating ? 'Saving...' : 'Save Draft Report'}
                </button>
              </div>
            </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={editTarget ? `Edit Team Report (Rev #${editTarget.revisionNumber})` : 'Edit Team Report'}
      >
        <form onSubmit={handleSaveEdit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label className="label">Report Title *</label>
            <input
              className="input"
              required
              value={editForm.title}
              onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
            />
          </div>
          <div className="form-grid-2">
            <div>
              <label className="label">Period Start *</label>
              <input
                type="date"
                className="input"
                required
                value={editForm.reportPeriodStart}
                onChange={(e) => setEditForm({ ...editForm, reportPeriodStart: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Period End *</label>
              <input
                type="date"
                className="input"
                required
                value={editForm.reportPeriodEnd}
                onChange={(e) => setEditForm({ ...editForm, reportPeriodEnd: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="label">Executive Summary *</label>
            <textarea
              className="textarea"
              rows={3}
              required
              minLength={10}
              value={editForm.summary}
              onChange={(e) => setEditForm({ ...editForm, summary: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Completed Work</label>
            <textarea
              className="textarea"
              rows={2}
              value={editForm.completedWork}
              onChange={(e) => setEditForm({ ...editForm, completedWork: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Open Work & Next Steps</label>
            <textarea
              className="textarea"
              rows={2}
              value={editForm.openWork}
              onChange={(e) => setEditForm({ ...editForm, openWork: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Blockers</label>
            <input
              className="input"
              value={editForm.blockers}
              onChange={(e) => setEditForm({ ...editForm, blockers: e.target.value })}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn" onClick={() => setEditTarget(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingEdit}>
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(confirmDecision)}
        title={confirmDecision?.decision === 'approved' ? 'Approve Team Report' : 'Request Report Revision'}
        message={
          confirmDecision?.decision === 'approved'
            ? `Approve "${confirmDecision?.report?.title}" (Revision #${confirmDecision?.report?.revisionNumber})? Approved reports become read-only.`
            : `Return "${confirmDecision?.report?.title}" (Revision #${confirmDecision?.report?.revisionNumber}) to the Team Lead for revision?`
        }
        confirmLabel={confirmDecision?.decision === 'approved' ? 'Approve Report' : 'Request Revision'}
        danger={confirmDecision?.decision === 'revision_requested'}
        loading={Boolean(busyId)}
        onConfirm={handleConfirmManagerDecision}
        onCancel={() => setConfirmDecision(null)}
      />
    </div>
  );
}
