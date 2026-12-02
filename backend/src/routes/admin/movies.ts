import { and, desc, eq, gt } from 'drizzle-orm';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { movies, showtimes } from '../../db/schema';
import { conflict, isForeignKeyViolation, notFound } from '../../lib/errors';
import { uuidParam, validate } from '../../lib/http';
import { loadAttachedGenres, setMovieGenres } from '../../services/genres';
import { type AdminMovie, AdminMovieBody, AdminMoviePatch } from '../../shared';

type Attached = { ids: string[]; names: string[] };

const toAdminMovie = (m: typeof movies.$inferSelect, g?: Attached): AdminMovie => ({
  id: m.id,
  title: m.title,
  synopsis: m.synopsis,
  shortSynopsis: m.shortSynopsis,
  durationMin: m.durationMin,
  ageRating: m.ageRating,
  genres: g?.names ?? [],
  genreIds: g?.ids ?? [],
  posterUrl: m.posterUrl,
  logoUrl: m.logoUrl,
  backdropUrl: m.backdropUrl,
  trailerUrl: m.trailerUrl,
  tone: m.tone,
  releaseDate: m.releaseDate,
  status: m.status,
});

export function createAdminMoviesRouter({ db, clock }: AppDeps): Router {
  const r = Router();

  r.get('/movies', async (_req, res) => {
    const rows = await db.select().from(movies).orderBy(desc(movies.releaseDate), movies.title);
    const attached = await loadAttachedGenres(
      db,
      rows.map((m) => m.id),
    );
    res.json(rows.map((m) => toAdminMovie(m, attached.get(m.id))));
  });

  r.get('/movies/:id', async (req, res) => {
    const [row] = await db
      .select()
      .from(movies)
      .where(eq(movies.id, uuidParam(req)));
    if (!row) throw notFound();
    res.json(toAdminMovie(row, (await loadAttachedGenres(db, [row.id])).get(row.id)));
  });

  r.post('/movies', validate(AdminMovieBody), async (req, res) => {
    const { genreIds, ...values } = req.body as AdminMovieBody;
    const row = await db.transaction(async (tx) => {
      const [created] = await tx.insert(movies).values(values).returning();
      const m = created as typeof movies.$inferSelect;
      await setMovieGenres(tx, m.id, genreIds);
      return m;
    });
    res.status(201).json(toAdminMovie(row, (await loadAttachedGenres(db, [row.id])).get(row.id)));
  });

  r.patch('/movies/:id', validate(AdminMoviePatch), async (req, res) => {
    const id = uuidParam(req);
    const { genreIds, ...patch } = req.body as AdminMoviePatch;
    if (typeof patch.durationMin === 'number') {
      // A different running time would shift the cleaning gaps of showings already on sale.
      const [cur] = await db
        .select({ durationMin: movies.durationMin })
        .from(movies)
        .where(eq(movies.id, id));
      if (cur && cur.durationMin !== patch.durationMin) {
        const [future] = await db
          .select({ id: showtimes.id })
          .from(showtimes)
          .where(
            and(
              eq(showtimes.movieId, id),
              eq(showtimes.status, 'scheduled'),
              gt(showtimes.startsAt, clock()),
            ),
          )
          .limit(1);
        if (future) throw conflict('movie_locked');
      }
    }
    const row = await db.transaction(async (tx) => {
      const [m] =
        Object.keys(patch).length > 0
          ? await tx.update(movies).set(patch).where(eq(movies.id, id)).returning()
          : await tx.select().from(movies).where(eq(movies.id, id));
      if (!m) throw notFound();
      if (genreIds) await setMovieGenres(tx, id, genreIds);
      return m;
    });
    res.json(toAdminMovie(row, (await loadAttachedGenres(db, [row.id])).get(row.id)));
  });

  r.delete('/movies/:id', async (req, res) => {
    try {
      const gone = await db
        .delete(movies)
        .where(eq(movies.id, uuidParam(req)))
        .returning({ id: movies.id });
      if (gone.length === 0) throw notFound();
    } catch (err) {
      // A film with showings is archived, not deleted.
      if (isForeignKeyViolation(err)) throw conflict('in_use');
      throw err;
    }
    res.status(204).end();
  });

  return r;
}
