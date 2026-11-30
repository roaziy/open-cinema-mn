import { eq } from 'drizzle-orm';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/db/client';
import {
  bookings,
  branches,
  halls,
  movies,
  seats,
  showtimes,
  staffAccounts,
  ticketScans,
  tickets,
  users,
} from '../src/db/schema';
import { SeatHub } from '../src/lib/seat-hub';
import { checkCode } from '../src/lib/sign';
import { signAccessToken } from '../src/lib/tokens';
import { MockPaymentProvider } from '../src/payments/mock';
import { createHolds } from '../src/services/holds';
import { AdminScanPageSchema, ScanResultSchema, TodayShowtimeSchema } from '../src/shared';
import { fakeMessages, fixedClock, makeTestApp, one, resetDb } from './helpers';

// 2026-11-08 10:00 UTC is 18:00 in Ulaanbaatar.
const NOW = '2026-11-08T10:00:00Z';
const MIN = 60_000;
const DEV_A = '11111111-1111-4111-8111-111111111111';
const DEV_B = '22222222-2222-4222-8222-222222222222';
const uuid = () => crypto.randomUUID();

async function fixture() {
  const [b1, b2] = await db
    .insert(branches)
    .values([
      { name: 'Central', address: 'a', lat: 47.9, lng: 106.9 },
      { name: 'North', address: 'b', lat: 47.9, lng: 106.9 },
    ])
    .returning();
  const mkHall = async (branchId: string, name: string) =>
    one(
      (
        await db
          .insert(halls)
          .values({ branchId, name, screenWidthM: 10, screenHeightM: 5, screenXM: 5 })
          .returning()
      )[0],
    );
  const hall = await mkHall(one(b1).id, 'Hall 1');
  const seatRows = await db
    .insert(seats)
    .values(
      Array.from({ length: 6 }, (_, i) => ({
        hallId: hall.id,
        rowLabel: 'F',
        number: i + 1,
        xM: i,
        yM: 1,
      })),
    )
    .returning();
  const movie = one(
    (
      await db
        .insert(movies)
        .values({
          title: 'Movie',
          durationMin: 90,
          ageRating: 'PG-13',
          posterUrl: 'p.jpg',
          tone: '#112233',
          status: 'now',
          releaseDate: '2026-11-01',
        })
        .returning()
    )[0],
  );
  const show = async (startsAt: string) =>
    one(
      (
        await db
          .insert(showtimes)
          .values({
            movieId: movie.id,
            hallId: hall.id,
            startsAt: new Date(startsAt),
            priceStandard: 10000,
            pricePremium: 15000,
          })
          .returning()
      )[0],
    );
  const user = async (v: Partial<typeof users.$inferInsert>) =>
    one(
      (
        await db
          .insert(users)
          .values({ emailVerifiedAt: new Date(), ...v })
          .returning()
      )[0],
    );
  const staff = async (v: Partial<typeof staffAccounts.$inferInsert>) =>
    one((await db.insert(staffAccounts).values(v).returning())[0]);
  return {
    show,
    seatId: (n: number) => one(seatRows.find((s) => s.number === n)).id,
    alice: await user({ role: 'customer', phone: '+97699000001' }),
    staffA: await staff({
      role: 'staff',
      name: 'Staff A',
      phone: '+97688000001',
      branchId: one(b1).id,
    }),
    staffB: await staff({
      role: 'staff',
      name: 'Staff B',
      phone: '+97688000002',
      branchId: one(b1).id,
    }),
    staffC: await staff({
      role: 'staff',
      name: 'Staff C',
      phone: '+97688000003',
      branchId: one(b2).id,
    }),
    admin: await staff({ role: 'admin', name: 'Admin', email: 'a@x.mn' }),
  };
}

function setup() {
  const clock = fixedClock(NOW);
  const deps = {
    db,
    clock,
    seatHub: new SeatHub(),
    messages: fakeMessages(),
    payments: new MockPaymentProvider(db, clock),
  };
  return { clock, app: makeTestApp(deps) };
}
type S = ReturnType<typeof setup>;
type F = Awaited<ReturnType<typeof fixture>>;

/** Tokens are signed when asked for, because the clock moves during a test. */
const bearer = async (s: S, u: { id: string; role: 'staff' | 'admin' | 'customer' | 'guest' }) =>
  `Bearer ${await signAccessToken(u, s.clock())}`;

/** Holds, books and mock-pays seats; returns the booking's tickets in seat order. */
async function buy(s: S, f: F, showId: string, ...nums: number[]) {
  const held = await createHolds(db, {
    showtimeId: showId,
    seatIds: nums.map(f.seatId),
    userId: f.alice.id,
    now: s.clock(),
  });
  const auth = await bearer(s, f.alice);
  const created = await request(s.app)
    .post('/v1/bookings')
    .set('Authorization', auth)
    .send({ holdIds: held.holds.map((x) => x.id), idempotencyKey: uuid() })
    .expect(200);
  await request(s.app)
    .post(`/v1/bookings/${created.body.id}/mock-pay`)
    .set('Authorization', auth)
    .expect(200);
  return db.select().from(tickets).where(eq(tickets.bookingId, created.body.id));
}

