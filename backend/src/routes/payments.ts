import { and, eq } from 'drizzle-orm';
import express, { type RequestHandler, Router } from 'express';
import { z } from 'zod';
import type { AppDeps } from '../app';
import { payments } from '../db/schema';
import { BYL_PROVIDER, BylPaymentProvider } from '../payments/byl';
import { confirmBooking } from '../services/bookings';

// Byl counts a delivery as failed after 5 s; the invoice re-check must fit inside that.
const WEBHOOK_CHECK_TIMEOUT_MS = 4_000;

// https://byl.mn/docs/webhook.html: envelope { id, project_id, type, object, data: { object } }.
const BylEvent = z.object({
  project_id: z.number(),
  type: z.string(),
  data: z.object({ object: z.object({ id: z.number() }) }),
});

/**
 * Byl webhook. Mounted before the JSON parser: the signature covers the raw body. The event only
 * says which invoice to look at; `confirmBooking` asks Byl for its real status and settles the
 * booking under a row lock, so a duplicate or replayed delivery changes nothing.
 */
export function createPaymentCallbackRouter(deps: AppDeps): Router {
  const r = Router();
  const byl: RequestHandler = async (req, res) => {
    const provider = deps.payments;
    if (!(provider instanceof BylPaymentProvider)) {
      res.status(404).json({ error: 'not_found' });
      return;
    }
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!provider.verifyWebhook(raw, req.get('byl-signature'))) {
      res.status(401).json({ error: 'bad_signature' });
      return;
    }
    let event: z.infer<typeof BylEvent> | null = null;
    try {
      event = BylEvent.parse(JSON.parse(raw.toString('utf8')));
    } catch {
      // Signed but not an invoice-shaped event (other event kinds): acknowledge, nothing to do.
    }
    if (
      !event ||
      !['invoice.paid', 'invoice.void'].includes(event.type) ||
      String(event.project_id) !== provider.projectId
    ) {
      res.status(204).end();
      return;
    }
    const [p] = await deps.db
      .select({ bookingId: payments.bookingId })
      .from(payments)
      .where(
        and(
          eq(payments.provider, BYL_PROVIDER),
          eq(payments.invoiceId, String(event.data.object.id)),
        ),
      )
      .limit(1);
    // An error here answers 500, so Byl retries; the app's poll and the sweeper also settle it.
    if (p) await confirmBooking(deps.db, p.bookingId, deps, WEBHOOK_CHECK_TIMEOUT_MS);
    res.status(204).end();
  };
  r.post('/byl', express.raw({ type: () => true, limit: '256kb' }), byl);
  return r;
}
