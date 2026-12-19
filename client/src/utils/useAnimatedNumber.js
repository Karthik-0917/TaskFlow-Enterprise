import { useEffect, useState } from 'react';

/**
 * Smoothly animates a numeric KPI counter from 0 (or previous value) to target,
 * respecting prefers-reduced-motion: reduce.
 */
export function useAnimatedNumber(target, duration = 420) {
  const numericTarget = Number(target) || 0;
  const [display, setDisplay] = useState(numericTarget);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || duration <= 0) {
      setDisplay(numericTarget);
      return undefined;
    }

    let frameId = null;
    const startVal = display;
    const diff = numericTarget - startVal;
    if (diff === 0) return undefined;

    const startTime = performance.now();
    const tick = (now) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(startVal + diff * eased));
      if (t < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => {
      if (frameId !== null) cancelAnimationFrame(frameId);
    };
  }, [numericTarget, duration]);

  return display;
}
