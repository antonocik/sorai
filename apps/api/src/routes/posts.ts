import type { FastifyPluginAsync } from 'fastify';
import type { Prisma } from '@prisma/client';
import { createPostSchema, paginationSchema, voteSchema } from '@sorai/shared';
import { clampLimit, decodeCursor, encodeCursor } from '../lib/cursor';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors';
import { parse } from '../lib/parse';
import { buildViewerContext, postInclude, toPostDTO } from '../serializers/post';
import { incrementViewCount, serializePosts } from '../services/feed';
import { notify } from '../services/notifications';

const HASHTAG_PATTERN = /#([a-zA-Z0-9_]{1,50})/g;
const MENTION_PATTERN = /(?:^|[^\w])@([a-zA-Z0-9_]{3,30})/g;

const extract = (content: string | null | undefined, pattern: RegExp): string[] => {
  if (!content) return [];
  const matches = new Set<string>();
  for (const match of content.matchAll(pattern)) {
    if (match[1]) matches.add(match[1].toLowerCase());
  }
  return [...matches];
};

const syncHashtags = async (tx: Prisma.TransactionClient, postId: string, tags: string[]) => {
  for (const tag of tags) {
    const hashtag = await tx.hashtag.upsert({
      where: { tag },
      update: { postCount: { increment: 1 }, lastUsedAt: new Date() },
      create: { tag, postCount: 1 },
    });
    await tx.postHashtag.upsert({
      where: { postId_hashtagId: { postId, hashtagId: hashtag.id } },
      update: {},
      create: { postId, hashtagId: hashtag.id },
    });
  }
};

const notifyMentions = async (
  app: Parameters<FastifyPluginAsync>[0],
  content: string | null | undefined,
  actorId: string,
  actorUsername: string,
  postId: string,
) => {
  const usernames = extract(content, MENTION_PATTERN);
  if (!usernames.length) return;
  const users = await app.prisma.user.findMany({
    where: { username: { in: usernames } },
    select: { id: true, username: true },
  });
  await Promise.all(
    users.map((user) =>
      notify(app.prisma, {
        userId: user.id,
        actorId,
        type: 'MENTION',
        message: `@${actorUsername} menyebut Anda`,
        postId,
      }),
    ),
  );
};

const loadPost = async (app: Parameters<FastifyPluginAsync>[0], id: string) => {
  const post = await app.prisma.post.findUnique({ where: { id }, include: postInclude });
  if (!post || post.deletedAt) throw notFound('Postingan tidak ditemukan');
  return post;
};

const assertVisibility = async (
  app: Parameters<FastifyPluginAsync>[0],
  post: { authorId: string; visibility: string },
  viewerId: string | null,
) => {
  if (post.visibility === 'PUBLIC') return;
  if (!viewerId) throw forbidden('Postingan ini hanya untuk pengguna tertentu');
  if (post.authorId === viewerId) return;
  if (post.visibility === 'FOLLOWERS') {
    const follow = await app.prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: viewerId, followingId: post.authorId } },
    });
    if (!follow) throw forbidden('Postingan ini hanya untuk pengikut');
    return;
  }
  if (post.visibility === 'SUBSCRIBERS') {
    const subscription = await app.prisma.userSubscription.findFirst({
      where: {
        subscriberId: viewerId,
        status: 'ACTIVE',
        currentPeriodEnd: { gt: new Date() },
        tier: { creatorId: post.authorId },
      },
    });
    if (!subscription) throw forbidden('Postingan ini hanya untuk pelanggan kreator');
  }
};

