import { z } from 'zod';
import { avoidOrange } from '../palette';
import { AgeRatingSchema, AgeRatingWire } from '../rating';
import { CouponCodeSchema, CouponKindSchema } from './coupon';

export const SeatKindSchema = z.enum(['standard', 'premium', 'wheelchair', 'blocked']);
export type SeatKind = z.infer<typeof SeatKindSchema>;

export const HallGenParams = z
  .object({
    rows: z.number().int().min(1).max(52),
    seatsPerRow: z.number().int().min(1).max(60),
    seatPitchM: z.number().positive().max(2),
    rowSpacingM: z.number().positive().max(3),
    aisleAfter: z.array(z.number().int().min(1)),
    firstRowDistanceM: z.number().min(0).max(40),
    risePerRowM: z.number().min(0).max(1),
    /** Metres row A's end seats sit closer to the screen than its middle; 0 is a straight row. */
    curveM: z.number().min(0).max(3).default(0),
  })
  // Past half a row step the end seats would leave their own floor step in the 3D room.
  .refine((g) => g.curveM <= g.rowSpacingM / 2 + 1e-9, {
    path: ['curveM'],
    message: 'curveM must not exceed half the row spacing',
  });
export type HallGenParams = z.infer<typeof HallGenParams>;

// ---------------------------------------------------------------------------------------------
// Admin API (/v1/admin). Requests are `*Body` / `*Query`, responses are `*Schema`.
// ---------------------------------------------------------------------------------------------

const Uuid = z.string().uuid();
const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
/** A film tone: whatever is typed, it is stored without orange. */
const Tone = Hex.transform(avoidOrange);
const IsoInstant = z.string().datetime({ offset: true });
/** Ulaanbaatar calendar date, YYYY-MM-DD. */
export const UbDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    // Out-of-range parts make Date invalid (toISOString would throw); overflow (02-30) rolls over.
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
  }, 'not a real date');
const HttpUrl = z
  .string()
  .max(1000)
  .regex(/^https?:\/\/[^\s/][^\s]*$/i, 'must be an http(s) URL');
const PriceMnt = z.number().int().positive().max(10_000_000);

export const AdminBranchBody = z.object({
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().min(1).max(300),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  /** No default: a PATCH that leaves the photo out must keep it. null removes it. */
  imageUrl: HttpUrl.nullable().optional(),
});
export type AdminBranchBody = z.infer<typeof AdminBranchBody>;
export const AdminBranchPatch = AdminBranchBody.partial();
export type AdminBranchPatch = z.infer<typeof AdminBranchPatch>;

export const AdminHallBody = z.object({
  branchId: Uuid,
  name: z.string().trim().min(1).max(120),
  screen_width_m: z.number().positive().max(40),
  screen_height_m: z.number().positive().max(20),
  imageUrl: HttpUrl.nullable().optional(),
  gen: HallGenParams,
});
export type AdminHallBody = z.infer<typeof AdminHallBody>;

export const AdminHallPatch = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  screen_width_m: z.number().positive().max(40).optional(),
  screen_height_m: z.number().positive().max(20).optional(),
  /** Left out keeps the photo; null removes it. */
  imageUrl: HttpUrl.nullable().optional(),
  /** True takes the hall out of use, false brings it back. */
  retired: z.boolean().optional(),
});
export type AdminHallPatch = z.infer<typeof AdminHallPatch>;

export const AdminHallRegenerateBody = z.object({ gen: HallGenParams });
export type AdminHallRegenerateBody = z.infer<typeof AdminHallRegenerateBody>;

export const AdminSeatChangesBody = z.object({
  changes: z
    .array(z.object({ seatId: Uuid, kind: SeatKindSchema }))
    .min(1)
    .max(3200),
});
export type AdminSeatChangesBody = z.infer<typeof AdminSeatChangesBody>;

export const AdminHallListQuery = z.object({ branchId: Uuid.optional() });

export const AdminHallSchema = z.object({
  id: z.string(),
  branchId: z.string(),
  name: z.string(),
  screen_width_m: z.number(),
  screen_height_m: z.number(),
  screen_x_m: z.number(),
  /** Defaults so an admin talking to an API from before hall photos still lists the halls. */
  imageUrl: z.string().nullable().default(null),
  seatCount: z.number().int(),
  /** True once any ticket was ever issued for one of the hall's seats: it cannot be regenerated. */
  locked: z.boolean(),
  /** Defaults so an admin talking to an older API still parses. */
  retired: z.boolean().default(false),
});
export type AdminHall = z.infer<typeof AdminHallSchema>;

