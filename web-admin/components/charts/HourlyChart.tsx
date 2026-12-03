'use client';

import { useRef, useState } from 'react';
import { compact, count, niceMax } from '@/lib/format';
import { formatMnt } from '@/lib/shared';
import { useFollow } from '@/lib/use-follow';

type Hour = { hour: number; revenue: number; tickets: number };

const W = 720;
const H = 208;
const PAD = { l: 52, r: 8, t: 12, b: 24 };
const hh = (h: number) => String(h).padStart(2, '0');

/**
 * Revenue per Ulaanbaatar hour. The current hour is drawn at full strength, the rest muted. A
 * pointer over the plot picks the hour under it and a readout trails the pointer.
 */
export function HourlyChart({ hours, nowHour }: { hours: Hour[]; nowHour: number }) {
  const withSales = hours.filter((h) => h.revenue > 0 || h.tickets > 0).map((h) => h.hour);
  const from = Math.min(9, ...withSales);
  const to = Math.max(23, ...withSales);
  const shown = hours.filter((h) => h.hour >= from && h.hour <= to);
  const max = niceMax(Math.max(...shown.map((h) => h.revenue), 0));
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const slot = iw / shown.length;
  const barW = Math.min(slot - 6, 22);
  const empty = shown.every((h) => h.revenue === 0);
  const ticks = empty ? [0] : [0, 0.25, 0.5, 0.75, 1];

  const [pick, setPick] = useState<number | null>(null);
  const tip = useRef<HTMLDivElement>(null);
  const flip = useRef(false);
  const follow = useFollow((x, y) => {
    if (tip.current) tip.current.style.translate = `${x}px ${y}px`;
  });
  const picked = pick === null ? undefined : shown[pick];
  const lastPicked = useRef<Hour>(undefined);
  if (picked) lastPicked.current = picked;
  const label = picked ?? lastPicked.current;

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' && e.type === 'pointermove') return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left;
    const i = Math.floor(((x / r.width) * W - PAD.l) / slot);
    if (i < 0 || i >= shown.length) {
      setPick(null);
      return;
    }
    flip.current = x > r.width - 180;
    follow(x, e.clientY - r.top, pick === null);
    setPick(i);
  };

  return (
    <div
      className="relative touch-pan-y"
      onPointerMove={onMove}
      onPointerDown={onMove}
      onPointerLeave={(e) => e.pointerType !== 'touch' && setPick(null)}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Цаг тутмын борлуулалт"
        className="block h-auto w-full"
      >
        {ticks.map((t) => {
          const y = PAD.t + ih - t * ih;
          return (
            <g key={t}>
              <line
                x1={PAD.l}
                x2={W - PAD.r}
                y1={y}
                y2={y}
                className="stroke-hairline"
                strokeDasharray={t === 0 ? undefined : '2 4'}
              />
              <text x={PAD.l - 8} y={y + 4} textAnchor="end" fontSize="11" className="fill-muted">
                {compact(max * t)}
              </text>
            </g>
          );
        })}
        {shown.map((h, i) => {
          const bh = Math.max(max > 0 ? (h.revenue / max) * ih : 0, h.revenue > 0 ? 2 : 0);
          const x = PAD.l + i * slot + (slot - barW) / 2;
          const live = h.hour === nowHour;
          const strong = pick === null ? live : pick === i;
          return (
            <g key={h.hour}>
              <rect
                x={PAD.l + i * slot}
                y={PAD.t}
                width={slot}
                height={ih}
                rx={6}
                className={`fill-ink transition-opacity duration-100 motion-reduce:transition-none ${
                  pick === i ? 'opacity-[0.04]' : 'opacity-0'
                }`}
              />
              <rect
                x={x}
                y={PAD.t + ih - bh}
                width={barW}
                height={bh}
                rx={4}
                className="fill-hue-green transition-opacity duration-100 motion-reduce:transition-none"
                opacity={strong ? 1 : pick === null ? 0.55 : 0.35}
              >
                <title>{`${hh(h.hour)}:00 · ${formatMnt(h.revenue)} · ${count(h.tickets)} тасалбар`}</title>
              </rect>
              {((h.hour % 3 === 0 && Math.abs(h.hour - nowHour) !== 1) || live || pick === i) && (
                <text
                  x={x + barW / 2}
                  y={H - 6}
                  textAnchor="middle"
                  fontSize="11"
                  className={live || pick === i ? 'fill-ink' : 'fill-muted'}
                >
                  {hh(h.hour)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div
        ref={tip}
        aria-hidden
        className={`pointer-events-none absolute top-0 left-0 transition-opacity motion-reduce:transition-none ${
          picked ? 'opacity-100 duration-100 ease-out' : 'opacity-0 duration-120 ease-in'
        }`}
      >
        <div
          className={`-mt-3 w-max -translate-y-full rounded-tile bg-ink px-2.5 py-1.5 text-xs text-canvas shadow-lg transition-[scale] motion-reduce:transition-none ${
            flip.current ? '-ml-3 -translate-x-full origin-bottom-right' : 'ml-3 origin-bottom-left'
          } ${picked ? 'scale-100 duration-100 ease-out' : 'scale-90 duration-120 ease-in'}`}
        >
          {label && (
            <>
              <p className="font-medium tabular-nums">
                {hh(label.hour)}:00 – {hh(label.hour + 1)}:00
              </p>
              <p className="mt-0.5 tabular-nums">
                {formatMnt(label.revenue)}
                <span className="text-canvas/60"> · {count(label.tickets)} тасалбар</span>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
