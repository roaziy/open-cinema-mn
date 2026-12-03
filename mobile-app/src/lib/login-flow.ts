import { type Hold, HoldSchema, type OtpChannel } from '@/shared';
import { api } from './api';
import { getRefreshToken, getUser, loginWithOtp } from './auth';
import { rawRequest } from './http';
import { lostSeats } from './purchase-flow';
import { queryClient } from './queries';

const holdList = HoldSchema.array();

/**
 * Log in without losing the seats a guest is holding. The server moves the guest's live holds to
 * the account when the code is verified (the guest token rides along); here they are only re-read.
 * Returns the seats that did not come over and how many the account holds now.
 */
export async function loginKeepingHolds(
  channel: OtpChannel,
  target: string,
  code: string,
  showtimeId?: string,
): Promise<{ lostSeatIds: string[]; heldCount: number }> {
  const wasGuest = getUser()?.role === 'guest';
  let before: Hold[] = [];
  if (wasGuest && showtimeId) {
    // A failure here stops the login before anything changes, so the same code can be retried.
    // api() also refreshes an expired access token, which loginWithOtp then sends.
    before = holdList.parse(await api(`/showtimes/${showtimeId}/holds/mine`));
  }
  const guestRefresh = wasGuest ? getRefreshToken() : null;

  // A wrong code throws here and nothing has changed yet.
  await loginWithOtp(channel, target, code);
  if (guestRefresh) {
    // The guest session has done its job; end it on the server (best effort).
    rawRequest<void>('/auth/logout', {
      method: 'POST',
      json: { refreshToken: guestRefresh },
    }).catch(() => {});
  }
  if (!showtimeId) return { lostSeatIds: [], heldCount: 0 };

  let after: Hold[] | null = null;
  try {
    after = holdList.parse(await api(`/showtimes/${showtimeId}/holds/mine`));
  } catch {}
  await queryClient.invalidateQueries({ queryKey: ['holds', showtimeId] });
  if (!after) return { lostSeatIds: [], heldCount: before.length };
  const lostSeatIds = wasGuest
    ? lostSeats(
        before.map((h) => h.seatId),
        after.map((h) => h.seatId),
      )
    : [];
  return { lostSeatIds, heldCount: after.length };
}
