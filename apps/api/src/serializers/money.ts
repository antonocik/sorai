import type { Prisma } from '@prisma/client';
import type {
  NotificationDTO,
  PayoutDTO,
  SubscriptionDTO,
  TierDTO,
  TipDTO,
  TransactionDTO,
  WalletDTO,
} from '@sorai/shared';
import { toUserSummary, userSummarySelect } from './common';

export const toWalletDTO = (wallet: {
  balance: bigint;
  pendingBalance: bigint;
  lifetimeEarned: bigint;
  currency: string;
}): WalletDTO => ({
  balance: wallet.balance.toString(),
  pendingBalance: wallet.pendingBalance.toString(),
  lifetimeEarned: wallet.lifetimeEarned.toString(),
  currency: wallet.currency,
});

export const toTransactionDTO = (tx: {
  id: string;
  type: TransactionDTO['type'];
  status: TransactionDTO['status'];
  amount: bigint;
  fee: bigint;
  currency: string;
  provider: string;
  description: string | null;
  createdAt: Date;
}): TransactionDTO => ({
  id: tx.id,
  type: tx.type,
  status: tx.status,
  amount: tx.amount.toString(),
  fee: tx.fee.toString(),
  currency: tx.currency,
  provider: tx.provider,
  description: tx.description,
  createdAt: tx.createdAt.toISOString(),
});

export const tierInclude = {
  _count: { select: { subscriptions: { where: { status: 'ACTIVE' as const } } } },
} satisfies Prisma.SubscriptionTierInclude;

export type TierRecord = Prisma.SubscriptionTierGetPayload<{ include: typeof tierInclude }>;

export const toTierDTO = (
  tier: TierRecord,
  extras: { isSubscribed?: boolean } = {},
): TierDTO => {
  const benefits = Array.isArray(tier.benefits)
    ? tier.benefits.filter((benefit): benefit is string => typeof benefit === 'string')
    : [];
  return {
    id: tier.id,
    name: tier.name,
    description: tier.description,
    priceAmount: tier.priceAmount.toString(),
    currency: tier.currency,
    benefits,
    badgeLabel: tier.badgeLabel,
    badgeColor: tier.badgeColor,
    isActive: tier.isActive,
    subscriberCount: tier._count.subscriptions,
    isSubscribed: extras.isSubscribed ?? false,
  };
};

export const subscriptionInclude = {
  tier: {
    include: {
      creator: { select: userSummarySelect },
      _count: { select: { subscriptions: { where: { status: 'ACTIVE' as const } } } },
    },
  },
} satisfies Prisma.UserSubscriptionInclude;

export type SubscriptionRecord = Prisma.UserSubscriptionGetPayload<{
  include: typeof subscriptionInclude;
}>;

export const toSubscriptionDTO = (subscription: SubscriptionRecord): SubscriptionDTO => ({
  id: subscription.id,
  status: subscription.status,
  currentPeriodEnd: subscription.currentPeriodEnd.toISOString(),
  tier: toTierDTO(subscription.tier, { isSubscribed: true }),
  creator: toUserSummary(subscription.tier.creator),
});

export const tipInclude = {
  sender: { select: userSummarySelect },
  receiver: { select: userSummarySelect },
} satisfies Prisma.TipInclude;

export type TipRecord = Prisma.TipGetPayload<{ include: typeof tipInclude }>;

export const toTipDTO = (tip: TipRecord): TipDTO => ({
  id: tip.id,
  amount: tip.amount.toString(),
  message: tip.message,
  createdAt: tip.createdAt.toISOString(),
  sender: toUserSummary(tip.sender),
  receiver: toUserSummary(tip.receiver),
  liveStreamId: tip.liveStreamId,
  postId: tip.postId,
});

export const toPayoutDTO = (payout: {
  id: string;
  amount: bigint;
  fee: bigint;
  netAmount: bigint;
  status: PayoutDTO['status'];
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
  createdAt: Date;
  processedAt: Date | null;
}): PayoutDTO => ({
  id: payout.id,
  amount: payout.amount.toString(),
  fee: payout.fee.toString(),
  netAmount: payout.netAmount.toString(),
  status: payout.status,
  bankName: payout.bankName,
  bankAccountName: payout.bankAccountName,
  bankAccountNumber: payout.bankAccountNumber,
  createdAt: payout.createdAt.toISOString(),
  processedAt: payout.processedAt ? payout.processedAt.toISOString() : null,
});

export const notificationInclude = {
  actor: { select: userSummarySelect },
} satisfies Prisma.NotificationInclude;

export type NotificationRecord = Prisma.NotificationGetPayload<{
  include: typeof notificationInclude;
}>;

export const toNotificationDTO = (notification: NotificationRecord): NotificationDTO => ({
  id: notification.id,
  type: notification.type,
  message: notification.message,
  actor: notification.actor ? toUserSummary(notification.actor) : null,
  postId: notification.postId,
  readAt: notification.readAt ? notification.readAt.toISOString() : null,
  createdAt: notification.createdAt.toISOString(),
});
