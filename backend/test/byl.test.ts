import { createHmac } from 'node:crypto';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/db/client';
import {
  bookings,
  branches,
  halls,
  movies,
  payments,
  seatHolds,
  seats,
  showtimes,
  tickets,
  users,
} from '../src/db/schema';
import { parseEnv } from '../src/env';
import { SeatHub } from '../src/lib/seat-hub';
import { signAccessToken } from '../src/lib/tokens';
import { BylPaymentProvider } from '../src/payments/byl';
import { createHolds } from '../src/services/holds';
import { fixedClock, makeTestApp, one, resetDb } from './helpers';

const SECRET = 'whsec_test_0123456789';
const PROJECT = '42';

/** In-memory Byl API: invoices by id, every request recorded. */
function fakeByl() {
  const invoices = new Map<number, string>();
  const calls: { method: string; url: string; headers: Record<string, string>; body: unknown }[] =
    [];
  let next = 5700;
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  const invoice = (id: number) => ({
    id,
    status: invoices.get(id),
    amount: 500,
    number: `DEMO-${id}`,
    url: `https://byl.mn/h/invoice/${id}/s3cret`,
  });
  const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({
      method,
      url,
      headers: init?.headers as Record<string, string>,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    if (fail) return json(503, { error: 'payment_method_error', error_code: 504 });
    const m = url.match(/^https:\/\/byl\.mn\/api\/v1\/projects\/42\/invoices(?:\/(\d+))?$/);
    if (!m) return json(404, { message: 'Not found' });
    if (method === 'POST') {
      const id = next++;
      invoices.set(id, 'open');
      return json(201, { data: invoice(id) });
    }
    const id = Number(m[1]);
    if (!invoices.has(id)) return json(404, { message: 'Not found' });
    return json(200, { data: invoice(id) });
  }) as typeof fetch;
  let fail = false;
  return {
    invoices,
    calls,
    fetchFn,
    setFail: (v: boolean) => {
      fail = v;
    },
  };
}

const sign = (body: string, secret = SECRET) =>
  createHmac('sha256', secret).update(body).digest('hex');

const event = (type: string, invoiceId: number, projectId = 42) =>
  JSON.stringify({
    id: 3,
    project_id: projectId,
    business_id: 1,
    type,
    object: 'invoice',
    data: { object: { id: invoiceId, status: type === 'invoice.paid' ? 'paid' : 'void' } },
    created_at: '2026-11-08T04:01:00.000000Z',
  });

async function fixture(clock: () => Date) {
  const b = one(
    (await db.insert(branches).values({ name: 'B', address: 'a', lat: 0, lng: 0 }).returning())[0],
  );
  const h = one(
    (
      await db
        .insert(halls)
        .values({ branchId: b.id, name: 'H1', screenWidthM: 10, screenHeightM: 5, screenXM: 5 })
        .returning()
    )[0],
  );
  const rows = await db
    .insert(seats)
    .values([1, 2].map((n) => ({ hallId: h.id, rowLabel: 'A', number: n, xM: n, yM: 1 })))
    .returning();
  const m = one(
    (
      await db
        .insert(movies)
        .values({
          title: 'Movie',
          durationMin: 90,
          ageRating: 'PG-13',
          posterUrl: 'p',
          status: 'now',
          releaseDate: '2026-11-01',
        })
        .returning()
    )[0],
  );
  const show = one(
    (
      await db
        .insert(showtimes)
        .values({
          movieId: m.id,
          hallId: h.id,
          startsAt: new Date('2026-11-08T11:00:00Z'),
          priceStandard: 10000,
          pricePremium: 15000,
        })
        .returning()
    )[0],
  );
  const u = one(
    (
      await db
        .insert(users)
        .values({ role: 'customer', phone: '+97699000001', emailVerifiedAt: clock() })
        .returning()
    )[0],
  );
  return {
    show,
    seatIds: rows.map((r) => r.id),
    userId: u.id,
    auth: `Bearer ${await signAccessToken(u, clock())}`,
  };
}

