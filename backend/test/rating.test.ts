import { describe, expect, it } from 'vitest';
import {
  AgeRatingWire,
  BranchSchema,
  dotDate,
  MovieDetailSchema,
  toAgeRating,
} from '../src/shared';

describe('toAgeRating', () => {
  it('keeps MPA labels however they were typed', () => {
    expect(toAgeRating('R')).toBe('R');
    expect(toAgeRating('PG13')).toBe('PG-13');
    expect(toAgeRating('pg 13')).toBe('PG-13');
    expect(toAgeRating('nc-17')).toBe('NC-17');
    expect(toAgeRating('G')).toBe('G');
  });

  it('maps ages by the old import table', () => {
    expect(['0+', '3+', '6+', '7+', '12+', '13+', '16+', '17+', '18+'].map(toAgeRating)).toEqual([
      'G',
      'G',
      'PG',
      'PG',
      'PG-13',
      'PG-13',
      'R',
      'R',
      'NC-17',
    ]);
    expect(toAgeRating('MA15+')).toBe('PG-13');
    expect(toAgeRating('R18')).toBe('NC-17');
    expect(toAgeRating('U')).toBe('G');
  });

  it('says nothing for values that name no rating', () => {
    expect(toAgeRating('-')).toBeNull();
    expect(toAgeRating('')).toBeNull();
    expect(toAgeRating('M')).toBeNull();
  });
});

describe('reading a movie from an API', () => {
  it('reads a pre-0012 rating as its label and defaults the new fields', () => {
    expect(AgeRatingWire.parse('16+')).toBe('R');
    expect(AgeRatingWire.parse('-')).toBe('PG-13');
    const m = MovieDetailSchema.parse({
      id: '1',
      title: 'T',
      posterUrl: 'p',
      backdropUrl: null,
      tone: '#112233',
      ageRating: 'PG13',
      durationMin: 135,
      genres: [],
      status: 'now',
      releaseDate: '2026-11-06',
      synopsis: 's',
      trailerUrl: null,
    });
    expect(m).toMatchObject({ ageRating: 'PG-13', shortSynopsis: '', logoUrl: null });
  });
});

describe('reading a branch from an API', () => {
  it('has no photo until one is uploaded, even from an API that predates photos', () => {
    const b = BranchSchema.parse({ id: '1', name: 'Төв', address: 'УБ', lat: 47.9, lng: 106.9 });
    expect(b.imageUrl).toBeNull();
  });
});

describe('dotDate', () => {
  it('prints a release date with dots', () => {
    expect(dotDate('2026-11-06')).toBe('2026.11.06');
  });
});
