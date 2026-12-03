import { and, asc, desc, eq, gte, inArray, notInArray, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { appSettings, movies, showtimes, tickets } from '../db/schema';
import { TrendingSetting, ubDate } from '../shared';

/** How far back ticket sales count towards "trending", and how many films it shows. */
export const TRENDING_DAYS = 7;
export const TRENDING_COUNT = 3;
const KEY = 'trending';

type MovieRow = typeof movies.$inferSelect;

/** No row, or one that no longer parses, means auto. */
export async function loadTrendingSetting(db: Db): Promise<TrendingSetting> {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, KEY)).limit(1);
  const parsed = TrendingSetting.safeParse(row?.value);
  return parsed.success ? parsed.data : { mode: 'auto', movieIds: [] };
}

export async function saveTrendingSetting(db: Db, value: TrendingSetting): Promise<void> {
  await db
    .insert(appSettings)
    .values({ key: KEY, value })
    .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: new Date() } });
}

/** Films (showing or not yet open) by valid tickets sold lately, then release nearest today. */
async function autoTrending(db: Db, now: Date, skip: string[], limit: number) {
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
    .where(
      and(
        inArray(movies.status, ['now', 'soon']),
        skip.length > 0 ? notInArray(movies.id, skip) : undefined,
      ),
    )
    .orderBy(
      desc(sql`coalesce(${sold.n}, 0)`),
      asc(sql`abs(${movies.releaseDate} - ${ubDate(now)}::date)`),
      asc(movies.title),
    )
    .limit(limit);
  return rows.map((r) => r.movie);
}

/** The admin's picks that are still showing or coming, in the admin's order. */
async function pickedMovies(db: Db, ids: string[]): Promise<MovieRow[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .select()
    .from(movies)
    .where(and(inArray(movies.id, ids), inArray(movies.status, ['now', 'soon'])));
  const byId = new Map(rows.map((m) => [m.id, m]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** What the app's trending list shows: manual picks first, the auto rule fills the rest. */
export async function trendingMovies(db: Db, now: Date): Promise<MovieRow[]> {
  const setting = await loadTrendingSetting(db);
  const picked =
    setting.mode === 'manual'
      ? (await pickedMovies(db, setting.movieIds)).slice(0, TRENDING_COUNT)
      : [];
  if (picked.length >= TRENDING_COUNT) return picked;
  const rest = await autoTrending(
    db,
    now,
    picked.map((m) => m.id),
    TRENDING_COUNT - picked.length,
  );
  return [...picked, ...rest];
}
