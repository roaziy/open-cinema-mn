'use client';

import { useRef, useState } from 'react';
import { bounds } from '@/lib/hall-layout';
import type { SeatKind } from '@/lib/shared';
import { KIND_FILL } from './kinds';

export type PlanSeat = {
  key: string;
  rowLabel: string;
  number: number;
  x_m: number;
  y_m: number;
  z_m: number;
  kind: SeatKind;
  /** Differs from what is stored (unsaved paint). */
  changed: boolean;
};

const SCALE = 44;
/** Drawn at most this much over its natural size: a small hall does not balloon to the column. */
const MAX_ZOOM = 1.25;
/** The run from the screen to row 1 is drawn this long; its real length is written in it. */
const GAP_M = 1.2;

/**
 * Top-down plan: screen at the top, row 1 nearest it. Painting works with mouse, touch and
 * pen: pointer moves are hit-tested against the seats under the finger, because touches never
 * fire enter events on other elements. With a paint tool, a drag that starts between seats draws
 * a box instead, and every seat inside it is painted on release.
 */
export function SeatPlan({
  seats,
  pitchM,
  screenWidthM,
  screenXM,
  selected,
  onPaint,
  onPaintRow,
  onPaintMany,
  boxSelect,
  ariaLabel,
}: {
  seats: PlanSeat[];
  pitchM: number;
  screenWidthM: number;
  screenXM: number;
  selected: string | null;
  onPaint: (key: string) => void;
  onPaintRow: (rowLabel: string) => void;
  onPaintMany: (keys: string[]) => void;
  /** A paint tool is chosen: a drag from empty space draws a selection box. */
  boxSelect: boolean;
  ariaLabel: string;
}) {
  const down = useRef(false);
  const svg = useRef<SVGSVGElement>(null);
  const [box, setBox] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const last = useRef<string | null>(null);
  const b = bounds(seats);
  const gutter = pitchM * 2.2;
  const minX = Math.min(b.minX - gutter, screenXM - screenWidthM / 2) - 0.3;
  const maxX = Math.max(b.maxX + pitchM, screenXM + screenWidthM / 2) + 0.3;
  const top = -1.3;
  // Rows move up so the walk to row 1 (often 4 m+ of nothing) stays short on the plan.
  const shift = Math.max(0, b.minY - GAP_M);
  const bottom = b.maxY - shift + pitchM * 1.5;
  const scale = SCALE;
  const W = (maxX - minX) * scale;
  const H = Math.max((bottom - top) * scale, 120);
  const px = (x: number) => (x - minX) * scale;
  const py = (y: number) => (y - top) * scale;
  /** A seat's y on the plan: shifted up by the shortened gap. */
  const sy = (y: number) => py(y - shift);
  const size = Math.max(Math.min(pitchM * 0.82 * scale, 30), 5);
  // A row's letter sits left of its first seat; on a curved row that follows the arc.
  const firstOfRow = new Map<string, PlanSeat>();
  for (const s of seats) {
    const f = firstOfRow.get(s.rowLabel);
    if (!f || s.number < f.number) firstOfRow.set(s.rowLabel, s);
  }
  const rows = [...firstOfRow.values()];
  const fontSize = Math.max(Math.min(size * 0.55, 12), 7);

  const hit = (e: React.PointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    return el?.getAttribute('data-seat') ?? null;
  };
  /** The pointer in plan units (the SVG is scaled to its box). */
  const at = (e: React.PointerEvent) => {
    const r = (svg.current as SVGSVGElement).getBoundingClientRect();
    return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
  };
  const rect = box && {
    x: Math.min(box.x0, box.x1),
    y: Math.min(box.y0, box.y1),
    w: Math.abs(box.x1 - box.x0),
    h: Math.abs(box.y1 - box.y0),
  };
  const boxed = new Set(
    rect
      ? seats
          .filter((s) => {
            const x = px(s.x_m);
            const y = sy(s.y_m);
            return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
          })
          .map((s) => s.key)
      : [],
  );

  return (
    // biome-ignore lint/a11y/useSemanticElements: an SVG canvas cannot be a <fieldset>
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="group"
      aria-label={ariaLabel}
      ref={svg}
      className={`mx-auto block h-auto w-full touch-none select-none ${boxSelect ? 'cursor-crosshair' : ''}`}
      style={{ maxWidth: W * MAX_ZOOM }}
      onPointerDown={(e) => {
        const k = hit(e);
        if (!k) {
          // A row letter is a button of its own (paints the whole row): no box from there.
          if (!boxSelect || (e.target as Element).closest('[data-row]')) return;
          // Captured, so the box keeps following (and ends) even outside the plan.
          e.currentTarget.setPointerCapture(e.pointerId);
          const p = at(e);
          setBox({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
          return;
        }
        down.current = true;
        last.current = k;
        onPaint(k);
      }}
      onPointerMove={(e) => {
        if (box) {
          const p = at(e);
          setBox({ ...box, x1: p.x, y1: p.y });
          return;
        }
        if (!down.current) return;
        const k = hit(e);
        if (k && k !== last.current) {
          last.current = k;
          onPaint(k);
        }
      }}
      onPointerUp={() => {
        if (box) {
          if (boxed.size > 0) onPaintMany([...boxed]);
          setBox(null);
        }
        down.current = false;
        last.current = null;
      }}
      onPointerCancel={() => setBox(null)}
      onPointerLeave={() => {
        down.current = false;
        last.current = null;
      }}
    >
      <rect
        x={px(screenXM - screenWidthM / 2)}
        y={py(-0.55)}
        width={screenWidthM * scale}
        height={Math.max(scale * 0.18, 3)}
        rx={2}
        className="fill-ink"
        opacity={0.9}
      />
      <text
        x={px(screenXM)}
        y={py(-0.55) - 8}
        textAnchor="middle"
        fontSize="11"
        className="fill-muted"
      >
        Дэлгэц
      </text>
      {shift > 0 && (
        <text
          x={px(screenXM)}
          y={(py(-0.55) + sy(b.minY)) / 2 + 4}
          textAnchor="middle"
          fontSize="11"
          className="fill-muted"
        >
          {`Дэлгэцээс ${Number(b.minY.toFixed(2))} м`}
        </text>
      )}
      {rows.map((r) => (
        // biome-ignore lint/a11y/useSemanticElements: an SVG label cannot be a <button>
        <g
          key={r.rowLabel}
          data-row={r.rowLabel}
          role="button"
          tabIndex={0}
          aria-label={`${r.rowLabel} эгнээг будах`}
          className="cursor-pointer outline-none focus-visible:[&>text]:fill-white"
          onClick={() => onPaintRow(r.rowLabel)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onPaintRow(r.rowLabel);
            }
          }}
        >
          <text
            x={px(r.x_m - gutter / 2)}
            y={sy(r.y_m) + fontSize / 3}
            textAnchor="middle"
            fontSize={Math.max(fontSize, 10)}
            className="fill-muted"
          >
            {r.rowLabel}
          </text>
        </g>
      ))}
      {seats.map((s) => {
        const isSel = selected === s.key || boxed.has(s.key);
        return (
          <g key={s.key}>
            <rect
              data-seat={s.key}
              x={px(s.x_m) - size / 2}
              y={sy(s.y_m) - size / 2}
              width={size}
              height={size}
              rx={Math.min(size * 0.28, 5)}
              style={{ fill: KIND_FILL[s.kind] }}
              strokeWidth={isSel ? 2.5 : 1}
              strokeDasharray={s.kind === 'blocked' ? '2 2' : undefined}
              className={`cursor-pointer ${isSel ? 'stroke-action' : s.kind === 'blocked' ? 'stroke-seat' : 'stroke-hairline'}`}
            >
              <title>{`${s.rowLabel}${s.number}`}</title>
            </rect>
            {s.changed && (
              <circle
                cx={px(s.x_m) + size / 2}
                cy={sy(s.y_m) - size / 2}
                r={Math.max(size * 0.14, 2.5)}
                className="fill-warning"
                pointerEvents="none"
              />
            )}
            {size >= 16 && (
              <text
                x={px(s.x_m)}
                y={sy(s.y_m) + fontSize / 3}
                textAnchor="middle"
                fontSize={fontSize}
                className={s.kind === 'blocked' ? 'fill-muted' : 'fill-ink'}
                pointerEvents="none"
              >
                {s.kind === 'blocked' ? '×' : s.number}
              </text>
            )}
          </g>
        );
      })}
      {rect && (
        <rect
          x={rect.x}
          y={rect.y}
          width={rect.w}
          height={rect.h}
          rx={3}
          strokeWidth={1.5}
          strokeDasharray="5 4"
          className="fill-action/10 stroke-action"
          pointerEvents="none"
        />
      )}
    </svg>
  );
}
