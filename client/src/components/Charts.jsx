import { useId, useState } from 'react';

/**
 * Lightweight, purpose-built SVG & CSS visualizations:
 * - RadialRingGauge (completion percentage)
 * - SemicircleHealthGauge (project health gauge)
 * - GlassBarChart (bar chart with hover tooltip & constrained track)
 * - AreaTrendChart (7-day activity trend spline/area with interactive hover points)
 * - SegmentedStatusBar (horizontal stacked task-status distribution)
 * - RankedProgressList (ranked project completion comparison)
 * - PriorityDistributionBars (horizontal priority hierarchy)
 */

export function RadialRingGauge({ percent = 0, label = 'Completion', sublabel = '', size = 128 }) {
  const gradId = useId();
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  const stroke = 11;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div style={{ position: 'relative', width: size, height: size, margin: '0 auto' }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#8b5cf6" />
            <stop offset="100%" stopColor="#06b6d4" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--chart-grid)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 500ms ease' }}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
        }}
      >
        <span style={{ fontSize: 24, fontWeight: 700, lineHeight: 1 }}>{clamped}%</span>
        <span style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
          {sublabel || label}
        </span>
      </div>
    </div>
  );
}

export function SemicircleHealthGauge({ percent = 0, statusLabel = 'On Track' }) {
  const gradId = useId();
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  const r = 68;
  const cx = 90;
  const cy = 84;
  const arcLen = Math.PI * r;
  const offset = arcLen - (clamped / 100) * arcLen;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <svg width={180} height={100} viewBox="0 0 180 100">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#8b5cf6" />
            <stop offset="100%" stopColor="#14b8a6" />
          </linearGradient>
        </defs>
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="var(--chart-grid)"
          strokeWidth={14}
          strokeLinecap="round"
        />
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={14}
          strokeLinecap="round"
          strokeDasharray={arcLen}
          strokeDashoffset={offset}
        />
      </svg>
      <div style={{ marginTop: -24, textAlign: 'center' }}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>{clamped}%</div>
        <div style={{ fontSize: 12, color: 'var(--accent-teal)', fontWeight: 600 }}>
          {statusLabel}
        </div>
      </div>
    </div>
  );
}

