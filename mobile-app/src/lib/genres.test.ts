import { describe, expect, it } from 'vitest';
import { genreNames, mainGenre } from './genres';

const film = { genres: ['Драм', 'Тулаант'], genresEn: ['Drama', 'Action'] };

describe('genres', () => {
  it('lists the genres in the app language, main first', () => {
    expect(genreNames(film, 'mn')).toEqual(['Драм', 'Тулаант']);
    expect(genreNames(film, 'en')).toEqual(['Drama', 'Action']);
  });

  it('falls back to Mongolian when the API sent no English names', () => {
    expect(genreNames({ genres: ['Драм'], genresEn: [] }, 'en')).toEqual(['Драм']);
  });

  it('shows only the main genre on cards', () => {
    expect(mainGenre(film, 'en')).toBe('Drama');
    expect(mainGenre({ genres: [], genresEn: [] }, 'mn')).toBeUndefined();
  });
});
