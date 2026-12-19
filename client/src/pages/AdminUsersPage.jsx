import { useEffect, useState } from 'react';
import { UserPlus, ShieldCheck, UserX, UserCheck, Edit3 } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { StatusChip } from '../components/StatusChip';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ModalDialog } from '../components/ModalDialog';
import { PaginationBar } from '../components/PaginationBar';
import { TableSkeleton } from '../components/LoadingSkeleton';

export function AdminUsersPage() {
  const { showToast } = useToast();
  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    employeeId: '',
    role: 'employee',
    jobTitle: '',
    departmentId: '',
    temporaryPassword: '',
  });

  const [editUser, setEditUser] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    employeeId: '',
    role: 'employee',
    jobTitle: '',
    departmentId: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmUser, setConfirmUser] = useState(null);
  const [busyStatus, setBusyStatus] = useState(false);

  const loadData = async (targetPage = page, query = appliedSearch) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), limit: '20' });
      if (query.trim()) params.set('search', query.trim());
      const [uRes, dRes] = await Promise.all([
        api.get(`/company/users?${params.toString()}`),
        api.get('/departments'),
      ]);
      setUsers(uRes.data.data.users || []);
      setMeta(uRes.data.meta || null);
      setDepartments(dRes.data.data.departments || []);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(page, appliedSearch);
  }, [page, appliedSearch]);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (creatingUser) return;
    setCreatingUser(true);
    try {
      const res = await api.post('/company/users', {
        ...form,
        employeeId: form.employeeId.trim() || undefined,
        departmentId: form.departmentId || null,
      });
      const created = res.data.data.member;
      showToast(
        created.mustChangePassword
          ? `Employee ${created.employeeId} created (first-login password change required)`
          : `Existing user enrolled as ${created.employeeId} (retains existing password)`,
        'success'
      );
      setCreateOpen(false);
      setForm({
        name: '',
        email: '',
        employeeId: '',
        role: 'employee',
        jobTitle: '',
        departmentId: '',
        temporaryPassword: '',
      });
      loadData(page, appliedSearch);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setCreatingUser(false);
    }
  };

  const openEditUser = (u) => {
    setEditUser(u);
    setEditForm({
      name: u.name || '',
      employeeId: u.employeeId || '',
      role: u.role || 'employee',
      jobTitle: u.jobTitle || '',
      departmentId: u.department?.id || u.department?._id || '',
    });
  };

  const handleSaveEditUser = async (e) => {
    e.preventDefault();
    if (!editUser) return;
    setSavingEdit(true);
    try {
      await api.patch(`/company/users/${editUser.id}`, {
        name: editForm.name,
        employeeId: editForm.employeeId.trim().toUpperCase(),
        role: editForm.role,
        jobTitle: editForm.jobTitle,
        departmentId: editForm.departmentId || null,
      });
      showToast(`Updated employee profile for ${editForm.name}`, 'success');
      setEditUser(null);
      loadData(page);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleRoleChange = async (userRow, newRole) => {
    try {
      await api.patch(`/company/users/${userRow.id}`, { role: newRole });
      showToast(`Updated role for ${userRow.name}`, 'success');
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleConfirmStatusToggle = async () => {
    if (!confirmUser) return;
    setBusyStatus(true);
    const nextStatus = confirmUser.status === 'active' ? 'inactive' : 'active';
    try {
      await api.patch(`/company/users/${confirmUser.id}/status`, { status: nextStatus });
      showToast(`${confirmUser.name} marked as ${nextStatus}`, 'success');
      setConfirmUser(null);
      loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusyStatus(false);
    }
  };

  const hasServerSummary = Boolean(meta?.summary);
  const activeUsersCount =
    meta?.summary?.activeCount ?? users.filter((u) => u.status === 'active').length;
  const oversightCount =
    meta?.summary?.oversightCount ??
    users.filter((u) => ['company_admin', 'manager', 'team_lead'].includes(u.role)).length;
  const isPaginatedFallback = !hasServerSummary && (meta?.total ?? users.length) > users.length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="grid-kpi">
        <div className="glass-card animate-fade-up stagger-1" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Employee Directory</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{meta?.total ?? users.length}</div>
          <div style={{ fontSize: 11.5, color: 'var(--accent-cyan)', marginTop: 2 }}>Company members</div>
        </div>
        <div className="glass-card animate-fade-up stagger-2" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Active Accounts</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4, color: 'var(--status-success-text)' }}>{activeUsersCount}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
            {isPaginatedFallback ? 'Enabled on current page' : 'Active in filtered directory'}
          </div>
        </div>
        <div className="glass-card animate-fade-up stagger-3" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Admins & Leads</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{oversightCount}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
            {isPaginatedFallback ? 'Oversight roles (current page)' : 'Company oversight roles'}
          </div>
        </div>
        <div className="glass-card animate-fade-up stagger-4" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Departments</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{departments.length}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>Configured org units</div>
        </div>
      </div>

      <div className="glass-card" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setAppliedSearch(search);
          }}
          style={{ display: 'flex', gap: 10, alignItems: 'center', flex: 1, minWidth: 240 }}
        >
          <input
            aria-label="Search company users"
            className="input"
            style={{ maxWidth: 320 }}
            placeholder="Search by name, email, or Employee ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="submit" className="btn btn-sm">
            Filter
          </button>
        </form>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreateOpen(true)}>
          <UserPlus size={15} /> Create Employee Account
        </button>
      </div>

      <div className="glass-card glass-table-wrap">
        {loading ? (
          <TableSkeleton rows={5} />
        ) : (
          <table className="glass-table">
            <thead>
              <tr>
                <th>Employee ID</th>
                <th>Name & Email</th>
                <th>Department</th>
                <th>Company Role</th>
                <th>Teams</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.employeeId}</strong></td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{u.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{u.email}</div>
                  </td>
                  <td>{u.department?.name || '—'}</td>
                  <td>
                    <select
                      aria-label={`Role for ${u.name}`}
                      className="select"
                      style={{ width: 155, padding: '6px 8px', fontSize: 12.5 }}
                      value={u.role}
                      onChange={(e) => handleRoleChange(u, e.target.value)}
                    >
                      <option value="employee">Employee</option>
                      <option value="team_lead">Team Lead</option>
                      <option value="manager">Manager</option>
                      <option value="company_admin">Company Admin</option>
                    </select>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {u.teams.length === 0 ? (
                        <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>None</span>
                      ) : (
                        u.teams.map((t) => (
                          <span key={t.teamId} className="chip chip-neutral" style={{ fontSize: 11 }}>
                            {t.teamName}: {t.teamRole.replace('_', ' ')}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                  <td><StatusChip status={u.status} /></td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => openEditUser(u)}
                        aria-label={`Edit ${u.name}`}
                      >
                        <Edit3 size={13} /> Edit
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${u.status === 'active' ? 'btn-danger' : 'btn-teal'}`}
                        onClick={() => setConfirmUser(u)}
                      >
                        {u.status === 'active' ? <><UserX size={13} /> Deactivate</> : <><UserCheck size={13} /> Activate</>}
                      </button>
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
        open={Boolean(editUser)}
        onClose={() => setEditUser(null)}
        title={editUser ? `Edit Employee: ${editUser.name}` : 'Edit Employee'}
      >
        <form onSubmit={handleSaveEditUser} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid-2">
            <div>
              <label className="label">Full Name *</label>
              <input
                className="input"
                required
                minLength={2}
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Employee ID *</label>
              <input
                className="input"
                required
                minLength={2}
                value={editForm.employeeId}
                onChange={(e) => setEditForm({ ...editForm, employeeId: e.target.value.toUpperCase() })}
              />
            </div>
          </div>
          <div className="form-grid-2">
            <div>
              <label className="label">Company Role *</label>
              <select
                className="select"
                value={editForm.role}
                onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
              >
                <option value="employee">Employee</option>
                <option value="team_lead">Team Lead</option>
                <option value="manager">Manager</option>
                <option value="company_admin">Company Admin</option>
              </select>
            </div>
            <div>
              <label className="label">Job Title</label>
              <input
                className="input"
                value={editForm.jobTitle}
                onChange={(e) => setEditForm({ ...editForm, jobTitle: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="label">Department (Optional)</label>
            <select
              className="select"
              value={editForm.departmentId}
              onChange={(e) => setEditForm({ ...editForm, departmentId: e.target.value })}
            >
              <option value="">No Department</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>{d.name}</option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn" onClick={() => setEditUser(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={savingEdit}>
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Provision Employee Account"
        icon={<ShieldCheck size={18} color="var(--accent-violet)" />}
      >
        <form onSubmit={handleCreateUser} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-grid-2">
                <div>
                  <label className="label">Full Name *</label>
                  <input
                    className="input"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Work Email *</label>
                  <input
                    type="email"
                    className="input"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-grid-2">
                <div>
                  <label className="label">Employee ID (blank = auto)</label>
                  <input
                    className="input"
                    placeholder="e.g. EMP-010"
                    value={form.employeeId}
                    onChange={(e) => setForm({ ...form, employeeId: e.target.value.toUpperCase() })}
                  />
                </div>
                <div>
                  <label className="label">Company Role *</label>
                  <select
                    className="select"
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                  >
                    <option value="employee">Employee</option>
                    <option value="team_lead">Team Lead</option>
                    <option value="manager">Manager</option>
                    <option value="company_admin">Company Admin</option>
                  </select>
                </div>
              </div>
              <div className="form-grid-2">
                <div>
                  <label className="label">Job Title</label>
                  <input
                    className="input"
                    value={form.jobTitle}
                    onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Department (Optional)</label>
                  <select
                    className="select"
                    value={form.departmentId}
                    onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                  >
                    <option value="">No Department</option>
                    {departments.map((d) => (
                      <option key={d._id} value={d._id}>{d.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Temporary Password (min 8 chars) *</label>
                <input
                  type="password"
                  className="input"
                  required
                  minLength={8}
                  value={form.temporaryPassword}
                  onChange={(e) => setForm({ ...form, temporaryPassword: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                <button type="button" className="btn" onClick={() => setCreateOpen(false)} disabled={creatingUser}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={creatingUser}>
                  {creatingUser ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(confirmUser)}
        title={confirmUser?.status === 'active' ? 'Deactivate User Account' : 'Reactivate User Account'}
        message={
          confirmUser?.status === 'active'
            ? `Deactivating ${confirmUser?.name} (${confirmUser?.employeeId}) immediately revokes workspace access while preserving historical tasks and reviews.`
            : `Restore active workspace access for ${confirmUser?.name}?`
        }
        confirmLabel={confirmUser?.status === 'active' ? 'Deactivate' : 'Activate'}
        danger={confirmUser?.status === 'active'}
        loading={busyStatus}
        onConfirm={handleConfirmStatusToggle}
        onCancel={() => setConfirmUser(null)}
      />
    </div>
  );
}