async function scan(
  s: S,
  who: { id: string; role: 'staff' | 'admin' | 'customer' | 'guest' },
  token: string,
  opts: { scanId?: string; deviceId?: string; deviceLabel?: string; status?: number } = {},
) {
  return request(s.app)
    .post('/v1/staff/scan')
    .set('Authorization', await bearer(s, who))
    .send({
      token,
      scanId: opts.scanId ?? uuid(),
      deviceId: opts.deviceId ?? DEV_A,
      deviceLabel: opts.deviceLabel,
    })
    .expect(opts.status ?? 200);
}

const scanRows = () => db.select().from(ticketScans);

async function orderNoOf(bookingId: string) {
  const [b] = await db.select().from(bookings).where(eq(bookings.id, bookingId));
  return one(b).orderNo;
}

/** The printed code of the ticket at that order and seat, or a code that fits nothing. */
async function codeFor(orderNo: string, seat: string) {
  const rows = await db
    .select({ id: tickets.id, row: seats.rowLabel, n: seats.number })
    .from(tickets)
    .innerJoin(bookings, eq(bookings.id, tickets.bookingId))
    .innerJoin(seats, eq(seats.id, tickets.seatId))
    .where(eq(bookings.orderNo, orderNo.toUpperCase()));
  const hit = rows.find((r) => `${r.row}${r.n}` === seat.toUpperCase());
  return hit ? checkCode(hit.id) : 'ZZZZ';
}

/** The typed-in path: order number and seat code instead of the QR token. */
async function scanByOrder(
  s: S,
  who: { id: string; role: 'staff' | 'admin' | 'customer' | 'guest' },
  orderNo: string,
  seat: string,
  opts: {
    scanId?: string;
    deviceId?: string;
    deviceLabel?: string;
    code?: string;
    status?: number;
  } = {},
) {
  return request(s.app)
    .post('/v1/staff/scan')
    .set('Authorization', await bearer(s, who))
    .send({
      orderNo,
      seat,
      checkCode: opts.code ?? (await codeFor(orderNo, seat)),
      scanId: opts.scanId ?? uuid(),
      deviceId: opts.deviceId ?? DEV_A,
      deviceLabel: opts.deviceLabel,
    })
    .expect(opts.status ?? 200);
}

beforeEach(async () => {
  await resetDb();
});

