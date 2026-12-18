import type { Prisma } from '@prisma/client';
import type { MediaDTO, UserDTO, UserSummary } from '@sorai/shared';

export const userSummarySelect = {
  id: true,
  username: true,
  role: true,
  profile: {
    select: {
      displayName: true,
      avatarUrl: true,
      isVerified: true,
      isCreator: true,
    },
  },
} satisfies Prisma.UserSelect;

export type UserSummaryRecord = Prisma.UserGetPayload<{ select: typeof userSummarySelect }>;

export const toUserSummary = (user: UserSummaryRecord): UserSummary => ({
  id: user.id,
  username: user.username,
  displayName: user.profile?.displayName ?? user.username,
  avatarUrl: user.profile?.avatarUrl ?? null,
  isVerified: user.profile?.isVerified ?? false,
  isCreator: user.profile?.isCreator ?? false,
});

export const userDetailInclude = {
  profile: true,
  wallet: true,
} satisfies Prisma.UserInclude;

export type UserDetailRecord = Prisma.UserGetPayload<{ include: typeof userDetailInclude }>;

export interface UserDtoExtras {
  isFollowing?: boolean;
  isSubscribed?: boolean;
  activeBadge?: string | null;
  includeEmail?: boolean;
}

export const toUserDTO = (user: UserDetailRecord, extras: UserDtoExtras = {}): UserDTO => ({
  ...toUserSummary(user as unknown as UserSummaryRecord),
  bio: user.profile?.bio ?? null,
  bannerUrl: user.profile?.bannerUrl ?? null,
  website: user.profile?.website ?? null,
  location: user.profile?.location ?? null,
  role: user.role,
  followerCount: user.profile?.followerCount ?? 0,
  followingCount: user.profile?.followingCount ?? 0,
  postCount: user.profile?.postCount ?? 0,
  totalEarnings: (user.profile?.totalEarnings ?? 0n).toString(),
  createdAt: user.createdAt.toISOString(),
  isFollowing: extras.isFollowing,
  isSubscribed: extras.isSubscribed,
  activeBadge: extras.activeBadge ?? null,
  ...(extras.includeEmail ? { email: user.email } : {}),
  wallet: user.wallet
    ? {
        balance: user.wallet.balance.toString(),
        pendingBalance: user.wallet.pendingBalance.toString(),
        lifetimeEarned: user.wallet.lifetimeEarned.toString(),
        currency: user.wallet.currency,
      }
    : null,
});

export const mediaInclude = { renditions: true } satisfies Prisma.MediaAssetInclude;

export type MediaRecord = Prisma.MediaAssetGetPayload<{ include: typeof mediaInclude }>;

export const toMediaDTO = (media: MediaRecord): MediaDTO => ({
  id: media.id,
  kind: media.kind,
  status: media.status,
  url: media.url,
  thumbnailUrl: media.thumbnailUrl,
  mimeType: media.mimeType,
  width: media.width,
  height: media.height,
  durationSec: media.durationSec,
  hlsMasterUrl: media.hlsMasterUrl,
  position: media.position,
  renditions: media.renditions
    .slice()
    .sort((a, b) => a.height - b.height)
    .map((rendition) => ({
      resolution: rendition.resolution,
      width: rendition.width,
      height: rendition.height,
      bitrateKbps: rendition.bitrateKbps,
      playlistUrl: rendition.playlistUrl,
    })),
});
