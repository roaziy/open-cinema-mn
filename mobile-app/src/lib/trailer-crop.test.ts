import { describe, expect, it } from 'vitest';
import { coverPicture, SCOPE } from './trailer-crop';

describe('coverPicture', () => {
  it('sizes a scope picture to cover a tall banner, centred', () => {
    const p = coverPicture(SCOPE, 402, 603);
    expect(p.width).toBe(1447); // 603 × 2.4
    expect(p.left).toBe(Math.round(201 - 1447 / 2));
    // The picture's top and bottom edges sit on the banner's (within rounding).
    expect(Math.abs(p.top + SCOPE.y * p.height)).toBeLessThanOrEqual(1);
    expect(Math.abs(p.top + (SCOPE.y + SCOPE.h) * p.height - 603)).toBeLessThanOrEqual(1);
  });

  it('zooms past windowbox bars on every side', () => {
    const box = { x: 0.097, y: 0.2, w: 0.806, h: 0.6 };
    const p = coverPicture(box, 402, 603);
    const top = p.top + box.y * p.height;
    const bottom = p.top + (box.y + box.h) * p.height;
    const left = p.left + box.x * p.width;
    const right = p.left + (box.x + box.w) * p.width;
    expect(top).toBeLessThanOrEqual(1);
    expect(bottom).toBeGreaterThanOrEqual(602);
    expect(left).toBeLessThanOrEqual(1);
    expect(right).toBeGreaterThanOrEqual(401);
  });

  it('covers a wide, short banner by width', () => {
    const p = coverPicture({ x: 0, y: 0, w: 1, h: 1 }, 400, 100);
    expect(p.width).toBe(400);
    expect(p.height).toBe(225);
  });
});