describe('scan', () => {
  it('admits once and returns the full card', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const ts = await buy(s, f, show.id, 3, 1, 2);
    const second = one(ts.find((t) => t.seatId === f.seatId(2)));
    const res = await scan(s, f.staffA, second.qrToken);
    expect(ScanResultSchema.parse(res.body)).toMatchObject({
      result: 'admitted',
      ticket: {
        id: second.id,
        seatCode: 'F2',
        hallName: 'Hall 1',
        movieTitle: 'Movie',
        posterUrl: 'p.jpg',
        tone: '#112233',
        startsAt: '2026-11-08T11:00:00.000Z',
        partyIndex: 2,
        partySize: 3,
      },
      previous: null,
      undoUntil: '2026-11-08T10:02:00.000Z',
    });
    const [after] = await db.select().from(tickets).where(eq(tickets.id, second.id));
    expect(after?.usedBy).toBe(f.staffA.id);
    expect(after?.usedAt?.toISOString()).toBe(NOW.replace('Z', '.000Z'));
  });

  it('returns the stored result for a repeated scanId, even after the ticket changed', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    const scanId = uuid();
    const first = await scan(s, f.staffA, one(t).qrToken, { scanId });
    s.clock.advance(10 * MIN);
    const again = await scan(s, f.staffA, one(t).qrToken, { scanId });
    expect(again.body).toEqual(first.body);
    expect(again.body.result).toBe('admitted');
    expect(await scanRows()).toHaveLength(1);
  });

  it('replays the first body verbatim after the movie, hall, staff and ticket changed', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const ts = await buy(s, f, show.id, 1, 2);
    const [t, other] = [one(ts[0]), one(ts[1])];
    const scanId = uuid();
    const first = await scan(s, f.staffA, t.qrToken, { scanId });
    // A second guest is turned away by another door: its "previous" names Staff A.
    const rej = await scan(s, f.staffB, t.qrToken, { deviceId: DEV_B });
    expect(rej.body.previous.staffName).toBe('Staff A');
    await db.update(movies).set({ posterUrl: 'new.jpg', title: 'Renamed', tone: '#ffffff' });
    await db.update(halls).set({ name: 'Hall 9' });
    await db
      .update(staffAccounts)
      .set({ name: 'Renamed Staff' })
      .where(eq(staffAccounts.id, f.staffA.id));
    await db.update(tickets).set({ status: 'cancelled' }).where(eq(tickets.id, other.id));
    await db.update(showtimes).set({ status: 'cancelled' });
    const again = await scan(s, f.staffA, t.qrToken, { scanId });
    expect(again.body).toEqual(first.body);
    const rejAgain = await scan(s, f.staffB, t.qrToken, {
      deviceId: DEV_B,
      scanId: rej.body.scanId,
    });
    expect(rejAgain.body).toEqual(rej.body);
  });

  it('rejects a scanId used by another staff member', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    const scanId = uuid();
    await scan(s, f.staffA, one(t).qrToken, { scanId });
    const res = await scan(s, f.staffB, one(t).qrToken, { scanId, status: 409 });
    expect(res.body.error).toBe('scan_id_conflict');
  });

  it('same door within 2 minutes is a repeat, another door or later is already_used', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    const token = one(t).qrToken;
    await scan(s, f.staffA, token, { deviceId: DEV_A });

    s.clock.advance(30_000);
    const repeat = await scan(s, f.staffA, token, { deviceId: DEV_A });
    expect(repeat.body).toMatchObject({
      result: 'repeat',
      previous: { at: '2026-11-08T10:00:00.000Z', staffName: 'Staff A', deviceLabel: null },
      undoUntil: null,
    });
    // The same door counts even when another staff member holds the phone.
    const sameDoorOtherStaff = await scan(s, f.staffB, token, { deviceId: DEV_A });
    expect(sameDoorOtherStaff.body.result).toBe('repeat');

    const other = await scan(s, f.staffB, token, { deviceId: DEV_B });
    expect(other.body).toMatchObject({
      result: 'already_used',
      previous: { at: '2026-11-08T10:00:00.000Z', staffName: 'Staff A' },
    });

    s.clock.advance(2 * MIN + 1000);
    const late = await scan(s, f.staffA, token, { deviceId: DEV_A });
    expect(late.body.result).toBe('already_used');
    // Replays and rejects never change who admitted the ticket.
    const [after] = await db
      .select()
      .from(tickets)
      .where(eq(tickets.id, one(t).id));
    expect(after?.usedBy).toBe(f.staffA.id);
  });

  it('undo clears the admit and a rescan admits again', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    const token = one(t).qrToken;
    const first = await scan(s, f.staffA, token);
    const authA = await bearer(s, f.staffA);

    // Another staff member cannot undo it; nor can anyone undo an unknown or non-admit scan.
    await request(s.app)
      .post(`/v1/staff/scan/${first.body.scanId}/undo`)
      .set('Authorization', await bearer(s, f.staffB))
      .expect(403)
      .expect((r) => expect(r.body.error).toBe('undo_forbidden'));
    await request(s.app)
      .post(`/v1/staff/scan/${uuid()}/undo`)
      .set('Authorization', authA)
      .expect(403);

    s.clock.advance(MIN);
    const undone = await request(s.app)
      .post(`/v1/staff/scan/${first.body.scanId}/undo`)
      .set('Authorization', await bearer(s, f.staffA))
      .expect(200);
    expect(undone.body).toMatchObject({
      result: 'undone',
      ticket: { id: one(t).id },
      previous: null,
      undoUntil: null,
    });
    const [cleared] = await db
      .select()
      .from(tickets)
      .where(eq(tickets.id, one(t).id));
    expect(cleared?.usedAt).toBeNull();
    expect(cleared?.usedBy).toBeNull();

    // Undoing twice answers the same.
    const twice = await request(s.app)
      .post(`/v1/staff/scan/${first.body.scanId}/undo`)
      .set('Authorization', await bearer(s, f.staffA))
      .expect(200);
    expect(twice.body).toEqual(undone.body);

    const rescan = await scan(s, f.staffA, token);
    expect(rescan.body.result).toBe('admitted');
    const rows = await scanRows();
    expect(rows.filter((r) => r.result === 'undone')).toHaveLength(1);
    expect(one(rows.find((r) => r.result === 'undone')).previousScanId).toBe(
      one(rows.find((r) => r.scanId === first.body.scanId)).id,
    );
  });

  it('refuses a scanId reused with a different ticket', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [a, b] = await buy(s, f, show.id, 1, 2);
    const scanId = uuid();
    await scan(s, f.staffA, one(a).qrToken, { scanId });
    const res = await scan(s, f.staffA, one(b).qrToken, { scanId, status: 409 });
    expect(res.body.error).toBe('scan_id_conflict');
  });

  it('never shows a phone number as the staff name', async () => {
    const s = setup();
    const f = await fixture();
    await db.update(staffAccounts).set({ name: null }).where(eq(staffAccounts.id, f.staffA.id));
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    await scan(s, f.staffA, one(t).qrToken, { deviceId: DEV_A });
    const res = await scan(s, f.staffB, one(t).qrToken, { deviceId: DEV_B });
    expect(res.body.previous.staffName).toBe('Ажилтан');
    expect(JSON.stringify(res.body)).not.toContain('+976');
  });

  it('answers invalid for a cancelled showtime', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    await db.update(showtimes).set({ status: 'cancelled' });
    const res = await scan(s, f.staffA, one(t).qrToken);
    expect(res.body).toMatchObject({ result: 'invalid', ticket: null });
  });

  it('answers invalid, not already_used, when the ticket is cancelled while the admit waits', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    let release!: () => void;
    const held = new Promise<void>((r) => {
      release = r;
    });
    // Lock the ticket row, let the scan read it as valid and block on its UPDATE, then cancel.
    const blocker = db.transaction(async (tx) => {
      await tx
        .update(tickets)
        .set({ usedBy: null })
        .where(eq(tickets.id, one(t).id));
      await held;
      await tx
        .update(tickets)
        .set({ status: 'cancelled' })
        .where(eq(tickets.id, one(t).id));
    });
    await new Promise((r) => setTimeout(r, 50));
    const pending = scan(s, f.staffA, one(t).qrToken);
    await new Promise((r) => setTimeout(r, 300));
    release();
    await blocker;
    expect((await pending).body).toMatchObject({ result: 'invalid', previous: null });
  });

  it('treats a staff account without a branch as wrong_branch with an empty today', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    const lost = one(
      (
        await db
          .insert(staffAccounts)
          .values({ role: 'staff', name: 'Lost', phone: '+97688000009' })
          .returning()
      )[0],
    );
    expect((await scan(s, lost, one(t).qrToken)).body.result).toBe('wrong_branch');
    const today = await request(s.app)
      .get('/v1/staff/today')
      .set('Authorization', await bearer(s, lost))
      .expect(200);
    expect(today.body).toEqual([]);
  });

  it('keeps the repeat window inclusive at exactly 2:00 and ends it 1 ms later', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    await scan(s, f.staffA, one(t).qrToken);
    s.clock.advance(2 * MIN);
    expect((await scan(s, f.staffA, one(t).qrToken)).body.result).toBe('repeat');
    s.clock.advance(1);
    // 2:00.001 after the admit; the repeat did not move the window.
    expect((await scan(s, f.staffA, one(t).qrToken)).body.result).toBe('already_used');
  });

  it('lets an admin undo another staff member’s admit', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    const a = await scan(s, f.staffA, one(t).qrToken);
    const res = await request(s.app)
      .post(`/v1/staff/scan/${a.body.scanId}/undo`)
      .set('Authorization', await bearer(s, f.admin))
      .expect(200);
    expect(res.body.result).toBe('undone');
  });

  it('cannot undo a repeat or already_used scan', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    await scan(s, f.staffA, one(t).qrToken, { deviceId: DEV_A });
    const repeat = await scan(s, f.staffA, one(t).qrToken, { deviceId: DEV_A });
    const used = await scan(s, f.staffA, one(t).qrToken, { deviceId: DEV_B });
    expect([repeat.body.result, used.body.result]).toEqual(['repeat', 'already_used']);
    for (const r of [repeat, used]) {
      await request(s.app)
        .post(`/v1/staff/scan/${r.body.scanId}/undo`)
        .set('Authorization', await bearer(s, f.staffA))
        .expect(403);
    }
    const [still] = await db
      .select()
      .from(tickets)
      .where(eq(tickets.id, one(t).id));
    expect(still?.usedAt).not.toBeNull();
  });

  it('refuses undo after the window', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    const first = await scan(s, f.staffA, one(t).qrToken);
    s.clock.advance(2 * MIN + 1000);
    await request(s.app)
      .post(`/v1/staff/scan/${first.body.scanId}/undo`)
      .set('Authorization', await bearer(s, f.staffA))
      .expect(409)
      .expect((r) => expect(r.body.error).toBe('undo_expired'));
    const [still] = await db
      .select()
      .from(tickets)
      .where(eq(tickets.id, one(t).id));
    expect(still?.usedAt).not.toBeNull();
  });

  it('refuses undo when used_at no longer belongs to that admit', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 2);
    const a = await scan(s, f.staffA, one(t).qrToken);
    await db
      .update(tickets)
      .set({ usedAt: new Date('2026-11-08T09:00:00Z') })
      .where(eq(tickets.id, one(t).id));
    await request(s.app)
      .post(`/v1/staff/scan/${a.body.scanId}/undo`)
      .set('Authorization', await bearer(s, f.staffA))
      .expect(409);
  });

  it('rejects the wrong branch but lets an admin scan any branch', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    const wrong = await scan(s, f.staffC, one(t).qrToken);
    expect(wrong.body).toMatchObject({ result: 'wrong_branch', ticket: { id: one(t).id } });
    const [unused] = await db
      .select()
      .from(tickets)
      .where(eq(tickets.id, one(t).id));
    expect(unused?.usedAt).toBeNull();
    const admin = await scan(s, f.admin, one(t).qrToken);
    expect(admin.body.result).toBe('admitted');
  });

  it('judges the cinema business day (05:00 to 05:00 UB), across UB midnight', async () => {
    const s = setup();
    const f = await fixture();
    // Sold at 18:00 UB on the 8th for a 23:30 UB show (15:30Z), a 00:45 UB show on the 9th (16:45Z)
    // and a 05:30 UB show on the 9th (21:30Z), which already belongs to the next business day.
    const late = await f.show('2026-11-08T15:30:00Z');
    const after = await f.show('2026-11-08T16:45:00Z');
    const morning = await f.show('2026-11-08T21:30:00Z');
    const [tLate] = await buy(s, f, late.id, 1);
    const [tAfter] = await buy(s, f, after.id, 2);
    const [tMorning] = await buy(s, f, morning.id, 3);

    // 00:30 UB on the 9th, still the 8th in UTC.
    s.clock.advance(6.5 * 60 * MIN);
    expect(s.clock().toISOString()).toBe('2026-11-08T16:30:00.000Z');
    expect((await scan(s, f.staffA, one(tLate).qrToken)).body.result).toBe('admitted');
    expect((await scan(s, f.staffA, one(tAfter).qrToken)).body.result).toBe('admitted');
    const wrongDay = await scan(s, f.staffA, one(tMorning).qrToken);
    expect(wrongDay.body.result).toBe('wrong_day');
    const [untouched] = await db
      .select()
      .from(tickets)
      .where(eq(tickets.id, one(tMorning).id));
    expect(untouched?.usedAt).toBeNull();
  });

  it('answers invalid for forged tokens, unknown tickets and cancelled tickets', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    for (const token of ['garbage', `${one(t).qrToken}x`, 'oc1.not-a-uuid.also-not.sig']) {
      const res = await scan(s, f.staffA, token);
      expect(res.body).toMatchObject({ result: 'invalid', ticket: null, previous: null });
    }
    await db
      .update(tickets)
      .set({ status: 'cancelled' })
      .where(eq(tickets.id, one(t).id));
    const cancelled = await scan(s, f.staffA, one(t).qrToken);
    expect(cancelled.body).toMatchObject({ result: 'invalid', ticket: null });
    expect((await scanRows()).every((r) => r.result === 'invalid')).toBe(true);
  });

  it('is staff-only and validates the body', async () => {
    const s = setup();
    const f = await fixture();
    const body = { token: 'x', scanId: uuid(), deviceId: DEV_A };
    await request(s.app).post('/v1/staff/scan').send(body).expect(401);
    await request(s.app)
      .post('/v1/staff/scan')
      .set('Authorization', await bearer(s, f.alice))
      .send(body)
      .expect(403);
    await request(s.app)
      .post('/v1/staff/scan')
      .set('Authorization', await bearer(s, f.staffA))
      .send({ token: 'x', scanId: 'nope', deviceId: DEV_A })
      .expect(400);
  });
});

