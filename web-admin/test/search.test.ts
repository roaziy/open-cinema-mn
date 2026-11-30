import { describe, expect, it } from 'vitest';
import { matches } from '@/lib/search';

describe('matches', () => {
  it.each([
    ['tailan', 'Тайлан'],
    ['taylan', 'Тайлан'],
    ['uzver', 'Үзвэр'],
    ['vzver', 'Үзвэр'],
    ['irts', 'Ирц'],
    ['khyanalt', 'Хяналтын самбар'],
    ['durgelt', 'Борлуулалт, дүүргэлт'],
    ['zal', 'Заал'],
    ['тайл', 'Тайлан'],
    ['shangri', 'Shangri-La Ulaanbaatar'],
    ['ulanbatar', 'Shangri-La Ulaanbaatar'],
  ])('finds %s in %s', (q, label) => {
    expect(matches(q, label)).toBe(true);
  });

  it('checks every text it is given, and an empty query matches all', () => {
    expect(matches('schedule', 'Үзвэр', 'schedule showtimes')).toBe(true);
    expect(matches('kino', 'Заал')).toBe(false);
    expect(matches('  ', 'Заал')).toBe(true);
  });
});
