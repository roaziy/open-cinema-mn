import { z } from 'zod';

export const LoyaltyEntrySchema = z.object({
  id: z.string(),
  /**
   * Signed. earn +: a paid order; reverse −: its refund took the earned points back;
   * redeem −: spent on a paid order; restore +: that order was refunded, the spent points return.
   */
  points: z.number().int(),
  kind: z.enum(['earn', 'reverse', 'redeem', 'restore']),
  createdAt: z.string(),
  movieTitle: z.string().nullable(),
  bookingId: z.string().nullable(),
});
export type LoyaltyEntry = z.infer<typeof LoyaltyEntrySchema>;

export const MyPointsSchema = z.object({
  /** Never below 0. */
  balance: z.number().int().nonnegative(),
  memberNo: z.number().int(),
  /** Newest first, at most 50. */
  entries: z.array(LoyaltyEntrySchema),
});
/** Same schema under the contract name (value and type share it). */
export const MyPoints = MyPointsSchema;
export type MyPoints = z.infer<typeof MyPointsSchema>;