export function GlassBarChart({ items = [], valueKey = 'value', labelKey = 'label', variant = 'violet' }) {
  const maxVal = Math.max(1, ...items.map((item) => Number(item[valueKey]) || 0));

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: 10,
        height: 150,
        paddingTop: 18,
      }}
    >
      {items.map((item, idx) => {
        const val = Number(item[valueKey]) || 0;
        const heightPct = Math.max(10, Math.round((val / maxVal) * 100));
        const isPeak = val > 0 && val === maxVal;
        const gradient =
          variant === 'cyan'
            ? isPeak
              ? 'linear-gradient(180deg, #ffffff 0%, #67e8f9 100%)'
              : 'linear-gradient(180deg, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0.18) 100%)'
            : 'linear-gradient(180deg, #a78bfa 0%, rgba(139, 92, 246, 0.28) 100%)';

        return (
          <div
            key={`${item[labelKey]}-${idx}`}
            className="chart-bar-col"
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              height: '100%',
              justifyContent: 'flex-end',
              gap: 6,
            }}
            title={`${item[labelKey]}: ${val}`}
          >
            <span style={{ fontSize: 11, fontWeight: 600, opacity: 0.85, flexShrink: 0 }}>{val}</span>
            <div
              style={{
                flex: 1,
                minHeight: 0,
                width: '100%',
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'center',
              }}
            >
              <div
                className="chart-bar"
                style={{
                  width: '100%',
                  maxWidth: 32,
                  height: `${heightPct}%`,
                  borderRadius: 999,
                  background: gradient,
                  boxShadow: isPeak && variant === 'cyan' ? '0 0 18px rgba(103,232,249,0.65)' : 'none',
                }}
              />
            </div>
            <span
              style={{
                fontSize: 10.5,
                opacity: 0.85,
                textAlign: 'center',
                lineHeight: 1.2,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: '100%',
                display: 'block',
              }}
            >
              {item[labelKey]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function AreaTrendChart({ items = [], valueKey = 'activity', labelKey = 'label', height = 160 }) {
  const gradId = useId();
  const [hoverIdx, setHoverIdx] = useState(null);
  if (!items.length) {
    return (
      <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
        No activity data available.
      </div>
    );
  }

  const width = 420;
  const padX = 24;
  const padY = 22;
  const maxVal = Math.max(1, ...items.map((i) => Number(i[valueKey]) || 0));
  const stepX = items.length > 1 ? (width - padX * 2) / (items.length - 1) : 0;

  const points = items.map((item, idx) => {
    const val = Number(item[valueKey]) || 0;
    const x = padX + idx * stepX;
    const y = height - 28 - ((val / maxVal) * (height - padY - 34));
    return { x, y, val, label: item[labelKey], completed: item.completed ?? 0 };
  });

  const linePath = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${height - 28} L ${points[0].x} ${height - 28} Z`;
  const active = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      {active && (
        <div style={{ position: 'absolute', top: 0, right: 4, zIndex: 2 }} className="chart-tooltip">
          <span>{active.label}:</span>
          <span style={{ color: 'var(--accent-cyan)' }}>{active.val} updates</span>
          {active.completed > 0 && (
            <span style={{ color: 'var(--status-success-text)' }}>· {active.completed} done</span>
          )}
        </div>
      )}
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', overflow: 'visible' }}>
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <line x1={padX} y1={height - 28} x2={width - padX} y2={height - 28} stroke="var(--chart-grid)" strokeWidth="1" />
        <path d={areaPath} fill={`url(#${gradId})`} />
        <path d={linePath} fill="none" stroke="var(--accent-cyan)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((p, idx) => (
          <g
            key={p.label + idx}
            style={{ cursor: 'pointer' }}
            onMouseEnter={() => setHoverIdx(idx)}
            onMouseLeave={() => setHoverIdx(null)}
            onClick={() => setHoverIdx(hoverIdx === idx ? null : idx)}
          >
            <circle cx={p.x} cy={p.y} r={hoverIdx === idx ? 6 : 4} fill="var(--accent-violet)" stroke="#fff" strokeWidth="1.5" />
            <text x={p.x} y={height - 10} textAnchor="middle" fill="var(--text-muted)" fontSize="10">
              {p.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function SegmentedStatusBar({ segments = [] }) {
  const total = segments.reduce((acc, s) => acc + (Number(s.value) || 0), 0);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div
        style={{
          display: 'flex',
          height: 14,
          borderRadius: 999,
          overflow: 'hidden',
          background: 'var(--chart-grid)',
          gap: 2,
        }}
        role="img"
        aria-label="Task status distribution"
      >
        {total === 0 ? (
          <div style={{ width: '100%', background: 'var(--chart-grid)' }} />
        ) : (
          segments
            .filter((s) => s.value > 0)
            .map((s) => (
              <div
                key={s.label}
                title={`${s.label}: ${s.value}`}
                style={{
                  width: `${(s.value / total) * 100}%`,
                  background: s.color,
                  transition: 'width 400ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              />
            ))
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
        {segments.map((s) => (
          <div key={s.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)' }}>
              <span style={{ width: 8, height: 8, borderRadius: 999, background: s.color, flexShrink: 0 }} />
              {s.label}
            </span>
            <strong>{s.value}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RankedProgressList({ items = [] }) {
  if (!items.length) {
    return <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No active project progress yet.</div>;
  }
  const sorted = [...items].sort((a, b) => (b.progressPercent || 0) - (a.progressPercent || 0));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {sorted.map((p) => (
        <div key={p.id || p.code} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
            <span style={{ fontWeight: 600 }}>
              <span style={{ color: 'var(--accent-cyan)', marginRight: 6 }}>{p.code}</span>
              {p.name}
            </span>
            <span style={{ color: 'var(--text-muted)' }}>
              {p.completedTasks}/{p.totalTasks} ({p.progressPercent}%)
            </span>
          </div>
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{ width: `${Math.max(4, p.progressPercent || 0)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PriorityDistributionBars({ items = [] }) {
  const maxVal = Math.max(1, ...items.map((i) => Number(i.value) || 0));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {items.map((item) => {
        const pct = Math.round(((Number(item.value) || 0) / maxVal) * 100);
        return (
          <div key={item.label} style={{ display: 'grid', gridTemplateColumns: '76px 1fr 34px', alignItems: 'center', gap: 10, fontSize: 12.5 }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>{item.label}</span>
            <div style={{ height: 8, borderRadius: 999, background: 'var(--chart-grid)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${item.value > 0 ? Math.max(8, pct) : 0}%`,
                  height: '100%',
                  borderRadius: 999,
                  background: item.color || 'var(--accent-violet)',
                  transition: 'width 400ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              />
            </div>
            <strong style={{ textAlign: 'right' }}>{item.value}</strong>
          </div>
        );
      })}
    </div>
  );
}
