import { useEffect, useState } from 'react';
import { CheckCircle2, RotateCcw, FileCheck2, Link as LinkIcon } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusChip } from '../components/StatusChip';
import { PaginationBar } from '../components/PaginationBar';
import { CardGridSkeleton } from '../components/LoadingSkeleton';

function isSafeHttpUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function SubmissionsPage() {
  const { session } = useAuth();
  const { showToast } = useToast();

  const [submissions, setSubmissions] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [commentsById, setCommentsById] = useState({});
  const [busyId, setBusyId] = useState(null);

  const loadSubmissions = async (targetPage = page) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), limit: '20' });
      if (statusFilter) params.set('status', statusFilter);
      const res = await api.get(`/submissions?${params.toString()}`);
      setSubmissions(res.data.data.submissions || []);
      setMeta(res.data.meta || null);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubmissions(page);
  }, [statusFilter, page]);

  const myUserId = session?.user?.id;
  const leadTeamIds = new Set(
    (session?.teamMemberships || [])
      .filter((tm) => tm.teamRole === 'team_lead')
      .map((tm) => (tm.teamId?._id || tm.teamId)?.toString())
  );

  const canReviewSubmission = (sub) => {
    if (sub.status !== 'submitted') return false;
    if (sub.employeeId?._id?.toString() === myUserId?.toString()) return false;
    if (typeof sub.canReview === 'boolean') return sub.canReview;
    if (sub.teamId?._id) return leadTeamIds.has(sub.teamId._id.toString());
    return false;
  };

  const handleReview = async (subId, decision) => {
    const comments = commentsById[subId] || '';
    if (decision === 'revision_requested' && comments.trim().length < 5) {
      showToast('Please enter meaningful feedback (min 5 characters) before requesting a revision.', 'error');
      return;
    }
    setBusyId(subId);
    try {
      await api.post(`/submissions/${subId}/reviews`, {
        decision,
        comments: comments.trim() || 'Work verified and approved.',
      });
      showToast(
        decision === 'approved' ? 'Submission approved and task completed' : 'Revision requested',
        'success'
      );
      loadSubmissions();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = submissions.filter((s) => s.status === 'submitted').length;
  const approvedCount = submissions.filter((s) => s.status === 'approved').length;
  const revisionCount = submissions.filter((s) => s.status === 'revision_requested').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
        <div className="glass-card animate-fade-up stagger-1" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Submissions Queue</div>
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{meta?.total ?? submissions.length}</div>
        </div>
        <div className="glass-card animate-fade-up stagger-2" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Pending Review</div>
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4, color: 'var(--accent-cyan)' }}>{pendingCount}</div>
        </div>
        <div className="glass-card animate-fade-up stagger-3" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Approved</div>
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4, color: 'var(--status-success-text)' }}>{approvedCount}</div>
        </div>
        <div className="glass-card animate-fade-up stagger-4" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Revision Requested</div>
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4, color: 'var(--status-warning-text)' }}>{revisionCount}</div>
        </div>
      </div>

      <div className="glass-card animate-fade-up" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 17 }}>Employee Work Submissions & Team Lead Reviews</h2>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            Track every submission revision, Team Lead review feedback, and approval outcome.
          </div>
        </div>
        <select
          aria-label="Filter submissions by status"
          className="select"
          style={{ width: 180 }}
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Submissions</option>
          <option value="submitted">Pending Review</option>
          <option value="approved">Approved</option>
          <option value="revision_requested">Revision Requested</option>
        </select>
      </div>

      {loading ? (
        <CardGridSkeleton count={3} />
      ) : submissions.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: 40 }}>
          <FileCheck2 size={36} color="var(--accent-violet)" style={{ marginBottom: 10 }} />
          <h3 style={{ margin: '0 0 6px' }}>No Submissions Found</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: 13.5, margin: 0 }}>
            Open any assigned task from the Tasks board to submit completed work for review.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {submissions.map((sub) => {
            const reviewerEligible = canReviewSubmission(sub);
            return (
              <div key={sub._id} className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="chip chip-neutral">{sub.taskId?.taskCode}</span>
                      <span className="chip chip-info">Revision #{sub.revisionNumber}</span>
                      <StatusChip status={sub.status} />
                    </div>
                    <h3 style={{ margin: '8px 0 2px', fontSize: 16.5 }}>{sub.taskId?.title}</h3>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                      Submitted by <strong>{sub.employeeId?.name}</strong> · Project:{' '}
                      <strong>{sub.projectId?.name}</strong>
                      {sub.teamId ? ` · Team: ${sub.teamId.name}` : ''} ·{' '}
                      {new Date(sub.submittedAt).toLocaleString()}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    background: 'var(--input-bg)',
                    border: '1px solid var(--border-glass)',
                    fontSize: 13.5,
                    lineHeight: 1.55,
                  }}
                >
                  <div>{sub.workSummary}</div>
                  {sub.deliverableNotes && (
                    <div style={{ marginTop: 6, fontSize: 12.5, color: 'var(--text-muted)' }}>
                      Notes: {sub.deliverableNotes}
                    </div>
                  )}
                  {(sub.deliverableLinks || []).length > 0 && (
                    <div style={{ marginTop: 8, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      {sub.deliverableLinks.map((l, idx) =>
                        isSafeHttpUrl(l.url) ? (
                          <a
                            key={idx}
                            href={l.url.trim()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="chip chip-violet"
                          >
                            <LinkIcon size={11} /> {l.label}
                          </a>
                        ) : (
                          <span key={idx} className="chip chip-neutral" title="Unsupported link protocol blocked">
                            <LinkIcon size={11} /> {l.label} (unsafe link blocked)
                          </span>
                        )
                      )}
                    </div>
                  )}
                </div>

                {sub.reviews?.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {sub.reviews.map((rev) => (
                      <div
                        key={rev._id}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 10,
                          background: 'var(--accent-violet-soft)',
                          fontSize: 12.5,
                        }}
                      >
                        <strong>{rev.reviewerId?.name}</strong> decided{' '}
                        <strong>{rev.decision.replace('_', ' ')}</strong> on{' '}
                        {new Date(rev.reviewedAt).toLocaleString()}: {rev.comments}
                      </div>
                    ))}
                  </div>
                )}

                {reviewerEligible && (
                  <div
                    style={{
                      paddingTop: 10,
                      borderTop: '1px solid var(--border-glass)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <textarea
                      className="textarea"
                      rows={2}
                      placeholder="Review feedback (required if requesting revision)..."
                      value={commentsById[sub._id] || ''}
                      onChange={(e) =>
                        setCommentsById((prev) => ({ ...prev, [sub._id]: e.target.value }))
                      }
                    />
                    <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={busyId === sub._id}
                        onClick={() => handleReview(sub._id, 'revision_requested')}
                      >
                        <RotateCcw size={14} /> Request Revision
                      </button>
                      <button
                        type="button"
                        className="btn btn-teal btn-sm"
                        disabled={busyId === sub._id}
                        onClick={() => handleReview(sub._id, 'approved')}
                      >
                        <CheckCircle2 size={14} /> Approve Submission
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
    </div>
  );
}
