'use client';

import { useCallback, useEffect, useRef } from 'react';

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A point that trails the pointer without overshoot (critically damped, time constant `tau` ms)
 * and calls `draw` each frame. `to(x, y, true)` jumps; under Reduce Motion every move jumps.
 */
export function useFollow(draw: (x: number, y: number) => void, tau = 60) {
  const pos = useRef({ x: 0, y: 0 });
  const target = useRef({ x: 0, y: 0 });
  const frame = useRef(0);
  const last = useRef(0);
  const drawRef = useRef(draw);
  drawRef.current = draw;

  const tick = useCallback(
    (now: number) => {
      const k = 1 - Math.exp(-(now - last.current) / tau);
      last.current = now;
      const p = pos.current;
      const t = target.current;
      p.x += (t.x - p.x) * k;
      p.y += (t.y - p.y) * k;
      const settled = Math.abs(t.x - p.x) < 0.1 && Math.abs(t.y - p.y) < 0.1;
      if (settled) Object.assign(p, t);
      drawRef.current(p.x, p.y);
      frame.current = settled ? 0 : requestAnimationFrame(tick);
    },
    [tau],
  );

  const to = useCallback(
    (x: number, y: number, jump = false) => {
      target.current = { x, y };
      if (jump || reducedMotion()) {
        cancelAnimationFrame(frame.current);
        frame.current = 0;
        pos.current = { x, y };
        drawRef.current(x, y);
        return;
      }
      if (!frame.current) {
        last.current = performance.now();
        frame.current = requestAnimationFrame(tick);
      }
    },
    [tick],
  );

  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return to;
}
