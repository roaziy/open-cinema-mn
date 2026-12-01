type SeatPos = { rowLabel: string; x_m: number; y_m: number };

/**
 * Each seat's rotation about the vertical axis (three.js `rotation.y`, radians), in input order.
 * A seat at 0 faces the screen (-z); a positive yaw turns it toward -x, so the right side of an
 * arc that bows toward the screen turns inward. The seat's sideways axis follows the row's
 * tangent, taken from its neighbours in the row (sorted by x; one neighbour at a row's end).
 * Straight rows and lone seats are exactly 0.
 */
export function seatYaws(seats: readonly SeatPos[]): number[] {
  const rows = new Map<string, number[]>();
  seats.forEach((s, i) => {
    const r = rows.get(s.rowLabel);
    if (r) r.push(i);
    else rows.set(s.rowLabel, [i]);
  });
  const yaws = new Array<number>(seats.length).fill(0);
  for (const idx of rows.values()) {
    idx.sort((a, b) => (seats[a] as SeatPos).x_m - (seats[b] as SeatPos).x_m);
    idx.forEach((si, k) => {
      const from = seats[idx[Math.max(0, k - 1)] as number] as SeatPos;
      const to = seats[idx[Math.min(idx.length - 1, k + 1)] as number] as SeatPos;
      const dz = to.y_m - from.y_m;
      if (dz === 0) return;
      yaws[si] = Math.atan2(-dz, to.x_m - from.x_m);
    });
  }
  return yaws;
}