async function setup() {
  const clock = fixedClock('2026-11-08T04:00:00Z');
  const byl = fakeByl();
  const payments = new BylPaymentProvider(
    { token: 'tok_test', projectId: PROJECT, webhookSecret: SECRET },
    clock,
    byl.fetchFn,
  );
  const app = makeTestApp({ db, clock, seatHub: new SeatHub(), payments });
  const f = await fixture(clock);
  const held = await createHolds(db, {
    showtimeId: f.show.id,
    seatIds: f.seatIds,
    userId: f.userId,
    now: clock(),
  });
  const res = await request(app)
    .post('/v1/bookings')
    .set('Authorization', f.auth)
    .send({ holdIds: held.holds.map((x) => x.id), idempotencyKey: crypto.randomUUID() })
    .expect(200);
  const invoiceId = Number(res.body.invoice.invoiceId);
  const hook = (body: string, sig = sign(body)) =>
    request(app)
      .post('/v1/payments/callback/byl')
      .set('Content-Type', 'application/json')
      .set('Byl-Signature', sig)
      .send(body);
  return { app, byl, f, booking: res.body, invoiceId, hook, clock };
}

beforeEach(async () => {
  await resetDb();
});

describe('Byl client', () => {
  it('creates an invoice for the booking and hands its page to the app', async () => {
    const s = await setup();
    const call = one(s.byl.calls[0]);
    expect(call.method).toBe('POST');
    expect(call.url).toBe('https://byl.mn/api/v1/projects/42/invoices');
    expect(call.headers).toMatchObject({
      Authorization: 'Bearer tok_test',
      Accept: 'application/json',
      'Content-Type': 'application/json',
    });
    expect(call.body).toEqual({
      amount: 20000,
      description: `Open Cinema ${s.booking.orderNo}`,
      due_date: '2026-11-08T04:10:00.000Z',
      client_reference_id: s.booking.id,
    });
    expect(s.booking.invoice).toMatchObject({
      invoiceId: String(s.invoiceId),
      provider: 'byl',
      qrText: `https://byl.mn/h/invoice/${s.invoiceId}/s3cret`,
      deeplinks: [{ name: 'QPay', url: `https://byl.mn/h/invoice/${s.invoiceId}/s3cret` }],
    });
    const [p] = await db.select().from(payments);
    expect(one(p)).toMatchObject({
      provider: 'byl',
      invoiceId: String(s.invoiceId),
      amount: 20000,
    });
  });

  it('maps invoice statuses and surfaces API errors', async () => {
    const byl = fakeByl();
    const c = new BylPaymentProvider(
      { token: 't', projectId: PROJECT, webhookSecret: SECRET },
      () => new Date('2026-11-08T04:00:00Z'),
      byl.fetchFn,
    );
    const { invoiceId } = await c.createInvoice({ bookingId: 'b', amount: 100, description: 'd' });
    expect(await c.checkPayment(invoiceId)).toBe('pending');
    byl.invoices.set(Number(invoiceId), 'paid');
    expect(await c.checkPayment(invoiceId)).toBe('paid');
    byl.invoices.set(Number(invoiceId), 'void');
    expect(await c.checkPayment(invoiceId)).toBe('failed');
    byl.setFail(true);
    await expect(c.checkPayment(invoiceId)).rejects.toThrow(/HTTP 503/);
  });

  it('verifies the webhook signature in constant time', () => {
    const c = new BylPaymentProvider(
      { token: 't', projectId: PROJECT, webhookSecret: SECRET },
      () => new Date(),
    );
    const body = Buffer.from(event('invoice.paid', 1));
    expect(c.verifyWebhook(body, sign(body.toString()))).toBe(true);
    expect(c.verifyWebhook(body, sign(body.toString()).toUpperCase())).toBe(true);
    expect(c.verifyWebhook(body, sign(body.toString(), 'other-secret'))).toBe(false);
    expect(c.verifyWebhook(body, 'short')).toBe(false);
    expect(c.verifyWebhook(body, undefined)).toBe(false);
    expect(c.verifyWebhook(Buffer.from(`${body} `), sign(body.toString()))).toBe(false);
  });
});

