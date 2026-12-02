import { and, eq, sql } from 'drizzle-orm';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../src/db/client';
import {
  bookings,
  branches,
  coupons,
  halls,
  loyaltyEntries,
  movies,
  payments,
  seatHolds,
  seats,
  showtimes,
  staffAccounts,
  tickets,
  users,
} from '../src/db/schema';
import { SeatHub } from '../src/lib/seat-hub';
import { signAccessToken } from '../src/lib/tokens';
import { MockPaymentProvider } from '../src/payments/mock';
import { confirmBooking, createBooking, refundOwed } from '../src/services/bookings';
import { createHolds } from '../src/services/holds';
import { buildReport } from '../src/services/reports';
import { HOLD_TTL_MS } from '../src/shared';
import { fakeMessages, fixedClock, makeTestApp, one, resetDb } from './helpers';

const MIN = 60_000;

async function fixture(clock: () => Date) {
  const b = one(
    (await db.insert(branches).values({ name: 'B', address: 'a', lat: 0, lng: 0 }).returning())[0],
  );
  const h = one(
    (
      await db
        .insert(halls)
        .values({ branchId: b.id, name: 'H1', screenWidthM: 10, screenHeightM: 5, screenXM: 5 })
        .returning()
    )[0],
  );
  const rows = await db
    .insert(seats)
    .values(
      Array.from({ length: 6 }, (_, i) => ({
        hallId: h.id,
        rowLabel: 'A',
        number: i + 1,
        xM: i,
        yM: 1,
        kind: 'standard' as const,
      })),
    )
    .returning();
  const m = one(
    (
      await db
        .insert(movies)
        .values({
          title: 'Movie',
          durationMin: 90,
          ageRating: 'PG-13',
          posterUrl: 'p',
          status: 'now',
          releaseDate: '2026-11-01',
        })
        .returning()
    )[0],
  );
  const show = one(
    (
      await db
        .insert(showtimes)
        .values({
          movieId: m.id,
          hallId: h.id,
          startsAt: new Date('2026-11-08T11:00:00Z'),
          priceStandard: 10000,
          pricePremium: 15000,
        })
        .returning()
    )[0],
  );
  const user = async (v: Partial<typeof users.$inferInsert>) => {
    const u = one(
      (
        await db
          .insert(users)
          .values({ role: 'customer', emailVerifiedAt: clock(), ...v })
          .returning()
      )[0],
    );
    return { id: u.id, auth: `Bearer ${await signAccessToken(u, clock())}` };
  };
  const admin = one(
    (
      await db
        .insert(staffAccounts)
        .values({ role: 'admin', name: 'A', email: 'a@x.mn' })
        .returning()
    )[0],
  );
  return {
    show,
    hallId: h.id,
    branchId: b.id,
    seatId: (n: number) => one(rows.find((s) => s.number === n)).id,
    user,
    alice: await user({ phone: '+97699000001', email: 'alice@x.mn' }),
    bob: await user({ phone: '+97699000002', email: 'bob@x.mn' }),
    guest: await user({ role: 'guest', emailVerifiedAt: null }),
    adminAuth: `Bearer ${await signAccessToken({ id: admin.id, role: 'admin' }, clock())}`,
  };
}
type F = Awaited<ReturnType<typeof fixture>>;

function setup() {
  const clock = fixedClock('2026-11-08T04:00:00Z');
  const messages = fakeMessages();
  const payments = new MockPaymentProvider(db, clock);
  const deps = { db, clock, seatHub: new SeatHub(), messages, payments };
  return { clock, messages, deps, app: makeTestApp(deps) };
}
type S = ReturnType<typeof setup>;

const hold = async (s: S, f: F, userId: string, ...nums: number[]) => {
  const r = await createHolds(db, {
    showtimeId: f.show.id,
    seatIds: nums.map(f.seatId),
    userId,
    now: s.clock(),
  });
  return r.holds.map((x) => x.id);
};

