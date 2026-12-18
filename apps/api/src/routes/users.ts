import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import type { Prisma } from '@prisma/client';
import { paginationSchema, updateProfileSchema } from '@sorai/shared';
import { clampLimit, decodeCursor, encodeCursor } from '../lib/cursor';
import { badRequest, notFound } from '../lib/errors';
import { parse } from '../lib/parse';
import { notify } from '../services/notifications';
import { serializePosts } from '../services/feed';
import { postInclude } from '../serializers/post';
import {
  toUserDTO,
  toUserSummary,
  userDetailInclude,
  userSummarySelect,
} from '../serializers/common';

const usersRoutes: FastifyPluginAsync = async (app) => {
  app.get('/users/suggested', { preHandler: [app.optionalAuth] }, async (request) => {
    const viewerId = request.user?.sub;
    let excludeIds: string[] = [];
    if (viewerId) {
      const following = await app.prisma.follow.findMany({
        where: { followerId: viewerId },
        select: { followingId: true },
      });
      excludeIds = [viewerId, ...following.map((follow) => follow.followingId)];
    }
    const users = await app.prisma.user.findMany({
      where: {
        id: { notIn: excludeIds },
        profile: { isNot: null },
      },
      select: userSummarySelect,
      orderBy: [{ profile: { followerCount: 'desc' } }, { createdAt: 'desc' }],
      take: 5,
    });
    return users.map(toUserSummary);
  });

  app.get('/users/:username', { preHandler: [app.optionalAuth] }, async (request) => {
    const { username } = request.params as { username: string };
    const viewerId = request.user?.sub ?? null;
    const user = await app.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      include: userDetailInclude,
    });
    if (!user) throw notFound('Pengguna tidak ditemukan');

    let isFollowing = false;
    let isSubscribed = false;
    let activeBadge: string | null = null;
    if (viewerId) {
      const [follow, subscription] = await Promise.all([
        app.prisma.follow.findUnique({
          where: { followerId_followingId: { followerId: viewerId, followingId: user.id } },
        }),
        app.prisma.userSubscription.findFirst({
          where: {
            subscriberId: viewerId,
            status: 'ACTIVE',
            currentPeriodEnd: { gt: new Date() },
            tier: { creatorId: user.id },
          },
          include: { tier: true },
        }),
      ]);
      isFollowing = Boolean(follow);
      isSubscribed = Boolean(subscription);
      activeBadge = subscription?.tier.badgeLabel ?? null;
    }

    return toUserDTO(user, {
      isFollowing,
      isSubscribed,
      activeBadge,
      includeEmail: viewerId === user.id,
    });
  });

  app.patch('/users/me', { preHandler: [app.authenticate] }, async (request) => {
    const input = parse(updateProfileSchema, request.body);
    const userId = request.user!.sub;
    await app.prisma.profile.update({
      where: { userId },
      data: {
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.bio !== undefined ? { bio: input.bio } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
        ...(input.bannerUrl !== undefined ? { bannerUrl: input.bannerUrl } : {}),
        ...(input.website !== undefined ? { website: input.website } : {}),
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.isCreator !== undefined ? { isCreator: input.isCreator } : {}),
      },
    });
    if (input.isCreator) {
      await app.prisma.user.update({ where: { id: userId }, data: { role: 'CREATOR' } });
    }
    const user = await app.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: userDetailInclude,
    });
    return toUserDTO(user, { includeEmail: true });
  });

  app.post('/users/:id/follow', { preHandler: [app.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const viewerId = request.user!.sub;
    if (id === viewerId) throw badRequest('Tidak dapat mengikuti diri sendiri');
    const target = await app.prisma.user.findUnique({ where: { id } });
    if (!target) throw notFound('Pengguna tidak ditemukan');

    try {
      await app.prisma.$transaction([
        app.prisma.follow.create({ data: { followerId: viewerId, followingId: id } }),
        app.prisma.profile.update({
          where: { userId: id },
          data: { followerCount: { increment: 1 } },
        }),
        app.prisma.profile.update({
          where: { userId: viewerId },
          data: { followingCount: { increment: 1 } },
        }),
      ]);
    } catch {
      // already following — keep the endpoint idempotent
    }

    await notify(app.prisma, {
      userId: id,
      actorId: viewerId,
      type: 'FOLLOW',
      message: `@${request.user!.username} mulai mengikuti Anda`,
    });

    const profile = await app.prisma.profile.findUnique({ where: { userId: id } });
    return { following: true, followerCount: profile?.followerCount ?? 0 };
  });

  app.delete('/users/:id/follow', { preHandler: [app.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const viewerId = request.user!.sub;
    const deleted = await app.prisma.follow.deleteMany({
      where: { followerId: viewerId, followingId: id },
    });
    if (deleted.count > 0) {
      await app.prisma.$transaction([
        app.prisma.profile.update({
          where: { userId: id },
          data: { followerCount: { decrement: 1 } },
        }),
        app.prisma.profile.update({
          where: { userId: viewerId },
          data: { followingCount: { decrement: 1 } },
        }),
      ]);
    }
    const profile = await app.prisma.profile.findUnique({ where: { userId: id } });
    return { following: false, followerCount: Math.max(0, profile?.followerCount ?? 0) };
  });

  app.get('/users/:username/posts', { preHandler: [app.optionalAuth] }, async (request) => {
    const { username } = request.params as { username: string };
    const query = parse(paginationSchema, request.query);
    const viewerId = request.user?.sub ?? null;
    const limit = clampLimit(query.limit, 20);
    const user = await app.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true },
    });
    if (!user) throw notFound('Pengguna tidak ditemukan');

    const isOwner = viewerId === user.id;
    const isFollower = viewerId
      ? Boolean(
          await app.prisma.follow.findUnique({
            where: { followerId_followingId: { followerId: viewerId, followingId: user.id } },
          }),
        )
      : false;

    const cursorData = decodeCursor<{ createdAt: string; id: string }>(query.cursor);
    const where: Prisma.PostWhereInput = {
      authorId: user.id,
      deletedAt: null,
      visibility: isOwner ? undefined : isFollower ? { in: ['PUBLIC', 'FOLLOWERS'] } : 'PUBLIC',
    };
    if (cursorData) {
      const createdAt = new Date(cursorData.createdAt);
      where.OR = [
        { createdAt: { lt: createdAt } },
        { createdAt, id: { lt: cursorData.id } },
      ];
    }

    const posts = await app.prisma.post.findMany({
      where,
      include: postInclude,
      orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = posts.length > limit;
    const page = hasMore ? posts.slice(0, limit) : posts;
    const last = page[page.length - 1];

    return {
      items: await serializePosts(app, page, viewerId),
      nextCursor:
        hasMore && last
          ? encodeCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
          : null,
    };
  });

  const followList = async (
    request: FastifyRequest,
    direction: 'followers' | 'following',
  ) => {
    const { username } = request.params as { username: string };
    const query = parse(paginationSchema, request.query);
    const limit = clampLimit(query.limit, 20);
    const user = await app.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true },
    });
    if (!user) throw notFound('Pengguna tidak ditemukan');

    const cursorData = decodeCursor<{ createdAt: string; id: string }>(query.cursor);
    const where: Prisma.FollowWhereInput =
      direction === 'followers' ? { followingId: user.id } : { followerId: user.id };
    if (cursorData) {
      const createdAt = new Date(cursorData.createdAt);
      where.OR = [
        { createdAt: { lt: createdAt } },
        { createdAt, id: { lt: cursorData.id } },
      ];
    }

    const follows = await app.prisma.follow.findMany({
      where,
      include: {
        follower: { select: userSummarySelect },
        following: { select: userSummarySelect },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = follows.length > limit;
    const page = hasMore ? follows.slice(0, limit) : follows;
    const last = page[page.length - 1];

    return {
      items: page.map((follow) =>
        toUserSummary(direction === 'followers' ? follow.follower : follow.following),
      ),
      nextCursor:
        hasMore && last
          ? encodeCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
          : null,
    };
  };

  app.get('/users/:username/followers', { preHandler: [app.optionalAuth] }, (request) =>
    followList(request, 'followers'),
  );
  app.get('/users/:username/following', { preHandler: [app.optionalAuth] }, (request) =>
    followList(request, 'following'),
  );
};

export default usersRoutes;
