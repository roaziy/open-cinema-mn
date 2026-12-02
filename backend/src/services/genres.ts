import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Db } from '../db/client';
import { genres, movieGenres, movies } from '../db/schema';
import { badRequest } from '../lib/errors';
import { MAX_MOVIE_GENRES } from '../shared';

/** A transaction or the pool; both run the queries below. */
type Conn = Pick<Db, 'select' | 'insert' | 'delete' | 'update'>;

export type GenreNames = { mn: string[]; en: string[] };

/** URL-safe key from the English name, e.g. "Science Fiction" -> "science-fiction". */
export const genreSlug = (nameEn: string): string =>
  nameEn
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Public genre names per film, main genre first; hidden genres are skipped. */
export async function loadGenreNames(
  db: Conn,
  movieIds: string[],
): Promise<Map<string, GenreNames>> {
  const out = new Map<string, GenreNames>();
  const ids = [...new Set(movieIds)];
  if (ids.length === 0) return out;
  const rows = await db
    .select({ movieId: movieGenres.movieId, mn: genres.nameMn, en: genres.nameEn })
    .from(movieGenres)
    .innerJoin(genres, eq(genres.id, movieGenres.genreId))
    .where(and(inArray(movieGenres.movieId, ids), eq(genres.hidden, false)))
    .orderBy(asc(movieGenres.movieId), asc(movieGenres.position));
  for (const r of rows) {
    const g = out.get(r.movieId) ?? { mn: [], en: [] };
    g.mn.push(r.mn);
    g.en.push(r.en);
    out.set(r.movieId, g);
  }
  return out;
}

/** Every attached genre (hidden ones too, so an edit does not silently drop them), in order. */
export async function loadAttachedGenres(
  db: Conn,
  movieIds: string[],
): Promise<Map<string, { ids: string[]; names: string[] }>> {
  const out = new Map<string, { ids: string[]; names: string[] }>();
  if (movieIds.length === 0) return out;
  const rows = await db
    .select({ movieId: movieGenres.movieId, id: genres.id, mn: genres.nameMn })
    .from(movieGenres)
    .innerJoin(genres, eq(genres.id, movieGenres.genreId))
    .where(inArray(movieGenres.movieId, movieIds))
    .orderBy(asc(movieGenres.movieId), asc(movieGenres.position));
  for (const r of rows) {
    const g = out.get(r.movieId) ?? { ids: [], names: [] };
    g.ids.push(r.id);
    g.names.push(r.mn);
    out.set(r.movieId, g);
  }
  return out;
}

/**
 * Replaces a film's genres with `genreIds` in that order (first = main) and mirrors the visible
 * Mongolian names into the legacy `movies.genres` column. Unknown ids are a 400.
 */
export async function setMovieGenres(db: Conn, movieId: string, genreIds: string[]): Promise<void> {
  const found = genreIds.length
    ? await db.select().from(genres).where(inArray(genres.id, genreIds))
    : [];
  if (found.length !== genreIds.length) throw badRequest('unknown_genre');
  const byId = new Map(found.map((g) => [g.id, g]));
  await db.delete(movieGenres).where(eq(movieGenres.movieId, movieId));
  if (genreIds.length > 0) {
    await db
      .insert(movieGenres)
      .values(genreIds.map((genreId, position) => ({ movieId, genreId, position })));
  }
  await db
    .update(movies)
    .set({
      genres: genreIds.flatMap((gid) => {
        const g = byId.get(gid);
        return g && !g.hidden ? [g.nameMn] : [];
      }),
    })
    .where(eq(movies.id, movieId));
}

/** Genre ids for TMDB's genre ids, in TMDB's order; unknown and hidden ones are skipped. */
export async function genreIdsForTmdb(db: Conn, tmdbIds: number[]): Promise<string[]> {
  if (tmdbIds.length === 0) return [];
  const rows = await db
    .select({ id: genres.id, tmdbId: genres.tmdbId })
    .from(genres)
    .where(and(inArray(genres.tmdbId, tmdbIds), eq(genres.hidden, false)));
  const byTmdb = new Map(rows.map((r) => [r.tmdbId, r.id]));
  return [...new Set(tmdbIds)]
    .flatMap((t) => {
      const id = byTmdb.get(t);
      return id ? [id] : [];
    })
    .slice(0, MAX_MOVIE_GENRES);
}
