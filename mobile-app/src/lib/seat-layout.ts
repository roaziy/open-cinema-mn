import type { SeatState } from '@/shared';

export type SeatSlot = { seat: SeatState; left: number; top: number };
export type RowSlot = { label: string; top: number };

export type SeatLayout = {
  /** Pixels per metre along x. */
  ppm: number;
  /** Pixel pitch between neighbouring seats. */
  cell: number;
  /** Side length of a drawn seat. */
  size: number;
  /** Vertical distance between rows. */
  rowStep: number;
  /** Seat area, without the row-letter gutters. */
  width: number;
  height: number;
  slots: SeatSlot[];
  rows: RowSlot[];
};

const ROW_RATIO = 1.18;
const GAP_RATIO = 0.14;

/**
 * Smallest positive distance between neighbours in a row (the seat pitch). Measured inside rows:
 * on curved halls the rows' x values interleave and would give a near-zero pitch across rows.
 */
function pitch(seats: SeatState[]): number {
  const rows = new Map<string, number[]>();
  for (const s of seats) {
    const r = rows.get(s.rowLabel);
    if (r) r.push(s.x_m);
    else rows.set(s.rowLabel, [s.x_m]);
  }
  let best = Number.POSITIVE_INFINITY;
  for (const xs of rows.values()) {
    const sorted = [...new Set(xs.map((v) => Math.round(v * 100) / 100))].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      best = Math.min(best, (sorted[i] as number) - (sorted[i - 1] as number));
    }
  }
  return Number.isFinite(best) && best > 0 ? best : 0.55;
}

/**
 * Lay the hall out for a given pixel width. Columns follow the real x position (so aisles
 * stay aisles); rows are stacked by their order from the screen, evenly. On a curved hall each
 * seat is then moved by its in-row depth (y_m below the row's middle, scaled to the row
 * spacing), so the row's ends rise toward the screen; everything is shifted down so row A's
 * raised ends fit. Blocked seats keep their slot but are skipped by the renderer, leaving a gap.
 */
export function layoutSeats(seats: SeatState[], availableWidth: number): SeatLayout {
  if (seats.length === 0) {
    return {
      ppm: 0,
      cell: 0,
      size: 0,
      rowStep: 0,
      width: availableWidth,
      height: 0,
      slots: [],
      rows: [],
    };
  }
  const minX = Math.min(...seats.map((s) => s.x_m));
  const maxX = Math.max(...seats.map((s) => s.x_m));
  const pitchX = pitch(seats);
  const ppm = availableWidth / (maxX - minX + pitchX);
  const cell = pitchX * ppm;
  const size = Math.max(4, cell * (1 - GAP_RATIO));
  const rowStep = cell * ROW_RATIO;

  const byRow = new Map<string, { sumY: number; n: number; apex: number }>();
  for (const s of seats) {
    const r = byRow.get(s.rowLabel) ?? { sumY: 0, n: 0, apex: Number.NEGATIVE_INFINITY };
    r.sumY += s.y_m;
    r.n++;
    r.apex = Math.max(r.apex, s.y_m);
    byRow.set(s.rowLabel, r);
  }
  const order = [...byRow.entries()]
    .map(([label, r]) => ({ label, y: r.sumY / r.n, apex: r.apex }))
    .sort((a, b) => a.y - b.y);
  const rowIndex = new Map(order.map((r, i) => [r.label, i]));
  const apexOf = new Map(order.map((r) => [r.label, r.apex]));

  // Pixels per metre of in-row depth: the same scale the evenly stacked rows have between apexes.
  const first = order[0];
  const last = order[order.length - 1];
  const apexGap =
    first && last && order.length > 1 ? (last.apex - first.apex) / (order.length - 1) : 0;
  const ppmY = apexGap > 1e-9 ? rowStep / apexGap : ppm;
  const rise = (seat: SeatState) => (seat.y_m - (apexOf.get(seat.rowLabel) ?? seat.y_m)) * ppmY;
  const shift = Math.max(0, ...seats.map((s) => -rise(s)));

  const slots = seats.map((seat) => ({
    seat,
    left: (seat.x_m - minX) * ppm + (cell - size) / 2,
    top: (rowIndex.get(seat.rowLabel) ?? 0) * rowStep + (rowStep - size) / 2 + shift + rise(seat),
  }));

  // A row's letters sit at its ends: level with the first and last seats.
  const ends = new Map<string, { lo: SeatState; hi: SeatState }>();
  for (const s of seats) {
    const e = ends.get(s.rowLabel);
    if (!e) ends.set(s.rowLabel, { lo: s, hi: s });
    else {
      if (s.x_m < e.lo.x_m) e.lo = s;
      if (s.x_m > e.hi.x_m) e.hi = s;
    }
  }
  const rows = order.map((r, i) => {
    const e = ends.get(r.label);
    const endRise = e ? (rise(e.lo) + rise(e.hi)) / 2 : 0;
    return { label: r.label, top: i * rowStep + shift + endRise };
  });
  return {
    ppm,
    cell,
    size,
    rowStep,
    width: availableWidth,
    height: order.length * rowStep + shift,
    slots,
    rows,
  };
}
