import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Building2, KeyRound } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { StatusChip } from '../components/StatusChip';
import { ModalDialog } from '../components/ModalDialog';
import { CardGridSkeleton } from '../components/LoadingSkeleton';

export function PlatformRegistrationsPage() {
  const { showToast } = useToast();
  const [registrations, setRegistrations] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [provisionedCreds, setProvisionedCreds] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const loadRegistrations = async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const res = await api.get(`/platform/registrations${qs}`);
      setRegistrations(res.data.data.registrations || []);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRegistrations();
  }, [statusFilter]);

  const handleApprove = async (reg) => {
    setBusyId(reg._id);
    try {
      const res = await api.post(`/platform/registrations/${reg._id}/approve`, {
        adminEmployeeId: 'ADM-001',
        reviewNotes: 'Verified and approved by Platform Super Admin.',
      });
      showToast(`${reg.companyName} approved and workspace provisioned!`, 'success');
      setProvisionedCreds(res.data.data.initialAdmin);
      loadRegistrations();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusyId(rejectTarget._id);
    try {
      await api.post(`/platform/registrations/${rejectTarget._id}/reject`, {
        reviewNotes: rejectReason,
      });
      showToast('Registration rejected', 'info');
      setRejectTarget(null);
      setRejectReason('');
      loadRegistrations();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const pendingRegs = registrations.filter((r) => r.status === 'pending').length;
  const approvedRegs = registrations.filter((r) => r.status === 'approved').length;
  const rejectedRegs = registrations.filter((r) => r.status === 'rejected').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="grid-kpi">
        <div className="glass-card animate-fade-up stagger-1" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Pending Queue</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4, color: 'var(--accent-cyan)' }}>{pendingRegs}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>Awaiting verification</div>
        </div>
        <div className="glass-card animate-fade-up stagger-2" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Approved</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4, color: 'var(--status-success-text)' }}>{approvedRegs}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>Provisioned workspaces</div>
        </div>
        <div className="glass-card animate-fade-up stagger-3" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Rejected</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4, color: rejectedRegs > 0 ? 'var(--status-danger-text)' : 'var(--text-primary)' }}>{rejectedRegs}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>Declined requests</div>
        </div>
      </div>

      <div className="glass-card" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 17 }}>Company Self-Registration Requests</h2>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            Approve pending organizations to provision isolated workspaces and initial Company Admin credentials.
          </div>
        </div>
        <select
          aria-label="Filter registrations by status"
          className="select"
          style={{ width: 170 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">Status: All</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {loading ? (
        <CardGridSkeleton count={3} />
      ) : registrations.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: 40 }}>
          <Building2 size={34} color="var(--accent-violet)" style={{ marginBottom: 8 }} />
          <h3 style={{ margin: '0 0 6px' }}>No Registration Requests</h3>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
            New self-registered companies will appear here for verification.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {registrations.map((reg) => (
            <div key={reg._id} className="glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
                  <strong style={{ fontSize: 16 }}>{reg.companyName}</strong>
                  <span className="chip chip-neutral">{reg.desiredSlug}</span>
                  <StatusChip status={reg.status} />
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  Contact: <strong>{reg.contactName}</strong> ({reg.businessEmail}) · Industry:{' '}
                  {reg.contactDetails?.industry || 'Technology'} · Size: {reg.contactDetails?.companySize || 'N/A'}
                </div>
                {reg.contactDetails?.notes && (
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }}>
                    Notes: {reg.contactDetails.notes}
                  </div>
                )}
                {reg.reviewNotes && (
                  <div style={{ fontSize: 12, color: 'var(--accent-cyan)', marginTop: 4 }}>
                    Review note: {reg.reviewNotes}
                  </div>
                )}
              </div>

              {reg.status === 'pending' && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={busyId === reg._id}
                    onClick={() => setRejectTarget(reg)}
                  >
                    <XCircle size={14} /> Reject
                  </button>
                  <button
                    type="button"
                    className="btn btn-teal btn-sm"
                    disabled={busyId === reg._id}
                    onClick={() => handleApprove(reg)}
                  >
                    <CheckCircle2 size={14} /> Approve & Provision
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Reject Reason Modal */}
      <ModalDialog
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={rejectTarget ? `Reject ${rejectTarget.companyName}` : 'Reject Registration'}
        maxWidth={440}
      >
        <form onSubmit={handleRejectSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label className="label">Rejection Reason (Required) *</label>
            <textarea
              className="textarea"
              rows={3}
              required
              minLength={5}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Provide a clear reason for rejecting this onboarding request..."
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button
              type="button"
              className="btn"
              disabled={busyId === rejectTarget?._id}
              onClick={() => setRejectTarget(null)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-danger"
              disabled={busyId === rejectTarget?._id}
            >
              {busyId === rejectTarget?._id ? 'Rejecting...' : 'Confirm Rejection'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* One-time Provisioning Setup Modal */}
      <ModalDialog
        open={Boolean(provisionedCreds)}
        onClose={() => setProvisionedCreds(null)}
        title="Workspace & Company Admin Provisioned"
        icon={<KeyRound size={20} color="#10b981" />}
        maxWidth={480}
      >
        {provisionedCreds && (
          <>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5, marginTop: 0 }}>
              Share these initial setup instructions securely with the Company Admin. A password change is enforced on first login.
            </p>
            <div style={{ padding: 14, borderRadius: 12, background: 'var(--input-bg)', fontSize: 13, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div><strong>Workspace Slug:</strong> {provisionedCreds.workspaceSlug}</div>
              <div><strong>Employee ID:</strong> {provisionedCreds.employeeId}</div>
              <div><strong>Admin Email:</strong> {provisionedCreds.email}</div>
              {provisionedCreds.temporaryPassword && (
                <div><strong>One-Time Temporary Password:</strong> <code>{provisionedCreds.temporaryPassword}</code></div>
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="btn btn-primary" onClick={() => setProvisionedCreds(null)}>
                Done
              </button>
            </div>
          </>
        )}
      </ModalDialog>
    </div>
  );
}
