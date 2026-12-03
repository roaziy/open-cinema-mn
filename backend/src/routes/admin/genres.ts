import { and, asc, eq, ne, or, sql } from 'drizzle-orm';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import type { Db } from '../../db/client';
import { genres, movieGenres } from '../../db/schema';
import {
  badRequest,
  conflict,
  isForeignKeyViolation,
  isUniqueViolation,
  notFound,
} from '../../lib/errors';
import { uuidParam, validate } from '../../lib/http';
import { genreSlug } from '../../services/genres';
import { type AdminGenre, AdminGenreBody, AdminGenrePatch } from '../../shared';

type Row = typeof genres.$inferSelect;

const view = (g: Row, movieCount: number): AdminGenre => ({
  id: g.id,
  slug: g.slug,
  nameMn: g.nameMn,
  nameEn: g.nameEn,
  sort: g.sort,
  hidden: g.hidden,
  movieCount,
});

const count = (db: Db) =>
  db
    .select({
      genreId: movieGenres.genreId,
      n: sql<number>`count(*)::int`.as('n'),
    })
    .from(movieGenres)
    .groupBy(movieGenres.genreId)
    .as('uses');

export function createAdminGenresRouter({ db }: AppDeps): Router {
  const r = Router();

  const one = async (id: string): Promise<AdminGenre> => {
    const u = count(db);
    const [row] = await db
      .select({ g: genres, n: u.n })
      .from(genres)
      .leftJoin(u, eq(u.genreId, genres.id))
      .where(eq(genres.id, id));
    if (!row) throw notFound();
    return view(row.g, row.n ?? 0);
  };

  /** A genre sharing the slug or either name (names compared case-insensitively). */
  const taken = async (
    b: { slug?: string; nameMn?: string; nameEn?: string },
    exceptId?: string,
  ) => {
    const same = [
      b.slug ? eq(genres.slug, b.slug) : undefined,
      b.nameMn ? sql`lower(${genres.nameMn}) = lower(${b.nameMn})` : undefined,
      b.nameEn ? sql`lower(${genres.nameEn}) = lower(${b.nameEn})` : undefined,
    ].filter((x) => x !== undefined);
    if (same.length === 0) return false;
    const [hit] = await db
      .select({ id: genres.id })
      .from(genres)
      .where(and(or(...same), exceptId ? ne(genres.id, exceptId) : undefined))
      .limit(1);
    return Boolean(hit);
  };

  r.get('/genres', async (_req, res) => {
    const u = count(db);
    const rows = await db
      .select({ g: genres, n: u.n })
      .from(genres)
      .leftJoin(u, eq(u.genreId, genres.id))
      .orderBy(asc(genres.sort), asc(genres.nameMn));
    res.json(rows.map((x) => view(x.g, x.n ?? 0)));
  });

  r.post('/genres', validate(AdminGenreBody), async (req, res) => {
    const b = req.body as AdminGenreBody;
    const slug = genreSlug(b.nameEn);
    if (!slug) throw badRequest('invalid_genre_name');
    if (await taken({ slug, nameMn: b.nameMn, nameEn: b.nameEn })) throw conflict('genre_exists');
    try {
      const [created] = await db
        .insert(genres)
        .values({
          slug,
          nameMn: b.nameMn,
          nameEn: b.nameEn,
          // Last in the picker; the admin reorders from there.
          sort: sql`(select coalesce(max(${genres.sort}), 0) + 10 from ${genres})`,
        })
        .returning({ id: genres.id });
      res.status(201).json(await one((created as { id: string }).id));
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict('genre_exists');
      throw err;
    }
  });

  r.patch('/genres/:id', validate(AdminGenrePatch), async (req, res) => {
    const id = uuidParam(req);
    const patch = req.body as AdminGenrePatch;
    if (Object.keys(patch).length === 0) {
      res.json(await one(id));
      return;
    }
    if (await taken({ nameMn: patch.nameMn, nameEn: patch.nameEn }, id)) {
      throw conflict('genre_exists');
    }
    try {
      const gone = await db
        .update(genres)
        .set(patch)
        .where(eq(genres.id, id))
        .returning({ id: genres.id });
      if (gone.length === 0) throw notFound();
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict('genre_exists');
      throw err;
    }
    res.json(await one(id));
  });

  // A genre films still use is hidden instead, so their genre lists keep their order.
  r.delete('/genres/:id', async (req, res) => {
    const id = uuidParam(req);
    try {
      const gone = await db.delete(genres).where(eq(genres.id, id)).returning({ id: genres.id });
      if (gone.length === 0) throw notFound();
    } catch (err) {
      if (isForeignKeyViolation(err)) throw conflict('genre_in_use');
      throw err;
    }
    res.status(204).end();
  });

  return r;
}