const postRoutes: FastifyPluginAsync = async (app) => {
  app.post('/posts', { preHandler: [app.authenticate] }, async (request, reply) => {
    const input = parse(createPostSchema, request.body);
    const userId = request.user!.sub;

    const media = input.mediaIds.length
      ? await app.prisma.mediaAsset.findMany({ where: { id: { in: input.mediaIds } } })
      : [];

    if (media.length !== input.mediaIds.length) {
      throw badRequest('Salah satu media tidak ditemukan');
    }
    if (media.some((asset) => asset.ownerId !== userId)) {
      throw forbidden('Media bukan milik Anda');
    }
    if (input.type === 'IMAGE' && media.some((asset) => asset.kind !== 'IMAGE')) {
      throw badRequest('Postingan gambar hanya menerima media gambar');
    }
    if (
      (input.type === 'SHORT_VIDEO' || input.type === 'LONG_VIDEO') &&
      media[0]?.kind !== 'VIDEO'
    ) {
      throw badRequest('Postingan video membutuhkan satu media video');
    }
    if (input.replyToId) {
      const parent = await app.prisma.post.findUnique({
        where: { id: input.replyToId },
        select: { id: true, deletedAt: true },
      });
      if (!parent || parent.deletedAt) throw notFound('Postingan induk tidak ditemukan');
    }
    if (input.quoteOfId) {
      const quoted = await app.prisma.post.findUnique({
        where: { id: input.quoteOfId },
        select: { id: true, deletedAt: true },
      });
      if (!quoted || quoted.deletedAt) throw notFound('Postingan kutipan tidak ditemukan');
    }

    const postId = await app.prisma.$transaction(async (tx) => {
      const created = await tx.post.create({
        data: {
          authorId: userId,
          type: input.type,
          visibility: input.visibility,
          content: input.content ?? null,
          title: input.title ?? null,
          description: input.description ?? null,
          replyToId: input.replyToId ?? null,
          quoteOfId: input.quoteOfId ?? null,
          isPremium: input.isPremium,
        },
      });

      for (const [index, asset] of media.entries()) {
        await tx.mediaAsset.update({
          where: { id: asset.id },
          data: { postId: created.id, position: index },
        });
      }

      if (input.poll) {
        await tx.poll.create({
          data: {
            postId: created.id,
            question: input.poll.question,
            endsAt: new Date(Date.now() + input.poll.durationHours * 3_600_000),
            options: {
              create: input.poll.options.map((label, index) => ({ label, position: index })),
            },
          },
        });
      }

      await tx.profile.update({
        where: { userId },
        data: { postCount: { increment: 1 } },
      });

      if (input.replyToId) {
        await tx.post.update({
          where: { id: input.replyToId },
          data: { commentCount: { increment: 1 } },
        });
      }

      await syncHashtags(tx, created.id, extract(input.content, HASHTAG_PATTERN));
      return created.id;
    });

    await notifyMentions(app, input.content, userId, request.user!.username, postId);
    const post = await loadPost(app, postId);
    const viewer = await buildViewerContext(app.prisma, userId, [post]);
    reply.code(201);
    return toPostDTO(post, viewer);
  });

  app.get('/posts/:id', { preHandler: [app.optionalAuth] }, async (request) => {
    const { id } = request.params as { id: string };
    const viewerId = request.user?.sub ?? null;
    const post = await loadPost(app, id);
    await assertVisibility(app, post, viewerId);
    await incrementViewCount(app, post.id, viewerId ?? request.ip);
    const viewer = await buildViewerContext(app.prisma, viewerId, [post]);
    return toPostDTO(post, viewer);
  });

  app.delete('/posts/:id', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const userId = request.user!.sub;
    const post = await app.prisma.post.findUnique({ where: { id } });
    if (!post || post.deletedAt) throw notFound('Postingan tidak ditemukan');
    if (post.authorId !== userId && request.user!.role !== 'ADMIN') {
      throw forbidden('Hanya penulis yang dapat menghapus postingan');
    }
    await app.prisma.$transaction([
      app.prisma.post.update({ where: { id }, data: { deletedAt: new Date() } }),
      app.prisma.profile.update({
        where: { userId: post.authorId },
        data: { postCount: { decrement: 1 } },
      }),
    ]);
    reply.code(204).send();
  });

  app.post('/posts/:id/like', { preHandler: [app.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const userId = request.user!.sub;
    const post = await loadPost(app, id);
    let liked = true;
    try {
      await app.prisma.$transaction([
        app.prisma.like.create({ data: { userId, postId: id } }),
        app.prisma.post.update({ where: { id }, data: { likeCount: { increment: 1 } } }),
      ]);
    } catch {
      liked = false;
    }
    if (liked) {
      await notify(app.prisma, {
        userId: post.authorId,
        actorId: userId,
        type: 'LIKE',
        message: `@${request.user!.username} menyukai postingan Anda`,
        postId: id,
      });
    }
    const updated = await app.prisma.post.findUniqueOrThrow({
      where: { id },
      select: { likeCount: true },
    });
    return { liked: true, likeCount: updated.likeCount };
  });

  app.delete('/posts/:id/like', { preHandler: [app.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const userId = request.user!.sub;
    const deleted = await app.prisma.like.deleteMany({ where: { userId, postId: id } });
    if (deleted.count > 0) {
      await app.prisma.post.update({ where: { id }, data: { likeCount: { decrement: 1 } } });
    }
    const post = await app.prisma.post.findUniqueOrThrow({
      where: { id },
      select: { likeCount: true },
    });
    return { liked: false, likeCount: Math.max(0, post.likeCount) };
  });

  app.post('/posts/:id/bookmark', { preHandler: [app.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const userId = request.user!.sub;
    await loadPost(app, id);
    try {
      await app.prisma.$transaction([
        app.prisma.bookmark.create({ data: { userId, postId: id } }),
        app.prisma.post.update({ where: { id }, data: { bookmarkCount: { increment: 1 } } }),
      ]);
    } catch {
      // idempotent
    }
    const post = await app.prisma.post.findUniqueOrThrow({
      where: { id },
      select: { bookmarkCount: true },
    });
    return { bookmarked: true, bookmarkCount: post.bookmarkCount };
  });

  app.delete('/posts/:id/bookmark', { preHandler: [app.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const userId = request.user!.sub;
    const deleted = await app.prisma.bookmark.deleteMany({ where: { userId, postId: id } });
    if (deleted.count > 0) {
      await app.prisma.post.update({ where: { id }, data: { bookmarkCount: { decrement: 1 } } });
    }
    const post = await app.prisma.post.findUniqueOrThrow({
      where: { id },
      select: { bookmarkCount: true },
    });
    return { bookmarked: false, bookmarkCount: Math.max(0, post.bookmarkCount) };
  });

  app.post('/posts/:id/repost', { preHandler: [app.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const userId = request.user!.sub;
    const body = (request.body ?? {}) as { content?: string };
    const original = await loadPost(app, id);
    const existing = await app.prisma.post.findFirst({
      where: { authorId: userId, repostOfId: id, deletedAt: null },
    });
    if (existing) throw conflict('Anda sudah merepost postingan ini');

    const repost = await app.prisma.$transaction(async (tx) => {
      const created = await tx.post.create({
        data: {
          authorId: userId,
          type: original.type,
          visibility: original.visibility,
          content: body.content?.slice(0, 500) ?? null,
          repostOfId: id,
        },
      });
      await tx.post.update({ where: { id }, data: { repostCount: { increment: 1 } } });
      return created;
    });

    await notify(app.prisma, {
      userId: original.authorId,
      actorId: userId,
      type: 'REPOST',
      message: `@${request.user!.username} merepost postingan Anda`,
      postId: id,
    });

    const post = await loadPost(app, repost.id);
    const viewer = await buildViewerContext(app.prisma, userId, [post]);
    return toPostDTO(post, viewer);
  });

  app.post('/posts/:id/vote', { preHandler: [app.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    const userId = request.user!.sub;
    const input = parse(voteSchema, request.body);
    const post = await loadPost(app, id);
    if (!post.poll) throw badRequest('Postingan ini tidak memiliki polling');
    if (post.poll.endsAt && post.poll.endsAt < new Date()) throw badRequest('Polling sudah berakhir');
    const option = post.poll.options.find((item) => item.id === input.optionId);
    if (!option) throw notFound('Opsi polling tidak ditemukan');

    try {
      await app.prisma.$transaction([
        app.prisma.pollVote.create({
          data: { pollId: post.poll.id, optionId: option.id, userId },
        }),
        app.prisma.pollOption.update({
          where: { id: option.id },
          data: { voteCount: { increment: 1 } },
        }),
        app.prisma.poll.update({
          where: { id: post.poll.id },
          data: { totalVotes: { increment: 1 } },
        }),
      ]);
    } catch {
      throw conflict('Anda sudah memilih pada polling ini');
    }

    const refreshed = await loadPost(app, id);
    const viewer = await buildViewerContext(app.prisma, userId, [refreshed]);
    return toPostDTO(refreshed, viewer);
  });

  app.get('/posts/:id/replies', { preHandler: [app.optionalAuth] }, async (request) => {
    const { id } = request.params as { id: string };
    const query = parse(paginationSchema, request.query);
    const viewerId = request.user?.sub ?? null;
    const limit = clampLimit(query.limit, 20);
    const cursorData = decodeCursor<{ createdAt: string; id: string }>(query.cursor);

    const where: Prisma.PostWhereInput = { replyToId: id, deletedAt: null };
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
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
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
};

export default postRoutes;
