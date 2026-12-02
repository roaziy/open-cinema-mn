import { describe, expect, it } from 'vitest';
import { couponStatus, couponUses, couponValue } from '../lib/coupons';

const base = { disabledAt: null, expiresAt: null, maxUses: null, uses: 0 };
const now = new Date('2026-12-02T00:00:00Z');

describe('coupon labels', () => {
  it('shows value and uses', () => {
    expect(couponValue({ kind: 'percent', value: 15 })).toBe('15%');
    expect(couponValue({ kind: 'fixed', value: 5000 })).toBe('₮5,000');
    expect(couponUses({ uses: 3, maxUses: 100 })).toBe('3 / 100');
    expect(couponUses({ uses: 3, maxUses: null })).toBe('3 / ∞');
  });

  it('picks the status', () => {
    expect(couponStatus(base, now)).toBe('active');
    expect(couponStatus({ ...base, disabledAt: '2026-11-01T00:00:00Z' }, now)).toBe('disabled');
    expect(couponStatus({ ...base, expiresAt: '2026-12-01T00:00:00Z' }, now)).toBe('expired');
    expect(couponStatus({ ...base, expiresAt: '2026-12-03T00:00:00Z' }, now)).toBe('active');
    expect(couponStatus({ ...base, maxUses: 2, uses: 2 }, now)).toBe('used_up');
  });
});
