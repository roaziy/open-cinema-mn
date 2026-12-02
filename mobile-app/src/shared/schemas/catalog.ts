import { z } from 'zod';
import { AgeRatingWire } from '../rating';
import { SeatKindSchema } from './admin';

export const BranchSchema = z.object({
  id: z.string(),
  name: z.string(),
  address: z.string(),
  lat: z.number(),
  lng: z.number(),
  /** The building's photo; null until the admin uploads one (the apps draw a placeholder). */
  imageUrl: z.string().nullable().default(null),
});
export type Branch = z.infer<typeof BranchSchema>;

export const MovieSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  posterUrl: z.string(),
  backdropUrl: z.string().nullable(),
  tone: z.string(),
  ageRating: AgeRatingWire,
  durationMin: z.number().int(),
  /** Mongolian names, main genre first; cards show only the first. */
  genres: z.array(z.string()),
  /** The same genres in English; empty from an API that predates managed genres. */
  genresEn: z.array(z.string()).default([]),
  status: z.enum(['now', 'soon']),
  releaseDate: z.string(),
  /** The film's title logo (transparent PNG/WebP); null until the admin uploads one. */
  logoUrl: z.string().nullable().default(null),
  /** Up to 160 characters for the header; empty when the admin wrote none (show `synopsis`). */
  shortSynopsis: z.string().default(''),
  synopsis: z.string().default(''),
});
export type MovieSummary = z.infer<typeof MovieSummarySchema>;

export const MovieDetailSchema = MovieSummarySchema.extend({
  trailerUrl: z.string().nullable(),
});
export type MovieDetail = z.infer<typeof MovieDetailSchema>;

export const ShowtimeFormatSchema = z.enum(['2D', '3D', 'IMAX']);
export type ShowtimeFormat = z.infer<typeof ShowtimeFormatSchema>;

export const ShowtimeSlotSchema = z.object({
  id: z.string(),
  startsAt: z.string(),
  format: ShowtimeFormatSchema,
  priceStandard: z.number().int(),
  pricePremium: z.number().int(),
  seatsLeft: z.number().int(),
  capacity: z.number().int(),
  hallName: z.string(),
});
export type ShowtimeSlot = z.infer<typeof ShowtimeSlotSchema>;

export const BranchShowtimesSchema = z.object({
  branch: BranchSchema,
  showtimes: z.array(ShowtimeSlotSchema),
});
export type BranchShowtimes = z.infer<typeof BranchShowtimesSchema>;

/** One film's showtimes at one cinema on one day (a cinema's day lists these). */
export const MovieShowtimesSchema = z.object({
  movie: MovieSummarySchema,
  showtimes: z.array(ShowtimeSlotSchema),
});
export type MovieShowtimes = z.infer<typeof MovieShowtimesSchema>;

export const SeatStateValueSchema = z.enum(['free', 'held', 'sold']);
export type SeatStateValue = z.infer<typeof SeatStateValueSchema>;

export const SeatStateSchema = z.object({
  id: z.string(),
  rowLabel: z.string(),
  number: z.number().int(),
  x_m: z.number(),
  y_m: z.number(),
  z_m: z.number(),
  kind: SeatKindSchema,
  state: SeatStateValueSchema,
});
export type SeatState = z.infer<typeof SeatStateSchema>;

export const SeatMapShowtimeSchema = ShowtimeSlotSchema.extend({
  movie: MovieSummarySchema,
  branch: BranchSchema,
  status: z.string(),
});
export type SeatMapShowtime = z.infer<typeof SeatMapShowtimeSchema>;

export const SeatMapSchema = z.object({
  showtime: SeatMapShowtimeSchema,
  hall: z.object({
    id: z.string(),
    name: z.string(),
    screen_width_m: z.number(),
    screen_height_m: z.number(),
    screen_x_m: z.number(),
  }),
  seats: z.array(SeatStateSchema),
});
export type SeatMap = z.infer<typeof SeatMapSchema>;

export const SeatDeltaSchema = z.object({
  seatId: z.string(),
  state: SeatStateValueSchema,
});
export type SeatDelta = z.infer<typeof SeatDeltaSchema>;
