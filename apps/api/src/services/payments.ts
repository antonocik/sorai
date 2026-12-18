import { createHash } from 'node:crypto';
import Stripe from 'stripe';
import { env } from '../env';
import type { PaymentProviderName } from '@sorai/shared';
import { safeEqual } from '../lib/crypto';

export interface CreateTopupInput {
  externalId: string;
  amount: number;
  currency: string;
  description: string;
  customer: { email: string; username: string };
}

export interface TopupIntentResult {
  providerRef: string;
  redirectUrl: string | null;
  token: string | null;
  clientSecret: string | null;
}

export interface WebhookInput {
  headers: Record<string, string | string[] | undefined>;
  rawBody: string;
  body: Record<string, unknown>;
}

export interface WebhookResult {
  externalId: string;
  status: 'SUCCESS' | 'FAILED' | 'PENDING';
  providerRef?: string;
  amount?: number;
}

export interface PaymentGateway {
  name: PaymentProviderName;
  configured: boolean;
  createTopup(input: CreateTopupInput): Promise<TopupIntentResult>;
  parseWebhook(input: WebhookInput): Promise<WebhookResult>;
}

const header = (headers: WebhookInput['headers'], name: string): string | undefined => {
  const value = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
};

class MidtransGateway implements PaymentGateway {
  name = 'midtrans' as const;
  configured = Boolean(env.MIDTRANS_SERVER_KEY);
  private baseUrl = env.MIDTRANS_IS_PRODUCTION
    ? 'https://api.midtrans.com'
    : 'https://api.sandbox.midtrans.com';

  async createTopup(input: CreateTopupInput): Promise<TopupIntentResult> {
    const response = await fetch(`${this.baseUrl}/snap/v1/transactions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Basic ${Buffer.from(`${env.MIDTRANS_SERVER_KEY}:`).toString('base64')}`,
      },
      body: JSON.stringify({
        transaction_details: {
          order_id: input.externalId,
          gross_amount: Math.round(input.amount),
        },
        customer_details: {
          first_name: input.customer.username,
          email: input.customer.email,
        },
        item_details: [
          {
            id: 'topup',
            price: Math.round(input.amount),
            quantity: 1,
            name: input.description.slice(0, 50),
          },
        ],
        callbacks: { finish: `${env.WEB_PUBLIC_URL}/wallet?topup=finish` },
      }),
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Midtrans menolak transaksi: ${detail.slice(0, 300)}`);
    }
    const data = (await response.json()) as { token?: string; redirect_url?: string };
    return {
      providerRef: data.token ?? input.externalId,
      redirectUrl: data.redirect_url ?? null,
      token: data.token ?? null,
      clientSecret: null,
    };
  }

  async parseWebhook(input: WebhookInput): Promise<WebhookResult> {
    const body = input.body as {
      order_id?: string;
      status_code?: string;
      gross_amount?: string;
      signature_key?: string;
      transaction_status?: string;
      fraud_status?: string;
      transaction_id?: string;
    };
    if (!body.order_id) throw new Error('order_id tidak ditemukan pada webhook Midtrans');

    if (env.MIDTRANS_SERVER_KEY && body.signature_key) {
      const expected = createHash('sha512')
        .update(
          `${body.order_id}${body.status_code ?? ''}${body.gross_amount ?? ''}${env.MIDTRANS_SERVER_KEY}`,
        )
        .digest('hex');
      if (!safeEqual(expected, body.signature_key)) {
        throw new Error('Signature Midtrans tidak valid');
      }
    }

    let status: WebhookResult['status'] = 'PENDING';
    const txStatus = body.transaction_status ?? '';
    if (['settlement', 'capture'].includes(txStatus)) {
      status = body.fraud_status === 'challenge' ? 'PENDING' : 'SUCCESS';
    } else if (['deny', 'cancel', 'expire', 'failure'].includes(txStatus)) {
      status = 'FAILED';
    }

    return {
      externalId: body.order_id,
      status,
      providerRef: body.transaction_id,
      amount: body.gross_amount ? Math.round(Number(body.gross_amount)) : undefined,
    };
  }
}

class XenditGateway implements PaymentGateway {
  name = 'xendit' as const;
  configured = Boolean(env.XENDIT_SECRET_KEY);

  async createTopup(input: CreateTopupInput): Promise<TopupIntentResult> {
    const response = await fetch('https://api.xendit.co/v2/invoices', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${env.XENDIT_SECRET_KEY}:`).toString('base64')}`,
      },
      body: JSON.stringify({
        external_id: input.externalId,
        amount: Math.round(input.amount),
        payer_email: input.customer.email,
        description: input.description,
        currency: input.currency,
        invoice_duration: 86_400,
        success_redirect_url: `${env.WEB_PUBLIC_URL}/wallet?topup=finish`,
        failure_redirect_url: `${env.WEB_PUBLIC_URL}/wallet?topup=failed`,
      }),
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Xendit menolak transaksi: ${detail.slice(0, 300)}`);
    }
    const data = (await response.json()) as { id?: string; invoice_url?: string };
    return {
      providerRef: data.id ?? input.externalId,
      redirectUrl: data.invoice_url ?? null,
      token: null,
      clientSecret: null,
    };
  }

  async parseWebhook(input: WebhookInput): Promise<WebhookResult> {
    const token = header(input.headers, 'x-callback-token');
    if (env.XENDIT_CALLBACK_TOKEN && (!token || !safeEqual(token, env.XENDIT_CALLBACK_TOKEN))) {
      throw new Error('Callback token Xendit tidak valid');
    }
    const body = input.body as {
      external_id?: string;
      status?: string;
      id?: string;
      paid_amount?: number;
    };
    if (!body.external_id) throw new Error('external_id tidak ditemukan pada webhook Xendit');
    const status =
      body.status === 'PAID' || body.status === 'SETTLED'
        ? 'SUCCESS'
        : body.status === 'PENDING'
          ? 'PENDING'
          : 'FAILED';
    return {
      externalId: body.external_id,
      status,
      providerRef: body.id,
      amount: body.paid_amount,
    };
  }
}

