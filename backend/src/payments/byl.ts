import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { INVOICE_TTL_MS } from './mock';
import type { PaymentProvider } from './provider';

export const BYL_PROVIDER = 'byl';
export const BYL_API_URL = 'https://byl.mn/api/v1';

export type BylConfig = { token: string; projectId: string; webhookSecret: string };

// Docs: https://byl.mn/docs/api/invoices.html (fields we read; the rest is ignored).
const InvoiceResponse = z.object({
  data: z.object({
    id: z.number(),
    status: z.string(),
    url: z.string(),
  }),
});

/**
 * Byl.mn invoices paid through QPay. Byl returns a hosted payment page (`url`) that shows the
 * QPay QR and the bank-app links; the API itself has no QR text or per-bank deep links.
 */
export class BylPaymentProvider implements PaymentProvider {
  readonly name = BYL_PROVIDER;

  constructor(
    private readonly cfg: BylConfig,
    private readonly clock: () => Date,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async createInvoice(b: { bookingId: string; amount: number; description: string }) {
    const expiresAt = new Date(this.clock().getTime() + INVOICE_TTL_MS);
    const inv = await this.call('POST', '/invoices', {
      amount: b.amount,
      description: b.description.slice(0, 255),
      due_date: expiresAt.toISOString(),
      client_reference_id: b.bookingId,
    });
    return {
      invoiceId: String(inv.id),
      qrText: inv.url,
      deeplinks: [{ name: 'QPay', url: inv.url }],
      expiresAt,
    };
  }

  async checkPayment(invoiceId: string) {
    const inv = await this.call('GET', `/invoices/${encodeURIComponent(invoiceId)}`);
    if (inv.status === 'paid') return 'paid' as const;
    if (inv.status === 'void') return 'failed' as const;
    return 'pending' as const;
  }

  /**
   * ponytail: Byl has no refund API (docs list none), so the money goes back by hand from the Byl
   * dashboard or a bank transfer. The refund is recorded (payment `refunded`, points settled) and
   * logged loudly; the admin report counts it under refunds today. Add the call when Byl ships one.
   */
  async refund(invoiceId: string): Promise<void> {
    console.warn(
      `[byl] REFUND BY HAND: Byl invoice ${invoiceId} was paid but the order failed or was cancelled. Pay it back from the Byl dashboard or by bank transfer.`,
    );
  }

  /** `Byl-Signature` is the hex HMAC-SHA256 of the raw body with the endpoint's signing secret. */
  verifyWebhook(rawBody: Buffer, signature: string | undefined): boolean {
    if (!signature) return false;
    const expected = Buffer.from(
      createHmac('sha256', this.cfg.webhookSecret).update(rawBody).digest('hex'),
    );
    const given = Buffer.from(signature.trim().toLowerCase());
    return given.length === expected.length && timingSafeEqual(given, expected);
  }

  get projectId(): string {
    return this.cfg.projectId;
  }

  private async call(method: 'GET' | 'POST', path: string, body?: unknown) {
    const res = await this.fetchFn(
      `${BYL_API_URL}/projects/${encodeURIComponent(this.cfg.projectId)}${path}`,
      {
        method,
        headers: {
          Authorization: `Bearer ${this.cfg.token}`,
          // Without it Byl may answer errors as HTML.
          Accept: 'application/json',
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      },
    );
    const text = await res.text();
    if (!res.ok) throw new Error(`byl ${method} ${path}: HTTP ${res.status} ${text.slice(0, 300)}`);
    return InvoiceResponse.parse(JSON.parse(text)).data;
  }
}
