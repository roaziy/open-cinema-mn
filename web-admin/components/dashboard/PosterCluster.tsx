'use client';

import { useMemo, useRef, useState } from 'react';
import { packCircles } from '@/lib/pack';
import { useFollow } from '@/lib/use-follow';

type Film = { movieId: string; title: string; posterUrl: string; tone: string; revenue: number };

const W = 240;
const H = 150;
const ZOOM = 1.3;

/**
 * Today's top films as poster bubbles, area by revenue. A pointer over the cluster brings up a
 * lens that trails it and shows the posters beneath at 1.3×. Decorative: the ranked list below
 * carries the same films for assistive tech.
 */
export function PosterCluster({ films, className = '' }: { films: Film[]; className?: string }) {
  const { circles, lens } = useMemo(() => {
    const sum = films.reduce((n, f) => n + f.revenue, 0) || 1;
    const k = Math.sqrt((0.48 * W * H) / Math.PI);
    const radii = films.map((f) =>
      Math.min(H / 2 - 4, Math.max(16, Math.sqrt(f.revenue / sum) * k)),
    );
    const circles = packCircles(radii, W, H);
    const lens = Math.round(Math.min(116, Math.max(84, Math.max(...radii) * 2.6)));
    return { circles, lens };
  }, [films]);

  const lensEl = useRef<HTMLDivElement>(null);
  const zoomEl = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  const follow = useFollow((x, y) => {
    if (lensEl.current) lensEl.current.style.translate = `${x}px ${y}px`;
    if (zoomEl.current)
      zoomEl.current.style.translate = `${lens / 2 - x * ZOOM}px ${lens / 2 - y * ZOOM}px`;
  });

  const at = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };

  const bubbles = films.map((f, i) => {
    const c = circles[i] as (typeof circles)[number];
    return (
      <span
        key={f.movieId}
        title={f.title}
        className="absolute overflow-hidden rounded-full ring-2 ring-raised"
        style={{
          left: Math.round(c.x - c.r),
          top: Math.round(c.y - c.r),
          width: Math.round(c.r * 2),
          height: Math.round(c.r * 2),
          backgroundColor: `${f.tone}55`,
        }}
      >
        {f.posterUrl && (
          // biome-ignore lint/performance/noImgElement: posters come from arbitrary storage hosts
          <img src={f.posterUrl} alt="" draggable={false} className="size-full object-cover" />
        )}
      </span>
    );
  });

  return (
    <div
      aria-hidden
      className={`relative select-none ${className}`}
      style={{ width: W, height: H }}
      onPointerEnter={(e) => {
        if (e.pointerType === 'touch') return;
        follow(...at(e), true);
        setOn(true);
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'touch') follow(...at(e));
      }}
      onPointerLeave={() => setOn(false)}
    >
      {bubbles}
      <div
        ref={lensEl}
        className={`pointer-events-none absolute top-0 left-0 overflow-hidden rounded-full bg-raised shadow-[0_8px_24px_rgb(0_0_0/0.22)] ring-1 ring-ink/10 transition-[opacity,scale] motion-reduce:transition-none ${
          on
            ? 'scale-100 opacity-100 duration-100 ease-out'
            : 'scale-60 opacity-0 duration-120 ease-in'
        }`}
        style={{ width: lens, height: lens, marginLeft: -lens / 2, marginTop: -lens / 2 }}
      >
        <div
          ref={zoomEl}
          className="absolute top-0 left-0 origin-top-left"
          style={{ width: W, height: H, scale: ZOOM }}
        >
          {bubbles}
        </div>
        <span className="absolute inset-0 rounded-full bg-raised/10 shadow-[inset_0_0_0_3px_var(--raised),inset_0_0_12px_rgb(0_0_0/0.12)]" />
      </div>
    </div>
  );
}
