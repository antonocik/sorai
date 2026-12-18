import type { FastifyInstance } from 'fastify';
import type { Prisma, PrismaClient } from '@prisma/client';
import {
  MIN_WITHDRAW_AMOUNT,
  SUBSCRIPTION_PERIOD_DAYS,
  type PayoutDTO,
  type SubscriptionDTO,
  type TipDTO,
  type TipInput,
  type WithdrawInput,
} from '@sorai/shared';
import { env } from '../env';
import { badRequest, conflict, notFound, paymentRequired } from '../lib/errors';
import {
  tierInclude,
  tipInclude,
  toPayoutDTO,
  toSubscriptionDTO,
  toTierDTO,
  toTipDTO,
  toTransactionDTO,
  toWalletDTO,
  subscriptionInclude,
  type TierRecord,
} from '../serializers/money';
import { toUserSummary } from '../serializers/common';
import { emitToLive } from '../sockets/registry';
import { notify } from './notifications';

type DbClient = PrismaClient | Prisma.TransactionClient;

export const platformFee = (amount: bigint): bigint =>
  (amount * BigInt(Math.round(env.PLATFORM_FEE_PERCENT * 100))) / 10_000n;

export const ensureWallet = async (db: DbClient, userId: string) =>
  db.wallet.upsert({
    where: { userId },
    update: {},
    create: { userId, currency: 'IDR' },
  });

const debit = async (tx: Prisma.TransactionClient, userId: string, amount: bigint) => {
  const wallet = await ensureWallet(tx, userId);
  if (wallet.balance < amount) throw paymentRequired('Saldo dompet tidak cukup');
  const result = await tx.wallet.updateMany({
    where: { id: wallet.id, balance: { gte: amount } },
    data: { balance: { decrement: amount } },
  });
  if (result.count === 0) throw paymentRequired('Saldo dompet tidak cukup');
  return wallet;
};

const credit = async (
  tx: Prisma.TransactionClient,
  userId: string,
  amount: bigint,
  options: { lifetime?: boolean } = {},
) => {
  await ensureWallet(tx, userId);
  await tx.wallet.update({
    where: { userId },
    data: {
      balance: { increment: amount },
      ...(options.lifetime ? { lifetimeEarned: { increment: amount } } : {}),
    },
  });
};

export const getWallet = async (app: FastifyInstance, userId: string) => {
  const wallet = await ensureWallet(app.prisma, userId);
  return toWalletDTO(wallet);
};

