import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import type { PaymentProviderName } from '@sorai/shared';
import { createGateway } from '../services/payments';
import { settleTopup } from '../services/wallet';

declare module 'fastify' {
  interface FastifyRequest {
    rawBody?: string;
  }
}

const paymentRoutes: FastifyPluginAsync = async (app) => {
  // Webhook providers sign the exact request bytes, so this encapsulated plugin
  // keeps the raw body while other routes continue to use the JSON parser.
  app.addContentTypeParser(
    'application/json',
    { parseAs: 'buffer' },
    (request: FastifyRequest, body: Buffer, done) => {
      const raw = body.toString('utf8');
      request.rawBody = raw;
      try {
        done(null, JSON.parse(raw));
      } catch (error) {
        done(error as Error, undefined);
      }
    },
  );

  const handler = (provider: PaymentProviderName) => async (request: FastifyRequest) => {
    const gateway = createGateway(provider);
    if (!gateway.configured) {
      return { received: false, reason: 'provider_not_configured' };
    }
    const result = await gateway.parseWebhook({
      headers: request.headers,
      rawBody: request.rawBody ?? '',
      body: (request.body ?? {}) as Record<string, unknown>,
    });
    await settleTopup(app, result.externalId, result.status, result.providerRef);
    return { received: true, status: result.status };
  };

  app.post('/payments/webhook/midtrans', handler('midtrans'));
  app.post('/payments/webhook/xendit', handler('xendit'));
  app.post('/payments/webhook/stripe', handler('stripe'));
};

export default paymentRoutes;
