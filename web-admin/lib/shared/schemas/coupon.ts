import { z } from 'zod';

/** Coupon codes are stored and compared upper-case: A–Z, 0–9 and "-", 3 to 32 long. */
export const COUPON_CODE_RE = /^[A-Z0-9-]{3,32}$/;
export const CouponCodeSchema = z.string().trim().toUpperCase().regex(COUPON_CODE_RE);

export const CouponKindSchema = z.enum(['percent', 'fixed']);
export type CouponKind = z.infer<typeof CouponKindSchema>;

/** Why a typed coupon does not apply. Also the `error` of a refused booking. */
export const CouponErrorSchema = z.enum([
  'coupon_not_found',
  'coupon_disabled',
  'coupon_expired',
  'coupon_used_up',
  'coupon_already_used',
  'coupon_login_required',
]);
export type CouponError = z.infer<typeof CouponErrorSchema>;
