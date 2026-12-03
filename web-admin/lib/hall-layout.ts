import type { HallGenParams } from '@/lib/shared';

type SeatLike = { rowLabel: string; number: number; x_m: number; y_m: number; z_m: number };

export const DEFAULT_GEN: HallGenParams = {
  rows: 8,
  seatsPerRow: 14,
  seatPitchM: 0.55,
  rowSpacingM: 1.0,
  aisleAfter: [7],
  firstRowDistanceM: 3,
  risePerRowM: 0.2,
  curveM: 0,
};

const round = (v: number, d = 3) => Math.round(v * 10 ** d) / 10 ** d;

type RowFit = {
  /** Seats in number order. */
  seats: SeatLike[];
  /** Where the row crosses the centre line (the row's own y when it is straight). */
  apexY: number;
  /** Distance between neighbours along the row (along the arc when it curves). */
  steps: number[];
  /** How much nearer the screen the outermost seat is than the apex. */
  drop: number;
};

/**
 * One row read back as a straight line or as an arc round a point on x = 0. A curved row's circle
 * goes through its outermost seat and the seat nearest the middle: with the centre at (0, cy),
 * cy = (xe² + ye² - xm² - ym²) / (2 (ye - ym)).
 */
function fitRow(all: SeatLike[], rowLabel: string): RowFit {
  const seats = all.filter((s) => s.rowLabel === rowLabel).sort((a, b) => a.number - b.number);
  const first = seats[0] as SeatLike;
  const flat = seats.every((s) => Math.abs(s.y_m - first.y_m) < 1e-6);
  if (flat) {
    const steps = seats.slice(1).map((s, i) => s.x_m - (seats[i] as SeatLike).x_m);
    return { seats, apexY: first.y_m, steps, drop: 0 };
  }
  const byX = [...seats].sort((a, b) => Math.abs(a.x_m) - Math.abs(b.x_m));
  const mid = byX[0] as SeatLike;
  const end = byX[byX.length - 1] as SeatLike;
  const cy =
    (end.x_m ** 2 + end.y_m ** 2 - mid.x_m ** 2 - mid.y_m ** 2) / (2 * (end.y_m - mid.y_m));
  const radius = Math.hypot(end.x_m, end.y_m - cy);
  const angle = (s: SeatLike) => Math.atan2(s.x_m, s.y_m - cy);
  const steps = seats.slice(1).map((s, i) => radius * (angle(s) - angle(seats[i] as SeatLike)));
  const apexY = cy + radius;
  return { seats, apexY, steps, drop: apexY - end.y_m };
}

/**
 * Best-effort inverse of `generateSeats`: the stored hall keeps seats, not the numbers that made
 * them, so the editor reads them back from the geometry (pitch = narrowest step along the row,
 * aisles = wider steps, curve = how far row A's ends sit in front of its apex). Returns null for
 * a hall with no seats.
 */
export function inferGen(seats: SeatLike[]): HallGenParams | null {
  if (seats.length === 0) return null;
  const rowLabels = [...new Set(seats.map((s) => s.rowLabel))];
  const perRow = Math.max(...seats.map((s) => s.number));
  const fits = rowLabels.map((l) => fitRow(seats, l)).sort((a, b) => a.apexY - b.apexY);
  const first = fits[0] as RowFit;
  const second = fits[1];
  const rowSpacingM = second ? second.apexY - first.apexY : DEFAULT_GEN.rowSpacingM;
  const rise = second ? (second.seats[0] as SeatLike).z_m - (first.seats[0] as SeatLike).z_m : 0;

  const steps = first.steps;
  const pitch = steps.length ? Math.min(...steps) : DEFAULT_GEN.seatPitchM;
  const aisleAfter = first.seats
    .slice(0, -1)
    .filter((_, i) => (steps[i] as number) > pitch * 1.5)
    .map((s) => s.number);

  return {
    rows: rowLabels.length,
    seatsPerRow: perRow,
    seatPitchM: round(pitch, 2) || DEFAULT_GEN.seatPitchM,
    rowSpacingM: round(rowSpacingM, 2) || DEFAULT_GEN.rowSpacingM,
    aisleAfter,
    firstRowDistanceM: round(first.apexY, 2),
    risePerRowM: Math.max(0, round(rise, 2)),
    curveM: Math.max(0, round(first.drop, 3)),
  };
}

const sameList = (a: number[], b: number[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

export function sameGen(a: HallGenParams, b: HallGenParams): boolean {
  return (
    a.rows === b.rows &&
    a.seatsPerRow === b.seatsPerRow &&
    Math.abs(a.seatPitchM - b.seatPitchM) < 0.005 &&
    Math.abs(a.rowSpacingM - b.rowSpacingM) < 0.005 &&
    Math.abs(a.firstRowDistanceM - b.firstRowDistanceM) < 0.005 &&
    Math.abs(a.risePerRowM - b.risePerRowM) < 0.005 &&
    Math.abs(a.curveM - b.curveM) < 0.005 &&
    sameList(
      normalizeAisles(a.aisleAfter, a.seatsPerRow),
      normalizeAisles(b.aisleAfter, b.seatsPerRow),
    )
  );
}

/**
 * Aisle positions as the generator reads them: an aisle after the last seat means nothing, so
 * those are dropped; the rest sorted and unique. Two spellings of one layout compare equal.
 */
export function normalizeAisles(aisles: number[], seatsPerRow: number): number[] {
  return [...new Set(aisles.filter((n) => Number.isInteger(n) && n >= 1 && n < seatsPerRow))].sort(
    (a, b) => a - b,
  );
}

/** "7, 14" -> [7, 14]; junk and duplicates are dropped, then normalised for the row length. */
export function parseAisles(text: string, seatsPerRow = Number.POSITIVE_INFINITY): number[] {
  return normalizeAisles(
    text
      .split(/[\s,;]+/)
      .map(Number)
      .filter((n) => Number.isInteger(n)),
    seatsPerRow,
  );
}

/** Bounding box of seat centres, for fitting the plan into its SVG. */
export function bounds(seats: { x_m: number; y_m: number }[]) {
  if (seats.length === 0) return { minX: -1, maxX: 1, minY: 0, maxY: 1 };
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const s of seats) {
    minX = Math.min(minX, s.x_m);
    maxX = Math.max(maxX, s.x_m);
    minY = Math.min(minY, s.y_m);
    maxY = Math.max(maxY, s.y_m);
  }
  return { minX, maxX, minY, maxY };
}
