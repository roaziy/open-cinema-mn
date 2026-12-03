import { z } from 'zod';
import { normalizePhone } from '../normalize';
import { SeatMapShowtimeSchema } from './catalog';
import { CouponCodeSchema, CouponErrorSchema, CouponKindSchema } from './coupon';

/** At most this many seats in one booking. */
export const MAX_SEATS_PER_BOOKING = 10;
/** How long held seats stay held. */
export const HOLD_TTL_MS = 10 * 60_000;

/** Price of one seat: premium seats cost the premium price, every other kind the standard one. */
export function seatPrice(
  kind: string,
  prices: { priceStandard: number; pricePremium: number },
): number {
  return kind === 'premium' ? prices.pricePremium : prices.priceStandard;
}

export const HoldSchema = z.object({
  id: z.string(),
  seatId: z.string(),
  showtimeId: z.string(),
  expiresAt: z.string(),
  /** Set once the hold is inside an order; that order is still unpaid while the hold lives. */
  bookingId: z.string().nullable(),
});
export type Hold = z.infer<typeof HoldSchema>;

/** One showtime the caller still has live seat holds in (`GET /v1/me/active-orders`). */
export const ActiveOrderSchema = z.object({
  showtimeId: z.string(),
  startsAt: z.string(),
  movie: z.object({ id: z.string(), title: z.string(), posterUrl: z.string() }),
  branchName: z.string(),
  hallName: z.string(),
  /** Seat labels such as "E9", in row and seat order. */
  seats: z.array(z.string()),
  /** When the first of these holds runs out. */
  expiresAt: z.string(),
  /** The unpaid order these holds belong to, or null while the seats are only picked. */
  bookingId: z.string().nullable(),
});
export type ActiveOrder = z.infer<typeof ActiveOrderSchema>;

export const ActiveOrdersResponseSchema = z.array(ActiveOrderSchema);
export type ActiveOrdersResponse = z.infer<typeof ActiveOrdersResponseSchema>;

/** `POST /v1/holds` response. */
export const HoldsResponseSchema = z.object({ holds: z.array(HoldSchema) });
export type HoldsResponse = z.infer<typeof HoldsResponseSchema>;

export const HoldCreateBody = z.object({
  seatIds: z.array(z.string().uuid()).min(1).max(MAX_SEATS_PER_BOOKING),
});
export type HoldCreateBody = z.infer<typeof HoldCreateBody>;

/** The discounts a customer asks for; the server works out what they are worth. */
const Discounts = {
  couponCode: CouponCodeSchema.optional(),
  /** Pay with as many points as allowed (balance, minus other unpaid orders, up to the cap). */
  usePoints: z.boolean().optional(),
};

export const BookingCreateBody = z.object({
  holdIds: z.array(z.string().uuid()).min(1).max(MAX_SEATS_PER_BOOKING),
  idempotencyKey: z.string().uuid(),
  /** Checkout contact, asked of everyone. The ticket and receipt go to `contactEmail`. */
  contactName: z.string().trim().min(1).max(80).optional(),
  /** Mongolian mobile: 8 digits, or with +976. */
  contactPhone: z
    .string()
    .refine((v) => normalizePhone(v) !== null, 'must be a Mongolian mobile number')
    .optional(),
  contactEmail: z.string().email().optional(),
  ...Discounts,
});
export type BookingCreateBody = z.infer<typeof BookingCreateBody>;

/** `POST /v1/bookings/quote`: the price of the caller's live holds with the asked-for discounts. */
export const PriceQuoteBody = z.object({
  holdIds: z.array(z.string().uuid()).min(1).max(MAX_SEATS_PER_BOOKING),
  ...Discounts,
});
export type PriceQuoteBody = z.infer<typeof PriceQuoteBody>;

export const PriceQuoteSchema = z.object({
  /** Seat prices added up. */
  subtotal: z.number().int(),
  /** The applied coupon, or null (none typed, or `couponError` says why not). */
  coupon: z
    .object({
      code: z.string(),
      kind: CouponKindSchema,
      value: z.number().int(),
      discount: z.number().int(),
    })
    .nullable(),
  couponError: CouponErrorSchema.nullable(),
  /** Null for guests: only signed-in customers have points. */
  points: z
    .object({
      /** Points on the account. */
      balance: z.number().int().nonnegative(),
      /** Balance minus points other unpaid orders are using. */
      available: z.number().int().nonnegative(),
      /** Most this order may use (half of the amount after the coupon). */
      cap: z.number().int().nonnegative(),
      /** Used by this quote: min(available, cap) when asked for, else 0. */
      used: z.number().int().nonnegative(),
    })
    .nullable(),
  /** What the customer pays: subtotal − coupon discount − points used. */
  total: z.number().int().nonnegative(),
});
export type PriceQuote = z.infer<typeof PriceQuoteSchema>;

export const InvoiceSchema = z.object({
  invoiceId: z.string(),
  /** mock: test screen with "mark paid"; byl: the deep link opens Byl's QPay page. */
  provider: z.enum(['mock', 'byl']).default('mock'),
  /** byl: the payment page URL (scannable from another phone), not a QPay QR payload. */
  qrText: z.string(),
  deeplinks: z.array(z.object({ name: z.string(), url: z.string() })),
  expiresAt: z.string(),
});
export type Invoice = z.infer<typeof InvoiceSchema>;

export const BookingStatusSchema = z.enum(['pending', 'paid', 'failed', 'expired', 'cancelled']);
export type BookingStatus = z.infer<typeof BookingStatusSchema>;

export const BookingViewSchema = z.object({
  id: z.string(),
  orderNo: z.string(),
  status: BookingStatusSchema,
  /** Seat prices before discounts. */
  subtotal: z.number().int(),
  couponCode: z.string().nullable(),
  couponDiscount: z.number().int(),
  pointsUsed: z.number().int(),
  /** Paid (or to pay): subtotal − couponDiscount − pointsUsed. */
  total: z.number().int(),
  expiresAt: z.string(),
  seatsLost: z.boolean(),
  invoice: InvoiceSchema.nullable(),
  ticketIds: z.array(z.string()),
  showtime: SeatMapShowtimeSchema,
});
export type BookingView = z.infer<typeof BookingViewSchema>;
