import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, LayoutGrid, List, Calendar, Users, FolderKanban, Search } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AvatarInitials, StatusChip } from '../components/StatusChip';
import { ModalDialog } from '../components/ModalDialog';
import { PaginationBar } from '../components/PaginationBar';
import { CardGridSkeleton } from '../components/LoadingSkeleton';

export function ProjectsPage() {
  const { session } = useAuth();
  const { showToast } = useToast();

  const [projects, setProjects] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('grid');
  const [category, setCategory] = useState('All');
  const [sortBy, setSortBy] = useState('dueDate');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    name: '',
    code: '',
    category: 'Engineering',
    description: '',
    startDate: '',
    dueDate: '',
    teamIds: [],
  });

  const canCreate =
    session?.capabilities?.isCompanyAdmin || session?.capabilities?.isManager;

  const loadProjects = async (targetPage = page) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(targetPage), limit: '12' });
      if (category !== 'All') params.set('category', category);
      if (statusFilter) params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      params.set('sortBy', sortBy);

      const [projRes, teamRes] = await Promise.all([
        api.get(`/projects?${params.toString()}`),
        api.get('/teams'),
      ]);
      setProjects(projRes.data.data.projects || []);
      setMeta(projRes.data.meta || null);
      setTeams(teamRes.data.data.teams || []);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects(page);
  }, [category, sortBy, statusFilter, search, page]);

  const handleToggleTeam = (teamId) => {
    setForm((prev) => ({
      ...prev,
      teamIds: prev.teamIds.includes(teamId)
        ? prev.teamIds.filter((id) => id !== teamId)
        : [...prev.teamIds, teamId],
    }));
  };

  const handleCreateProject = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      await api.post('/projects', {
        ...form,
        startDate: form.startDate || null,
        dueDate: form.dueDate || null,
      });
      showToast('Project created successfully', 'success');
      setCreateOpen(false);
      setForm({
        name: '',
        code: '',
        category: 'Engineering',
        description: '',
        startDate: '',
        dueDate: '',
        teamIds: [],
      });
      loadProjects();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setCreating(false);
    }
  };

  const hasServerSummary = Boolean(meta?.summary);
  const summaryScopeLabel = !hasServerSummary && (meta?.total ?? projects.length) > projects.length ? ' (current page)' : '';
  const portfolioStats = {
    total: meta?.total ?? projects.length,
    active: meta?.summary?.activeCount ?? projects.filter((p) => p.status === 'active').length,
    completed: meta?.summary?.completedCount ?? projects.filter((p) => p.status === 'completed').length,
    atRisk: meta?.summary?.onHoldCount ?? projects.filter((p) => p.status === 'on_hold').length,
    avgProgress:
      meta?.summary?.avgProgress ??
      (projects.length > 0
        ? Math.round(
            projects.reduce((acc, p) => acc + (p.taskStats?.progressPercent ?? p.progressPercent ?? 0), 0) /
              projects.length
          )
        : 0),
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Portfolio Summary KPI Strip */}
      <div className="grid-kpi">
        <div className="glass-card animate-fade-up stagger-1" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Portfolio Projects</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{portfolioStats.total}</div>
          <div style={{ fontSize: 11.5, color: 'var(--accent-cyan)', marginTop: 2 }}>
            {portfolioStats.active} active{summaryScopeLabel}
          </div>
        </div>
        <div className="glass-card animate-fade-up stagger-2" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>Completed</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4, color: 'var(--status-success-text)' }}>{portfolioStats.completed}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
            Delivered initiatives{summaryScopeLabel}
          </div>
        </div>
        <div className="glass-card animate-fade-up stagger-3" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>On Hold</div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4, color: portfolioStats.atRisk > 0 ? 'var(--status-danger-text)' : 'var(--text-primary)' }}>{portfolioStats.atRisk}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
            Paused / requires review{summaryScopeLabel}
          </div>
        </div>
        <div className="glass-card animate-fade-up stagger-4" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
            Avg Portfolio Progress{summaryScopeLabel}
          </div>
          <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{portfolioStats.avgProgress}%</div>
          <div className="progress-track" style={{ marginTop: 6 }}>
            <div className="progress-fill" style={{ width: `${Math.max(4, portfolioStats.avgProgress)}%` }} />
          </div>
        </div>
      </div>

      {/* Filter Toolbar (Image 3) */}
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
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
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
                aria-label="Search projects"
                className="input"
                placeholder="Search projects..."
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  if (!e.target.value) {
                    setPage(1);
                    setSearch('');
                  }
                }}
                style={{ width: 175, paddingLeft: 30, height: 36, fontSize: 13 }}
              />
            </div>
            <button type="submit" className="btn btn-sm">Go</button>
          </form>

          <select
            aria-label="Filter by category"
            className="select"
            style={{ width: 150 }}
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
          >
            <option value="All">Category: All</option>
            <option value="Engineering">Engineering</option>
            <option value="Design">Design</option>
            <option value="Data">Data</option>
            <option value="Operations">Operations</option>
          </select>

          <select
            aria-label="Filter by status"
            className="select"
            style={{ width: 150 }}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Status: All</option>
            <option value="active">Active</option>
            <option value="planned">Planned</option>
            <option value="on_hold">On Hold</option>
            <option value="completed">Completed</option>
            <option value="archived">Archived</option>
          </select>

          <select
            aria-label="Sort projects"
            className="select"
            style={{ width: 205 }}
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
          >
            <option value="dueDate">Sort: Upcoming Due</option>
            <option value="newest">Sort: Newest</option>
            <option value="name">Sort: Name A–Z</option>
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className={`btn btn-icon btn-sm ${viewMode === 'grid' ? 'btn-primary' : ''}`}
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
            >
              <LayoutGrid size={15} />
            </button>
            <button
              type="button"
              className={`btn btn-icon btn-sm ${viewMode === 'list' ? 'btn-primary' : ''}`}
              onClick={() => setViewMode('list')}
              aria-label="List view"
            >
              <List size={15} />
            </button>
          </div>
          {canCreate && (
            <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
              <Plus size={16} /> Add New Project
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <CardGridSkeleton count={6} />
      ) : projects.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: 44 }}>
          <FolderKanban size={36} color="var(--accent-violet)" style={{ marginBottom: 10 }} />
          <h3 style={{ margin: '0 0 6px' }}>No Accessible Projects Found</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: 13.5, margin: 0 }}>
            {canCreate
              ? 'Create your first project to organize teams, tasks, and deliverable reviews.'
              : 'You will see projects once a Manager or Company Admin grants you or your team access.'}
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid-cards-3">
          {projects.map((p) => (
            <Link
              key={p._id}
              to={`/projects/${p._id}`}
              className="glass-card glass-card--interactive"
              style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 12,
                      background: 'var(--accent-violet-soft)',
                      border: '1px solid rgba(139,92,246,0.35)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700,
                      fontSize: 12,
                      color: 'var(--accent-violet)',
                    }}
                  >
                    {p.code}
                  </div>
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 700 }}>{p.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Owner: {p.ownerId?.name || 'Admin'}
                    </div>
                  </div>
                </div>
                <span className="chip chip-neutral">{p.category}</span>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr 1fr',
                  gap: 8,
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'var(--input-bg)',
                  fontSize: 12,
                }}
              >
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Tasks</div>
                  <strong>
                    {p.taskStats?.completed || 0}/{p.taskStats?.total || 0}
                  </strong>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Progress</div>
                  <strong>{p.taskStats?.progressPercent || 0}%</strong>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Due on</div>
                  <strong>{p.dueDate ? new Date(p.dueDate).toLocaleDateString() : 'TBD'}</strong>
                </div>
              </div>

              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: `${p.taskStats?.progressPercent || 0}%` }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  {(p.participants?.users || []).slice(0, 3).map((u) => (
                    <span key={u.id} style={{ marginRight: -6 }}>
                      <AvatarInitials name={u.name} />
                    </span>
                  ))}
                  {p.participants?.teams?.length > 0 && (
                    <span style={{ marginLeft: 12, fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Users size={12} /> {p.participants.teams.length} team(s)
                    </span>
                  )}
                </div>
                <StatusChip status={p.status} />
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="glass-card glass-table-wrap">
          <table className="glass-table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Category</th>
                <th>Tasks</th>
                <th>Progress</th>
                <th>Due Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p._id}>
                  <td>
                    <Link to={`/projects/${p._id}`} style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>
                      [{p.code}] {p.name}
                    </Link>
                  </td>
                  <td>{p.category}</td>
                  <td>
                    {p.taskStats?.completed || 0}/{p.taskStats?.total || 0}
                  </td>
                  <td style={{ width: 150 }}>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${p.taskStats?.progressPercent || 0}%` }} />
                    </div>
                  </td>
                  <td>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Calendar size={13} />
                      {p.dueDate ? new Date(p.dueDate).toLocaleDateString() : 'TBD'}
                    </span>
                  </td>
                  <td>
                    <StatusChip status={p.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <PaginationBar meta={meta} onPageChange={setPage} loading={loading} />

      {/* Create Project Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Project"
      >
        <form onSubmit={handleCreateProject} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-grid-2-wide">
                <div>
                  <label className="label">Project Name *</label>
                  <input
                    className="input"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Code</label>
                  <input
                    className="input"
                    maxLength={10}
                    placeholder="e.g. ORION"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  />
                </div>
              </div>
              <div className="form-grid-3" style={{ gap: 10 }}>
                <div>
                  <label className="label">Category</label>
                  <select
                    className="select"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    <option value="Engineering">Engineering</option>
                    <option value="Design">Design</option>
                    <option value="Data">Data</option>
                    <option value="Operations">Operations</option>
                  </select>
                </div>
                <div>
                  <label className="label">Start Date</label>
                  <input
                    type="date"
                    className="input"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Due Date</label>
                  <input
                    type="date"
                    className="input"
                    value={form.dueDate}
                    onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                  />
                </div>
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
              {teams.length > 0 && (
                <div>
                  <label className="label">Assign Authorized Teams</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {teams.map((t) => {
                      const active = form.teamIds.includes(t._id);
                      return (
                        <button
                          key={t._id}
                          type="button"
                          onClick={() => handleToggleTeam(t._id)}
                          className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                        >
                          {t.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button type="button" className="btn" onClick={() => setCreateOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={creating}>
                  {creating ? 'Creating...' : 'Create Project'}
                </button>
              </div>
            </form>
      </ModalDialog>
    </div>
  );
}
