/** Format an integer MNT amount, e.g. 15000 -> "₮15,000". */
export function formatMnt(amount: number): string {
  const n = Math.round(amount);
  const sign = n < 0 ? '-' : '';
  const digits = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}₮${digits}`;
}

/** Bonus points earned per paid MNT (1 point = 1₮ of future value). */
export const POINTS_RATE = 0.01;

/** Points a booking that paid `total` MNT earns: floor(total x 1%). Exact for whole-MNT totals. */
export function pointsFor(total: number): number {
  return Math.floor(Math.round(total * POINTS_RATE * 100) / 100);
}

/** One bonus point pays this many MNT at checkout. */
export const POINT_VALUE_MNT = 1;

/** Points may pay at most this share of an order's amount after its coupon. */
export const POINTS_MAX_SHARE = 0.5;

/** Most points an order of `amount` MNT (after its coupon) may use. */
export function pointsCap(amount: number): number {
  return Math.max(0, Math.floor((amount * POINTS_MAX_SHARE) / POINT_VALUE_MNT));
}

/** What a coupon takes off `subtotal`: never more than the subtotal, whole MNT, rounded down. */
export function couponDiscount(
  coupon: { kind: 'percent' | 'fixed'; value: number },
  subtotal: number,
): number {
  const raw =
    coupon.kind === 'percent' ? Math.floor((subtotal * coupon.value) / 100) : coupon.value;
  return Math.max(0, Math.min(subtotal, raw));
}
