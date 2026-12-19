import { useEffect, useState } from 'react';
import { BarChart3, Info, AlertTriangle, CheckCircle2, Clock, FileCheck2 } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import {
  AreaTrendChart,
  PriorityDistributionBars,
  RadialRingGauge,
  RankedProgressList,
  SegmentedStatusBar,
} from '../components/Charts';
import { DashboardSkeleton } from '../components/LoadingSkeleton';
import { useAnimatedNumber } from '../utils/useAnimatedNumber';

export function AnalyticsPage() {
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/analytics/dashboard')
      .then((res) => setData(res.data.data))
      .catch((err) => showToast(extractErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  }, []);

  const s = data?.summary || {};
  const animTotal = useAnimatedNumber(s.totalTasks || 0);
  const animCompleted = useAnimatedNumber(s.completedTasks || 0);
  const animOverdue = useAnimatedNumber(s.overdueTasks || 0);
  const animPending = useAnimatedNumber((s.pendingSubmissions || 0) + (s.pendingReports || 0));

  if (loading || !data) {
    return <DashboardSkeleton />;
  }

  const sb = data.statusBreakdown || {};
  const pb = data.priorityBreakdown || {};

  const statusSegments = [
    { label: 'Completed', value: sb.completed || 0, color: '#10b981' },
    { label: 'In Progress', value: sb.in_progress || 0, color: '#06b6d4' },
    { label: 'Under Review', value: sb.under_review || 0, color: '#8b5cf6' },
    { label: 'Revision Req', value: sb.revision_required || 0, color: '#f59e0b' },
    { label: 'To Do', value: sb.todo || 0, color: '#64748b' },
    { label: 'Blocked', value: sb.blocked || 0, color: '#f43f5e' },
  ];

  const priorityItems = [
    { label: 'Urgent', value: pb.urgent || 0, color: '#f43f5e' },
    { label: 'High', value: pb.high || 0, color: '#f59e0b' },
    { label: 'Medium', value: pb.medium || 0, color: '#06b6d4' },
    { label: 'Low', value: pb.low || 0, color: '#8b5cf6' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Executive BI Summary Strip */}
      <section className="grid-kpi">
        <div className="glass-card animate-fade-up stagger-1">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="kpi-label">Total Accessible Tasks</span>
            <BarChart3 size={16} color="var(--accent-violet)" />
          </div>
          <div className="kpi-value" style={{ marginTop: 8 }}>{animTotal}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Across {s.activeProjects || 0} active projects
          </div>
        </div>
        <div className="glass-card animate-fade-up stagger-2">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="kpi-label">Completed Deliverables</span>
            <CheckCircle2 size={16} color="var(--status-success-text)" />
          </div>
          <div className="kpi-value" style={{ marginTop: 8, color: 'var(--status-success-text)' }}>{animCompleted}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {s.completionRate || 0}% overall completion rate
          </div>
        </div>
        <div className="glass-card animate-fade-up stagger-3">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="kpi-label">Review & Approval Queue</span>
            <FileCheck2 size={16} color="var(--accent-cyan)" />
          </div>
          <div className="kpi-value" style={{ marginTop: 8, color: 'var(--accent-cyan)' }}>{animPending}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {s.pendingSubmissions || 0} submissions · {s.pendingReports || 0} team reports
          </div>
        </div>
        <div className="glass-card animate-fade-up stagger-4">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="kpi-label">Overdue & Blocked</span>
            <AlertTriangle size={16} color="var(--status-danger-text)" />
          </div>
          <div className="kpi-value" style={{ marginTop: 8, color: 'var(--status-danger-text)' }}>{animOverdue}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {s.blockedTasks || 0} blocked tasks requiring action
          </div>
        </div>
      </section>

      {/* Primary BI Row: Completion Gauge + 7-Day Activity Trend */}
      <div className="grid-2-even">
        <section className="glass-card animate-fade-up stagger-1" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 17 }}>Task Completion & Delivery</h2>
              <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--text-muted)' }}>
                Completed vs total accessible tasks
              </p>
            </div>
            <span className="chip chip-info">{s.completedTasks || 0}/{s.totalTasks || 0} done</span>
          </div>
          <div style={{ padding: '10px 0' }}>
            <RadialRingGauge percent={s.completionRate || 0} sublabel="Overall Delivery" size={146} />
          </div>
        </section>

        <section className="glass-card animate-fade-up stagger-2" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 17 }}>7-Day Activity Trend</h2>
              <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--text-muted)' }}>
                Historical task updates & completions in company timezone
              </p>
            </div>
            <span className="chip chip-neutral"><Clock size={12} /> Trailing 7 Days</span>
          </div>
          <AreaTrendChart items={data.dailyThroughput || []} valueKey="activity" labelKey="label" height={170} />
        </section>
      </div>

      {/* Status Distribution (Segmented Bar) */}
      <section className="glass-card animate-fade-up stagger-2" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 17 }}>Tasks by Lifecycle Status</h2>
            <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--text-muted)' }}>
              Proportional distribution across execution, review, revision, and blocked states
            </p>
          </div>
          <span className="chip chip-neutral">{s.totalTasks || 0} total tasks</span>
        </div>
        <SegmentedStatusBar segments={statusSegments} />
      </section>

      {/* Secondary BI Row: Ranked Project Progress + Priority Hierarchy */}
      <div className="grid-2-even">
        <section className="glass-card animate-fade-up stagger-3" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>Ranked Project Progress</h2>
          <RankedProgressList items={data.projectProgress || []} />
        </section>

        <section className="glass-card animate-fade-up stagger-4" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>Priority Distribution</h2>
          <PriorityDistributionBars items={priorityItems} />
        </section>
      </div>

      {/* Metric Formula Transparency */}
      <section className="glass-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <Info size={16} color="var(--accent-cyan)" />
          <h2 style={{ margin: 0, fontSize: 17 }}>Metric Calculation Definitions</h2>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 12 }}>
          {(data.metricDefinitions || []).map((m) => (
            <div
              key={m.key}
              style={{
                padding: 14,
                borderRadius: 14,
                background: 'var(--input-bg)',
                border: '1px solid var(--border-glass)',
              }}
            >
              <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 4 }}>{m.label}</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>{m.formula}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