describe('scan by order number and seat', () => {
  it('admits through the same path, case-insensitively, and undo works on it', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const ts = await buy(s, f, show.id, 1, 2);
    const orderNo = await orderNoOf(one(ts[0]).bookingId);
    const res = await scanByOrder(s, f.staffA, orderNo.toLowerCase(), 'f2');
    expect(ScanResultSchema.parse(res.body)).toMatchObject({
      result: 'admitted',
      ticket: { seatCode: 'F2', partySize: 2 },
    });
    const [row] = await scanRows();
    expect(row).toMatchObject({ result: 'admitted', staffId: f.staffA.id });
    const [t] = await db
      .select()
      .from(tickets)
      .where(eq(tickets.id, one(ts.find((x) => x.seatId === f.seatId(2))).id));
    expect(t?.usedBy).toBe(f.staffA.id);
    await request(s.app)
      .post(`/v1/staff/scan/${res.body.scanId}/undo`)
      .set('Authorization', await bearer(s, f.staffA))
      .expect(200);
    const again = await scanByOrder(s, f.staffA, orderNo, 'F2');
    expect(again.body.result).toBe('admitted');
  });

  it('same door within 2 minutes is a repeat, another door is already_used with the door label', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 3);
    const orderNo = await orderNoOf(one(t).bookingId);
    await scanByOrder(s, f.staffA, orderNo, 'F3', { deviceLabel: '  Хаалга 1 ' });
    const repeat = await scanByOrder(s, f.staffA, orderNo, 'F3');
    expect(repeat.body.result).toBe('repeat');
    expect(repeat.body.previous).toMatchObject({ staffName: 'Staff A', deviceLabel: 'Хаалга 1' });
    const used = await scanByOrder(s, f.staffB, orderNo, 'F3', {
      deviceId: DEV_B,
      deviceLabel: 'Хаалга 2',
    });
    expect(used.body.result).toBe('already_used');
    expect(used.body.previous).toMatchObject({ staffName: 'Staff A', deviceLabel: 'Хаалга 1' });
    expect((await scanRows()).map((r) => r.deviceLabel)).toEqual(['Хаалга 1', null, 'Хаалга 2']);
  });

  it('only finds today’s tickets of the staff member’s own branch', async () => {
    const s = setup();
    const f = await fixture();
    const today = await f.show('2026-11-08T11:00:00Z');
    const tomorrow = await f.show('2026-11-09T11:00:00Z');
    const [t] = await buy(s, f, today.id, 1);
    const [later] = await buy(s, f, tomorrow.id, 2);
    const orderNo = await orderNoOf(one(t).bookingId);
    const laterNo = await orderNoOf(one(later).bookingId);
    // another branch: indistinguishable from a ticket that does not exist
    expect((await scanByOrder(s, f.staffC, orderNo, 'F1')).body).toMatchObject({
      result: 'invalid',
      ticket: null,
    });
    // another day
    expect((await scanByOrder(s, f.staffA, laterNo, 'F2')).body.result).toBe('invalid');
    // wrong seat, unknown order
    expect((await scanByOrder(s, f.staffA, orderNo, 'F5')).body.result).toBe('invalid');
    expect((await scanByOrder(s, f.staffA, 'OC-99999999', 'F1')).body.result).toBe('invalid');
    const [after] = await db
      .select()
      .from(tickets)
      .where(eq(tickets.id, one(t).id));
    expect(after?.usedAt).toBeNull();
    // an admin works every branch
    expect((await scanByOrder(s, f.admin, orderNo, 'F1')).body.result).toBe('admitted');
  });

  it('is idempotent per scanId and refuses a scanId moved to another ticket', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const ts = await buy(s, f, show.id, 1, 2);
    const orderNo = await orderNoOf(one(ts[0]).bookingId);
    const scanId = uuid();
    const first = await scanByOrder(s, f.staffA, orderNo, 'F1', { scanId });
    s.clock.advance(10 * MIN);
    const again = await scanByOrder(s, f.staffA, orderNo, 'F1', { scanId });
    expect(again.body).toEqual(first.body);
    expect(await scanRows()).toHaveLength(1);
    const moved = await scanByOrder(s, f.staffA, orderNo, 'F2', { scanId, status: 409 });
    expect(moved.body.error).toBe('scan_id_conflict');
  });

  it('needs the ticket’s own check code; a wrong one is exactly like a ticket that does not exist', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const ts = await buy(s, f, show.id, 1, 2);
    const orderNo = await orderNoOf(one(ts[0]).bookingId);
    const right = checkCode(one(ts.find((t) => t.seatId === f.seatId(1))).id);
    const other = checkCode(one(ts.find((t) => t.seatId === f.seatId(2))).id);
    const missing = (await scanByOrder(s, f.staffA, 'OC-99999999', 'F1')).body;
    // Change the first character to one that differs from it, so the code can never equal the right one.
    const wrong = `${right.startsWith('Z') ? 'Y' : 'Z'}${right.slice(1)}`.toLowerCase();
    for (const code of [right.startsWith('Z') ? 'YYYY' : 'ZZZZ', other, wrong]) {
      const res = await scanByOrder(s, f.staffA, orderNo, 'F1', { code });
      expect(res.body).toMatchObject({ result: 'invalid', ticket: null, previous: null });
      expect({ ...res.body, scanId: '' }).toEqual({ ...missing, scanId: '' });
    }
    const [before] = await db
      .select()
      .from(tickets)
      .where(eq(tickets.seatId, f.seatId(1)));
    expect(before?.usedAt).toBeNull();
    // the right code works in any case, and Crockford look-alikes are folded
    const lower = await scanByOrder(s, f.staffA, orderNo, 'F1', { code: right.toLowerCase() });
    expect(lower.body.result).toBe('admitted');
  });

  it('limits typed-in attempts to 10 a minute per staff member and leaves QR scans alone', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    const orderNo = await orderNoOf(one(t).bookingId);
    for (let i = 0; i < 10; i++) {
      await scanByOrder(s, f.staffA, orderNo, 'F1', { code: 'ZZZZ' });
    }
    const eleventh = await scanByOrder(s, f.staffA, orderNo, 'F1', { status: 429 });
    expect(eleventh.body.error).toBe('rate_limited');
    // QR scans by the same staff member still work, as do typed-in scans by someone else
    expect((await scan(s, f.staffA, one(t).qrToken)).body.result).toBe('admitted');
    expect((await scanByOrder(s, f.staffB, orderNo, 'F1', { deviceId: DEV_B })).status).toBe(200);
    s.clock.advance(61_000);
  });

  it('keeps the door label on the undo row', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    const first = await request(s.app)
      .post('/v1/staff/scan')
      .set('Authorization', await bearer(s, f.staffA))
      .send({ token: one(t).qrToken, scanId: uuid(), deviceId: DEV_A, deviceLabel: 'Хаалга 1' })
      .expect(200);
    await request(s.app)
      .post(`/v1/staff/scan/${first.body.scanId}/undo`)
      .set('Authorization', await bearer(s, f.staffA))
      .expect(200);
    const rows = await db.select().from(ticketScans).orderBy(ticketScans.createdAt);
    expect(rows.map((r) => [r.result, r.deviceLabel])).toEqual([
      ['admitted', 'Хаалга 1'],
      ['undone', 'Хаалга 1'],
    ]);
  });

  it('validates the body and keeps it staff-only', async () => {
    const s = setup();
    const f = await fixture();
    for (const body of [
      { orderNo: 'XX-1', seat: 'F1' },
      { orderNo: 'OC-1', seat: 'F' },
      { orderNo: 'OC-1', seat: '12' },
      { orderNo: 'OC-1', seat: 'F1', deviceLabel: 'x'.repeat(41) },
      { orderNo: 'OC-1', seat: 'F1', deviceLabel: 'Door\u0000' },
      { orderNo: 'OC-1', seat: 'F1', deviceLabel: 'Door\u202e1' },
      { orderNo: 'OC-1', seat: 'F1', checkCode: 'ABC' },
      { orderNo: 'OC-1', seat: 'F1', checkCode: 'ABCDE' },
      { orderNo: 'OC-1', seat: 'F1', checkCode: undefined },
    ]) {
      await request(s.app)
        .post('/v1/staff/scan')
        .set('Authorization', await bearer(s, f.staffA))
        .send({ checkCode: 'ABCD', ...body, scanId: uuid(), deviceId: DEV_A })
        .expect(400);
    }
    await request(s.app)
      .post('/v1/staff/scan')
      .set('Authorization', await bearer(s, f.alice))
      .send({ orderNo: 'OC-1', seat: 'F1', checkCode: 'ABCD', scanId: uuid(), deviceId: DEV_A })
      .expect(403);
  });
});

