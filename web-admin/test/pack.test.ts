import { describe, expect, it } from 'vitest';
import { packCircles } from '@/lib/pack';

describe('packCircles', () => {
  const cases: [number[], number, number][] = [
    [[44, 30, 24, 18, 16], 240, 150],
    [[70], 240, 150],
    [[20, 20, 20, 20, 20], 240, 150],
    [[], 240, 150],
  ];

  it.each(cases)('keeps %j apart and inside %i×%i', (radii, w, h) => {
    const out = packCircles(radii, w, h);
    expect(out.map((c) => c.r)).toEqual(radii);
    for (const [i, a] of out.entries()) {
      expect(a.x - a.r).toBeGreaterThanOrEqual(-0.5);
      expect(a.y - a.r).toBeGreaterThanOrEqual(-0.5);
      expect(a.x + a.r).toBeLessThanOrEqual(w + 0.5);
      expect(a.y + a.r).toBeLessThanOrEqual(h + 0.5);
      for (const b of out.slice(i + 1)) {
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r);
      }
    }
  });
});
