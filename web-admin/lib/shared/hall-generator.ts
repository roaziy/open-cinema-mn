import type { HallGenParams, SeatKind } from './schemas/admin';

export type GeneratedSeat = {
  rowLabel: string;
  number: number;
  x_m: number;
  y_m: number;
  z_m: number;
  kind: SeatKind;
};

/** A, B, ... Z, AA, AB, ... */
export function rowLabelFor(index: number): string {
  let n = index;
  let s = '';
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}

/**
 * Radius of row A's arc so that its outermost seat (arc length `w` from the middle) sits exactly
 * `s` closer to the screen than the apex: R (1 - cos(w / R)) = s. Bisects on the half-angle
 * w / R, where the left side grows steadily up to a quarter turn. Past what a quarter turn can
 * reach (a short row with a huge curve) it falls back to the chord form (w² + s²) / 2s.
 */
function firstRowRadius(w: number, s: number): number {
  const drop = (theta: number) => (w * (1 - Math.cos(theta))) / theta;
  const quarter = Math.PI / 2;
  if (drop(quarter) <= s) return (w * w + s * s) / (2 * s);
  let lo = 1e-9;
  let hi = quarter;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (drop(mid) < s) lo = mid;
    else hi = mid;
  }
  return w / ((lo + hi) / 2);
}

/** What `generateSeats` takes: a layout from before curved rows has no `curveM` and stays straight. */
export type HallGenInput = Omit<HallGenParams, 'curveM'> & { curveM?: number };

/**
 * Seats of a hall, centred on x = 0. A straight row keeps each seat's offset on x. With `curveM`
 * every row is an arc round a point on the centre line: row A's radius puts its outermost seat
 * exactly `curveM` closer to the screen than its apex, row r is concentric at `R1 + r * rowSpacingM`, and
 * a seat keeps its straight-row offset as arc length.
 */
export function generateSeats(p: HallGenInput): GeneratedSeat[] {
  const aisles = new Set(p.aisleAfter);
  const offsets: number[] = [];
  let gaps = 0;
  for (let n = 1; n <= p.seatsPerRow; n++) {
    offsets.push((n - 1 + gaps) * p.seatPitchM);
    if (aisles.has(n) && n < p.seatsPerRow) gaps++;
  }
  const center = (offsets[offsets.length - 1] ?? 0) / 2;
  const curve = p.curveM ?? 0;
  // `center` is also the largest |offset| (row A's outermost seat).
  const curved = curve > 0 && center > 0;
  const r1 = curved ? firstRowRadius(center, curve) : 0;
  const cy = p.firstRowDistanceM - r1;
  const seats: GeneratedSeat[] = [];
  for (let r = 0; r < p.rows; r++) {
    const radius = r1 + r * p.rowSpacingM;
    for (let n = 1; n <= p.seatsPerRow; n++) {
      const offset = (offsets[n - 1] as number) - center;
      const theta = offset / radius;
      seats.push({
        rowLabel: rowLabelFor(r),
        number: n,
        x_m: curved ? radius * Math.sin(theta) : offset,
        y_m: curved ? cy + radius * Math.cos(theta) : p.firstRowDistanceM + r * p.rowSpacingM,
        z_m: r * p.risePerRowM,
        kind: 'standard',
      });
    }
  }
  return seats;
}