export const sendTip = async (
  app: FastifyInstance,
  senderId: string,
  input: TipInput,
): Promise<TipDTO> => {
  if (senderId === input.receiverId) throw badRequest('Tidak dapat mengirim tip ke diri sendiri');
  const amount = BigInt(Math.round(input.amount));
  const fee = platformFee(amount);
  const net = amount - fee;

  const receiver = await app.prisma.user.findUnique({
    where: { id: input.receiverId },
    include: { profile: true },
  });
  if (!receiver) throw notFound('Kreator tidak ditemukan');

  const sender = await app.prisma.user.findUnique({
    where: { id: senderId },
    select: { username: true },
  });
  if (!sender) throw notFound('Pengirim tidak ditemukan');

  let liveStream: { id: string; hostId: string; tipEnabled: boolean } | null = null;
  if (input.postId) {
    const post = await app.prisma.post.findUnique({
      where: { id: input.postId },
      select: { authorId: true, deletedAt: true },
    });
    if (!post || post.deletedAt) throw notFound('Postingan tidak ditemukan');
    if (post.authorId !== input.receiverId) {
      throw badRequest('Penerima tip harus pemilik postingan');
    }
  }
  if (input.liveStreamId) {
    liveStream = await app.prisma.liveStream.findUnique({
      where: { id: input.liveStreamId },
      select: { id: true, hostId: true, tipEnabled: true },
    });
    if (!liveStream) throw notFound('Siaran tidak ditemukan');
    if (liveStream.hostId !== input.receiverId) {
      throw badRequest('Penerima tip harus host siaran');
    }
    if (!liveStream.tipEnabled) throw badRequest('Tip dinonaktifkan pada siaran ini');
  }

  const tip = await app.prisma.$transaction(async (tx) => {
    await debit(tx, senderId, amount);
    const senderTx = await tx.transaction.create({
      data: {
        walletId: (await ensureWallet(tx, senderId)).id,
        userId: senderId,
        type: 'TIP',
        status: 'SUCCESS',
        amount,
        fee,
        currency: 'IDR',
        provider: 'INTERNAL',
        description: `Tip untuk @${receiver.username}`,
        settledAt: new Date(),
        metadata: {
          receiverId: input.receiverId,
          postId: input.postId ?? null,
          liveStreamId: input.liveStreamId ?? null,
        },
      },
    });

    const created = await tx.tip.create({
      data: {
        senderId,
        receiverId: input.receiverId,
        postId: input.postId ?? null,
        liveStreamId: input.liveStreamId ?? null,
        amount,
        message: input.message ?? null,
        transactionId: senderTx.id,
      },
      include: tipInclude,
    });

    await credit(tx, input.receiverId, net, { lifetime: true });
    await tx.transaction.create({
      data: {
        walletId: (await ensureWallet(tx, input.receiverId)).id,
        userId: input.receiverId,
        type: 'EARNING',
        status: 'SUCCESS',
        amount: net,
        fee,
        currency: 'IDR',
        provider: 'INTERNAL',
        description: `Pendapatan tip dari @${sender.username}`,
        settledAt: new Date(),
        metadata: { tipId: created.id, senderId },
      },
    });
    await tx.profile.updateMany({
      where: { userId: input.receiverId },
      data: { totalEarnings: { increment: net } },
    });
    if (input.postId) {
      await tx.post.update({
        where: { id: input.postId },
        data: { tipTotal: { increment: amount } },
      });
    }
    if (liveStream) {
      await tx.liveChatMessage.create({
        data: {
          liveStreamId: liveStream.id,
          userId: senderId,
          content: input.message?.trim() || 'Mengirim hadiah 🎁',
          tipAmount: amount,
          isHighlighted: true,
        },
      });
    }
    return created;
  });

  await notify(app.prisma, {
    userId: input.receiverId,
    actorId: senderId,
    type: 'TIP',
    message: `@${tip.sender.username} mengirim tip Rp${amount.toLocaleString('id-ID')}`,
    postId: input.postId ?? null,
    data: { amount: amount.toString(), tipId: tip.id },
  });

  if (liveStream) {
    emitToLive(liveStream.id, 'live:gift', {
      liveStreamId: liveStream.id,
      messageId: null,
      amount: amount.toString(),
      message: input.message ?? null,
      sender: toUserSummary(tip.sender),
      createdAt: tip.createdAt.toISOString(),
    });
  }

  return toTipDTO(tip);
};