class StripeGateway implements PaymentGateway {
  name = 'stripe' as const;
  configured = Boolean(env.STRIPE_SECRET_KEY);
  private client = env.STRIPE_SECRET_KEY ? new Stripe(env.STRIPE_SECRET_KEY) : null;

  async createTopup(input: CreateTopupInput): Promise<TopupIntentResult> {
    if (!this.client) throw new Error('Stripe belum dikonfigurasi');
    const usdCents = Math.max(
      50,
      Math.round((input.amount / Math.max(1, env.IDR_PER_USD)) * 100),
    );
    const intent = await this.client.paymentIntents.create({
      amount: usdCents,
      currency: 'usd',
      description: input.description,
      metadata: {
        externalId: input.externalId,
        userId: input.customer.username,
        idrAmount: String(input.amount),
      },
      automatic_payment_methods: { enabled: true },
    });
    return {
      providerRef: intent.id,
      redirectUrl: null,
      token: null,
      clientSecret: intent.client_secret ?? null,
    };
  }

  async parseWebhook(input: WebhookInput): Promise<WebhookResult> {
    if (!this.client || !env.STRIPE_WEBHOOK_SECRET) {
      throw new Error('Stripe webhook belum dikonfigurasi');
    }
    const signature = header(input.headers, 'stripe-signature');
    if (!signature) throw new Error('Header Stripe-Signature tidak ditemukan');
    const event = this.client.webhooks.constructEvent(
      input.rawBody,
      signature,
      env.STRIPE_WEBHOOK_SECRET,
    );
    const intent = event.data.object as Stripe.PaymentIntent;
    const externalId = intent.metadata?.externalId;
    if (!externalId) throw new Error('metadata.externalId tidak ditemukan');

    const status =
      event.type === 'payment_intent.succeeded'
        ? 'SUCCESS'
        : event.type === 'payment_intent.processing'
          ? 'PENDING'
          : 'FAILED';
    return { externalId, status, providerRef: intent.id };
  }
}

const gateways: Record<PaymentProviderName, () => PaymentGateway> = {
  midtrans: () => new MidtransGateway(),
  xendit: () => new XenditGateway(),
  stripe: () => new StripeGateway(),
};

export const createGateway = (name: PaymentProviderName): PaymentGateway => gateways[name]();

export const defaultGatewayName: PaymentProviderName = env.PAYMENT_PROVIDER;

export const providerEnum = (name: PaymentProviderName) =>
  name === 'midtrans' ? 'MIDTRANS' : name === 'xendit' ? 'XENDIT' : 'STRIPE';