describe('Byl webhook', () => {
  it('rejects a missing or forged signature without touching the booking', async () => {
    const s = await setup();
    s.byl.invoices.set(s.invoiceId, 'paid');
    const body = event('invoice.paid', s.invoiceId);
    await s.hook(body, '').expect(401);
    await s.hook(body, sign(body, 'not-the-secret')).expect(401);
    const [b] = await db.select().from(bookings);
    expect(one(b).status).toBe('pending');
  });

  it('settles a paid invoice once, even when the event is replayed', async () => {
    const s = await setup();
    s.byl.invoices.set(s.invoiceId, 'paid');
    const body = event('invoice.paid', s.invoiceId);
    await s.hook(body).expect(204);
    await s.hook(body).expect(204);
    await Promise.all([s.hook(body).expect(204), s.hook(body).expect(204)]);
    const [b] = await db.select().from(bookings);
    expect(one(b).status).toBe('paid');
    expect(await db.select().from(tickets)).toHaveLength(2);
    expect(await db.select().from(seatHolds)).toHaveLength(0);
    expect(one((await db.select().from(payments))[0]).status).toBe('paid');
    // The poll agrees and issues nothing more.
    const polled = await request(s.app)
      .get(`/v1/bookings/${s.booking.id}`)
      .set('Authorization', s.f.auth)
      .expect(200);
    expect(polled.body.status).toBe('paid');
    expect(polled.body.ticketIds).toHaveLength(2);
  });

  it('does not trust the event: an unpaid invoice stays pending', async () => {
    const s = await setup();
    await s.hook(event('invoice.paid', s.invoiceId)).expect(204);
    expect(one((await db.select().from(bookings))[0]).status).toBe('pending');
    expect(await db.select().from(tickets)).toHaveLength(0);
  });

  it('fails the order and frees the seats when the invoice is voided', async () => {
    const s = await setup();
    s.byl.invoices.set(s.invoiceId, 'void');
    await s.hook(event('invoice.void', s.invoiceId)).expect(204);
    expect(one((await db.select().from(bookings))[0]).status).toBe('failed');
    expect(await db.select().from(seatHolds)).toHaveLength(0);
  });

  it('ignores other projects, unknown invoices and other events', async () => {
    const s = await setup();
    s.byl.invoices.set(s.invoiceId, 'paid');
    await s.hook(event('invoice.paid', s.invoiceId, 7)).expect(204);
    await s.hook(event('invoice.paid', 999_999)).expect(204);
    await s.hook(JSON.stringify({ id: 9, type: 'product.stock_low' })).expect(204);
    expect(one((await db.select().from(bookings))[0]).status).toBe('pending');
  });

  it('answers 500 when Byl cannot be reached, so the delivery is retried', async () => {
    const s = await setup();
    s.byl.setFail(true);
    await s.hook(event('invoice.paid', s.invoiceId)).expect(500);
    s.byl.setFail(false);
    s.byl.invoices.set(s.invoiceId, 'paid');
    await s.hook(event('invoice.paid', s.invoiceId)).expect(204);
    expect(one((await db.select().from(bookings))[0]).status).toBe('paid');
  });

  it('pays a late invoice back by hand when the seats are gone', async () => {
    const s = await setup();
    // The order expired and its holds were swept before the customer paid.
    await db.update(bookings).set({ status: 'expired' }).where(eq(bookings.id, s.booking.id));
    await db.delete(seatHolds);
    s.byl.invoices.set(s.invoiceId, 'paid');
    await s.hook(event('invoice.paid', s.invoiceId)).expect(204);
    const b = one((await db.select().from(bookings))[0]);
    expect(b).toMatchObject({ status: 'failed', seatsLost: true });
    expect(one((await db.select().from(payments))[0]).status).toBe('refunded');
    expect(await db.select().from(tickets)).toHaveLength(0);
  });
});

describe('Byl env', () => {
  const base = {
    DATABASE_URL: 'postgresql://localhost/x',
    JWT_SECRET: 'dev-jwt-secret',
    QR_SECRET: 'dev-qr-secret',
    LINK_SECRET: 'dev-link-secret',
  };
  it('needs all three keys for PAYMENT_PROVIDER=byl', () => {
    expect(() => parseEnv({ ...base, PAYMENT_PROVIDER: 'byl' })).toThrow(
      /BYL_API_TOKEN.*\n.*BYL_PROJECT_ID.*\n.*BYL_WEBHOOK_SECRET/,
    );
    const ok = {
      ...base,
      PAYMENT_PROVIDER: 'byl',
      BYL_API_TOKEN: 'tok',
      BYL_PROJECT_ID: '42',
      BYL_WEBHOOK_SECRET: 'whsec',
    };
    expect(parseEnv(ok).PAYMENT_PROVIDER).toBe('byl');
    expect(() => parseEnv({ ...ok, BYL_PROJECT_ID: 'abc' })).toThrow(/numeric project id/);
  });
});