export const subscribeToTier = async (
  app: FastifyInstance,
  subscriberId: string,
  tierId: string,
): Promise<SubscriptionDTO> => {
  const tier = await app.prisma.subscriptionTier.findUnique({
    where: { id: tierId },
    include: { creator: { include: { profile: true } } },
  });
  if (!tier || !tier.isActive) throw notFound('Tier langganan tidak ditemukan');
  if (tier.creatorId === subscriberId) throw badRequest('Tidak dapat berlangganan tier sendiri');

  const existing = await app.prisma.userSubscription.findFirst({
    where: {
      subscriberId,
      tierId,
      status: 'ACTIVE',
      currentPeriodEnd: { gt: new Date() },
    },
  });
  if (existing) throw conflict('Anda sudah berlangganan tier ini');

  const amount = tier.priceAmount;
  const fee = platformFee(amount);
  const net = amount - fee;
  const periodEnd = new Date(Date.now() + SUBSCRIPTION_PERIOD_DAYS * 86_400_000);

  const subscription = await app.prisma.$transaction(async (tx) => {
    await debit(tx, subscriberId, amount);
    const subscriptionTx = await tx.transaction.create({
      data: {
        walletId: (await ensureWallet(tx, subscriberId)).id,
        userId: subscriberId,
        type: 'SUBSCRIPTION',
        status: 'SUCCESS',
        amount,
        fee,
        currency: tier.currency,
        provider: 'INTERNAL',
        description: `Langganan ${tier.name} — @${tier.creator.username}`,
        settledAt: new Date(),
        metadata: { tierId: tier.id, creatorId: tier.creatorId },
      },
    });

    const created = await tx.userSubscription.create({
      data: {
        subscriberId,
        tierId,
        status: 'ACTIVE',
        currentPeriodStart: new Date(),
        currentPeriodEnd: periodEnd,
        transactionId: subscriptionTx.id,
      },
      include: subscriptionInclude,
    });

    await credit(tx, tier.creatorId, net, { lifetime: true });
    await tx.transaction.create({
      data: {
        walletId: (await ensureWallet(tx, tier.creatorId)).id,
        userId: tier.creatorId,
        type: 'EARNING',
        status: 'SUCCESS',
        amount: net,
        fee,
        currency: tier.currency,
        provider: 'INTERNAL',
        description: `Pendapatan langganan ${tier.name}`,
        settledAt: new Date(),
        metadata: { subscriptionId: created.id },
      },
    });
    await tx.profile.updateMany({
      where: { userId: tier.creatorId },
      data: { totalEarnings: { increment: net } },
    });
    return created;
  });

  await notify(app.prisma, {
    userId: tier.creatorId,
    actorId: subscriberId,
    type: 'SUBSCRIPTION',
    message: `Langganan baru untuk tier ${tier.name}`,
    data: { tierId: tier.id, subscriptionId: subscription.id },
  });

  return toSubscriptionDTO(subscription);
};

export const requestPayout = async (
  app: FastifyInstance,
  userId: string,
  input: WithdrawInput,
): Promise<PayoutDTO> => {
  const amount = BigInt(Math.round(input.amount));
  const minimum = BigInt(Math.max(env.PAYOUT_MIN_AMOUNT, MIN_WITHDRAW_AMOUNT));
  if (amount < minimum) {
    throw badRequest(`Minimal penarikan Rp${Number(minimum).toLocaleString('id-ID')}`);
  }

  const payout = await app.prisma.$transaction(async (tx) => {
    await debit(tx, userId, amount);
    const wallet = await ensureWallet(tx, userId);
    const transaction = await tx.transaction.create({
      data: {
        walletId: wallet.id,
        userId,
        type: 'PAYOUT',
        status: 'PENDING',
        amount,
        fee: 0n,
        currency: wallet.currency,
        provider: 'INTERNAL',
        description: `Penarikan ke ${input.bankName} ••••${input.bankAccountNumber.slice(-4)}`,
      },
    });
    return tx.payoutRequest.create({
      data: {
        userId,
        amount,
        fee: 0n,
        netAmount: amount,
        status: 'REQUESTED',
        bankName: input.bankName,
        bankAccountName: input.bankAccountName,
        bankAccountNumber: input.bankAccountNumber,
        note: input.note ?? null,
        transactionId: transaction.id,
      },
    });
  });

  await notify(app.prisma, {
    userId,
    type: 'PAYOUT',
    message: `Permintaan penarikan Rp${Number(amount).toLocaleString('id-ID')} sedang diproses`,
    data: { payoutId: payout.id },
  });

  return toPayoutDTO(payout);
};

