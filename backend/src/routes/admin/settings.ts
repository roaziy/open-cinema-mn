import { and, inArray, ne } from 'drizzle-orm';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { movies } from '../../db/schema';
import { badRequest } from '../../lib/errors';
import { validate } from '../../lib/http';
import { loadTrendingSetting, saveTrendingSetting, trendingMovies } from '../../services/trending';
import { type AdminTrending, TrendingSetting } from '../../shared';

export function createAdminSettingsRouter({ db, clock }: AppDeps): Router {
  const r = Router();

  const view = async (): Promise<AdminTrending> => {
    const setting = await loadTrendingSetting(db);
    const shown = await trendingMovies(db, clock());
    return {
      ...setting,
      preview: shown.map((m) => ({
        id: m.id,
        title: m.title,
        posterUrl: m.posterUrl,
        status: m.status === 'soon' ? 'soon' : 'now',
      })),
    };
  };

  r.get('/settings/trending', async (_req, res) => {
    res.json(await view());
  });

  r.put('/settings/trending', validate(TrendingSetting), async (req, res) => {
    const body = req.body as TrendingSetting;
    if (body.movieIds.length > 0) {
      const ok = await db
        .select({ id: movies.id })
        .from(movies)
        .where(and(inArray(movies.id, body.movieIds), ne(movies.status, 'archived')));
      if (ok.length !== body.movieIds.length) throw badRequest('unknown_movie');
    }
    await saveTrendingSetting(db, body);
    res.json(await view());
  });

  return r;
}
