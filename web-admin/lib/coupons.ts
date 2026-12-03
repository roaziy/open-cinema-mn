import { type AdminCoupon, formatMnt } from '@/lib/shared';

export type CouponStatus = 'active' | 'disabled' | 'expired' | 'used_up';

export const STATUS_LABEL: Record<CouponStatus, string> = {
  active: 'Идэвхтэй',
  disabled: 'Идэвхгүй',
  expired: 'Дууссан',
  used_up: 'Дүүрсэн',
};

type StatusInput = Pick<AdminCoupon, 'disabledAt' | 'expiresAt' | 'maxUses' | 'uses'>;

export function couponStatus(c: StatusInput, now: Date = new Date()): CouponStatus {
  if (c.disabledAt) return 'disabled';
  if (c.expiresAt && Date.parse(c.expiresAt) <= now.getTime()) return 'expired';
  if (c.maxUses !== null && c.uses >= c.maxUses) return 'used_up';
  return 'active';
}

/** "15%" or "₮5,000". */
export const couponValue = (c: Pick<AdminCoupon, 'kind' | 'value'>): string =>
  c.kind === 'percent' ? `${c.value}%` : formatMnt(c.value);

/** "3 / 100" or "3 / ∞". */
export const couponUses = (c: Pick<AdminCoupon, 'uses' | 'maxUses'>): string =>
  `${c.uses} / ${c.maxUses ?? '∞'}`;
