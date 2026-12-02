import { and, asc, desc, eq, exists, gt, gte, inArray, sql } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../app';
import { branches, halls, movies, seats, showtimes, tickets } from '../db/schema';
import { notFound } from '../lib/errors';
import { validate } from '../lib/http';
import type { Limiters } from '../lib/rate-limit';
import { heldCount, SLOT_COLUMNS, toBranch, toSlot, toSummary } from '../services/catalog-views';
import { loadGenreNames } from '../services/genres';
import { nonFreeSeats } from '../services/seat-state';
import type { MovieDetail, MovieShowtimes, SeatDelta, SeatMap } from '../shared';
import { ubDate, ubDayRange } from '../shared';

const HEARTBEAT_MS = 20_000;
const UUID = z.string().uuid();

// `presale`: films not yet open that can already be booked (a scheduled show still ahead).
const MovieListQuery = z.object({ status: z.enum(['now', 'soon', 'presale']).default('now') });
/** How far back ticket sales count towards "trending", and how many films it shows. */
const TRENDING_DAYS = 7;
const TRENDING_COUNT = 3;
const ShowtimesQuery = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

function sseWrite(res: import('express').Response, event: string, data: unknown) {
  // Shutdown ends a stream before its close cleanup runs; a heartbeat or delta in between would
  // otherwise write after end, an uncaught error.
  if (res.writableEnded) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export function createCatalogRouter(deps: AppDeps, limiters: Limiters): Router {
  const { db, clock, seatHub } = deps;
  const r = Router();

  r.get('/branches', async (_req, res) => {
    const rows = await db.select().from(branches).orderBy(asc(branches.name));
    res.json(rows.map(toBranch));
  });

  // One cinema's day: each film with its showtimes still ahead that UB day, the film with the
  // earliest show first.
  r.get('/branches/:id/showtimes', validate(ShowtimesQuery, 'query'), async (req, res) => {
    const id = String(req.params.id);
    if (!UUID.safeParse(id).success) throw notFound();
    const [b] = await db.select({ id: branches.id }).from(branches).where(eq(branches.id, id));
    if (!b) throw notFound();
    const now = clock();
    const { date } = res.locals.query as z.infer<typeof ShowtimesQuery>;
    const { start, end } = ubDayRange(date ?? ubDate(now));
    const rows = await db
      .select({ ...SLOT_COLUMNS, held: heldCount(now), movieId: showtimes.movieId })
      .from(showtimes)
      .innerJoin(halls, eq(halls.id, showtimes.hallId))
      .innerJoin(movies, eq(movies.id, showtimes.movieId))
      .where(
        and(
          eq(halls.branchId, id),
          eq(showtimes.status, 'scheduled'),
          inArray(movies.status, ['now', 'soon']),
          gt(showtimes.startsAt, now),
          sql`${showtimes.startsAt} >= ${start.toISOString()}::timestamptz`,
          sql`${showtimes.startsAt} < ${end.toISOString()}::timestamptz`,
        ),
      )
      .orderBy(asc(showtimes.startsAt));
    const movieIds = [...new Set(rows.map((x) => x.movieId))];
    const movieRows = movieIds.length
      ? await db.select().from(movies).where(inArray(movies.id, movieIds))
      : [];
    const byId = new Map(movieRows.map((m) => [m.id, m]));
    const names = await loadGenreNames(db, movieIds);
    const day: MovieShowtimes[] = movieIds.flatMap((movieId) => {
      const m = byId.get(movieId);
      return m
        ? [
            {
              movie: toSummary(m, names.get(m.id)),
              showtimes: rows.filter((x) => x.movieId === movieId).map(toSlot),
            },
          ]
        : [];
    });
    res.json(day);
  });

  r.get('/movies', validate(MovieListQuery, 'query'), async (_req, res) => {
    const { status } = res.locals.query as z.infer<typeof MovieListQuery>;
    const bookable = exists(
      db
        .select({ one: sql`1` })
        .from(showtimes)
        .where(
          and(
            eq(showtimes.movieId, movies.id),
            eq(showtimes.status, 'scheduled'),
            gt(showtimes.startsAt, clock()),
          ),
        ),
    );
    const rows = await db
      .select()
      .from(movies)
      .where(
        status === 'presale' ? and(eq(movies.status, 'soon'), bookable) : eq(movies.status, status),
      )
      .orderBy(status === 'now' ? desc(movies.releaseDate) : asc(movies.releaseDate));
    const names = await loadGenreNames(
      db,
      rows.map((m) => m.id),
    );
    res.json(rows.map((m) => toSummary(m, names.get(m.id))));
  });

  // Trending: the films (showing or not yet open) with the most valid tickets sold in the last
  // TRENDING_DAYS, then the ones whose release is closest to today (new or about to open).
  r.get('/movies/trending', async (_req, res) => {
    const now = clock();
    const since = new Date(now.getTime() - TRENDING_DAYS * 86_400_000);
    const sold = db
      .select({
        movieId: showtimes.movieId,
        n: sql<number>`count(*)::int`.as('n'),
      })
      .from(tickets)
      .innerJoin(showtimes, eq(showtimes.id, tickets.showtimeId))
      .where(and(eq(tickets.status, 'valid'), gte(tickets.createdAt, since)))
      .groupBy(showtimes.movieId)
      .as('sold');
    const rows = await db
      .select({ movie: movies })
      .from(movies)
      .leftJoin(sold, eq(sold.movieId, movies.id))
      .where(inArray(movies.status, ['now', 'soon']))
      .orderBy(
        desc(sql`coalesce(${sold.n}, 0)`),
        asc(sql`abs(${movies.releaseDate} - ${ubDate(now)}::date)`),
        asc(movies.title),
      )
      .limit(TRENDING_COUNT);
    const names = await loadGenreNames(
      db,
      rows.map((x) => x.movie.id),
    );
    const list: MovieDetail[] = rows.map(({ movie }) => ({
      ...toSummary(movie, names.get(movie.id)),
      trailerUrl: movie.trailerUrl,
    }));
    res.json(list);
  });

  const findMovie = async (id: string) => {
    if (!UUID.safeParse(id).success) throw notFound();
    const [m] = await db.select().from(movies).where(eq(movies.id, id)).limit(1);
    if (!m || m.status === 'archived') throw notFound();
    return m;
  };

  r.get('/movies/:id', async (req, res) => {
    const m = await findMovie(req.params.id);
    const names = await loadGenreNames(db, [m.id]);
    const detail: MovieDetail = { ...toSummary(m, names.get(m.id)), trailerUrl: m.trailerUrl };
    res.json(detail);
  });

  r.get('/movies/:id/showtimes', validate(ShowtimesQuery, 'query'), async (req, res) => {
    const m = await findMovie(String(req.params.id));
    const now = clock();
    const { date } = res.locals.query as z.infer<typeof ShowtimesQuery>;
    const { start, end } = ubDayRange(date ?? ubDate(now));
    const rows = await db
      .select({
        ...SLOT_COLUMNS,
        held: heldCount(now),
        branchId: branches.id,
      })
      .from(showtimes)
      .innerJoin(halls, eq(halls.id, showtimes.hallId))
      .innerJoin(branches, eq(branches.id, halls.branchId))
      .where(
        and(
          eq(showtimes.movieId, m.id),
          eq(showtimes.status, 'scheduled'),
          gt(showtimes.startsAt, now),
          sql`${showtimes.startsAt} >= ${start.toISOString()}::timestamptz`,
          sql`${showtimes.startsAt} < ${end.toISOString()}::timestamptz`,
        ),
      )
      .orderBy(asc(showtimes.startsAt));
    const branchIds = [...new Set(rows.map((x) => x.branchId))];
    const branchRows = branchIds.length
      ? await db.select().from(branches).where(inArray(branches.id, branchIds))
      : [];
    branchRows.sort((a, b) => a.name.localeCompare(b.name));
    res.json(
      branchRows.map((b) => ({
        branch: toBranch(b),
        showtimes: rows.filter((x) => x.branchId === b.id).map(toSlot),
      })),
    );
  });

  const loadShowtime = async (id: string) => {
    if (!UUID.safeParse(id).success) throw notFound();
    const now = clock();
    const [row] = await db
      .select({
        ...SLOT_COLUMNS,
        held: heldCount(now),
        status: showtimes.status,
        hallId: halls.id,
        screenWidthM: halls.screenWidthM,
        screenHeightM: halls.screenHeightM,
        screenXM: halls.screenXM,
        movie: movies,
        branch: branches,
      })
      .from(showtimes)
      .innerJoin(halls, eq(halls.id, showtimes.hallId))
      .innerJoin(branches, eq(branches.id, halls.branchId))
      .innerJoin(movies, eq(movies.id, showtimes.movieId))
      .where(eq(showtimes.id, id))
      .limit(1);
    if (!row) throw notFound();
    return { row, now };
  };

  r.get('/showtimes/:id', async (req, res) => {
    const { row, now } = await loadShowtime(req.params.id);
    const [names, seatRows, taken] = await Promise.all([
      loadGenreNames(db, [row.movie.id]),
      db
        .select()
        .from(seats)
        .where(eq(seats.hallId, row.hallId))
        .orderBy(asc(seats.rowLabel), asc(seats.number)),
      nonFreeSeats(db, row.id, now),
    ]);
    const body: SeatMap = {
      showtime: {
        ...toSlot(row),
        movie: toSummary(row.movie, names.get(row.movie.id)),
        branch: toBranch(row.branch),
        status: row.status,
      },
      hall: {
        id: row.hallId,
        name: row.hallName,
        screen_width_m: row.screenWidthM,
        screen_height_m: row.screenHeightM,
        screen_x_m: row.screenXM,
      },
      seats: seatRows.map((s) => ({
        id: s.id,
        rowLabel: s.rowLabel,
        number: s.number,
        x_m: s.xM,
        y_m: s.yM,
        z_m: s.zM,
        kind: s.kind,
        state: taken.get(s.id) ?? 'free',
      })),
    };
    res.json(body);
  });

  r.get('/showtimes/:id/seats/stream', limiters.stream, async (req, res) => {
    // Registered before the first await so a client dropping mid-query is still cleaned up.
    let closed = false;
    let cleanupFns: (() => void)[] = [];
    const cleanup = () => {
      closed = true;
      for (const fn of cleanupFns) fn();
      cleanupFns = [];
    };
    res.on('close', cleanup);
    const gone = () => closed || res.destroyed;

    const id = String(req.params.id);
    if (!UUID.safeParse(id).success) throw notFound();
    const [exists] = await db
      .select({ id: showtimes.id })
      .from(showtimes)
      .where(eq(showtimes.id, id))
      .limit(1);
    if (gone()) return;
    if (!exists) throw notFound();

    // Checked right before headers, with no await in between, so no stream can slip in after
    // shutdown has ended the registered ones.
    if (seatHub.isClosing) {
      res.status(503).set('Connection', 'close').json({ error: 'shutting_down' });
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    cleanupFns.push(seatHub.trackStream(res));

    // Subscribe before reading the snapshot so a change in between is queued, not lost.
    let ready = false;
    const queued: SeatDelta[][] = [];
    const unsubscribe = seatHub.subscribe(id, (changes) => {
      if (ready) sseWrite(res, 'delta', { changes });
      else queued.push(changes);
    });
    const heartbeat = setInterval(() => sseWrite(res, 'ping', {}), HEARTBEAT_MS);
    cleanupFns.push(unsubscribe, () => clearInterval(heartbeat));

    try {
      const taken = await nonFreeSeats(db, id, clock());
      if (gone()) return cleanup();
      sseWrite(res, 'snapshot', {
        seats: [...taken].map(([seatId, state]) => ({ seatId, state })),
      });
      ready = true;
      for (const changes of queued) sseWrite(res, 'delta', { changes });
    } catch (err) {
      cleanup();
      res.end();
      console.error(err);
    }
  });

  return r;
}
