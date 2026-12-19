/**
 * Glassmorphism skeleton placeholders for loading states across dashboards,
 * card grids, and data tables. Shimmer respects prefers-reduced-motion.
 */
export function SkeletonBlock({ height = 16, width = '100%', radius = 10, style = {} }) {
  return (
    <div
      className="skeleton-block"
      aria-hidden="true"
      style={{ height, width, borderRadius: radius, ...style }}
    />
  );
}

export function DashboardSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading workspace telemetry" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="grid-kpi">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <SkeletonBlock height={14} width="55%" />
            <SkeletonBlock height={30} width="38%" />
            <SkeletonBlock height={12} width="72%" />
          </div>
        ))}
      </div>
      <div className="grid-dashboard-bento">
        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <SkeletonBlock height={18} width="45%" />
          <SkeletonBlock height={78} radius={14} />
          <SkeletonBlock height={78} radius={14} />
        </div>
        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <SkeletonBlock height={18} width="50%" />
          <SkeletonBlock height={140} radius={14} />
        </div>
        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <SkeletonBlock height={18} width="45%" />
          <SkeletonBlock height={52} radius={12} />
          <SkeletonBlock height={52} radius={12} />
          <SkeletonBlock height={52} radius={12} />
        </div>
      </div>
    </div>
  );
}

export function CardGridSkeleton({ count = 3 }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading content" className="grid-cards-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <SkeletonBlock height={20} width="65%" />
          <SkeletonBlock height={14} width="90%" />
          <SkeletonBlock height={44} radius={12} />
          <SkeletonBlock height={8} width="100%" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 4 }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading records" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '8px 4px' }}>
      <SkeletonBlock height={22} width="100%" radius={8} />
      {Array.from({ length: rows }).map((_, idx) => (
        <SkeletonBlock key={idx} height={42} width="100%" radius={10} />
      ))}
    </div>
  );
}
