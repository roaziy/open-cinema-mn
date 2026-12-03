import type { MovieSummary } from '@/shared';

const day = (date: string): number => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

/**
 * Films like `movie` out of `pool` (itself left out, duplicates dropped): most genres in common
 * first, then the same status (showing / not yet open), then the closest release date.
 */
export function similarMovies(
  movie: Pick<MovieSummary, 'id' | 'genres' | 'status' | 'releaseDate'>,
  pool: MovieSummary[],
  limit = 10,
): MovieSummary[] {
  const genres = new Set(movie.genres.map((g) => g.trim().toLowerCase()));
  const seen = new Set([movie.id]);
  const scored = pool.flatMap((m) => {
    if (seen.has(m.id)) return [];
    seen.add(m.id);
    const shared = m.genres.filter((g) => genres.has(g.trim().toLowerCase())).length;
    return [
      {
        m,
        shared,
        same: m.status === movie.status ? 1 : 0,
        gap: Math.abs(day(m.releaseDate) - day(movie.releaseDate)),
      },
    ];
  });
  scored.sort((a, b) => b.shared - a.shared || b.same - a.same || a.gap - b.gap);
  return scored.slice(0, limit).map((x) => x.m);
}
