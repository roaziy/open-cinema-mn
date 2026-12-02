import { and, eq, gt, inArray, or, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { bookings, coupons, loyaltyEntries, seatHolds, seats, showtimes } from '../db/schema';
import { badRequest, conflict, notFound } from '../lib/errors';
import {
  type CouponError,
  couponDiscount,
  type PriceQuote,
  type PriceQuoteBody,
  pointsCap,
  seatPrice,
} from '../shared';
import type { Tx } from './holds';

export type Priced = PriceQuote & { couponId: string | null };

type PriceInput = {
  userId: string;
  isGuest: boolean;
  seatIds: string[];
  prices: { priceStandard: number; pricePremium: number };
  couponCode?: string;
  usePoints?: boolean;
  now: Date;
  /** Booking creation: serialise coupon uses and this user's point reservations. */
  lock?: boolean;
};

/** A use of a coupon: a paid order, or an unpaid one that can still be paid (until the sweeper expires it). */
const liveUse = () => or(eq(bookings.status, 'paid'), eq(bookings.status, 'pending'));

type CouponRow = typeof coupons.$inferSelect;

async function checkCoupon(
  tx: Db | Tx,
  a: PriceInput,
  code: string,
): Promise<{ coupon: CouponRow } | { error: CouponError }> {
  if (a.isGuest) return { error: 'coupon_login_required' };
  const q = tx.select().from(coupons).where(eq(coupons.code, code)).limit(1);
  const [c] = await (a.lock ? q.for('update') : q);
  if (!c) return { error: 'coupon_not_found' };
  if (c.disabledAt) return { error: 'coupon_disabled' };
  if (c.expiresAt && c.expiresAt <= a.now) return { error: 'coupon_expired' };
  const [uses] = await tx
    .select({
      all: sql<number>`count(*)::int`,
      mine: sql<number>`(count(*) filter (where ${bookings.userId} = ${a.userId}))::int`,
    })
    .from(bookings)
    .where(and(eq(bookings.couponId, c.id), liveUse()));
  if (c.maxUses !== null && (uses?.all ?? 0) >= c.maxUses) {
    return { error: 'coupon_used_up' };
  }
  if ((uses?.mine ?? 0) >= c.perUserLimit) return { error: 'coupon_already_used' };
  return { coupon: c };
}

async function pointsBalance(tx: Db | Tx, userId: string) {
  const [sum] = await tx
    .select({ total: sql<number>`coalesce(sum(${loyaltyEntries.points}), 0)::int` })
    .from(loyaltyEntries)
    .where(eq(loyaltyEntries.userId, userId));
  // Points other unpaid orders of this user will spend once paid.
  const [held] = await tx
    .select({ n: sql<number>`coalesce(sum(${bookings.pointsUsed}), 0)::int` })
    .from(bookings)
    .where(and(eq(bookings.userId, userId), eq(bookings.status, 'pending')));
  const balance = Math.max(0, sum?.total ?? 0);
  return { balance, available: Math.max(0, balance - (held?.n ?? 0)) };
}

/** The one price calculation: quote and booking creation both run it. */
export async function priceOrder(tx: Db | Tx, a: PriceInput): Promise<Priced> {
  const kinds = await tx
    .select({ kind: seats.kind })
    .from(seats)
    .where(inArray(seats.id, a.seatIds));
  const subtotal = kinds.reduce((sum, s) => sum + seatPrice(s.kind, a.prices), 0);

  let couponError: CouponError | null = null;
  let applied: Priced['coupon'] = null;
  let couponId: string | null = null;
  if (a.couponCode) {
    const r = await checkCoupon(tx, a, a.couponCode);
    if ('coupon' in r) {
      const { id, code, kind, value } = r.coupon;
      couponId = id;
      applied = { code, kind, value, discount: couponDiscount({ kind, value }, subtotal) };
    } else couponError = r.error;
  }
  const afterCoupon = subtotal - (applied?.discount ?? 0);

  let points: Priced['points'] = null;
  if (!a.isGuest) {
    if (a.lock && a.usePoints) {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`points:${a.userId}`}, 0))`,
      );
    }
    const { balance, available } = await pointsBalance(tx, a.userId);
    const cap = pointsCap(afterCoupon);
    points = { balance, available, cap, used: a.usePoints ? Math.min(available, cap) : 0 };
  }
  return {
    subtotal,
    coupon: applied,
    couponError,
    points,
    total: afterCoupon - (points?.used ?? 0),
    couponId,
  };
}

/** Prices the caller's live, unbooked holds. 409 `holds_unavailable` when any is not. */
export async function quoteOrder(
  db: Db,
  a: { userId: string; isGuest: boolean; body: PriceQuoteBody; now: Date },
): Promise<PriceQuote> {
  const holdIds = [...new Set(a.body.holdIds)];
  const holds = await db
    .select({ seatId: seatHolds.seatId, showtimeId: seatHolds.showtimeId })
    .from(seatHolds)
    .where(
      and(
        inArray(seatHolds.id, holdIds),
        eq(seatHolds.userId, a.userId),
        gt(seatHolds.expiresAt, a.now),
        sql`${seatHolds.bookingId} is null`,
      ),
    );
  if (holds.length !== holdIds.length) throw conflict('holds_unavailable');
  const showtimeId = (holds[0] as { showtimeId: string }).showtimeId;
  if (holds.some((h) => h.showtimeId !== showtimeId)) throw badRequest('holds_mixed_showtimes');
  const [prices] = await db
    .select({ priceStandard: showtimes.priceStandard, pricePremium: showtimes.pricePremium })
    .from(showtimes)
    .where(eq(showtimes.id, showtimeId));
  if (!prices) throw notFound();
  const { couponId: _, ...quote } = await priceOrder(db, {
    userId: a.userId,
    isGuest: a.isGuest,
    now: a.now,
    couponCode: a.body.couponCode,
    usePoints: a.body.usePoints,
    seatIds: holds.map((h) => h.seatId),
    prices,
  });
  return quote;
}