const key = () => crypto.randomUUID();
const mkCoupon = async (v: Partial<typeof coupons.$inferInsert> = {}) =>
  one(
    (
      await db
        .insert(coupons)
        .values({ code: 'SALE', kind: 'percent', value: 10, maxUses: null, ...v })
        .returning()
    )[0],
  );

const book = (
  s: S,
  auth: string,
  body: { holdIds: string[]; couponCode?: string; usePoints?: boolean; contactEmail?: string },
) =>
  request(s.app)
    .post('/v1/bookings')
    .set('Authorization', auth)
    .send({ idempotencyKey: key(), ...body });

const quote = (
  s: S,
  auth: string,
  body: { holdIds: string[]; couponCode?: string; usePoints?: boolean },
) => request(s.app).post('/v1/bookings/quote').set('Authorization', auth).send(body);

const payIt = async (s: S, auth: string, id: string) => {
  await request(s.app).post(`/v1/bookings/${id}/mock-pay`).set('Authorization', auth).expect(200);
};

const giveSpend = (userId: string, points: number) =>
  db.insert(loyaltyEntries).values({ userId, points, kind: 'earn' });

beforeEach(async () => {
  await resetDb();
});

describe('coupon math', () => {
  it('percent floors, fixed is capped at the subtotal', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    await mkCoupon({ code: 'P15', kind: 'percent', value: 15, perUserLimit: 5 });
    await mkCoupon({ code: 'BIG', kind: 'fixed', value: 999999, perUserLimit: 5 });
    const ids = await hold(s, f, f.alice.id, 1, 2, 3); // 30000
    const p = await quote(s, f.alice.auth, { holdIds: ids, couponCode: 'p15' }).expect(200);
    expect(p.body).toMatchObject({ subtotal: 30000, couponError: null, total: 25500 });
    expect(p.body.coupon).toMatchObject({ code: 'P15', kind: 'percent', discount: 4500 });
    const big = await quote(s, f.alice.auth, { holdIds: ids, couponCode: 'BIG' }).expect(200);
    expect(big.body.coupon.discount).toBe(30000);
    expect(big.body.total).toBe(0);
  });

  it('stores the split on the booking and shows it in the view and the public ticket', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    await mkCoupon({ kind: 'fixed', value: 3000 });
    const ids = await hold(s, f, f.alice.id, 1, 2); // 20000
    const res = await book(s, f.alice.auth, { holdIds: ids, couponCode: 'SALE' }).expect(200);
    expect(res.body).toMatchObject({
      subtotal: 20000,
      couponCode: 'SALE',
      couponDiscount: 3000,
      pointsUsed: 0,
      total: 17000,
    });
    expect(one((await db.select().from(payments))[0]).amount).toBe(17000);
    await payIt(s, f.alice.auth, res.body.id);
    const mail = s.messages.sent.at(-1);
    expect(mail?.body).toContain('SALE');
    expect(mail?.body).toContain('Үнэ');
  });
});

