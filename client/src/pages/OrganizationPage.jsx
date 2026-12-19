import { useEffect, useState } from 'react';
import { Plus, Users, Building, UserPlus, Trash2, Edit3 } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AvatarInitials, StatusChip } from '../components/StatusChip';
import { ModalDialog } from '../components/ModalDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CardGridSkeleton } from '../components/LoadingSkeleton';

export function OrganizationPage() {
  const { session } = useAuth();
  const { showToast } = useToast();
  const isAdmin = session?.membership?.role === 'company_admin';

  const [departments, setDepartments] = useState([]);
  const [teams, setTeams] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [deptModal, setDeptModal] = useState(false);
  const [deptForm, setDeptForm] = useState({ name: '', description: '' });

  const [teamModal, setTeamModal] = useState(false);
  const [teamForm, setTeamForm] = useState({ name: '', description: '', departmentId: '' });

  const [memberTeam, setMemberTeam] = useState(null);
  const [memberForm, setMemberForm] = useState({ userId: '', teamRole: 'employee' });

  const [editDept, setEditDept] = useState(null);
  const [editDeptForm, setEditDeptForm] = useState({ name: '', description: '', status: 'active' });
  const [savingDept, setSavingDept] = useState(false);

  const [editTeam, setEditTeam] = useState(null);
  const [editTeamForm, setEditTeamForm] = useState({ name: '', description: '', departmentId: '', status: 'active' });
  const [savingTeam, setSavingTeam] = useState(false);

  const [confirmRemove, setConfirmRemove] = useState(null);
  const [removingMember, setRemovingMember] = useState(false);

  const loadOrg = async () => {
    setLoading(true);
    try {
      const reqs = [api.get('/departments'), api.get('/teams')];
      if (isAdmin) reqs.push(api.get('/company/directory'));
      const [dRes, tRes, uRes] = await Promise.all(reqs);
      setDepartments(dRes.data.data.departments || []);
      setTeams(tRes.data.data.teams || []);
      if (uRes) {
        const list = uRes.data.data.members || [];
        setUsers(list);
        if (!memberForm.userId && list[0]) {
          setMemberForm((prev) => ({ ...prev, userId: list[0].userId }));
        }
      }
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrg();
  }, [isAdmin]);

  const handleCreateDept = async (e) => {
    e.preventDefault();
    try {
      await api.post('/departments', deptForm);
      showToast('Department created', 'success');
      setDeptModal(false);
      setDeptForm({ name: '', description: '' });
      loadOrg();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleCreateTeam = async (e) => {
    e.preventDefault();
    try {
      await api.post('/teams', {
        ...teamForm,
        departmentId: teamForm.departmentId || null,
      });
      showToast('Team created', 'success');
      setTeamModal(false);
      setTeamForm({ name: '', description: '', departmentId: '' });
      loadOrg();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleAddTeamMember = async (e) => {
    e.preventDefault();
    if (!memberTeam) return;
    try {
      await api.post(`/teams/${memberTeam._id}/members`, memberForm);
      showToast('Team membership assigned', 'success');
      setMemberTeam(null);
      loadOrg();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleRoleChange = async (teamId, userId, newRole) => {
    try {
      await api.patch(`/teams/${teamId}/members/${userId}`, { teamRole: newRole });
      showToast('Team role updated', 'success');
      loadOrg();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleRemoveMember = async () => {
    if (!confirmRemove) return;
    setRemovingMember(true);
    try {
      await api.delete(`/teams/${confirmRemove.teamId}/members/${confirmRemove.userId}`);
      showToast('Team membership ended (history preserved)', 'success');
      setConfirmRemove(null);
      loadOrg();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setRemovingMember(false);
    }
  };

  const openEditDept = (d) => {
    setEditDept(d);
    setEditDeptForm({
      name: d.name || '',
      description: d.description || '',
      status: d.status || 'active',
    });
  };

  const handleSaveDept = async (e) => {
    e.preventDefault();
    if (!editDept) return;
    setSavingDept(true);
    try {
      await api.patch(`/departments/${editDept._id}`, editDeptForm);
      showToast('Department updated', 'success');
      setEditDept(null);
      loadOrg();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSavingDept(false);
    }
  };

  const openEditTeam = (t) => {
    setEditTeam(t);
    setEditTeamForm({
      name: t.name || '',
      description: t.description || '',
      departmentId: t.department?._id || '',
      status: t.status || 'active',
    });
  };

  const handleSaveTeam = async (e) => {
    e.preventDefault();
    if (!editTeam) return;
    setSavingTeam(true);
    try {
      await api.patch(`/teams/${editTeam._id}`, {
        ...editTeamForm,
        departmentId: editTeamForm.departmentId || null,
      });
      showToast('Team updated', 'success');
      setEditTeam(null);
      loadOrg();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSavingTeam(false);
    }
  };

  if (loading) {
    return <CardGridSkeleton count={3} />;
  }

  const activeDepts = departments.filter((d) => (d.status || 'active') === 'active').length;
  const activeTeams = teams.filter((t) => (t.status || 'active') === 'active').length;
  const totalAssignments = teams.reduce((acc, t) => acc + (t.members?.length || 0), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Organization KPI Strip */}
      <div className="grid-kpi">
        <div className="glass-card animate-fade-up stagger-1" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Departments</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{departments.length}</div>
          <div style={{ fontSize: 11.5, color: 'var(--accent-cyan)', marginTop: 2 }}>{activeDepts} active</div>
        </div>
        <div className="glass-card animate-fade-up stagger-2" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Teams Directory</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{teams.length}</div>
          <div style={{ fontSize: 11.5, color: 'var(--status-success-text)', marginTop: 2 }}>{activeTeams} active teams</div>
        </div>
        <div className="glass-card animate-fade-up stagger-3" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Role Assignments</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{totalAssignments}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>Across flexible teams</div>
        </div>
        <div className="glass-card animate-fade-up stagger-4" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Governance Model</div>
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 8, color: 'var(--accent-cyan)' }}>Multi-Team Roles</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>Multiple Managers & Leads</div>
        </div>
      </div>

      {/* Departments */}
      <section className="glass-card animate-fade-up stagger-2">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Building size={18} color="var(--accent-cyan)" />
            <h2 style={{ margin: 0, fontSize: 17 }}>Departments ({departments.length})</h2>
          </div>
          {isAdmin && (
            <button type="button" className="btn btn-sm" onClick={() => setDeptModal(true)}>
              <Plus size={14} /> Add Department
            </button>
          )}
        </div>
        {departments.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            No departments configured (departments are optional).
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
            {departments.map((d) => (
              <div
                key={d._id}
                style={{
                  padding: 14,
                  borderRadius: 14,
                  border: '1px solid var(--border-glass)',
                  background: 'var(--input-bg)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 14.5 }}>{d.name}</strong>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <StatusChip status={d.status || 'active'} />
                    {isAdmin && (
                      <button
                        type="button"
                        className="btn btn-icon btn-sm"
                        style={{ width: 26, height: 26 }}
                        onClick={() => openEditDept(d)}
                        aria-label={`Edit department ${d.name}`}
                      >
                        <Edit3 size={13} />
                      </button>
                    )}
                  </div>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                  {d.description || 'No description'}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--accent-cyan)', marginTop: 8 }}>
                  {d.teamCount || 0} active team(s)
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Flexible Teams */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Users size={18} color="var(--accent-violet)" />
            <h2 style={{ margin: 0, fontSize: 18 }}>Teams & Flexible Memberships ({teams.length})</h2>
          </div>
          {isAdmin && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setTeamModal(true)}>
              <Plus size={14} /> Create Team
            </button>
          )}
        </div>

        <div className="grid-cards-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))' }}>
          {teams.map((t) => (
            <div key={t._id} className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <h3 style={{ margin: 0, fontSize: 16.5 }}>{t.name}</h3>
                    <StatusChip status={t.status || 'active'} />
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {t.department?.name || 'Cross-department'} · {t.counts?.managers || 0} Managers ·{' '}
                    {t.counts?.teamLeads || 0} Team Leads · {t.counts?.employees || 0} Employees
                  </div>
                </div>
                {isAdmin && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => openEditTeam(t)}
                      aria-label={`Edit team ${t.name}`}
                    >
                      <Edit3 size={13} /> Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setMemberTeam(t)}
                    >
                      <UserPlus size={13} /> Add Member
                    </button>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(t.members || []).length === 0 ? (
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No members assigned yet.</div>
                ) : (
                  t.members.map((m) => (
                    <div
                      key={m.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '8px 10px',
                        borderRadius: 12,
                        border: '1px solid var(--border-glass)',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <AvatarInitials name={m.name} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>{m.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.employeeId}</div>
                        </div>
                      </div>
                      {isAdmin ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <select
                            aria-label={`Team role for ${m.name}`}
                            className="select"
                            style={{ width: 118, padding: '4px 8px', fontSize: 12 }}
                            value={m.teamRole}
                            onChange={(e) => handleRoleChange(t._id, m.userId, e.target.value)}
                          >
                            <option value="manager">Manager</option>
                            <option value="team_lead">Team Lead</option>
                            <option value="employee">Employee</option>
                          </select>
                          <button
                            type="button"
                            className="btn btn-icon btn-sm btn-danger"
                            title="Remove from team"
                            aria-label={`Remove ${m.name} from ${t.name}`}
                            onClick={() => setConfirmRemove({ teamId: t._id, teamName: t.name, userId: m.userId, userName: m.name })}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ) : (
                        <span className="chip chip-violet">{m.teamRole.replace('_', ' ')}</span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Modals */}
      <ModalDialog
        open={deptModal}
        onClose={() => setDeptModal(false)}
        title="Create Department"
        maxWidth={440}
      >
        <form onSubmit={handleCreateDept} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label className="label">Department Name *</label>
            <input className="input" required value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} />
          </div>
          <div>
            <label className="label">Description</label>
            <textarea className="textarea" rows={2} value={deptForm.description} onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn" onClick={() => setDeptModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Create</button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={teamModal}
        onClose={() => setTeamModal(false)}
        title="Create Team"
        maxWidth={460}
      >
        <form onSubmit={handleCreateTeam} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label className="label">Team Name *</label>
            <input className="input" required value={teamForm.name} onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })} />
          </div>
          <div>
            <label className="label">Department (Optional)</label>
            <select className="select" value={teamForm.departmentId} onChange={(e) => setTeamForm({ ...teamForm, departmentId: e.target.value })}>
              <option value="">No Department</option>
              {departments.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Description</label>
            <textarea className="textarea" rows={2} value={teamForm.description} onChange={(e) => setTeamForm({ ...teamForm, description: e.target.value })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn" onClick={() => setTeamModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Create Team</button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(memberTeam)}
        onClose={() => setMemberTeam(null)}
        title={memberTeam ? `Add Member to ${memberTeam.name}` : 'Add Team Member'}
        maxWidth={440}
      >
        <form onSubmit={handleAddTeamMember} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label className="label">Employee *</label>
            <select className="select" required value={memberForm.userId} onChange={(e) => setMemberForm({ ...memberForm, userId: e.target.value })}>
              {users.map((u) => (
                <option key={u.userId} value={u.userId}>
                  {u.name} ({u.employeeId})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Team-Specific Role *</label>
            <select className="select" value={memberForm.teamRole} onChange={(e) => setMemberForm({ ...memberForm, teamRole: e.target.value })}>
              <option value="employee">Employee</option>
              <option value="team_lead">Team Lead</option>
              <option value="manager">Manager</option>
            </select>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn" onClick={() => setMemberTeam(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Assign to Team</button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(editDept)}
        onClose={() => setEditDept(null)}
        title="Edit Department"
        maxWidth={440}
      >
        <form onSubmit={handleSaveDept} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label className="label">Department Name *</label>
            <input
              className="input"
              required
              minLength={2}
              value={editDeptForm.name}
              onChange={(e) => setEditDeptForm({ ...editDeptForm, name: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Status</label>
            <select
              className="select"
              value={editDeptForm.status}
              onChange={(e) => setEditDeptForm({ ...editDeptForm, status: e.target.value })}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          <div>
            <label className="label">Description</label>
            <textarea
              className="textarea"
              rows={2}
              value={editDeptForm.description}
              onChange={(e) => setEditDeptForm({ ...editDeptForm, description: e.target.value })}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn" onClick={() => setEditDept(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={savingDept}>
              {savingDept ? 'Saving...' : 'Save Department'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(editTeam)}
        onClose={() => setEditTeam(null)}
        title="Edit Team"
        maxWidth={460}
      >
        <form onSubmit={handleSaveTeam} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label className="label">Team Name *</label>
            <input
              className="input"
              required
              minLength={2}
              value={editTeamForm.name}
              onChange={(e) => setEditTeamForm({ ...editTeamForm, name: e.target.value })}
            />
          </div>
          <div className="form-grid-2">
            <div>
              <label className="label">Department (Optional)</label>
              <select
                className="select"
                value={editTeamForm.departmentId}
                onChange={(e) => setEditTeamForm({ ...editTeamForm, departmentId: e.target.value })}
              >
                <option value="">No Department</option>
                {departments.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Status</label>
              <select
                className="select"
                value={editTeamForm.status}
                onChange={(e) => setEditTeamForm({ ...editTeamForm, status: e.target.value })}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label">Description</label>
            <textarea
              className="textarea"
              rows={2}
              value={editTeamForm.description}
              onChange={(e) => setEditTeamForm({ ...editTeamForm, description: e.target.value })}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn" onClick={() => setEditTeam(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={savingTeam}>
              {savingTeam ? 'Saving...' : 'Save Team'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(confirmRemove)}
        title="Remove Team Member"
        message={`Remove ${confirmRemove?.userName} from ${confirmRemove?.teamName}? Historical tasks and submissions remain preserved.`}
        confirmLabel="Remove Member"
        danger
        loading={removingMember}
        onConfirm={handleRemoveMember}
        onCancel={() => setConfirmRemove(null)}
      />
    </div>
  );
}
