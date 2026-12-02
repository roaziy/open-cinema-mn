import { desc, eq, sql } from 'drizzle-orm';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import type { Db } from '../../db/client';
import { bookings, coupons } from '../../db/schema';
import { conflict, isUniqueViolation, notFound } from '../../lib/errors';
import { uuidParam, validate } from '../../lib/http';
import { type AdminCoupon, AdminCouponBody, AdminCouponPatch } from '../../shared';

type Row = typeof coupons.$inferSelect;

const view = (c: Row, uses = 0, discountTotal = 0): AdminCoupon => ({
  id: c.id,
  code: c.code,
  kind: c.kind,
  value: c.value,
  maxUses: c.maxUses,
  perUserLimit: c.perUserLimit,
  expiresAt: c.expiresAt?.toISOString() ?? null,
  disabledAt: c.disabledAt?.toISOString() ?? null,
  createdAt: c.createdAt.toISOString(),
  uses,
  discountTotal,
});

// Uses = paid orders only; pending ones are not revenue yet.
const usage = (db: Db) =>
  db
    .select({
      couponId: bookings.couponId,
      uses: sql<number>`count(*)::int`.as('uses'),
      discountTotal: sql<number>`coalesce(sum(${bookings.couponDiscount}), 0)::int`.as('discount'),
    })
    .from(bookings)
    .where(sql`${bookings.status} = 'paid' and ${bookings.couponId} is not null`)
    .groupBy(bookings.couponId)
    .as('usage');

export function createAdminCouponsRouter({ db }: AppDeps): Router {
  const r = Router();

  const one = async (id: string): Promise<AdminCoupon> => {
    const u = usage(db);
    const [row] = await db
      .select({ c: coupons, uses: u.uses, discountTotal: u.discountTotal })
      .from(coupons)
      .leftJoin(u, eq(u.couponId, coupons.id))
      .where(eq(coupons.id, id));
    if (!row) throw notFound();
    return view(row.c, row.uses ?? 0, row.discountTotal ?? 0);
  };

  r.get('/coupons', async (_req, res) => {
    const u = usage(db);
    const rows = await db
      .select({ c: coupons, uses: u.uses, discountTotal: u.discountTotal })
      .from(coupons)
      .leftJoin(u, eq(u.couponId, coupons.id))
      .orderBy(desc(coupons.createdAt), desc(coupons.id));
    res.json(rows.map((x) => view(x.c, x.uses ?? 0, x.discountTotal ?? 0)));
  });

  r.post('/coupons', validate(AdminCouponBody), async (req, res) => {
    const b = req.body as AdminCouponBody;
    try {
      const [created] = await db
        .insert(coupons)
        .values({
          code: b.code,
          kind: b.kind,
          value: b.value,
          maxUses: b.maxUses,
          perUserLimit: b.perUserLimit,
          expiresAt: b.expiresAt ? new Date(b.expiresAt) : null,
        })
        .returning({ id: coupons.id });
      res.status(201).json(await one((created as { id: string }).id));
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict('coupon_code_taken');
      throw err;
    }
  });

  r.patch('/coupons/:id', validate(AdminCouponPatch), async (req, res) => {
    const id = uuidParam(req);
    const { disabled } = req.body as AdminCouponPatch;
    const [row] = await db
      .update(coupons)
      .set({ disabledAt: disabled ? new Date() : null })
      .where(eq(coupons.id, id))
      .returning({ id: coupons.id });
    if (!row) throw notFound();
    res.json(await one(id));
  });

  return r;
}
