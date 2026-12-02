import { describe, expect, it } from 'vitest';
import type { ActiveOrder } from '@/shared';
import { liveOrders, orderHref, orderTitle } from './active-orders-core';

const order = (over: Partial<ActiveOrder>): ActiveOrder => ({
  showtimeId: 's1',
  startsAt: '2026-12-10T12:00:00.000Z',
  movie: { id: 'm', title: 'Dune', posterUrl: '/p.jpg' },
  branchName: 'B',
  hallName: 'H',
  seats: ['E9', 'E10'],
  expiresAt: '2026-12-10T10:10:00.000Z',
  bookingId: null,
  ...over,
});

describe('active orders', () => {
  it('drops orders whose time has run out', () => {
    const now = new Date('2026-12-10T10:05:00.000Z').getTime();
    const orders = [order({}), order({ showtimeId: 's2', expiresAt: '2026-12-10T10:04:59.000Z' })];
    expect(liveOrders(orders, now).map((o) => o.showtimeId)).toEqual(['s1']);
    expect(liveOrders(undefined, now)).toEqual([]);
  });

  it('titles with film and seats', () => {
    expect(orderTitle(order({}))).toBe('Dune · E9, E10');
  });

  it('opens the booking when there is one, else the seat screen', () => {
    expect(orderHref(order({ bookingId: 'b1' }))).toBe('/pay/b1');
    expect(orderHref(order({}))).toBe('/showtime/s1');
  });
});
