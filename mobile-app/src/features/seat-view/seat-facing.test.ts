import { describe, expect, it } from 'vitest';
import { generateSeats } from '@/shared';
import { seatYaws } from './seat-facing';

const hall = (curveM: number) =>
  generateSeats({
    rows: 4,
    seatsPerRow: 11,
    aisleAfter: [],
    seatPitchM: 0.55,
    rowSpacingM: 1.1,
    firstRowDistanceM: 4.5,
    risePerRowM: 0.2,
    curveM,
  });

describe('seatYaws', () => {
  it('is exactly 0 on straight rows and for a lone seat', () => {
    expect(seatYaws(hall(0)).every((y) => y === 0)).toBe(true);
    expect(seatYaws([{ rowLabel: 'A', x_m: 3, y_m: 5 }])).toEqual([0]);
  });

  it('turns a curved row inward: mirrored, largest at the ends, about 0 in the middle', () => {
    const seats = hall(0.5);
    const yaws = seatYaws(seats);
    const row = seats
      .map((s, i) => ({ s, y: yaws[i] as number }))
      .filter((e) => e.s.rowLabel === 'A');
    const ys = row.map((e) => e.y);
    expect(ys[5]).toBeCloseTo(0, 6);
    for (let i = 0; i < 5; i++)
      expect((ys[i] as number) + (ys[10 - i] as number)).toBeCloseTo(0, 6);
    // right side positive (toward -x, the arc's centre), left side negative
    expect(ys[10]).toBeGreaterThan(0.05);
    expect(ys[0]).toBeLessThan(-0.05);
    expect(Math.abs(ys[10] as number)).toBeGreaterThan(Math.abs(ys[8] as number));
  });
});