describe('coupon errors', () => {
  const code = async (s: S, f: F, couponCode: string, auth = f.alice.auth, uid = f.alice.id) => {
    const ids = await hold(s, f, uid, 6);
    const q = await quote(s, auth, { holdIds: ids, couponCode }).expect(200);
    const b = await book(s, auth, { holdIds: ids, couponCode, contactEmail: 'g@x.mn' });
    return { quoteError: q.body.couponError, status: b.status, error: b.body.error };
  };

  it('not found, disabled, expired', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    await mkCoupon({ code: 'OFF', disabledAt: new Date() });
    await mkCoupon({ code: 'OLD', expiresAt: s.clock() });
    expect(await code(s, f, 'NOPE')).toEqual({
      quoteError: 'coupon_not_found',
      status: 409,
      error: 'coupon_not_found',
    });
    expect(await code(s, f, 'OFF')).toMatchObject({
      quoteError: 'coupon_disabled',
      error: 'coupon_disabled',
    });
    expect(await code(s, f, 'OLD')).toMatchObject({
      quoteError: 'coupon_expired',
      error: 'coupon_expired',
    });
  });

  it('guests need to sign in', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    await mkCoupon();
    expect(await code(s, f, 'SALE', f.guest.auth, f.guest.id)).toMatchObject({
      quoteError: 'coupon_login_required',
      error: 'coupon_login_required',
    });
  });

  it('per-user limit counts paid and pending, not expired or failed', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    const c = await mkCoupon();
    const first = await book(s, f.alice.auth, {
      holdIds: await hold(s, f, f.alice.id, 1),
      couponCode: 'SALE',
    }).expect(200);
    expect(await code(s, f, 'SALE')).toMatchObject({
      quoteError: 'coupon_already_used',
      error: 'coupon_already_used',
    });
    // Another customer is not affected.
    const bobIds = await hold(s, f, f.bob.id, 4);
    await book(s, f.bob.auth, { holdIds: bobIds, couponCode: 'SALE' }).expect(200);
    // Cancelled (expired) order stops counting.
    await request(s.app)
      .post(`/v1/bookings/${first.body.id}/cancel`)
      .set('Authorization', f.alice.auth)
      .expect(200);
    const again = await book(s, f.alice.auth, {
      holdIds: await hold(s, f, f.alice.id, 2),
      couponCode: 'SALE',
    });
    expect(again.status).toBe(200);
    // A failed order stops counting too.
    await db.update(bookings).set({ status: 'failed' }).where(eq(bookings.id, again.body.id));
    const third = await book(s, f.alice.auth, {
      holdIds: await hold(s, f, f.alice.id, 3),
      couponCode: 'SALE',
    });
    expect(third.status).toBe(200);
    await payIt(s, f.alice.auth, third.body.id);
    expect(await code(s, f, 'SALE')).toMatchObject({ error: 'coupon_already_used' });
    expect(c.id).toBeTruthy();
  });

  it('max_uses counts pending (even past expires_at) and paid, not expired', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    await mkCoupon({ maxUses: 1 });
    const a = await book(s, f.alice.auth, {
      holdIds: await hold(s, f, f.alice.id, 1),
      couponCode: 'SALE',
    }).expect(200);
    const denied = await book(s, f.bob.auth, {
      holdIds: await hold(s, f, f.bob.id, 2),
      couponCode: 'SALE',
    });
    expect(denied.status).toBe(409);
    expect(denied.body.error).toBe('coupon_used_up');
    // A pending order past its expiry can still be paid, so it keeps the use...
    s.clock.advance(HOLD_TTL_MS + MIN);
    expect(await code(s, f, 'SALE')).toMatchObject({ error: 'coupon_used_up' });
    // ...until the sweeper flips it to expired.
    await db.update(bookings).set({ status: 'expired' }).where(eq(bookings.id, a.body.id));
    const bobIds = await hold(s, f, f.bob.id, 3);
    const b = await book(s, f.bob.auth, { holdIds: bobIds, couponCode: 'SALE' });
    expect(b.status).toBe(200);
    await payIt(s, f.bob.auth, b.body.id);
    s.clock.advance(1);
    const carol = await f.user({ phone: '+97699000003' });
    const c = await book(s, carol.auth, {
      holdIds: await hold(s, f, carol.id, 4),
      couponCode: 'SALE',
    });
    expect(c.body.error).toBe('coupon_used_up');
    expect(a.body.id).toBeTruthy();
  });

  it('two parallel orders cannot exceed max_uses', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    await mkCoupon({ maxUses: 1 });
    const ha = await hold(s, f, f.alice.id, 1);
    const hb = await hold(s, f, f.bob.id, 2);
    const [x, y] = await Promise.all([
      book(s, f.alice.auth, { holdIds: ha, couponCode: 'SALE' }),
      book(s, f.bob.auth, { holdIds: hb, couponCode: 'SALE' }),
    ]);
    expect([x.status, y.status].sort()).toEqual([200, 409]);
    expect([x.body.error, y.body.error].filter(Boolean)).toEqual(['coupon_used_up']);
  });

  it('a bad coupon on a quote is inline, bad holds are 409 holds_unavailable', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    const ids = await hold(s, f, f.alice.id, 1);
    const own = await quote(s, f.alice.auth, { holdIds: ids, couponCode: 'NOPE' });
    expect(own.status).toBe(200);
    expect(own.body).toMatchObject({ coupon: null, couponError: 'coupon_not_found', total: 10000 });
    const stolen = await quote(s, f.bob.auth, { holdIds: ids });
    expect(stolen.status).toBe(409);
    expect(stolen.body.error).toBe('holds_unavailable');
    await quote(s, '', { holdIds: ids }).expect(401);
  });
});

