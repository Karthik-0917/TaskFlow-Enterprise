import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DashboardSkeleton } from '../components/LoadingSkeleton';
import {
  CheckSquare,
  Clock,
  AlertTriangle,
  FolderKanban,
  ArrowRight,
  Activity,
  FileCheck2,
  ClipboardList,
} from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { StatusChip, PriorityChip } from '../components/StatusChip';
import { GlassBarChart, RadialRingGauge } from '../components/Charts';
import { TaskDetailsDrawer } from '../components/TaskDetailsDrawer';
import { useAnimatedNumber } from '../utils/useAnimatedNumber';

export function DashboardPage() {
  const { session } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/analytics/dashboard');
      setData(res.data.data);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const s = data?.summary || {};
  const caps = session?.capabilities || {};
  const animTotal = useAnimatedNumber(s.totalTasks ?? 0);
  const animCompleted = useAnimatedNumber(s.completedTasks ?? 0);
  const animProgress = useAnimatedNumber(s.inProgressTasks ?? 0);
  const animFourth = useAnimatedNumber(caps.isManager ? s.pendingReports ?? 0 : s.overdueTasks ?? 0);

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (error) {
    return (
      <div className="glass-card" style={{ borderColor: 'rgba(244,63,94,0.45)' }}>
        <strong>Unable to load dashboard</strong>
        <p style={{ color: 'var(--text-secondary)' }}>{error}</p>
        <button type="button" className="btn btn-primary btn-sm" onClick={loadDashboard}>
          Retry
        </button>
      </div>
    );
  }

  const roleBanner = caps.isCompanyAdmin
    ? { title: 'Company Administration Overview', desc: `Managing ${s.activeMembersCount ?? 0} active members across ${s.activeProjects ?? 0} projects.` }
    : caps.isManager
      ? { title: 'Manager Portfolio & Approvals', desc: `${s.pendingReports ?? 0} team reports awaiting Manager review · ${s.activeProjects ?? 0} projects in scope.` }
      : caps.isTeamLead
        ? { title: 'Team Lead Execution Queue', desc: `${s.pendingSubmissions ?? 0} employee submissions awaiting review · ${s.inProgressTasks ?? 0} active tasks.` }
        : { title: 'Personal Workspace & Deliverables', desc: `${s.totalTasks ?? 0} assigned tasks · ${s.overdueTasks ?? 0} overdue deadlines.` };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Role-Aware Executive Summary Banner */}
      <div className="glass-card animate-fade-up" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ fontSize: 15.5, fontWeight: 700 }}>{roleBanner.title}</div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>{roleBanner.desc}</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link to="/projects" className="btn btn-sm">
            <FolderKanban size={14} /> Projects
          </Link>
          <Link to="/tasks" className="btn btn-primary btn-sm">
            <CheckSquare size={14} /> Tasks Board
          </Link>
        </div>
      </div>

      {/* KPI Stat Strip */}
      <div className="grid-kpi">
        <div className="glass-card glass-card--interactive animate-fade-up stagger-1">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-muted)', fontWeight: 600 }}>Total Tasks</span>
            <CheckSquare size={18} color="var(--accent-violet)" />
          </div>
          <div style={{ fontSize: 30, fontWeight: 700, marginTop: 8 }}>{animTotal}</div>
          <div style={{ fontSize: 12, color: 'var(--accent-cyan)', marginTop: 4 }}>
            {s.activeProjects ?? 0} active projects in scope
          </div>
        </div>

        <div className="glass-card glass-card--interactive animate-fade-up stagger-2">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-muted)', fontWeight: 600 }}>Completed</span>
            <FileCheck2 size={18} color="#10b981" />
          </div>
          <div style={{ fontSize: 30, fontWeight: 700, marginTop: 8 }}>{animCompleted}</div>
          <div style={{ fontSize: 12, color: 'var(--status-success-text)', marginTop: 4 }}>
            {s.completionRate ?? 0}% completion rate
          </div>
        </div>

        <div className="glass-card glass-card--interactive animate-fade-up stagger-3">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-muted)', fontWeight: 600 }}>In Progress / Review</span>
            <Clock size={18} color="var(--status-info-text)" />
          </div>
          <div style={{ fontSize: 30, fontWeight: 700, marginTop: 8 }}>{animProgress}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            {s.pendingSubmissions ?? 0} pending submissions
          </div>
        </div>

        <div className="glass-card glass-card--interactive animate-fade-up stagger-4">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-muted)', fontWeight: 600 }}>
              {caps.isManager ? 'Reports Awaiting Approval' : 'Overdue Tasks'}
            </span>
            <AlertTriangle size={18} color={s.overdueTasks > 0 ? '#f59e0b' : 'var(--accent-teal)'} />
          </div>
          <div style={{ fontSize: 30, fontWeight: 700, marginTop: 8 }}>
            {animFourth}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            {s.blockedTasks ?? 0} blocked · {s.activeMembersCount ?? 0} active members
          </div>
        </div>
      </div>

      {/* Main 3-Column Bento Workspace (Inspired by Images 1, 2 & 8) */}
      <div className="grid-dashboard-bento">
        {/* Left: Task Manager */}
        <section className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 17 }}>Task Manager</h2>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Click any task to update or submit work
              </div>
            </div>
            <Link to="/tasks" className="btn btn-sm">
              See All <ArrowRight size={13} />
            </Link>
          </div>

          {(data.upcomingTasks || []).length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              No active tasks in your workspace yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {data.upcomingTasks.slice(0, 6).map((t) => (
                <button
                  key={t._id}
                  type="button"
                  onClick={() => setSelectedTaskId(t._id)}
                  className="glass-card glass-card--interactive"
                  style={{
                    padding: '12px 14px',
                    textAlign: 'left',
                    cursor: 'pointer',
                    width: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 11.5, color: 'var(--accent-cyan)', fontWeight: 700 }}>
                      {t.taskCode} · {t.projectId?.name}
                    </span>
                    <StatusChip status={t.status} />
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{t.title}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: 'var(--text-muted)' }}>
                    <span>Assignee: {t.assignedTo?.name}</span>
                    <span>Due {new Date(t.dueDate).toLocaleDateString()}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Center: Performance Cyan Card + Project Progress */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="glass-card glass-card--cyan-glow">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 17 }}>7-Day Activity Throughput</h2>
                <div style={{ fontSize: 12, opacity: 0.85 }}>
                  Tasks updated per day from stored records
                </div>
              </div>
              <span className="chip" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}>
                Live DB
              </span>
            </div>
            <GlassBarChart
              items={data.dailyThroughput || []}
              valueKey="activity"
              labelKey="label"
              variant="cyan"
            />
          </section>

          <div className="dashboard-subgrid">
            <section className="glass-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h3 style={{ margin: 0, fontSize: 15 }}>Project Progress</h3>
                <Link to="/projects" style={{ fontSize: 12, color: 'var(--accent-cyan)' }}>
                  View all
                </Link>
              </div>
              {(data.projectProgress || []).length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>No projects yet.</div>
              ) : (
                <GlassBarChart
                  items={(data.projectProgress || []).map((p) => ({
                    label: p.code || p.name,
                    value: p.progressPercent,
                  }))}
                  valueKey="value"
                  labelKey="label"
                  variant="violet"
                />
              )}
            </section>

            <section className="glass-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: 15 }}>Completion</h3>
                <FolderKanban size={16} color="var(--accent-violet)" />
              </div>
              <RadialRingGauge
                percent={s.completionRate ?? 0}
                sublabel={`${s.completedTasks ?? 0}/${s.totalTasks ?? 0} tasks`}
              />
              <Link to="/analytics" className="btn btn-sm" style={{ width: '100%' }}>
                Full Analytics
              </Link>
            </section>
          </div>
        </div>

        {/* Right: Quick Role Actions & Recent Activity Feed */}
        <section className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Activity size={17} color="var(--accent-violet)" />
              <h2 style={{ margin: 0, fontSize: 17 }}>Recent Activity</h2>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {session?.membership?.role === 'company_admin' ? (
              <>
                <Link to="/admin/users" className="btn btn-sm">
                  Manage Users
                </Link>
                <Link to="/admin/organization" className="btn btn-sm">
                  Teams & Depts
                </Link>
                <Link to="/projects" className="btn btn-sm">
                  Projects
                </Link>
                <Link to="/audit-logs" className="btn btn-sm">
                  Audit History
                </Link>
              </>
            ) : caps.isManager ? (
              <>
                <Link to="/reports" className="btn btn-sm">
                  <ClipboardList size={14} /> Approve Reports
                </Link>
                <Link to="/projects" className="btn btn-sm">
                  <FolderKanban size={14} /> Projects
                </Link>
                <Link to="/submissions" className="btn btn-sm">
                  <FileCheck2 size={14} /> Submissions
                </Link>
                <Link to="/audit-logs" className="btn btn-sm">
                  Audit History
                </Link>
              </>
            ) : caps.isTeamLead ? (
              <>
                <Link to="/submissions" className="btn btn-sm">
                  <FileCheck2 size={14} /> Review Queue
                </Link>
                <Link to="/reports" className="btn btn-sm">
                  <ClipboardList size={14} /> Team Reports
                </Link>
                <Link to="/tasks" className="btn btn-sm">
                  <CheckSquare size={14} /> Task Board
                </Link>
                <Link to="/teams" className="btn btn-sm">
                  My Teams
                </Link>
              </>
            ) : (
              <>
                <Link to="/tasks?scope=mine" className="btn btn-sm">
                  <CheckSquare size={14} /> My Tasks
                </Link>
                <Link to="/submissions" className="btn btn-sm">
                  <FileCheck2 size={14} /> Submissions
                </Link>
              </>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto' }}>
            {(data.recentActivities || []).length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>No recent events logged.</div>
            ) : (
              data.recentActivities.slice(0, 7).map((a) => (
                <div
                  key={a._id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 12,
                    border: '1px solid var(--border-glass)',
                    fontSize: 12.5,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                    <strong>{a.actorName}</strong>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {new Date(a.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-secondary)' }}>
                    {a.action.replace(/\./g, ' → ')} ({a.resourceType})
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* My Assigned Tasks Table (Image 2 bottom table) */}
      <section className="glass-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>My Assigned Tasks ({data.myTasks?.length || 0})</h2>
          <Link to="/tasks?scope=mine" className="btn btn-sm">
            Open Task Board
          </Link>
        </div>
        {(data.myTasks || []).length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 13.5 }}>
            No tasks currently assigned directly to you.
          </div>
        ) : (
          <div className="glass-table-wrap">
            <table className="glass-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Task</th>
                  <th>Project</th>
                  <th>Priority</th>
                  <th>Due Date</th>
                  <th>Progress</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.myTasks.map((t) => (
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
                    <td style={{ color: 'var(--text-muted)' }}>{t.projectId?.name}</td>
                    <td>
                      <PriorityChip priority={t.priority} />
                    </td>
                    <td>{new Date(t.dueDate).toLocaleDateString()}</td>
                    <td style={{ width: 130 }}>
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
      </section>

      <TaskDetailsDrawer
        taskId={selectedTaskId}
        onClose={() => setSelectedTaskId(null)}
        onTaskUpdated={loadDashboard}
      />
    </div>
  );
}