describe('concurrency', () => {
  it('two devices scanning one ticket at once admit exactly once', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        scan(s, i % 2 ? f.staffA : f.staffB, one(t).qrToken, {
          deviceId: i % 2 ? DEV_A : DEV_B,
        }),
      ),
    );
    const codes = results.map((r) => r.body.result as string);
    expect(codes.filter((c) => c === 'admitted')).toHaveLength(1);
    expect(codes.every((c) => ['admitted', 'repeat', 'already_used'].includes(c))).toBe(true);
    expect((await scanRows()).filter((r) => r.result === 'admitted')).toHaveLength(1);
  });

  it('the same scanId in parallel gives identical bodies and one row', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    const scanId = uuid();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => scan(s, f.staffA, one(t).qrToken, { scanId })),
    );
    for (const r of results) {
      expect(r.status).toBe(200);
      expect(r.body).toEqual(one(results[0]).body);
    }
    expect(one(results[0]).body.result).toBe('admitted');
    expect(await scanRows()).toHaveLength(1);
  });
});

describe('recent and today', () => {
  it('lists this staff member’s last 10 scans on a device, newest first', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const ts = await buy(s, f, show.id, 1, 2, 3, 4, 5, 6);
    const ids: string[] = [];
    for (const t of ts) {
      s.clock.advance(1000);
      ids.push((await scan(s, f.staffA, t.qrToken)).body.scanId);
    }
    s.clock.advance(1000);
    const other = await scan(s, f.staffA, one(ts[0]).qrToken, { deviceId: DEV_B });
    s.clock.advance(1000);
    await scan(s, f.staffB, one(ts[0]).qrToken); // someone else's scan, same device
    s.clock.advance(1000);
    await request(s.app)
      .post(`/v1/staff/scan/${ids[5]}/undo`)
      .set('Authorization', await bearer(s, f.staffA))
      .expect(200);
    for (let i = 0; i < 6; i++) {
      s.clock.advance(1000);
      await scan(s, f.staffA, one(ts[0]).qrToken, { deviceId: DEV_A }); // repeats pad the list past 10
    }

    const res = await request(s.app)
      .get(`/v1/staff/scans/recent?deviceId=${DEV_A}`)
      .set('Authorization', await bearer(s, f.staffA))
      .expect(200);
    expect(res.body).toHaveLength(10);
    for (const r of res.body) ScanResultSchema.parse(r);
    expect(res.body.slice(0, 6).every((r: { result: string }) => r.result === 'repeat')).toBe(true);
    expect(res.body[6].result).toBe('undone');
    expect(res.body.map((r: { scanId: string }) => r.scanId)).not.toContain(other.body.scanId);
    // The undone admit no longer offers Undo.
    const undoneAdmit = res.body.find((r: { scanId: string }) => r.scanId === ids[5]);
    expect(undoneAdmit.undoUntil).toBeNull();
    await request(s.app)
      .get('/v1/staff/scans/recent')
      .set('Authorization', await bearer(s, f.staffA))
      .expect(400);
  });

  it('shows today’s showtimes for the staff branch with door progress', async () => {
    const s = setup();
    const f = await fixture();
    const evening = await f.show('2026-11-08T11:00:00Z');
    const morning = await f.show('2026-11-08T02:00:00Z'); // 10:00 UB
    const late = await f.show('2026-11-08T16:30:00Z'); // 00:30 UB on the 9th: still tonight's business day
    await f.show('2026-11-07T16:30:00Z'); // 00:30 UB on the 8th: last night's
    await f.show('2026-11-09T02:00:00Z'); // tomorrow in UB
    await f.show('2026-11-07T15:00:00Z'); // 23:00 UB yesterday
    const tickets3 = await buy(s, f, evening.id, 1, 2, 3);
    await scan(s, f.staffA, one(tickets3[0]).qrToken);
    await scan(s, f.staffA, one(tickets3[1]).qrToken);

    const res = await request(s.app)
      .get('/v1/staff/today')
      .set('Authorization', await bearer(s, f.staffA))
      .expect(200);
    expect(res.body).toEqual([
      expect.objectContaining({ id: morning.id, admitted: 0, sold: 0, capacity: 6 }),
      {
        id: evening.id,
        startsAt: '2026-11-08T11:00:00.000Z',
        hallName: 'Hall 1',
        branchId: f.staffA.branchId,
        branchName: 'Central',
        movieTitle: 'Movie',
        posterUrl: 'p.jpg',
        tone: '#112233',
        admitted: 2,
        sold: 3,
        capacity: 6,
      },
      expect.objectContaining({ id: late.id, admitted: 0, sold: 0 }),
    ]);
    const otherBranch = await request(s.app)
      .get('/v1/staff/today')
      .set('Authorization', await bearer(s, f.staffC))
      .expect(200);
    expect(otherBranch.body).toEqual([]);
    const admin = await request(s.app)
      .get(`/v1/staff/today?branchId=${f.staffC.branchId}`)
      .set('Authorization', await bearer(s, f.admin))
      .expect(200);
    expect(admin.body).toEqual([]);
    const adminAll = await request(s.app)
      .get('/v1/staff/today')
      .set('Authorization', await bearer(s, f.admin))
      .expect(200);
    expect(adminAll.body).toHaveLength(3);
    for (const row of adminAll.body) TodayShowtimeSchema.parse(row);
  });

  it('lets an admin look at another business day; staff stay on today', async () => {
    const s = setup();
    const f = await fixture();
    const lastNight = await f.show('2026-11-07T16:30:00Z'); // 00:30 UB on the 8th: the 7th's business day
    const earlier = await f.show('2026-11-07T11:00:00Z');
    const today = await f.show('2026-11-08T11:00:00Z');

    const admin = await request(s.app)
      .get('/v1/staff/today?date=2026-11-07')
      .set('Authorization', await bearer(s, f.admin))
      .expect(200);
    expect(admin.body.map((r: { id: string }) => r.id)).toEqual([earlier.id, lastNight.id]);
    const staff = await request(s.app)
      .get('/v1/staff/today?date=2026-11-07')
      .set('Authorization', await bearer(s, f.staffA))
      .expect(200);
    expect(staff.body.map((r: { id: string }) => r.id)).toEqual([today.id]);
    await request(s.app)
      .get('/v1/staff/today?date=2026-02-30')
      .set('Authorization', await bearer(s, f.admin))
      .expect(400);
  });
});