export const AdminSeatSchema = z.object({
  id: z.string(),
  rowLabel: z.string(),
  number: z.number().int(),
  x_m: z.number(),
  y_m: z.number(),
  z_m: z.number(),
  kind: SeatKindSchema,
});
export type AdminSeat = z.infer<typeof AdminSeatSchema>;

export const AdminHallDetailSchema = AdminHallSchema.extend({ seats: z.array(AdminSeatSchema) });
export type AdminHallDetail = z.infer<typeof AdminHallDetailSchema>;

export const MAX_MOVIE_GENRES = 5;
/** Genre ids in picking order; the first is the film's main genre. */
const GenreIds = z
  .array(Uuid)
  .max(MAX_MOVIE_GENRES)
  .refine((ids) => new Set(ids).size === ids.length, 'duplicate genre');

export const AdminMovieBody = z.object({
  title: z.string().trim().min(1).max(200),
  synopsis: z.string().max(5000).default(''),
  shortSynopsis: z.string().trim().max(160).default(''),
  durationMin: z.number().int().min(1).max(600),
  ageRating: AgeRatingSchema,
  genreIds: GenreIds.default([]),
  posterUrl: HttpUrl,
  /** Required for every film saved from the admin; films imported from TMDB may lack one. */
  logoUrl: HttpUrl,
  backdropUrl: HttpUrl.nullable().default(null),
  trailerUrl: HttpUrl.nullable().default(null),
  tone: Tone.default('#2E6BF0'),
  releaseDate: UbDate,
  status: z.enum(['now', 'soon', 'archived']).default('soon'),
});
export type AdminMovieBody = z.infer<typeof AdminMovieBody>;
// Partial without the defaults: a PATCH must only touch the fields it names.
export const AdminMoviePatch = z
  .object({
    title: AdminMovieBody.shape.title,
    synopsis: z.string().max(5000),
    shortSynopsis: z.string().trim().max(160),
    durationMin: AdminMovieBody.shape.durationMin,
    ageRating: AgeRatingSchema,
    genreIds: GenreIds,
    posterUrl: HttpUrl,
    logoUrl: HttpUrl,
    backdropUrl: HttpUrl.nullable(),
    trailerUrl: HttpUrl.nullable(),
    tone: Tone,
    releaseDate: UbDate,
    status: z.enum(['now', 'soon', 'archived']),
  })
  .partial();
export type AdminMoviePatch = z.infer<typeof AdminMoviePatch>;

export const AdminMovieSchema = z.object({
  id: z.string(),
  title: z.string(),
  synopsis: z.string(),
  shortSynopsis: z.string().default(''),
  durationMin: z.number().int(),
  ageRating: AgeRatingWire,
  /** Ordered like `genreIds`; main genre first. */
  genres: z.array(z.string()),
  genreIds: z.array(z.string()).default([]),
  posterUrl: z.string(),
  logoUrl: z.string().nullable().default(null),
  backdropUrl: z.string().nullable(),
  trailerUrl: z.string().nullable(),
  tone: z.string(),
  releaseDate: z.string(),
  status: z.enum(['now', 'soon', 'archived']),
});
export type AdminMovie = z.infer<typeof AdminMovieSchema>;

export const AdminGenreBody = z.object({
  nameMn: z.string().trim().min(1).max(40),
  nameEn: z.string().trim().min(1).max(40),
});
export type AdminGenreBody = z.infer<typeof AdminGenreBody>;
export const AdminGenrePatch = z
  .object({
    nameMn: AdminGenreBody.shape.nameMn,
    nameEn: AdminGenreBody.shape.nameEn,
    sort: z.number().int().min(0).max(100_000),
    hidden: z.boolean(),
  })
  .partial();
export type AdminGenrePatch = z.infer<typeof AdminGenrePatch>;

export const AdminGenreSchema = z.object({
  id: z.string(),
  slug: z.string(),
  nameMn: z.string(),
  nameEn: z.string(),
  sort: z.number().int(),
  hidden: z.boolean(),
  movieCount: z.number().int(),
});
export type AdminGenre = z.infer<typeof AdminGenreSchema>;

export const UploadResultSchema = z.object({ url: z.string() });
export type UploadResult = z.infer<typeof UploadResultSchema>;