describe('points', () => {
  it('caps at half of the amount after the coupon and deducts only when paid', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    await giveSpend(f.alice.id, 50000);
    await mkCoupon({ kind: 'fixed', value: 4000 });
    const ids = await hold(s, f, f.alice.id, 1, 2); // 20000 - 4000 = 16000, cap 8000
    const q = await quote(s, f.alice.auth, {
      holdIds: ids,
      couponCode: 'SALE',
      usePoints: true,
    }).expect(200);
    expect(q.body.points).toEqual({ balance: 50000, available: 50000, cap: 8000, used: 8000 });
    expect(q.body.total).toBe(8000);
    const b = await book(s, f.alice.auth, {
      holdIds: ids,
      couponCode: 'SALE',
      usePoints: true,
    }).expect(200);
    expect(b.body).toMatchObject({
      subtotal: 20000,
      couponDiscount: 4000,
      pointsUsed: 8000,
      total: 8000,
    });
    const before = await db.select().from(loyaltyEntries).where(eq(loyaltyEntries.kind, 'redeem'));
    expect(before).toHaveLength(0);
    await payIt(s, f.alice.auth, b.body.id);
    const [redeem] = await db
      .select()
      .from(loyaltyEntries)
      .where(eq(loyaltyEntries.kind, 'redeem'));
    expect(redeem).toMatchObject({ points: -8000, bookingId: b.body.id });
    // 1% of the 8000 actually paid is earned.
    const [earn] = await db
      .select()
      .from(loyaltyEntries)
      .where(and(eq(loyaltyEntries.kind, 'earn'), eq(loyaltyEntries.bookingId, b.body.id)));
    expect(earn?.points).toBe(80);
  });

  it('available excludes points other pending orders will spend', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    await giveSpend(f.alice.id, 6000);
    const first = await book(s, f.alice.auth, {
      holdIds: await hold(s, f, f.alice.id, 1, 2),
      usePoints: true,
    }).expect(200);
    expect(first.body.pointsUsed).toBe(6000);
    const q = await quote(s, f.alice.auth, {
      holdIds: await hold(s, f, f.alice.id, 3),
      usePoints: true,
    }).expect(200);
    expect(q.body.points).toMatchObject({ balance: 6000, available: 0, used: 0 });
    // Still reserved past expires_at (it can be paid), free once the sweeper expires it.
    s.clock.advance(HOLD_TTL_MS + MIN);
    const stillHeld = await quote(s, f.alice.auth, {
      holdIds: await hold(s, f, f.alice.id, 4),
      usePoints: true,
    }).expect(200);
    expect(stillHeld.body.points.available).toBe(0);
    await db.update(bookings).set({ status: 'expired' }).where(eq(bookings.id, first.body.id));
    const ids = await hold(s, f, f.alice.id, 4);
    const q2 = await quote(s, f.alice.auth, { holdIds: ids, usePoints: true }).expect(200);
    expect(q2.body.points.available).toBe(6000);
  });

  it('usePoints is ignored for guests (points null)', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    const ids = await hold(s, f, f.guest.id, 1);
    const q = await quote(s, f.guest.auth, { holdIds: ids, usePoints: true }).expect(200);
    expect(q.body.points).toBeNull();
    const b = await book(s, f.guest.auth, {
      holdIds: ids,
      usePoints: true,
      contactEmail: 'g@x.mn',
    }).expect(200);
    expect(b.body.pointsUsed).toBe(0);
  });

  it('does not redeem when the seats were lost, and restores on refund', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    await giveSpend(f.alice.id, 3000);
    // Seats lost: hold vanishes before payment, money is taken, order fails and is refunded.
    const lost = await book(s, f.alice.auth, {
      holdIds: await hold(s, f, f.alice.id, 1),
      usePoints: true,
    }).expect(200);
    await db.delete(seatHolds).where(eq(seatHolds.bookingId, lost.body.id));
    const p = one(
      (await db.select().from(payments).where(eq(payments.bookingId, lost.body.id)))[0],
    );
    await s.deps.payments.markPaid(p.invoiceId);
    await confirmBooking(db, lost.body.id, s.deps);
    expect(
      await db.select().from(loyaltyEntries).where(eq(loyaltyEntries.kind, 'redeem')),
    ).toHaveLength(0);
    expect(
      one((await db.select().from(bookings).where(eq(bookings.id, lost.body.id)))[0]).seatsLost,
    ).toBe(true);

    // Paid then refunded: spent points return, earned points are taken back.
    const ok = await book(s, f.alice.auth, {
      holdIds: await hold(s, f, f.alice.id, 2),
      usePoints: true,
    }).expect(200);
    await payIt(s, f.alice.auth, ok.body.id);
    const spent = ok.body.pointsUsed;
    expect(spent).toBeGreaterThan(0);
    await db.update(bookings).set({ status: 'cancelled' }).where(eq(bookings.id, ok.body.id));
    await refundOwed(db, ok.body.id, s.deps);
    const kinds = await db
      .select({ kind: loyaltyEntries.kind, points: loyaltyEntries.points })
      .from(loyaltyEntries)
      .where(eq(loyaltyEntries.bookingId, ok.body.id));
    expect(kinds).toEqual(
      expect.arrayContaining([
        { kind: 'redeem', points: -spent },
        { kind: 'restore', points: spent },
        { kind: 'earn', points: expect.any(Number) },
        { kind: 'reverse', points: -(kinds.find((k) => k.kind === 'earn')?.points ?? 0) },
      ]),
    );
    // Idempotent.
    await refundOwed(db, ok.body.id, s.deps);
    const [sum] = await db
      .select({ n: sql<number>`sum(points)::int` })
      .from(loyaltyEntries)
      .where(eq(loyaltyEntries.userId, f.alice.id));
    expect(sum?.n).toBe(3000);
  });
});

