import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/db/client';
import { branches, halls, movies, seats, showtimes, users } from '../src/db/schema';
import { signAccessToken } from '../src/lib/tokens';
import { ActiveOrdersResponseSchema } from '../src/shared';
import { fixedClock, makeTestApp, one, resetDb } from './helpers';

const MIN = 60_000;

async function fixture(clock: () => Date) {
  const b = one(
    (
      await db.insert(branches).values({ name: 'Branch', address: 'a', lat: 0, lng: 0 }).returning()
    )[0],
  );
  const h = one(
    (
      await db
        .insert(halls)
        .values({ branchId: b.id, name: 'Hall 1', screenWidthM: 10, screenHeightM: 5, screenXM: 5 })
        .returning()
    )[0],
  );
  const rows = await db
    .insert(seats)
    .values(
      Array.from({ length: 4 }, (_, i) => ({
        hallId: h.id,
        rowLabel: 'E',
        number: i + 1,
        xM: i,
        yM: 1,
        kind: 'standard' as const,
      })),
    )
    .returning();
  const seatId = (n: number) => one(rows.find((s) => s.number === n)).id;
  const movie = async (title: string) =>
    one(
      (
        await db
          .insert(movies)
          .values({
            title,
            durationMin: 90,
            ageRating: 'PG-13',
            posterUrl: `https://img/${title}.jpg`,
            status: 'now',
            releaseDate: '2026-11-01',
          })
          .returning()
      )[0],
    );
  const show = async (title: string, startsAt: string) => {
    const m = await movie(title);
    const s = one(
      (
        await db
          .insert(showtimes)
          .values({
            movieId: m.id,
            hallId: h.id,
            startsAt: new Date(startsAt),
            priceStandard: 1,
            pricePremium: 2,
          })
          .returning()
      )[0],
    );
    return { ...s, movie: m };
  };
  const user = async (phone: string) => {
    const u = one(
      (
        await db
          .insert(users)
          .values({ role: 'customer', phone, emailVerifiedAt: clock() })
          .returning()
      )[0],
    );
    return `Bearer ${await signAccessToken(u, clock())}`;
  };
  return {
    seatId,
    // Two showings in one hall at different times, so the same seat ids can be held in both.
    a: await show('Alpha', '2026-11-08T11:00:00Z'),
    b: await show('Beta', '2026-11-08T14:00:00Z'),
    alice: await user('+97699000001'),
    bob: await user('+97699000002'),
  };
}

beforeEach(async () => {
  await resetDb();
});

describe('GET /v1/me/active-orders', () => {
  const clock = fixedClock('2026-11-08T04:00:00Z');
  const setup = async () => {
    const app = makeTestApp({ clock });
    const f = await fixture(clock);
    const hold = (showId: string, auth: string, ...nums: number[]) =>
      request(app)
        .post(`/v1/showtimes/${showId}/holds`)
        .set('Authorization', auth)
        .send({ seatIds: nums.map(f.seatId) })
        .expect(200);
    const list = async (auth: string) => {
      const res = await request(app).get('/v1/me/active-orders').set('Authorization', auth);
      expect(res.status).toBe(200);
      return ActiveOrdersResponseSchema.parse(res.body);
    };
    return { app, f, hold, list };
  };

  it('requires auth', async () => {
    const { app } = await setup();
    await request(app).get('/v1/me/active-orders').expect(401);
  });

  it('is empty for a user with no holds', async () => {
    const { f, list } = await setup();
    expect(await list(f.alice)).toEqual([]);
  });

  it('gives one entry per showtime, newest first, with seats and expiry', async () => {
    const { f, hold, list } = await setup();
    await hold(f.a.id, f.alice, 2, 1);
    clock.advance(MIN);
    await hold(f.b.id, f.alice, 3);
    const orders = await list(f.alice);
    expect(orders.map((o) => o.showtimeId)).toEqual([f.b.id, f.a.id]);
    expect(orders[0]).toEqual({
      showtimeId: f.b.id,
      startsAt: '2026-11-08T14:00:00.000Z',
      movie: { id: f.b.movie.id, title: 'Beta', posterUrl: 'https://img/Beta.jpg' },
      branchName: 'Branch',
      hallName: 'Hall 1',
      seats: ['E3'],
      expiresAt: '2026-11-08T04:11:00.000Z',
      bookingId: null,
    });
    expect(orders[1]?.seats).toEqual(['E1', 'E2']);
    expect(orders[1]?.expiresAt).toBe('2026-11-08T04:10:00.000Z');
  });

  it('leaves out an expired hold', async () => {
    const { f, hold, list } = await setup();
    await hold(f.a.id, f.alice, 1);
    clock.advance(5 * MIN);
    await hold(f.b.id, f.alice, 2);
    clock.advance(6 * MIN);
    expect((await list(f.alice)).map((o) => o.showtimeId)).toEqual([f.b.id]);
  });

  it('carries the bookingId of a pending order', async () => {
    const { app, f, hold, list } = await setup();
    const held = await hold(f.a.id, f.alice, 1, 2);
    const booking = await request(app)
      .post('/v1/bookings')
      .set('Authorization', f.alice)
      .send({
        holdIds: held.body.holds.map((h: { id: string }) => h.id),
        idempotencyKey: '7b0f3a52-6f0a-4f43-9d6e-3f2b1f0c9a11',
      })
      .expect(200);
    const [order] = await list(f.alice);
    expect(order?.bookingId).toBe(booking.body.id);
    expect(order?.seats).toEqual(['E1', 'E2']);
  });

  it("does not show another user's holds", async () => {
    const { f, hold, list } = await setup();
    await hold(f.a.id, f.alice, 1);
    expect(await list(f.bob)).toEqual([]);
    expect(await list(f.alice)).toHaveLength(1);
  });
});
