import type { Locale } from '@/i18n';
import type { MovieSummary } from '@/shared';

type WithGenres = Pick<MovieSummary, 'genres' | 'genresEn'>;

/** The film's genres in the app language, main genre first. English falls back to Mongolian. */
export function genreNames(m: WithGenres, locale: Locale): string[] {
  return locale === 'en' && m.genresEn.length > 0 ? m.genresEn : m.genres;
}

/** The one genre cards show: the film's main genre, or undefined when it has none. */
export const mainGenre = (m: WithGenres, locale: Locale): string | undefined =>
  genreNames(m, locale)[0];