describe('free orders', () => {
  it('settle in the creating transaction with tickets, no payment row and an email', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    await mkCoupon({ kind: 'percent', value: 100 });
    const ids = await hold(s, f, f.alice.id, 1, 2);
    const res = await book(s, f.alice.auth, { holdIds: ids, couponCode: 'SALE' }).expect(200);
    expect(res.body).toMatchObject({
      status: 'paid',
      total: 0,
      subtotal: 20000,
      couponDiscount: 20000,
      invoice: null,
    });
    expect(res.body.ticketIds).toHaveLength(2);
    expect(await db.select().from(payments)).toHaveLength(0);
    expect(await db.select().from(seatHolds)).toHaveLength(0);
    expect(await db.select().from(tickets)).toHaveLength(2);
    expect(one((await db.select().from(bookings))[0]).paidAt).not.toBeNull();
    expect(s.messages.sent.some((m) => m.channel === 'email')).toBe(true);
    // Retrying with the same key returns the same order and sends nothing more.
    const sent = s.messages.sent.length;
    const k = key();
    const bobIds = await hold(s, f, f.bob.id, 3);
    const first = await createBooking(db, s.deps, {
      userId: f.bob.id,
      isGuest: false,
      body: { holdIds: bobIds, idempotencyKey: k, couponCode: 'SALE' },
    });
    const emails = s.messages.sent.length;
    expect(emails).toBe(sent + 1);
    const again = await createBooking(db, s.deps, {
      userId: f.bob.id,
      isGuest: false,
      body: { holdIds: bobIds, idempotencyKey: k, couponCode: 'SALE' },
    });
    expect(again).toBe(first);
    expect(s.messages.sent.length).toBe(emails);
  });
});

