import { useId } from 'react';
import { useTheme } from '../context/ThemeContext';

const SIZE_MAP = {
  sm: { box: 34, title: 15.5, subtitle: 11, gap: 10 },
  md: { box: 38, title: 17.5, subtitle: 11.5, gap: 11 },
  lg: { box: 42, title: 21, subtitle: 12.5, gap: 12 },
};

/**
 * Original geometric TF workflow emblem rendered as crisp vector SVG
 * adapting automatically to dark and light glass surfaces.
 */
export function BrandMark({ size = 36, theme: themeProp }) {
  const { theme: contextTheme } = useTheme();
  const activeTheme = themeProp || contextTheme || 'dark';
  const uid = useId().replace(/:/g, '');
  const bgId = `tf-bg-${uid}`;
  const cyanId = `tf-cyan-${uid}`;

  const gradStart = activeTheme === 'light' ? '#7c3aed' : '#8b5cf6';
  const gradEnd = '#5b21b6';
  const cyanStart = '#22d3ee';
  const cyanEnd = activeTheme === 'light' ? '#0891b2' : '#06b6d4';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      style={{
        flexShrink: 0,
        display: 'block',
        filter:
          activeTheme === 'light'
            ? 'drop-shadow(0 6px 14px rgba(109, 40, 217, 0.28))'
            : 'drop-shadow(0 6px 16px rgba(139, 92, 246, 0.36))',
      }}
    >
      <defs>
        <linearGradient id={bgId} x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={gradStart} />
          <stop offset="100%" stopColor={gradEnd} />
        </linearGradient>
        <linearGradient id={cyanId} x1="24" y1="10" x2="31" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={cyanStart} />
          <stop offset="100%" stopColor={cyanEnd} />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx="10"
        fill={`url(#${bgId})`}
        stroke={activeTheme === 'light' ? 'rgba(124, 58, 237, 0.36)' : 'rgba(255, 255, 255, 0.24)'}
        strokeWidth="1.2"
      />
      <path d="M10.5 13H23.5" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M15.5 13V28.5" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M15.5 20.5H24.5" stroke="#FFFFFF" strokeWidth="2.9" strokeLinecap="round" />
      <circle cx="28.5" cy="13" r="2.8" fill={`url(#${cyanId})`} />
      <circle cx="27.5" cy="20.5" r="2.4" fill={`url(#${cyanId})`} />
      <circle cx="15.5" cy="28.5" r="2" fill="#DDD6FE" />
    </svg>
  );
}

/**
 * Reusable TaskFlow Enterprise brand lockup supporting compact mark-only
 * and full horizontal wordmark variants across auth screens and the sidebar.
 */
export function BrandLogo({
  variant = 'full',
  size = 'sm',
  subtitle = 'Enterprise SaaS',
  title = 'TaskFlow',
  headingLevel = false,
  theme,
}) {
  const dims = SIZE_MAP[size] || SIZE_MAP.sm;

  if (variant === 'compact') {
    return (
      <div style={{ display: 'inline-flex', alignItems: 'center' }} title="TaskFlow Enterprise">
        <BrandMark size={dims.box} theme={theme} />
      </div>
    );
  }

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: dims.gap, minWidth: 0 }}>
      <BrandMark size={dims.box} theme={theme} />
      <div style={{ minWidth: 0 }}>
        {headingLevel ? (
          <h1
            style={{
              margin: 0,
              fontWeight: 700,
              fontSize: dims.title,
              letterSpacing: '-0.02em',
              lineHeight: 1.15,
              color: 'var(--text-primary)',
            }}
          >
            {title}
          </h1>
        ) : (
          <div
            style={{
              fontWeight: 700,
              fontSize: dims.title,
              letterSpacing: '-0.02em',
              lineHeight: 1.15,
              color: 'var(--text-primary)',
            }}
          >
            {title}
          </div>
        )}
        {subtitle && (
          <div
            style={{
              fontSize: dims.subtitle,
              color: 'var(--text-muted)',
              lineHeight: 1.25,
              marginTop: 1,
            }}
          >
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
