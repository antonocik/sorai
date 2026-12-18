import type { FastifyPluginAsync } from 'fastify';
import { randomUUID } from 'node:crypto';
import {
  paginationSchema,
  subscribeSchema,
  tierSchema,
  tipSchema,
  topupSchema,
  withdrawSchema,
} from '@sorai/shared';
import { env, isDevelopment } from '../env';
import { AppError, badRequest, conflict, forbidden, notFound } from '../lib/errors';
import { clampLimit, decodeCursor, encodeCursor } from '../lib/cursor';
import { parse } from '../lib/parse';
import {
  subscriptionInclude,
  tierInclude,
  tipInclude,
  toPayoutDTO,
  toSubscriptionDTO,
  toTierDTO,
  toTipDTO,
  toTransactionDTO,
} from '../serializers/money';
import {
  createGateway,
  defaultGatewayName,
  providerEnum,
} from '../services/payments';
import {
  creatorOverview,
  ensureWallet,
  getWallet,
  requestPayout,
  sendTip,
  settleTopup,
  subscribeToTier,
} from '../services/wallet';

const walletRoutes: FastifyPluginAsync = async (app) => {
  app.get('/wallet', { preHandler: [app.authenticate] }, async (request) =>
    getWallet(app, request.user!.sub),
  );

  app.get('/wallet/transactions', { preHandler: [app.authenticate] }, async (request) => {
    const query = parse(paginationSchema, request.query);
    const limit = clampLimit(query.limit, 20);
    const cursorData = decodeCursor<{ createdAt: string; id: string }>(query.cursor);
    const transactions = await app.prisma.transaction.findMany({
      where: {
        userId: request.user!.sub,
        ...(cursorData
          ? {
              OR: [
                { createdAt: { lt: new Date(cursorData.createdAt) } },
                { createdAt: new Date(cursorData.createdAt), id: { lt: cursorData.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = transactions.length > limit;
    const page = hasMore ? transactions.slice(0, limit) : transactions;
    const last = page[page.length - 1];
    return {
      items: page.map(toTransactionDTO),
      nextCursor:
        hasMore && last
          ? encodeCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
          : null,
    };
  });

  app.post('/wallet/topup', { preHandler: [app.authenticate] }, async (request, reply) => {
    const input = parse(topupSchema, request.body);
    const userId = request.user!.sub;
    const user = await app.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const providerName = input.provider ?? defaultGatewayName;
    const externalId = `TOPUP-${Date.now()}-${randomUUID().slice(0, 8)}`;
    const wallet = await ensureWallet(app.prisma, userId);
    const amount = BigInt(Math.round(input.amount));

    const transaction = await app.prisma.transaction.create({
      data: {
        walletId: wallet.id,
        userId,
        type: 'TOPUP',
        status: 'PENDING',
        amount,
        currency: wallet.currency,
        provider: providerEnum(providerName),
        externalId,
        description: 'Top up saldo Sorai',
      },
    });

    const gateway = createGateway(providerName);
    if (!gateway.configured && isDevelopment) {
      await settleTopup(app, externalId, 'SUCCESS', `DEV-SIMULATED-${externalId}`);
      reply.code(201);
      return {
        transactionId: transaction.id,
        externalId,
        provider: providerName,
        redirectUrl: `${env.WEB_PUBLIC_URL}/wallet?topup=success&simulated=1`,
        token: null,
        clientSecret: null,
        amount: amount.toString(),
        currency: wallet.currency,
      };
    }
    if (!gateway.configured) {
      await app.prisma.transaction.update({
        where: { id: transaction.id },
        data: { status: 'FAILED' },
      });
      throw new AppError(503, 'payment_not_configured', 'Gateway pembayaran belum dikonfigurasi');
    }

    try {
      const intent = await gateway.createTopup({
        externalId,
        amount: input.amount,
        currency: wallet.currency,
        description: `Top up Sorai Rp${input.amount.toLocaleString('id-ID')}`,
        customer: { email: user.email, username: user.username },
      });
      await app.prisma.transaction.update({
        where: { id: transaction.id },
        data: {
          providerRef: intent.providerRef,
          metadata: { redirectUrl: intent.redirectUrl },
        },
      });
      reply.code(201);
      return {
        transactionId: transaction.id,
        externalId,
        provider: providerName,
        redirectUrl: intent.redirectUrl,
        token: intent.token,
        clientSecret: intent.clientSecret,
        amount: amount.toString(),
        currency: wallet.currency,
      };
    } catch (error) {
      await app.prisma.transaction.update({
        where: { id: transaction.id },
        data: { status: 'FAILED' },
      });
      throw new AppError(
        502,
        'payment_failed',
        error instanceof Error ? error.message : 'Gagal membuat transaksi pembayaran',
      );
    }
  });

  app.post('/wallet/withdraw', { preHandler: [app.authenticate] }, async (request, reply) => {
    const input = parse(withdrawSchema, request.body);
    const payout = await requestPayout(app, request.user!.sub, input);
    reply.code(201);
    return payout;
  });

  app.get('/wallet/payouts', { preHandler: [app.authenticate] }, async (request) => {
    const payouts = await app.prisma.payoutRequest.findMany({
      where: { userId: request.user!.sub },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return payouts.map(toPayoutDTO);
  });

  app.post('/tips', { preHandler: [app.authenticate] }, async (request, reply) => {
    const input = parse(tipSchema, request.body);
    const tip = await sendTip(app, request.user!.sub, input);
    reply.code(201);
    return tip;
  });

  app.get('/tips/received', { preHandler: [app.authenticate] }, async (request) => {
    const query = parse(paginationSchema, request.query);
    const limit = clampLimit(query.limit, 20);
    const cursorData = decodeCursor<{ createdAt: string; id: string }>(query.cursor);
    const tips = await app.prisma.tip.findMany({
      where: {
        receiverId: request.user!.sub,
        ...(cursorData
          ? {
              OR: [
                { createdAt: { lt: new Date(cursorData.createdAt) } },
                { createdAt: new Date(cursorData.createdAt), id: { lt: cursorData.id } },
              ],
            }
          : {}),
      },
      include: tipInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = tips.length > limit;
    const page = hasMore ? tips.slice(0, limit) : tips;
    const last = page[page.length - 1];
    return {
      items: page.map(toTipDTO),
      nextCursor:
        hasMore && last
          ? encodeCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
          : null,
    };
  });

  app.get('/creator/overview', { preHandler: [app.authenticate] }, async (request) =>
    creatorOverview(app, request.user!.sub),
  );

  app.get('/creators/:username/tiers', { preHandler: [app.optionalAuth] }, async (request) => {
    const { username } = request.params as { username: string };
    const viewerId = request.user?.sub ?? null;
    const creator = await app.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true },
    });
    if (!creator) throw notFound('Kreator tidak ditemukan');

    const isOwner = viewerId === creator.id;
    const tiers = await app.prisma.subscriptionTier.findMany({
      where: { creatorId: creator.id, ...(isOwner ? {} : { isActive: true }) },
      include: tierInclude,
      orderBy: { priceAmount: 'asc' },
    });
    const subscribedTierIds = viewerId
      ? new Set(
          (
            await app.prisma.userSubscription.findMany({
              where: {
                subscriberId: viewerId,
                status: 'ACTIVE',
                currentPeriodEnd: { gt: new Date() },
                tierId: { in: tiers.map((tier) => tier.id) },
              },
              select: { tierId: true },
            })
          ).map((subscription) => subscription.tierId),
        )
      : new Set<string>();

    return tiers.map((tier) =>
      toTierDTO(tier, { isSubscribed: subscribedTierIds.has(tier.id) }),
    );
  });

  app.post('/creators/tiers', { preHandler: [app.authenticate] }, async (request, reply) => {
    const input = parse(tierSchema, request.body);
    const userId = request.user!.sub;
    try {
      const tier = await app.prisma.subscriptionTier.create({
        data: {
          creatorId: userId,
          name: input.name,
          description: input.description ?? null,
          priceAmount: BigInt(input.priceAmount),
          benefits: input.benefits,
          badgeLabel: input.badgeLabel,
          badgeColor: input.badgeColor,
        },
        include: tierInclude,
      });
      await app.prisma.profile.update({ where: { userId }, data: { isCreator: true } });
      await app.prisma.user.update({ where: { id: userId }, data: { role: 'CREATOR' } });
      reply.code(201);
      return toTierDTO(tier);
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw conflict('Nama tier sudah digunakan');
      }
      throw error;
    }
  });

  app.patch('/creators/tiers/:id', { preHandler: [app.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const input = parse(tierSchema.partial(), request.body);
    const tier = await app.prisma.subscriptionTier.findUnique({ where: { id } });
    if (!tier) throw notFound('Tier tidak ditemukan');
    if (tier.creatorId !== request.user!.sub) throw forbidden('Bukan tier Anda');

    const updated = await app.prisma.subscriptionTier.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.priceAmount !== undefined ? { priceAmount: BigInt(input.priceAmount) } : {}),
        ...(input.benefits !== undefined ? { benefits: input.benefits } : {}),
        ...(input.badgeLabel !== undefined ? { badgeLabel: input.badgeLabel } : {}),
        ...(input.badgeColor !== undefined ? { badgeColor: input.badgeColor } : {}),
      },
      include: tierInclude,
    });
    return toTierDTO(updated);
  });

  app.delete('/creators/tiers/:id', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const tier = await app.prisma.subscriptionTier.findUnique({ where: { id } });
    if (!tier) throw notFound('Tier tidak ditemukan');
    if (tier.creatorId !== request.user!.sub) throw forbidden('Bukan tier Anda');
    await app.prisma.subscriptionTier.update({ where: { id }, data: { isActive: false } });
    reply.code(204).send();
  });

  app.post('/subscriptions', { preHandler: [app.authenticate] }, async (request, reply) => {
    const input = parse(subscribeSchema, request.body);
    const subscription = await subscribeToTier(app, request.user!.sub, input.tierId);
    reply.code(201);
    return subscription;
  });

  app.get('/subscriptions/me', { preHandler: [app.authenticate] }, async (request) => {
    const subscriptions = await app.prisma.userSubscription.findMany({
      where: { subscriberId: request.user!.sub },
      include: subscriptionInclude,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return subscriptions.map(toSubscriptionDTO);
  });

  app.delete('/subscriptions/:id', { preHandler: [app.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const subscription = await app.prisma.userSubscription.findUnique({
      where: { id },
      include: subscriptionInclude,
    });
    if (!subscription) throw notFound('Langganan tidak ditemukan');
    if (subscription.subscriberId !== request.user!.sub) throw forbidden('Bukan langganan Anda');
    if (subscription.status !== 'ACTIVE') throw badRequest('Langganan sudah tidak aktif');
    const updated = await app.prisma.userSubscription.update({
      where: { id },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
      include: subscriptionInclude,
    });
    return toSubscriptionDTO(updated);
  });
};

export default walletRoutes;
