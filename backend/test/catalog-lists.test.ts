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
  tickets,
  users,
} from '../src/db/schema';
import { MovieDetailSchema, MovieShowtimesSchema } from '../src/shared';
import { fixedClock, makeTestApp, one, resetDb } from './helpers';

// 12:00 in Ulaanbaatar on 2026-11-08
const NOW = '2026-11-08T04:00:00Z';
const clock = fixedClock(NOW);

const base = {
  synopsis: 's',
  durationMin: 100,
  ageRating: 'PG-13' as const,
  posterUrl: 'http://x/p.png',
};

async function film(title: string, status: 'now' | 'soon' | 'archived', releaseDate: string) {
  const [m] = await db
    .insert(movies)
    .values({ ...base, title, status, releaseDate, trailerUrl: `https://youtu.be/${title}xxxx` })
    .returning();
  return one(m);
}

async function hallWithSeats(n: number) {
  const [b] = await db
    .insert(branches)
    .values({ name: 'B', address: 'A', lat: 1, lng: 2 })
    .returning();
  const [h] = await db
    .insert(halls)
    .values({ branchId: one(b).id, name: 'H', screenWidthM: 10, screenHeightM: 5, screenXM: 5 })
    .returning();
  const seatRows = await db
    .insert(seats)
    .values(
      Array.from({ length: n }, (_, i) => ({
        hallId: one(h).id,
        rowLabel: 'A',
        number: i + 1,
        xM: i,
        yM: 1,
      })),
    )
    .returning();
  return { branchId: one(b).id, hallId: one(h).id, seatIds: seatRows.map((s) => s.id) };
}

async function show(movieId: string, hallId: string, startsAt: string, over = {}) {
  const [s] = await db
    .insert(showtimes)
    .values({
      movieId,
      hallId,
      startsAt: new Date(startsAt),
      priceStandard: 15000,
      pricePremium: 22000,
      ...over,
    })
    .returning();
  return one(s);
}

/** `count` valid tickets (or `status`) for a show, sold at `createdAt`. */
async function sell(
  showtimeId: string,
  seatIds: string[],
  createdAt: string,
  status: 'valid' | 'cancelled' = 'valid',
) {
  const [user] = await db
    .insert(users)
    .values({ role: 'customer', phone: `+9769${Math.floor(1e7 + Math.random() * 9e7)}` })
    .returning();
  const [b] = await db
    .insert(bookings)
    .values({
      userId: one(user).id,
      showtimeId,
      subtotal: 15000,
      total: 15000,
      idempotencyKey: crypto.randomUUID(),
    })
    .returning();
  await db.insert(tickets).values(
    seatIds.map((seatId) => ({
      bookingId: one(b).id,
      showtimeId,
      seatId,
      qrToken: crypto.randomUUID(),
      status,
      createdAt: new Date(createdAt),
    })),
  );
}

beforeEach(resetDb);

