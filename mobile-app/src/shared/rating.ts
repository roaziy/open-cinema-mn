import { z } from 'zod';

/** MPA film ratings, mildest first. The apps draw each one as type in an outlined box. */
export const AGE_RATINGS = ['G', 'PG', 'PG-13', 'R', 'NC-17'] as const;
export const AgeRatingSchema = z.enum(AGE_RATINGS);
export type AgeRating = z.infer<typeof AgeRatingSchema>;

/** What each rating allows, in Mongolian: the admin picker's caption. */
export const AGE_RATING_NOTE: Record<AgeRating, string> = {
  G: 'Бүх насныханд',
  PG: 'Эцэг эхийн зөвлөгөөтэй',
  'PG-13': '13-аас доош насныхан эцэг эхийн хяналттай',
  R: '17-оос доош насныхан насанд хүрэгчтэй',
  'NC-17': '17 ба түүнээс доош насныханд хориотой',
};

/**
 * A free-text rating read as an MPA one: "PG13" is PG-13, "16+" is R, a bare "U" is G; null when
 * it names nothing ("-", "M"). Ages follow the table the TMDB import used before migration 0012
 * (0+ G, 6+ PG, 12+ PG-13, 16+ R, 18+ NC-17). That migration maps stored values the same way in
 * SQL: keep the two in step.
 */
export function toAgeRating(raw: string): AgeRating | null {
  const s = raw.toUpperCase().replace(/[\s_-]/g, '');
  if (s === 'NC17') return 'NC-17';
  if (s === 'PG13') return 'PG-13';
  if (s === 'G' || s === 'PG' || s === 'R') return s;
  if (/^(U|ALL|AL|TP|L)$/.test(s)) return 'G';
  const n = raw.match(/\d{1,2}/)?.[0];
  if (n === undefined) return null;
  const age = Number(n);
  return age < 6 ? 'G' : age < 12 ? 'PG' : age < 16 ? 'PG-13' : age < 18 ? 'R' : 'NC-17';
}

/**
 * A rating as the API sends it. ponytail: an API still on the pre-0012 schema sends free text
 * ("16+"); this reads that as its label (PG-13 when it names nothing) so the apps keep working
 * while the server catches up. Plain `AgeRatingSchema` once every server is migrated.
 */
export const AgeRatingWire = z.preprocess(
  (v) => (typeof v === 'string' ? (toAgeRating(v) ?? 'PG-13') : v),
  AgeRatingSchema,
);
