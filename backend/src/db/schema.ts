import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgSequence,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { AGE_RATINGS, type ScanResult, type SeatKind, SeatKindSchema } from '../shared';

const id = () => uuid('id').primaryKey().default(sql`gen_random_uuid()`);
const ts = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => ts('created_at').notNull().defaultNow();

// `staff` and `admin` are kept only for the old rows; app accounts are guest or customer (see the
// users check) and back-office accounts live in `staff_accounts` with `staff_role`.
export const userRole = pgEnum('user_role', ['guest', 'customer', 'staff', 'admin']);
export const staffRole = pgEnum('staff_role', ['staff', 'admin']);
// Same values as the shared contract so API and clients cannot drift apart.
export const seatKind = pgEnum('seat_kind', SeatKindSchema.options as [SeatKind, ...SeatKind[]]);
export const ageRating = pgEnum('age_rating', AGE_RATINGS);
export const movieStatus = pgEnum('movie_status', ['now', 'soon', 'archived']);
export const showtimeFormat = pgEnum('showtime_format', ['2D', '3D', 'IMAX']);
export const showtimeStatus = pgEnum('showtime_status', ['scheduled', 'cancelled']);
export const bookingStatus = pgEnum('booking_status', [
  'pending',
  'paid',
  'failed',
  'expired',
  'cancelled',
]);
export const paymentStatus = pgEnum('payment_status', [
  'pending',
  'paid',
  'refunding',
  'failed',
  'refunded',
]);
export const loyaltyKind = pgEnum('loyalty_kind', ['earn', 'reverse', 'redeem', 'restore']);
export const couponKind = pgEnum('coupon_kind', ['percent', 'fixed']);
export const ticketStatus = pgEnum('ticket_status', ['valid', 'cancelled']);
export const scanResult = pgEnum('scan_result', [
  'admitted',
  'repeat',
  'already_used',
  'wrong_branch',
  'wrong_day',
  'invalid',
  'undone',
]);

/** Human-facing order numbers: OC-10000, OC-10001, ... */
export const bookingOrderSeq = pgSequence('booking_order_seq', { startWith: 10000 });

export const branches = pgTable('branches', {
  id: id(),
  name: text('name').notNull(),
  address: text('address').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  /** A photo of the building, uploaded by the admin; null shows the apps' placeholder. */
  imageUrl: text('image_url'),
  createdAt: createdAt(),
});