const ShowtimeFormat = z.enum(['2D', '3D', 'IMAX']);

export const AdminShowtimeBody = z.object({
  movieId: Uuid,
  hallId: Uuid,
  startsAt: IsoInstant,
  format: ShowtimeFormat.default('2D'),
  priceStandard: PriceMnt,
  pricePremium: PriceMnt,
});
export type AdminShowtimeBody = z.infer<typeof AdminShowtimeBody>;
export const AdminShowtimePatch = z
  .object({
    movieId: Uuid,
    hallId: Uuid,
    startsAt: IsoInstant,
    format: ShowtimeFormat,
    priceStandard: PriceMnt,
    pricePremium: PriceMnt,
  })
  .partial();
export type AdminShowtimePatch = z.infer<typeof AdminShowtimePatch>;

export const AdminShowtimeListQuery = z.object({
  branchId: Uuid.optional(),
  hallId: Uuid.optional(),
  movieId: Uuid.optional(),
  from: UbDate.optional(),
  to: UbDate.optional(),
});
export type AdminShowtimeListQuery = z.infer<typeof AdminShowtimeListQuery>;

export const AdminShowtimeSchema = z.object({
  id: z.string(),
  movieId: z.string(),
  movieTitle: z.string(),
  hallId: z.string(),
  hallName: z.string(),
  branchId: z.string(),
  branchName: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  format: ShowtimeFormat,
  priceStandard: z.number().int(),
  pricePremium: z.number().int(),
  status: z.enum(['scheduled', 'cancelled']),
  sold: z.number().int(),
  capacity: z.number().int(),
});
export type AdminShowtime = z.infer<typeof AdminShowtimeSchema>;

export const AdminShowtimeListSchema = z.object({
  items: z.array(AdminShowtimeSchema),
  /** True when more than the cap (500) matched; narrow the filters. */
  truncated: z.boolean(),
});
export type AdminShowtimeList = z.infer<typeof AdminShowtimeListSchema>;

export const ShowtimeCancelResultSchema = z.object({
  id: z.string(),
  status: z.literal('cancelled'),
  /** Paid bookings cancelled by this call; 0 when the showtime was already cancelled. */
  cancelledBookings: z.number().int(),
  cancelledTickets: z.number().int(),
  /** Integer MNT handed back to the paying customers (what was captured, not today's prices). */
  refundAmount: z.number().int(),
});
export type ShowtimeCancelResult = z.infer<typeof ShowtimeCancelResultSchema>;

/** `GET /admin/showtimes/:id/cancel-preview`: what confirming a cancellation would do. */
export const ShowtimeCancelPreviewSchema = z.object({
  id: z.string(),
  startsAt: z.string(),
  paidBookings: z.number().int(),
  tickets: z.number().int(),
  /** Sum of what the paid bookings actually paid. */
  refundAmount: z.number().int(),
  /** Unpaid bookings that will be expired. */
  pendingBookings: z.number().int(),
  /** Unexpired seat holds that will be dropped. */
  activeHolds: z.number().int(),
});
export type ShowtimeCancelPreview = z.infer<typeof ShowtimeCancelPreviewSchema>;

export const AdminStaffBody = z.object({
  phone: z.string().min(1).max(30),
  name: z.string().trim().min(1).max(120),
  branchId: Uuid,
});
export type AdminStaffBody = z.infer<typeof AdminStaffBody>;

export const AdminStaffSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  phone: z.string().nullable(),
  branchId: z.string().nullable(),
  branchName: z.string().nullable(),
});
export type AdminStaff = z.infer<typeof AdminStaffSchema>;

export const AdminReportQuery = z
  .object({ from: UbDate, to: UbDate, branchId: Uuid.optional() })
  .refine((q) => q.from <= q.to, { message: 'from must not be after to', path: ['from'] });
export type AdminReportQuery = z.infer<typeof AdminReportQuery>;

