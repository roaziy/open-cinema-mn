import type { ActiveOrder } from '@/shared';

/** Orders whose seats are still held at `now`, newest first (the server's order). */
export function liveOrders(orders: ActiveOrder[] | undefined, now: number): ActiveOrder[] {
  return (orders ?? []).filter((o) => new Date(o.expiresAt).getTime() > now);
}

/** "Film · E9, E10" */
export function orderTitle(o: Pick<ActiveOrder, 'movie' | 'seats'>): string {
  return `${o.movie.title} · ${o.seats.join(', ')}`;
}

/** Where tapping the order goes: the unpaid booking, or the seat screen with the held seats. */
export function orderHref(o: Pick<ActiveOrder, 'bookingId' | 'showtimeId'>) {
  return o.bookingId ? (`/pay/${o.bookingId}` as const) : (`/showtime/${o.showtimeId}` as const);
}