describe('admin coupons', () => {
  const adminReq = (s: S, f: F) => ({
    list: () => request(s.app).get('/v1/admin/coupons').set('Authorization', f.adminAuth),
    create: (b: object) =>
      request(s.app).post('/v1/admin/coupons').set('Authorization', f.adminAuth).send(b),
    patch: (id: string, b: object) =>
      request(s.app).patch(`/v1/admin/coupons/${id}`).set('Authorization', f.adminAuth).send(b),
  });

  it('creates, lists with usage, disables and re-enables', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    const a = adminReq(s, f);
    const made = await a
      .create({ code: ' spring-1 ', kind: 'fixed', value: 2000, maxUses: 5 })
      .expect(201);
    expect(made.body).toMatchObject({
      code: 'SPRING-1',
      kind: 'fixed',
      value: 2000,
      maxUses: 5,
      perUserLimit: 1,
      uses: 0,
      discountTotal: 0,
      disabledAt: null,
    });
    await a
      .create({ code: 'SPRING-1', kind: 'fixed', value: 1 })
      .expect(409, { error: 'coupon_code_taken' });
    await a.create({ code: 'BAD', kind: 'percent', value: 101 }).expect(400);

    const ids = await hold(s, f, f.alice.id, 1);
    const b = await book(s, f.alice.auth, { holdIds: ids, couponCode: 'SPRING-1' }).expect(200);
    let list = await a.list().expect(200);
    expect(list.body[0]).toMatchObject({ code: 'SPRING-1', uses: 0 }); // pending is not a use yet
    await payIt(s, f.alice.auth, b.body.id);
    list = await a.list().expect(200);
    expect(list.body[0]).toMatchObject({ uses: 1, discountTotal: 2000 });

    const off = await a.patch(made.body.id, { disabled: true }).expect(200);
    expect(off.body.disabledAt).not.toBeNull();
    const q = await quote(s, f.bob.auth, {
      holdIds: await hold(s, f, f.bob.id, 2),
      couponCode: 'SPRING-1',
    });
    expect(q.body.couponError).toBe('coupon_disabled');
    const on = await a.patch(made.body.id, { disabled: false }).expect(200);
    expect(on.body.disabledAt).toBeNull();
    await a.patch(crypto.randomUUID(), { disabled: true }).expect(404);
  });

  it('is admin only', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    await request(s.app).get('/v1/admin/coupons').set('Authorization', f.alice.auth).expect(403);
    await request(s.app)
      .post('/v1/admin/coupons')
      .set('Authorization', f.alice.auth)
      .send({ code: 'XYZ', kind: 'fixed', value: 1 })
      .expect(403);
    await request(s.app).get('/v1/admin/coupons').expect(401);
  });
});

