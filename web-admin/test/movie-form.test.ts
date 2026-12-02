import { describe, expect, it } from 'vitest';
import { initialForm, toBody } from '../components/movies/movieForm';

const filled = {
  ...initialForm(null),
  title: 'Godzilla Minus Zero',
  durationMin: '135',
  ageRating: 'R' as const,
  posterUrl: 'https://cdn.test/p.webp',
  logoUrl: 'https://cdn.test/logo.png',
  releaseDate: '2026-11-06',
};

describe('movie form', () => {
  it('saves with a picked rating, a logo and a short blurb', () => {
    const r = toBody({ ...filled, shortSynopsis: '  Дайны дараах Япон.  ' });
    expect(r).toMatchObject({
      ok: true,
      body: {
        ageRating: 'R',
        logoUrl: 'https://cdn.test/logo.png',
        shortSynopsis: 'Дайны дараах Япон.',
      },
    });
  });

  it('will not save without a logo or a rating', () => {
    expect(toBody({ ...filled, logoUrl: '' })).toEqual({
      ok: false,
      problems: ['Лого: буруу эсвэл дутуу байна'],
    });
    expect(toBody({ ...filled, ageRating: '' })).toEqual({
      ok: false,
      problems: ['Насны ангилал: буруу эсвэл дутуу байна'],
    });
  });

  it('sends the picked genres in order, at most 5, no repeats', () => {
    const ids = [1, 2, 3, 4, 5, 6].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
    expect(toBody({ ...filled, genreIds: ids.slice(0, 3) })).toMatchObject({
      ok: true,
      body: { genreIds: ids.slice(0, 3) },
    });
    expect(toBody({ ...filled, genreIds: ids })).toEqual({
      ok: false,
      problems: ['Төрөл: буруу эсвэл дутуу байна'],
    });
    expect(toBody({ ...filled, genreIds: [ids[0] as string, ids[0] as string] }).ok).toBe(false);
  });

  it('fills an old film with no logo or blurb as empty', () => {
    const f = initialForm({
      id: '1',
      title: 'Old',
      synopsis: 's',
      shortSynopsis: '',
      durationMin: 90,
      ageRating: 'PG-13',
      genres: [],
      genreIds: [],
      posterUrl: 'p',
      logoUrl: null,
      backdropUrl: null,
      trailerUrl: null,
      tone: '#2E6BF0',
      releaseDate: '2026-01-01',
      status: 'now',
    });
    expect(f).toMatchObject({ logoUrl: '', shortSynopsis: '', ageRating: 'PG-13' });
  });
});
