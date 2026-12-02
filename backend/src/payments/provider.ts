import type { Db } from '../db/client';
import { env } from '../env';
import { BylPaymentProvider } from './byl';
import { MockPaymentProvider } from './mock';

export interface PaymentProvider {
  /** Stored in `payments.provider`; the webhook finds its invoices by it. */
  readonly name: string;
  createInvoice(b: { bookingId: string; amount: number; description: string }): Promise<{
    invoiceId: string;
    qrText: string;
    deeplinks: { name: string; url: string }[];
    expiresAt: Date;
  }>;
  checkPayment(invoiceId: string): Promise<'pending' | 'paid' | 'failed'>;
  /**
   * Must be idempotent per invoice: refunding an invoice that is already refunded is a success,
   * not an error. The app retries after crashes and provider errors and relies on this.
   */
  refund(invoiceId: string): Promise<void>;
}

export function createPayments(db: Db, clock: () => Date): PaymentProvider {
  if (env.PAYMENT_PROVIDER === 'byl') {
    // The env schema refuses to start without these three when the provider is byl.
    return new BylPaymentProvider(
      {
        token: env.BYL_API_TOKEN ?? '',
        projectId: env.BYL_PROJECT_ID ?? '',
        webhookSecret: env.BYL_WEBHOOK_SECRET ?? '',
      },
      clock,
    );
  }
  return new MockPaymentProvider(db, clock);
}