describe('report totals', () => {
  it('sums coupon discount and points redeemed over paid orders', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    await giveSpend(f.alice.id, 5000);
    await mkCoupon({ kind: 'fixed', value: 1000 });
    const a = await book(s, f.alice.auth, {
      holdIds: await hold(s, f, f.alice.id, 1, 2),
      couponCode: 'SALE',
      usePoints: true,
    }).expect(200);
    await payIt(s, f.alice.auth, a.body.id);
    // A pending order does not count.
    await book(s, f.bob.auth, { holdIds: await hold(s, f, f.bob.id, 3) }).expect(200);
    const r = await buildReport(db, { from: '2026-11-08', to: '2026-11-08' });
    expect(r.totals).toMatchObject({
      couponDiscount: 1000,
      pointsRedeemed: a.body.pointsUsed,
      revenue: a.body.total,
    });
    expect(a.body.pointsUsed).toBeGreaterThan(0);
  });
});

describe('hold hand-over at sign-in', () => {
  const signIn = async (s: S, body: object, bearer?: string) => {
    const target = '99112045';
    await request(s.app)
      .post('/v1/auth/otp/request')
      .send({ channel: 'sms', target, ...body })
      .expect(204);
    const sms = s.messages.sent.at(-1)?.body.match(/\d{6}/)?.[0] ?? '';
    const req = request(s.app).post('/v1/auth/otp/verify');
    if (bearer) req.set('Authorization', bearer);
    const res = await req.send({ channel: 'sms', target, code: sms, ...body });
    expect(res.status).toBe(200);
    return res;
  };

  it('moves live unbooked holds to the customer and refreshes the timer', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    const ids = await hold(s, f, f.guest.id, 1, 2);
    s.clock.advance(6 * MIN);
    const res = await signIn(s, {}, f.guest.auth);
    const rows = await db.select().from(seatHolds);
    expect(rows).toHaveLength(2);
    expect(rows.every((h) => h.userId === res.body.user.id)).toBe(true);
    expect(rows.map((h) => h.id).sort()).toEqual([...ids].sort());
    expect(rows[0]?.expiresAt.getTime()).toBe(s.clock().getTime() + HOLD_TTL_MS);
  });

  it('never shortens a timer, leaves booking-linked holds, ignores bad bearers and staff', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    const linked = await hold(s, f, f.guest.id, 1);
    await book(s, f.guest.auth, { holdIds: linked, contactEmail: 'g@x.mn' }).expect(200);
    const free = await hold(s, f, f.guest.id, 2);
    const res = await signIn(s, {}, f.guest.auth);
    const rows = await db.select().from(seatHolds);
    expect(rows.find((h) => h.id === linked[0])?.userId).toBe(f.guest.id);
    expect(rows.find((h) => h.id === free[0])?.userId).toBe(res.body.user.id);

    // Customer / garbage bearer: login works, nothing moves.
    await db
      .update(seatHolds)
      .set({ userId: f.guest.id })
      .where(eq(seatHolds.id, free[0] as string));
    s.clock.advance(61_000);
    await signIn(s, {}, 'Bearer nope');
    await signIn(s, {}, f.bob.auth);
    expect(
      one(
        (
          await db
            .select()
            .from(seatHolds)
            .where(eq(seatHolds.id, free[0] as string))
        )[0],
      ).userId,
    ).toBe(f.guest.id);

    // Staff sign-in never hands over.
    await db
      .insert(staffAccounts)
      .values({ role: 'staff', phone: '+97688000001', name: 'S', branchId: f.branchId });
    s.clock.advance(61_000);
    const target = '88000001';
    const sentBefore = s.messages.sent.length;
    await request(s.app)
      .post('/v1/auth/otp/request')
      .send({ channel: 'sms', target, as: 'staff' })
      .expect(204);
    // The staff code is sent in the background.
    await vi.waitFor(() => expect(s.messages.sent.length).toBe(sentBefore + 1));
    const code = s.messages.sent.at(-1)?.body.match(/\d{6}/)?.[0] ?? '';
    await request(s.app)
      .post('/v1/auth/otp/verify')
      .set('Authorization', f.guest.auth)
      .send({ channel: 'sms', target, code, as: 'staff' })
      .expect(200);
    expect(
      one(
        (
          await db
            .select()
            .from(seatHolds)
            .where(eq(seatHolds.id, free[0] as string))
        )[0],
      ).userId,
    ).toBe(f.guest.id);
  });
});