export const AdminReportSchema = z.object({
  totals: z.object({
    /** Money actually paid (after coupons and points). */
    revenue: z.number().int(),
    tickets: z.number().int(),
    /** Sold seats / capacity over scheduled showtimes, 0..1. */
    occupancy: z.number(),
    /** Taken off paid orders by coupons, in MNT. */
    couponDiscount: z.number().int(),
    /** Paid with bonus points on paid orders, in MNT (1 point = 1₮). */
    pointsRedeemed: z.number().int(),
  }),
  byDay: z.array(
    z.object({
      date: UbDate,
      revenue: z.number().int(),
      tickets: z.number().int(),
      occupancy: z.number(),
    }),
  ),
  byMovie: z.array(
    z.object({
      movieId: z.string(),
      title: z.string(),
      revenue: z.number().int(),
      tickets: z.number().int(),
      occupancy: z.number(),
    }),
  ),
  byHall: z.array(
    z.object({
      hallId: z.string(),
      hallName: z.string(),
      branchName: z.string(),
      revenue: z.number().int(),
      tickets: z.number().int(),
      occupancy: z.number(),
    }),
  ),
});
export type AdminReport = z.infer<typeof AdminReportSchema>;

export const AdminDashboardQuery = z.object({ branchId: Uuid.optional() });

const DayKpis = z.object({
  revenue: z.number().int(),
  tickets: z.number().int(),
  occupancy: z.number(),
});

export const AdminDashboardSchema = z.object({
  today: DayKpis,
  yesterday: DayKpis,
  refundsToday: z.object({ count: z.number().int(), amount: z.number().int() }),
  /** 24 entries, Ulaanbaatar hours 0..23. */
  hourlySales: z.array(
    z.object({ hour: z.number().int(), revenue: z.number().int(), tickets: z.number().int() }),
  ),
  topFilms: z.array(
    z.object({
      movieId: z.string(),
      title: z.string(),
      posterUrl: z.string(),
      tone: z.string(),
      revenue: z.number().int(),
      tickets: z.number().int(),
    }),
  ),
  upcoming: z.array(
    z.object({
      id: z.string(),
      startsAt: z.string(),
      movieTitle: z.string(),
      hallName: z.string(),
      branchName: z.string(),
      sold: z.number().int(),
      capacity: z.number().int(),
    }),
  ),
});
export type AdminDashboard = z.infer<typeof AdminDashboardSchema>;

// ---------------------------------------------------------------------------------------------
// Coupons (/v1/admin/coupons)
// ---------------------------------------------------------------------------------------------

export const AdminCouponBody = z
  .object({
    code: CouponCodeSchema,
    kind: CouponKindSchema,
    /** Percent 1–100, or a fixed MNT amount. */
    value: z.number().int().positive().max(10_000_000),
    /** Paid orders that may use it in total; null is unlimited. */
    maxUses: z.number().int().positive().max(1_000_000).nullable().default(null),
    /** Paid orders one customer may use it on. */
    perUserLimit: z.number().int().positive().max(1000).default(1),
    /** Last moment it can be used; null never runs out. */
    expiresAt: IsoInstant.nullable().default(null),
  })
  .refine((c) => c.kind !== 'percent' || c.value <= 100, {
    path: ['value'],
    message: 'a percent coupon is at most 100',
  });
export type AdminCouponBody = z.infer<typeof AdminCouponBody>;

/** `PATCH /v1/admin/coupons/:id`: switch it off (or on again). Nothing else changes once used. */
export const AdminCouponPatch = z.object({ disabled: z.boolean() });
export type AdminCouponPatch = z.infer<typeof AdminCouponPatch>;

export const AdminCouponSchema = z.object({
  id: z.string(),
  code: z.string(),
  kind: CouponKindSchema,
  value: z.number().int(),
  maxUses: z.number().int().nullable(),
  perUserLimit: z.number().int(),
  expiresAt: z.string().nullable(),
  disabledAt: z.string().nullable(),
  createdAt: z.string(),
  /** Paid orders that used it. */
  uses: z.number().int(),
  /** MNT it took off those orders. */
  discountTotal: z.number().int(),
});
export type AdminCoupon = z.infer<typeof AdminCouponSchema>;

/** The app's "trending" list: `auto` ranks by sales, `manual` puts the admin's picks first. */
export const TrendingSetting = z.object({
  mode: z.enum(['auto', 'manual']),
  movieIds: z
    .array(Uuid)
    .max(3)
    .refine((ids) => new Set(ids).size === ids.length, 'movies must be unique')
    .default([]),
});
export type TrendingSetting = z.infer<typeof TrendingSetting>;

export const AdminTrendingSchema = z.object({
  mode: TrendingSetting.shape.mode,
  movieIds: z.array(z.string()),
  /** The films the app shows right now. */
  preview: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      posterUrl: z.string(),
      status: z.enum(['now', 'soon']),
    }),
  ),
});
export type AdminTrending = z.infer<typeof AdminTrendingSchema>;
