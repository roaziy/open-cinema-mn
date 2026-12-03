import { type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { type ActiveOrder, ActiveOrdersResponseSchema, HoldSchema } from '@/shared';
import { liveOrders } from './active-orders-core';
import { ApiError, api } from './api';
import { useAuth } from './auth';
import { cancelBooking } from './orders';

export { liveOrders, orderHref, orderTitle } from './active-orders-core';

export const activeOrderKeys = {
  /** Prefix for invalidation; the user id is part of the full key. */
  all: ['active-orders'] as const,
  mine: (userId: string | null) => ['active-orders', userId] as const,
};

/** Re-read the caller's active orders (after any hold, booking or payment change). */
export function refreshActiveOrders(qc: QueryClient) {
  return qc.invalidateQueries({ queryKey: activeOrderKeys.all });
}

const wallClock = () => Date.now();

/**
 * The caller's unexpired seat orders, from the server (so they survive a restart). Re-read on
 * app foreground (see `focusManager` in queries.ts), on the tabs' focus (the bar does it), and
 * every 30 s while one exists. An order leaves the list on its own when its time runs out.
 * An old server without the endpoint (404) reads as "no orders".
 */
export function useActiveOrders() {
  const qc = useQueryClient();
  const { ready, user } = useAuth();
  const query = useQuery({
    queryKey: activeOrderKeys.mine(user?.id ?? null),
    queryFn: async (): Promise<ActiveOrder[]> => {
      try {
        return ActiveOrdersResponseSchema.parse(await api('/me/active-orders'));
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return [];
        throw e;
      }
    },
    enabled: ready && !!user,
    staleTime: 10_000,
    refetchOnWindowFocus: true,
    refetchInterval: (q) => (q.state.data?.length ? 30_000 : false),
    retry: false,
  });

  const [now, setNow] = useState(wallClock);
  const data = query.data;
  // Wake at the next expiry: the entry drops at once, then the server confirms.
  useEffect(() => {
    const next = (data ?? [])
      .map((o) => new Date(o.expiresAt).getTime())
      .filter((t) => t > now)
      .sort((a, b) => a - b)[0];
    if (next === undefined) return;
    const timer = setTimeout(
      () => {
        setNow(wallClock());
        void refreshActiveOrders(qc);
      },
      Math.min(next - now + 50, 2 ** 30),
    );
    return () => clearTimeout(timer);
  }, [data, now, qc]);

  const orders = useMemo(() => liveOrders(data, now), [data, now]);
  return { orders, refetch: query.refetch };
}

/**
 * Give an active order up: cancel its unpaid booking, then release its seats. Seats that are
 * already gone (404) or inside a booking that just settled are skipped. Throws if the server
 * cannot be reached.
 */
export async function abandonOrder(qc: QueryClient, order: ActiveOrder): Promise<void> {
  try {
    if (order.bookingId) {
      try {
        await cancelBooking(order.bookingId);
      } catch (e) {
        // Paid or lapsed in the meantime: nothing left to cancel.
        if (!(e instanceof ApiError && e.status === 409)) throw e;
      }
    }
    const holds = HoldSchema.array().parse(await api(`/showtimes/${order.showtimeId}/holds/mine`));
    await Promise.all(
      holds.map(async (h) => {
        try {
          await api<void>(`/holds/${h.id}`, { method: 'DELETE' });
        } catch (e) {
          if (!(e instanceof ApiError && (e.status === 404 || e.status === 409))) throw e;
        }
      }),
    );
  } finally {
    await Promise.all([
      refreshActiveOrders(qc),
      qc.invalidateQueries({ queryKey: ['holds', order.showtimeId] }),
      qc.invalidateQueries({ queryKey: ['seatmap', order.showtimeId] }),
    ]);
  }
}