describe('cancel and mock-fail', () => {
  it('cancel keeps the seats held with the same expiry and allows a new order', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    const ids = await hold(s, f, f.alice.id, 1, 2);
    const before = await db.select().from(seatHolds);
    const made = await book(s, f.alice.auth, { holdIds: ids }).expect(200);
    s.clock.advance(2 * MIN);
    const res = await request(s.app)
      .post(`/v1/bookings/${made.body.id}/cancel`)
      .set('Authorization', f.alice.auth)
      .expect(200);
    expect(res.body.status).toBe('expired');
    const after = await db.select().from(seatHolds);
    expect(after.every((h) => h.bookingId === null && h.userId === f.alice.id)).toBe(true);
    expect(after.map((h) => h.expiresAt.getTime()).sort()).toEqual(
      before.map((h) => h.expiresAt.getTime()).sort(),
    );
    const again = await book(s, f.alice.auth, { holdIds: ids }).expect(200);
    expect(again.body.id).not.toBe(made.body.id);
    expect(again.body.status).toBe('pending');
  });

  it('refuses someone else and non-pending orders', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    const made = await book(s, f.alice.auth, { holdIds: await hold(s, f, f.alice.id, 1) }).expect(
      200,
    );
    await request(s.app)
      .post(`/v1/bookings/${made.body.id}/cancel`)
      .set('Authorization', f.bob.auth)
      .expect(404);
    await payIt(s, f.alice.auth, made.body.id);
    const res = await request(s.app)
      .post(`/v1/bookings/${made.body.id}/cancel`)
      .set('Authorization', f.alice.auth);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('booking_not_pending');
  });

  it('a late payment of a cancelled order ends failed, seats lost and refunded', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    const made = await book(s, f.alice.auth, { holdIds: await hold(s, f, f.alice.id, 1) }).expect(
      200,
    );
    await request(s.app)
      .post(`/v1/bookings/${made.body.id}/cancel`)
      .set('Authorization', f.alice.auth)
      .expect(200);
    const p = one((await db.select().from(payments))[0]);
    await s.deps.payments.markPaid(p.invoiceId);
    await confirmBooking(db, made.body.id, s.deps);
    const b = one((await db.select().from(bookings).where(eq(bookings.id, made.body.id)))[0]);
    expect(b).toMatchObject({ status: 'failed', seatsLost: true });
    expect(await db.select().from(tickets)).toHaveLength(0);
    expect(one((await db.select().from(payments))[0]).status).toBe('refunded');
  });

  it('mock-fail frees the seats and marks the order failed', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    const made = await book(s, f.alice.auth, { holdIds: await hold(s, f, f.alice.id, 1) }).expect(
      200,
    );
    const res = await request(s.app)
      .post(`/v1/bookings/${made.body.id}/mock-fail`)
      .set('Authorization', f.alice.auth)
      .expect(200);
    expect(res.body.status).toBe('failed');
    expect(await db.select().from(seatHolds)).toHaveLength(0);
    expect(await db.select().from(loyaltyEntries)).toHaveLength(0);
    await request(s.app)
      .post(`/v1/bookings/${made.body.id}/mock-fail`)
      .set('Authorization', f.alice.auth)
      .expect(409);
  });
});

// createBooking is also callable directly (no HTTP layer): the same errors surface as AppError.
describe('createBooking service', () => {
  it('throws the coupon code as the error', async () => {
    const s = setup();
    const f = await fixture(s.clock);
    const ids = await hold(s, f, f.alice.id, 1);
    await expect(
      createBooking(db, s.deps, {
        userId: f.alice.id,
        isGuest: false,
        body: { holdIds: ids, idempotencyKey: key(), couponCode: 'NOPE' },
      }),
    ).rejects.toMatchObject({ status: 409, code: 'coupon_not_found' });
  });
});
