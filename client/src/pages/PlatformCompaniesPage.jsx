import { useEffect, useState } from 'react';
import { Plus, Building2, ShieldAlert, CheckCircle2, Eye, Search } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { StatusChip } from '../components/StatusChip';
import { ModalDialog } from '../components/ModalDialog';
import { PaginationBar } from '../components/PaginationBar';
import { TableSkeleton } from '../components/LoadingSkeleton';

export function PlatformCompaniesPage() {
  const { showToast } = useToast();
  const [companies, setCompanies] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [creatingCompany, setCreatingCompany] = useState(false);
  const [statusTarget, setStatusTarget] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusForm, setStatusForm] = useState({ status: 'suspended', reason: '' });
  const [detailCompany, setDetailCompany] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [form, setForm] = useState({
    name: '',
    slug: '',
    industry: 'Technology',
    adminName: '',
    adminEmail: '',
    adminEmployeeId: 'ADM-001',
    temporaryPassword: '',
  });

  const loadCompanies = async (targetPage = page) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), limit: '20' });
      if (statusFilter) params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await api.get(`/platform/companies?${params.toString()}`);
      setCompanies(res.data.data.companies || []);
      setMeta(res.data.meta || null);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDetails = async (companyId) => {
    setDetailLoading(true);
    setDetailCompany({ _id: companyId });
    try {
      const res = await api.get(`/platform/companies/${companyId}`);
      setDetailCompany(res.data.data.company);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
      setDetailCompany(null);
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    loadCompanies(page);
  }, [page, statusFilter, search]);

  const handleManualCreate = async (e) => {
    e.preventDefault();
    if (creatingCompany) return;
    setCreatingCompany(true);
    try {
      await api.post('/platform/companies', form);
      showToast(`Company ${form.name} created and initial admin provisioned`, 'success');
      setCreateOpen(false);
      setForm({
        name: '',
        slug: '',
        industry: 'Technology',
        adminName: '',
        adminEmail: '',
        adminEmployeeId: 'ADM-001',
        temporaryPassword: '',
      });
      loadCompanies();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setCreatingCompany(false);
    }
  };

  const handleStatusChange = async (e) => {
    e.preventDefault();
    if (!statusTarget || updatingStatus) return;
    setUpdatingStatus(true);
    try {
      await api.patch(`/platform/companies/${statusTarget._id}/status`, statusForm);
      showToast(`Updated ${statusTarget.name} status to ${statusForm.status}`, 'success');
      setStatusTarget(null);
      setStatusForm({ status: 'suspended', reason: '' });
      loadCompanies();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const hasServerSummary = Boolean(meta?.summary);
  const pageScopeNote = !hasServerSummary && (meta?.total ?? companies.length) > companies.length ? ' (current page)' : '';
  const activeCompanies = meta?.summary?.activeCount ?? companies.filter((c) => c.status === 'active').length;
  const suspendedCompanies =
    meta?.summary?.suspendedCount ??
    companies.filter((c) => ['suspended', 'deactivated'].includes(c.status)).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="grid-kpi">
        <div className="glass-card animate-fade-up stagger-1" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Platform Tenants</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{meta?.total ?? companies.length}</div>
          <div style={{ fontSize: 11.5, color: 'var(--accent-cyan)', marginTop: 2 }}>Provisioned organizations</div>
        </div>
        <div className="glass-card animate-fade-up stagger-2" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Active Companies{pageScopeNote}</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4, color: 'var(--status-success-text)' }}>{activeCompanies}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>Operating normally</div>
        </div>
        <div className="glass-card animate-fade-up stagger-3" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Suspended / Inactive{pageScopeNote}</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4, color: suspendedCompanies > 0 ? 'var(--status-danger-text)' : 'var(--text-primary)' }}>{suspendedCompanies}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>Workspace APIs blocked</div>
        </div>
        <div className="glass-card animate-fade-up stagger-4" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Isolation Boundary</div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 8, color: 'var(--accent-cyan)' }}>Metadata Only</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>Private tasks/files isolated</div>
        </div>
      </div>

      <div className="glass-card" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 17 }}>Platform Tenant Companies</h2>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            Operational company status & provisioning only. Private company projects, tasks, and submissions remain strictly isolated.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setSearch(searchInput);
            }}
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          >
            <div style={{ position: 'relative' }}>
              <Search
                size={14}
                aria-hidden="true"
                style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
              />
              <input
                type="search"
                aria-label="Search companies"
                className="input"
                placeholder="Search name or slug..."
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  if (!e.target.value) {
                    setPage(1);
                    setSearch('');
                  }
                }}
                style={{ width: 170, paddingLeft: 30, height: 36, fontSize: 13 }}
              />
            </div>
            <button type="submit" className="btn btn-sm">Go</button>
          </form>
          <select
            aria-label="Filter companies by status"
            className="select"
            style={{ width: 145 }}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Status: All</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="deactivated">Deactivated</option>
          </select>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreateOpen(true)}>
            <Plus size={15} /> Manually Create Company
          </button>
        </div>
      </div>

      <div className="glass-card glass-table-wrap">
        {loading ? (
          <TableSkeleton rows={4} />
        ) : (
          <table className="glass-table">
            <thead>
              <tr>
                <th>Company</th>
                <th>Slug</th>
                <th>Industry</th>
                <th>Active Members</th>
                <th>Active Teams</th>
                <th>Status</th>
                <th>Lifecycle Control</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((c) => (
                <tr key={c._id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Building2 size={16} color="var(--accent-violet)" />
                      <strong>{c.name}</strong>
                    </div>
                  </td>
                  <td><code>{c.slug}</code></td>
                  <td>{c.industry}</td>
                  <td>{c.operationalStats?.activeMembers ?? 0}</td>
                  <td>{c.operationalStats?.activeTeams ?? 0}</td>
                  <td><StatusChip status={c.status} /></td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => handleOpenDetails(c._id)}
                        aria-label={`Inspect details for ${c.name}`}
                      >
                        <Eye size={13} /> Details
                      </button>
                      {c.status !== 'suspended' && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => {
                            setStatusTarget(c);
                            setStatusForm({ status: 'suspended', reason: '' });
                          }}
                        >
                          <ShieldAlert size={13} /> Suspend
                        </button>
                      )}
                      {c.status !== 'active' && (
                        <button
                          type="button"
                          className="btn btn-teal btn-sm"
                          onClick={() => {
                            setStatusTarget(c);
                            setStatusForm({ status: 'active', reason: '' });
                          }}
                        >
                          <CheckCircle2 size={13} /> Activate
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <PaginationBar meta={meta} onPageChange={setPage} loading={loading} />

      <ModalDialog
        open={Boolean(detailCompany)}
        onClose={() => setDetailCompany(null)}
        title={detailCompany?.name ? `Company Details: ${detailCompany.name}` : 'Company Details'}
        icon={<Building2 size={18} color="var(--accent-violet)" />}
      >
        {detailLoading ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
            Loading company details...
          </div>
        ) : detailCompany?.name ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 13.5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Workspace Slug</div>
                <code>{detailCompany.slug}</code>
              </div>
              <StatusChip status={detailCompany.status} />
            </div>

            <div className="form-grid-2" style={{ padding: 12, borderRadius: 12, background: 'var(--input-bg)' }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Industry</div>
                <strong>{detailCompany.industry || 'Technology'}</strong>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Authoritative Timezone</div>
                <strong>{detailCompany.settings?.timezone || 'UTC'}</strong>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Default Theme</div>
                <strong>{detailCompany.settings?.defaultTheme || 'dark'}</strong>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Employee ID Prefix</div>
                <strong>{detailCompany.settings?.employeeIdPrefix || 'EMP'}</strong>
              </div>
            </div>

            <div className="form-grid-3" style={{ padding: 12, borderRadius: 12, border: '1px solid var(--border-glass)' }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Active Members</div>
                <strong>{detailCompany.operationalStats?.activeMembers ?? 0}</strong>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Active Teams</div>
                <strong>{detailCompany.operationalStats?.activeTeams ?? 0}</strong>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Total Projects</div>
                <strong>{detailCompany.operationalStats?.totalProjects ?? 0}</strong>
              </div>
            </div>

            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              <div><strong>Created:</strong> {detailCompany.createdAt ? new Date(detailCompany.createdAt).toLocaleString() : 'N/A'}</div>
              {detailCompany.statusReason && (
                <div style={{ marginTop: 4 }}><strong>Status / Provisioning Note:</strong> {detailCompany.statusReason}</div>
              )}
            </div>

            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Private company projects, tasks, submissions, and reports remain isolated from Platform Super Admin access.
            </div>
          </div>
        ) : null}
      </ModalDialog>

      {/* Manual Company Creation Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Manually Provision Company"
      >
        <form onSubmit={handleManualCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid-2">
            <div>
              <label className="label">Company Name *</label>
              <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="label">Workspace Slug *</label>
              <input className="input" required pattern="^[a-z0-9\-]+$" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })} />
            </div>
          </div>
          <div>
            <label className="label">Industry</label>
            <input className="input" value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} />
          </div>
          <div style={{ borderTop: '1px solid var(--border-glass)', paddingTop: 10 }}>
            <strong style={{ fontSize: 13.5 }}>Initial Company Admin Account</strong>
          </div>
          <div className="form-grid-2">
            <div>
              <label className="label">Admin Name *</label>
              <input className="input" required value={form.adminName} onChange={(e) => setForm({ ...form, adminName: e.target.value })} />
            </div>
            <div>
              <label className="label">Admin Email *</label>
              <input type="email" className="input" required value={form.adminEmail} onChange={(e) => setForm({ ...form, adminEmail: e.target.value })} />
            </div>
          </div>
          <div className="form-grid-2">
            <div>
              <label className="label">Admin Employee ID</label>
              <input className="input" value={form.adminEmployeeId} onChange={(e) => setForm({ ...form, adminEmployeeId: e.target.value.toUpperCase() })} />
            </div>
            <div>
              <label className="label">Temporary Password (min 8 chars) *</label>
              <input type="password" className="input" required minLength={8} value={form.temporaryPassword} onChange={(e) => setForm({ ...form, temporaryPassword: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn" onClick={() => setCreateOpen(false)} disabled={creatingCompany}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={creatingCompany}>
              {creatingCompany ? 'Provisioning...' : 'Provision Company'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Status Change Confirmation Modal */}
      <ModalDialog
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        title={statusTarget ? `Change Status: ${statusTarget.name}` : 'Change Company Status'}
        maxWidth={440}
      >
        <form onSubmit={handleStatusChange} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label className="label">Target Status</label>
            <select className="select" value={statusForm.status} onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}>
              <option value="active">Active</option>
              <option value="suspended">Suspended (Blocks API Access)</option>
              <option value="deactivated">Deactivated</option>
            </select>
          </div>
          <div>
            <label className="label">Audit Reason *</label>
            <textarea className="textarea" rows={3} required minLength={3} value={statusForm.reason} onChange={(e) => setStatusForm({ ...statusForm, reason: e.target.value })} placeholder="Document the reason for this lifecycle action..." />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn" onClick={() => setStatusTarget(null)} disabled={updatingStatus}>Cancel</button>
            <button
              type="submit"
              className={`btn ${statusForm.status === 'active' ? 'btn-teal' : 'btn-danger'}`}
              disabled={updatingStatus}
            >
              {updatingStatus ? 'Updating...' : 'Confirm Status Change'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
