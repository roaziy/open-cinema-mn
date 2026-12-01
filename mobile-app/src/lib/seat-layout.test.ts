import { describe, expect, it } from 'vitest';
import { mapFitOf } from '@/features/seat-view/camera-math';
import { generateSeats } from '@/shared';
import { layoutSeats } from './seat-layout';

const params = {
  rows: 8,
  seatsPerRow: 14,
  aisleAfter: [7],
  seatPitchM: 0.55,
  rowSpacingM: 1.1,
  firstRowDistanceM: 4.5,
  risePerRowM: 0.2,
};

function hall(curveM: number) {
  return generateSeats({ ...params, curveM }).map((s) => ({
    ...s,
    id: `${s.rowLabel}${s.number}`,
    state: 'free' as const,
  }));
}

describe('layoutSeats', () => {
  it('stacks straight rows evenly, as before', () => {
    const seats = hall(0);
    const l = layoutSeats(seats as never, 360);
    expect(l.height).toBe(8 * l.rowStep);
    for (const slot of l.slots) {
      const i = slot.seat.rowLabel.charCodeAt(0) - 65;
      expect(slot.top).toBe(i * l.rowStep + (l.rowStep - l.size) / 2);
    }
    expect(l.rows.map((r) => r.top)).toEqual(l.rows.map((_, i) => i * l.rowStep));
  });

  it('bows curved rows toward the screen at their ends and keeps everything on the canvas', () => {
    const l = layoutSeats(hall(0.5) as never, 360);
    const rowA = l.slots.filter((s) => s.seat.rowLabel === 'A');
    const ends = [rowA[0], rowA[rowA.length - 1]];
    const mid = rowA[6];
    for (const e of ends) expect(e?.top).toBeLessThan((mid?.top ?? 0) - 5);
    for (const s of l.slots) {
      expect(s.top).toBeGreaterThanOrEqual(0);
      expect(s.top + l.size).toBeLessThanOrEqual(l.height);
    }
    for (const r of l.rows) expect(r.top).toBeGreaterThanOrEqual(0);
  });

  it('keeps the 3D hand-off fit within a pixel of every seat', () => {
    for (const curve of [0, 0.5, 1]) {
      const l = layoutSeats(hall(curve) as never, 360);
      const fit = mapFitOf(l.slots, l.size, l.ppm, { x: 0, y: 0 });
      for (const s of l.slots) {
        expect(Math.abs(fit.x0 + fit.ppmX * s.seat.x_m - (s.left + l.size / 2))).toBeLessThan(1);
        expect(Math.abs(fit.y0 + fit.ppmY * s.seat.y_m - (s.top + l.size / 2))).toBeLessThan(1);
      }
    }
  });
});