describe('movie lists', () => {
  it('lists pre-order films: not yet open, with a scheduled show still ahead', async () => {
    const { hallId } = await hallWithSeats(1);
    const open = await film('Open', 'soon', '2026-11-20');
    const later = await film('Later', 'soon', '2026-12-20');
    const past = await film('PastOnly', 'soon', '2026-11-25');
    const cancelled = await film('Cancelled', 'soon', '2026-11-26');
    await film('NoShows', 'soon', '2026-11-27');
    const showing = await film('Showing', 'now', '2026-11-01');
    await show(later.id, hallId, '2026-12-20T11:00:00Z');
    await show(open.id, hallId, '2026-11-20T11:00:00Z');
    await show(past.id, hallId, '2026-11-08T02:00:00Z'); // already started
    await show(cancelled.id, hallId, '2026-11-26T11:00:00Z', { status: 'cancelled' });
    await show(showing.id, hallId, '2026-11-09T11:00:00Z');

    const res = await request(makeTestApp({ clock })).get('/v1/movies?status=presale').expect(200);
    expect(res.body.map((m: { title: string }) => m.title)).toEqual(['Open', 'Later']);
    // The plain "soon" list is unchanged: every film not yet open.
    const soon = await request(makeTestApp({ clock })).get('/v1/movies?status=soon').expect(200);
    expect(soon.body).toHaveLength(5);
  });

  it('trends by valid tickets of the last 7 days, then the release nearest today', async () => {
    const { hallId, seatIds } = await hallWithSeats(6);
    const hot = await film('Hot', 'now', '2026-10-01');
    const warm = await film('Warm', 'soon', '2026-12-01'); // pre-order sales count too
    const old = await film('OldSales', 'now', '2026-09-01');
    await film('Fresh', 'now', '2026-11-07');
    await film('FarOff', 'soon', '2027-03-01');
    await film('Gone', 'archived', '2026-11-08');
    const hotShow = await show(hot.id, hallId, '2026-11-09T11:00:00Z');
    const warmShow = await show(warm.id, hallId, '2026-12-01T11:00:00Z');
    const oldShow = await show(old.id, hallId, '2026-11-10T11:00:00Z');
    await sell(hotShow.id, seatIds.slice(0, 3), '2026-11-07T00:00:00Z');
    await sell(warmShow.id, seatIds.slice(3, 4), '2026-11-05T00:00:00Z');
    await sell(warmShow.id, seatIds.slice(4, 5), '2026-11-06T00:00:00Z', 'cancelled');
    // Sold long ago: outside the window, so it ranks like a film with no sales.
    await sell(oldShow.id, seatIds.slice(5, 6), '2026-10-01T00:00:00Z');

    const res = await request(makeTestApp({ clock })).get('/v1/movies/trending').expect(200);
    const list = MovieDetailSchema.array().parse(res.body);
    expect(list.map((m) => m.title)).toEqual(['Hot', 'Warm', 'Fresh']);
    expect(list[0]?.trailerUrl).toBe('https://youtu.be/Hotxxxx');
  });

  it("gives a cinema's day: each film with its shows still ahead, earliest first", async () => {
    const here = await hallWithSeats(1);
    const there = await hallWithSeats(1);
    const late = await film('Late', 'now', '2026-10-01');
    const early = await film('Early', 'soon', '2026-12-01');
    const elsewhere = await film('Elsewhere', 'now', '2026-11-02');
    const gone = await film('Gone', 'archived', '2026-11-05');
    await show(late.id, here.hallId, '2026-11-08T13:00:00Z'); // 21:00 UB
    await show(late.id, here.hallId, '2026-11-08T11:00:00Z'); // 19:00 UB
    await show(early.id, here.hallId, '2026-11-08T06:00:00Z'); // 14:00 UB
    await show(early.id, here.hallId, '2026-11-08T02:00:00Z'); // already started
    await show(early.id, here.hallId, '2026-11-08T12:00:00Z', { status: 'cancelled' });
    await show(early.id, here.hallId, '2026-11-09T06:00:00Z'); // next day
    await show(elsewhere.id, there.hallId, '2026-11-08T09:00:00Z');
    await show(gone.id, here.hallId, '2026-11-08T09:00:00Z');

    const app = makeTestApp({ clock });
    const res = await request(app)
      .get(`/v1/branches/${here.branchId}/showtimes?date=2026-11-08`)
      .expect(200);
    const day = MovieShowtimesSchema.array().parse(res.body);
    expect(day.map((d) => d.movie.title)).toEqual(['Early', 'Late']);
    expect(day[0]?.showtimes.map((x) => x.startsAt)).toEqual(['2026-11-08T06:00:00.000Z']);
    expect(day[1]?.showtimes.map((x) => x.startsAt)).toEqual([
      '2026-11-08T11:00:00.000Z',
      '2026-11-08T13:00:00.000Z',
    ]);
    const next = await request(app)
      .get(`/v1/branches/${here.branchId}/showtimes?date=2026-11-09`)
      .expect(200);
    expect(next.body.map((d: { movie: { title: string } }) => d.movie.title)).toEqual(['Early']);
    await request(app).get('/v1/branches/not-a-uuid/showtimes').expect(404);
    await request(app)
      .get('/v1/branches/00000000-0000-4000-8000-000000000000/showtimes')
      .expect(404);
  });

  it('trends nothing when there are no films', async () => {
    const res = await request(makeTestApp({ clock })).get('/v1/movies/trending').expect(200);
    expect(res.body).toEqual([]);
  });
});