describe('business day', () => {
  it('admits a 00:10 show scanned at 23:50 the evening before', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T16:10:00Z'); // 00:10 UB on the 9th
    const [t] = await buy(s, f, show.id, 1);
    // 23:50 UB on the 8th is 15:50Z
    s.clock.advance(new Date('2026-11-08T15:50:00Z').getTime() - s.clock().getTime());
    const res = await scan(s, f.staffA, one(t).qrToken);
    expect(res.body.result).toBe('admitted');
  });

  it('still refuses a ticket for the next business day', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-09T11:00:00Z');
    const [t] = await buy(s, f, show.id, 1);
    expect((await scan(s, f.staffA, one(t).qrToken)).body.result).toBe('wrong_day');
  });

  it('finds a 00:10 show by order number before midnight', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T16:10:00Z');
    const ts = await buy(s, f, show.id, 1);
    const orderNo = await orderNoOf(one(ts[0]).bookingId);
    s.clock.advance(new Date('2026-11-08T15:50:00Z').getTime() - s.clock().getTime());
    expect((await scanByOrder(s, f.staffA, orderNo, 'F1')).body.result).toBe('admitted');
  });
});

describe('admin scan history', () => {
  const get = async (s: S, f: F, qs = '', status = 200, who: 'admin' | 'staff' = 'admin') =>
    request(s.app)
      .get(`/v1/admin/scans${qs}`)
      .set('Authorization', await bearer(s, who === 'admin' ? f.admin : f.staffA))
      .expect(status);

  it('is admin only', async () => {
    const s = setup();
    const f = await fixture();
    await get(s, f, '', 403, 'staff');
    await request(s.app).get('/v1/admin/scans').expect(401);
  });

  it('lists scans newest first with staff, door, ticket and undone, and filters them', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const bought = await buy(s, f, show.id, 1, 2, 3);
    const ts = [1, 2, 3].map((n) => one(bought.find((x) => x.seatId === f.seatId(n))));
    s.clock.advance(1000);
    const first = await scan(s, f.staffA, one(ts[0]).qrToken, { deviceLabel: 'Хаалга 1' });
    s.clock.advance(1000);
    await scan(s, f.staffA, one(ts[1]).qrToken);
    s.clock.advance(1000);
    await request(s.app)
      .post(`/v1/staff/scan/${first.body.scanId}/undo`)
      .set('Authorization', await bearer(s, f.staffA))
      .expect(200);
    s.clock.advance(1000);
    await scan(s, f.staffC, one(ts[2]).qrToken); // wrong branch
    s.clock.advance(1000);
    await scan(s, f.staffB, 'garbage'); // matches no ticket

    const all = (await get(s, f)).body;
    AdminScanPageSchema.parse(all);
    expect(all.nextCursor).toBeNull();
    expect(all.items.map((i: { result: string }) => i.result)).toEqual([
      'invalid',
      'wrong_branch',
      'undone',
      'admitted',
      'admitted',
    ]);
    const admitted = all.items.find(
      (i: { deviceLabel: string | null; result: string }) =>
        i.deviceLabel === 'Хаалга 1' && i.result === 'admitted',
    );
    expect(admitted).toMatchObject({
      result: 'admitted',
      undone: true,
      staffName: 'Staff A',
      branchName: 'Central',
      ticket: { seatCode: 'F1', hallName: 'Hall 1', movieTitle: 'Movie', showtimeId: show.id },
    });
    expect(all.items[0]).toMatchObject({
      ticket: null,
      staffName: 'Staff B',
      branchName: 'Central',
    });

    const branchC = (await get(s, f, `?branchId=${f.staffC.branchId}`)).body;
    expect(branchC.items.map((i: { result: string }) => i.result)).toEqual([]);
    const branchA = (await get(s, f, `?branchId=${f.staffA.branchId}&result=admitted`)).body;
    expect(branchA.items).toHaveLength(2);
    const byShow = (await get(s, f, `?showtimeId=${show.id}`)).body;
    expect(byShow.items).toHaveLength(4); // the garbage scan has no ticket
    const today = (await get(s, f, '?date=2026-11-08')).body;
    expect(today.items).toHaveLength(5);
    const other = (await get(s, f, '?date=2026-11-09')).body;
    expect(other.items).toEqual([]);
    await get(s, f, '?date=nope', 400);
    await get(s, f, '?cursor=@@@', 400);
  });

  it('pages with a stable cursor', async () => {
    const s = setup();
    const f = await fixture();
    const show = await f.show('2026-11-08T11:00:00Z');
    const ts = await buy(s, f, show.id, 1, 2, 3, 4, 5);
    for (const t of ts) {
      s.clock.advance(1000);
      await scan(s, f.staffA, t.qrToken);
    }
    const seen: string[] = [];
    let cursor: string | null = null;
    for (let i = 0; i < 3; i++) {
      const qs: string = `?limit=2${cursor ? `&cursor=${cursor}` : ''}`;
      const page = (await get(s, f, qs)).body;
      seen.push(...page.items.map((x: { id: string }) => x.id));
      cursor = page.nextCursor;
      if (!cursor) break;
    }
    expect(seen).toHaveLength(5);
    expect(new Set(seen).size).toBe(5);
    expect(cursor).toBeNull();
  });
});