export const processPayout = async (
  app: FastifyInstance,
  payoutId: string,
  approve: boolean,
): Promise<PayoutDTO> => {
  const payout = await app.prisma.payoutRequest.findUnique({
    where: { id: payoutId },
    include: { transaction: true },
  });
  if (!payout) throw notFound('Permintaan penarikan tidak ditemukan');
  if (payout.status !== 'REQUESTED') throw badRequest('Permintaan sudah diproses');

  const updated = await app.prisma.$transaction(async (tx) => {
    const result = await tx.payoutRequest.update({
      where: { id: payoutId },
      data: {
        status: approve ? 'PAID' : 'REJECTED',
        processedAt: new Date(),
      },
    });
    if (payout.transactionId) {
      await tx.transaction.update({
        where: { id: payout.transactionId },
        data: approve
          ? { status: 'SUCCESS', settledAt: new Date() }
          : { status: 'REFUNDED' },
      });
    }
    if (!approve) {
      await tx.wallet.update({
        where: { userId: payout.userId },
        data: { balance: { increment: payout.amount } },
      });
    }
    return result;
  });

  await notify(app.prisma, {
    userId: payout.userId,
    type: 'PAYOUT',
    message: approve
      ? `Penarikan Rp${Number(payout.amount).toLocaleString('id-ID')} telah dibayarkan`
      : `Penarikan Rp${Number(payout.amount).toLocaleString('id-ID')} ditolak, saldo dikembalikan`,
    data: { payoutId: payout.id },
  });

  return toPayoutDTO(updated);
};

export const settleTopup = async (
  app: FastifyInstance,
  externalId: string,
  status: 'SUCCESS' | 'FAILED' | 'PENDING',
  providerRef?: string,
) => {
  const transaction = await app.prisma.transaction.findUnique({ where: { externalId } });
  if (!transaction || transaction.type !== 'TOPUP') return null;

  if (status === 'PENDING') return transaction;
  if (status === 'FAILED') {
    if (transaction.status === 'PENDING') {
      await app.prisma.transaction.update({
        where: { id: transaction.id },
        data: { status: 'FAILED' },
      });
    }
    return transaction;
  }

  if (transaction.status === 'SUCCESS') return transaction;

  await app.prisma.$transaction(async (tx) => {
    await tx.wallet.update({
      where: { id: transaction.walletId },
      data: { balance: { increment: transaction.amount } },
    });
    await tx.transaction.update({
      where: { id: transaction.id },
      data: {
        status: 'SUCCESS',
        settledAt: new Date(),
        ...(providerRef ? { providerRef } : {}),
      },
    });
  });

  await notify(app.prisma, {
    userId: transaction.userId,
    type: 'SYSTEM',
    message: `Top up Rp${Number(transaction.amount).toLocaleString('id-ID')} berhasil`,
    data: { transactionId: transaction.id },
  });

  return transaction;
};

export const creatorOverview = async (app: FastifyInstance, userId: string) => {
  const [wallet, tiers, subscriberCount, tips, activeStreams, recentTransactions] =
    await Promise.all([
      ensureWallet(app.prisma, userId),
      app.prisma.subscriptionTier.findMany({
        where: { creatorId: userId },
        include: tierInclude,
        orderBy: { priceAmount: 'asc' },
      }),
      app.prisma.userSubscription.count({
        where: {
          tier: { creatorId: userId },
          status: 'ACTIVE',
          currentPeriodEnd: { gt: new Date() },
        },
      }),
      app.prisma.tip.aggregate({ where: { receiverId: userId }, _sum: { amount: true } }),
      app.prisma.liveStream.count({ where: { hostId: userId, isLive: true } }),
      app.prisma.transaction.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

  return {
    wallet: toWalletDTO(wallet),
    totalTips: (tips._sum.amount ?? 0n).toString(),
    subscriberCount,
    activeStreams,
    recentTransactions: recentTransactions.map(toTransactionDTO),
    tiers: tiers.map((tier: TierRecord) => toTierDTO(tier)),
  };
};