/** App accounts: guests and customers. Back-office accounts are in `staffAccounts`. */
export const users = pgTable(
  'users',
  {
    id: id(),
    role: userRole('role').notNull().default('customer'),
    phone: text('phone'),
    email: text('email'),
    emailVerifiedAt: ts('email_verified_at'),
    name: text('name'),
    // Shown on the loyalty card; assigned by the database, never by the app.
    memberNo: integer('member_no').notNull().generatedAlwaysAsIdentity({ startWith: 100001 }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('users_member_no_unique').on(t.memberNo),
    uniqueIndex('users_phone_unique').on(t.phone).where(sql`${t.phone} is not null`),
    uniqueIndex('users_email_unique').on(t.email).where(sql`${t.email} is not null`),
    check('users_role_check', sql`${t.role} in ('guest', 'customer')`),
  ],
);

/**
 * Back-office accounts: staff (sign in by SMS code) and admins (email + password). Independent of
 * `users`, so the same phone or email may also be a customer.
 */
export const staffAccounts = pgTable(
  'staff_accounts',
  {
    id: id(),
    role: staffRole('role').notNull().default('staff'),
    phone: text('phone'),
    email: text('email'),
    passwordHash: text('password_hash'),
    name: text('name'),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    failedLogins: integer('failed_logins').notNull().default(0),
    lockedUntil: ts('locked_until'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('staff_accounts_phone_unique').on(t.phone).where(sql`${t.phone} is not null`),
    uniqueIndex('staff_accounts_email_unique').on(t.email).where(sql`${t.email} is not null`),
  ],
);

export const otpCodes = pgTable(
  'otp_codes',
  {
    id: id(),
    target: text('target').notNull(),
    codeHash: text('code_hash').notNull(),
    expiresAt: ts('expires_at').notNull(),
    attempts: integer('attempts').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index('otp_codes_target_idx').on(t.target)],
);

export const sessions = pgTable(
  'sessions',
  {
    id: id(),
    // Exactly one of the two is set: an app account or a back-office account.
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    staffAccountId: uuid('staff_account_id').references(() => staffAccounts.id, {
      onDelete: 'cascade',
    }),
    refreshTokenHash: text('refresh_token_hash').notNull(),
    expiresAt: ts('expires_at').notNull(),
    revokedAt: ts('revoked_at'),
    // 'rotated' (replaced by a refresh), 'logout', or 'revoked_all' (reuse detected / forced).
    revokedReason: text('revoked_reason'),
    // When a refresh replaced this session; drives the short replay grace.
    rotatedAt: ts('rotated_at'),
    // sha256(client ip + user agent) of the client that rotated this session.
    rotatedByFp: text('rotated_by_fp'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('sessions_refresh_token_hash_unique').on(t.refreshTokenHash),
    index('sessions_user_idx').on(t.userId),
    index('sessions_staff_account_idx').on(t.staffAccountId),
    check('sessions_account_check', sql`num_nonnulls(${t.userId}, ${t.staffAccountId}) = 1`),
    check(
      'sessions_revoked_reason_check',
      sql`${t.revokedReason} in ('rotated', 'logout', 'revoked_all')`,
    ),
  ],
);

export const halls = pgTable(
  'halls',
  {
    id: id(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    screenWidthM: doublePrecision('screen_width_m').notNull(),
    screenHeightM: doublePrecision('screen_height_m').notNull(),
    screenXM: doublePrecision('screen_x_m').notNull(),
    screenYM: doublePrecision('screen_y_m').notNull().default(0),
    /** A photo of the hall, uploaded by the admin; null shows the admin's placeholder. */
    imageUrl: text('image_url'),
    /** Set when the hall is taken out of use; it keeps its history but is hidden from scheduling. */
    retiredAt: ts('retired_at'),
    createdAt: createdAt(),
  },
  (t) => [index('halls_branch_idx').on(t.branchId)],
);

export const seats = pgTable(
  'seats',
  {
    id: id(),
    hallId: uuid('hall_id')
      .notNull()
      .references(() => halls.id, { onDelete: 'cascade' }),
    rowLabel: text('row_label').notNull(),
    number: integer('number').notNull(),
    xM: doublePrecision('x_m').notNull(),
    yM: doublePrecision('y_m').notNull(),
    zM: doublePrecision('z_m').notNull().default(0),
    kind: seatKind('kind').notNull().default('standard'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('seats_hall_row_number_unique').on(t.hallId, t.rowLabel, t.number)],
);

export const movies = pgTable(
  'movies',
  {
    id: id(),
    title: text('title').notNull(),
    synopsis: text('synopsis').notNull().default(''),
    /** The header's blurb, at most 160 characters; empty means the apps show `synopsis`. */
    shortSynopsis: text('short_synopsis').notNull().default(''),
    durationMin: integer('duration_min').notNull(),
    ageRating: ageRating('age_rating').notNull(),
    genres: text('genres').array().notNull().default(sql`'{}'::text[]`),
    posterUrl: text('poster_url').notNull(),
    /** The film's title logo. Required by the admin form; null on rows made before it was. */
    logoUrl: text('logo_url'),
    backdropUrl: text('backdrop_url'),
    trailerUrl: text('trailer_url'),
    tone: text('tone').notNull().default('#2E6BF0'),
    releaseDate: date('release_date', { mode: 'string' }).notNull(),
    status: movieStatus('status').notNull().default('soon'),
    /** Set for films imported by `movies:update` (TMDB id); null for films added in the admin. */
    tmdbId: integer('tmdb_id'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('movies_tmdb_id_unique').on(t.tmdbId).where(sql`${t.tmdbId} is not null`)],
);

/** The admin-managed genre list. TMDB ids map imports onto it; hidden genres are never public. */
export const genres = pgTable('genres', {
  id: id(),
  slug: text('slug').notNull().unique(),
  nameMn: text('name_mn').notNull(),
  nameEn: text('name_en').notNull(),
  tmdbId: integer('tmdb_id').unique(),
  sort: integer('sort').notNull().default(0),
  hidden: boolean('hidden').notNull().default(false),
  createdAt: createdAt(),
});

/** A film's genres; position 0 is its main genre. */
export const movieGenres = pgTable(
  'movie_genres',
  {
    movieId: uuid('movie_id')
      .notNull()
      .references(() => movies.id, { onDelete: 'cascade' }),
    genreId: uuid('genre_id')
      .notNull()
      .references(() => genres.id, { onDelete: 'restrict' }),
    position: integer('position').notNull(),
  },
  (t) => [primaryKey({ columns: [t.movieId, t.genreId] })],
);

export const showtimes = pgTable(
  'showtimes',
  {
    id: id(),
    movieId: uuid('movie_id')
      .notNull()
      .references(() => movies.id, { onDelete: 'restrict' }),
    hallId: uuid('hall_id')
      .notNull()
      .references(() => halls.id, { onDelete: 'restrict' }),
    startsAt: ts('starts_at').notNull(),
    format: showtimeFormat('format').notNull().default('2D'),
    priceStandard: integer('price_standard').notNull(),
    pricePremium: integer('price_premium').notNull(),
    status: showtimeStatus('status').notNull().default('scheduled'),
    createdAt: createdAt(),
  },
  (t) => [
    index('showtimes_hall_starts_idx').on(t.hallId, t.startsAt),
    index('showtimes_movie_starts_idx').on(t.movieId, t.startsAt),
  ],
);

/** Discount codes. A use is a paid booking, or a pending one that has not expired. */
export const coupons = pgTable(
  'coupons',
  {
    id: id(),
    // Stored upper-case.
    code: text('code').notNull().unique(),
    kind: couponKind('kind').notNull(),
    value: integer('value').notNull(),
    maxUses: integer('max_uses'),
    perUserLimit: integer('per_user_limit').notNull().default(1),
    expiresAt: ts('expires_at'),
    disabledAt: ts('disabled_at'),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      'coupons_value_check',
      sql`${t.value} > 0 and (${t.kind} <> 'percent' or ${t.value} <= 100)`,
    ),
  ],
);

export const bookings = pgTable(
  'bookings',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    showtimeId: uuid('showtime_id')
      .notNull()
      .references(() => showtimes.id, { onDelete: 'restrict' }),
    status: bookingStatus('status').notNull().default('pending'),
    // Seat prices before discounts; total = subtotal - coupon_discount - points_used = to pay.
    subtotal: integer('subtotal').notNull(),
    couponId: uuid('coupon_id').references(() => coupons.id, { onDelete: 'restrict' }),
    couponDiscount: integer('coupon_discount').notNull().default(0),
    pointsUsed: integer('points_used').notNull().default(0),
    total: integer('total').notNull(),
    // Who the order is for, as typed at checkout (also by guests). Phone is +976XXXXXXXX.
    contactName: text('contact_name'),
    contactPhone: text('contact_phone'),
    contactEmail: text('contact_email'),
    idempotencyKey: uuid('idempotency_key').notNull(),
    orderNo: text('order_no').notNull().default(sql`'OC-' || nextval('booking_order_seq')`),
    // The seats this booking is for; the holds disappear on confirm, this record stays.
    seatIds: uuid('seat_ids').array().notNull().default(sql`'{}'::uuid[]`),
    expiresAt: ts('expires_at'),
    seatsLost: boolean('seats_lost').notNull().default(false),
    paidAt: ts('paid_at'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('bookings_idempotency_key_unique').on(t.idempotencyKey),
    uniqueIndex('bookings_order_no_unique').on(t.orderNo),
    index('bookings_user_idx').on(t.userId),
    index('bookings_coupon_idx').on(t.couponId).where(sql`${t.couponId} is not null`),
    index('bookings_status_expires_idx').on(t.status, t.expiresAt),
  ],
);

export const seatHolds = pgTable(
  'seat_holds',
  {
    id: id(),
    showtimeId: uuid('showtime_id')
      .notNull()
      .references(() => showtimes.id, { onDelete: 'cascade' }),
    seatId: uuid('seat_id')
      .notNull()
      .references(() => seats.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    expiresAt: ts('expires_at').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('seat_holds_showtime_seat_unique').on(t.showtimeId, t.seatId),
    index('seat_holds_expires_idx').on(t.expiresAt),
  ],
);

export const payments = pgTable(
  'payments',
  {
    id: id(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    invoiceId: text('invoice_id').notNull(),
    status: paymentStatus('status').notNull().default('pending'),
    amount: integer('amount').notNull(),
    raw: jsonb('raw'),
    // Set while a refund call to the provider is in flight; a stale claim can be taken over.
    refundClaimedAt: ts('refund_claimed_at'),
    refundedAt: ts('refunded_at'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('payments_provider_invoice_unique').on(t.provider, t.invoiceId),
    uniqueIndex('payments_booking_unique').on(t.bookingId),
  ],
);

export const tickets = pgTable(
  'tickets',
  {
    id: id(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    showtimeId: uuid('showtime_id')
      .notNull()
      .references(() => showtimes.id, { onDelete: 'restrict' }),
    seatId: uuid('seat_id')
      .notNull()
      .references(() => seats.id, { onDelete: 'restrict' }),
    status: ticketStatus('status').notNull().default('valid'),
    qrToken: text('qr_token').notNull(),
    usedAt: ts('used_at'),
    usedBy: uuid('used_by').references(() => staffAccounts.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    // Final guard against two valid tickets for one seat.
    uniqueIndex('tickets_showtime_seat_valid_unique')
      .on(t.showtimeId, t.seatId)
      .where(sql`${t.status} = 'valid'`),
    index('tickets_booking_idx').on(t.bookingId),
    index('tickets_qr_token_idx').on(t.qrToken),
  ],
);

export const ticketScans = pgTable(
  'ticket_scans',
  {
    id: id(),
    ticketId: uuid('ticket_id').references(() => tickets.id, { onDelete: 'set null' }),
    staffId: uuid('staff_id')
      .notNull()
      .references(() => staffAccounts.id, { onDelete: 'restrict' }),
    deviceId: text('device_id').notNull(),
    // What the staff called this door when they scanned; shown on a later "already used" card.
    deviceLabel: text('device_label'),
    scanId: uuid('scan_id').notNull(),
    result: scanResult('result').notNull(),
    previousScanId: uuid('previous_scan_id'),
    // The exact answer sent to the door, so a replayed scan id returns it unchanged.
    response: jsonb('response').$type<ScanResult>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('ticket_scans_scan_id_unique').on(t.scanId),
    index('ticket_scans_ticket_idx').on(t.ticketId),
    index('ticket_scans_previous_idx').on(t.previousScanId),
    index('ticket_scans_staff_device_idx').on(t.staffId, t.deviceId, t.createdAt.desc()),
  ],
);

/** Bonus points ledger: signed rows, one earn and at most one reverse per booking. */
export const loyaltyEntries = pgTable(
  'loyalty_entries',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    points: integer('points').notNull(),
    kind: loyaltyKind('kind').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('loyalty_entries_booking_kind_unique')
      .on(t.bookingId, t.kind)
      .where(sql`${t.bookingId} is not null`),
    index('loyalty_entries_user_idx').on(t.userId, t.createdAt.desc()),
  ],
);

/** Small admin-managed settings, one JSON value per key (e.g. `trending`). */
export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});
