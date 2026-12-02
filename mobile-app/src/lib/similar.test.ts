import { describe, expect, it } from 'vitest';
import type { MovieSummary } from '@/shared';
import { similarMovies } from './similar';

const film = (id: string, genres: string[], status: 'now' | 'soon', releaseDate: string) =>
  ({ id, title: id, genres, status, releaseDate }) as MovieSummary;

describe('similarMovies', () => {
  const me = film('me', ['Action', 'Sci-Fi'], 'now', '2026-12-18');
  const pool = [
    me,
    film('drama', ['Drama'], 'now', '2026-12-17'),
    film('one', ['action'], 'soon', '2026-12-20'),
    film('two', ['Action', 'Sci-Fi'], 'soon', '2027-05-01'),
    film('oneNow', ['Action'], 'now', '2026-06-01'),
    film('two', ['Action', 'Sci-Fi'], 'soon', '2027-05-01'),
  ];

  it('ranks shared genres, then same status, then nearest release; drops itself and repeats', () => {
    expect(similarMovies(me, pool).map((m) => m.id)).toEqual(['two', 'oneNow', 'one', 'drama']);
  });

  it('falls back to status and release when the film has no genres', () => {
    const bare = film('bare', [], 'now', '2026-12-18');
    expect(similarMovies(bare, pool, 2).map((m) => m.id)).toEqual(['me', 'drama']);
  });
});
