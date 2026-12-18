import type { FastifyBaseLogger } from 'fastify';
import type { Prisma, PrismaClient } from '@prisma/client';
import type Redis from 'ioredis';
import {
  feedScore,
  type FeedResponse,
  type SearchResponse,
  type TrendingHashtag,
} from '@sorai/shared';
import { clampLimit, decodeCursor, encodeCursor } from '../lib/cursor';
import { env } from '../env';
import {
  buildViewerContext,
  postInclude,
  toPostDTO,
  type PostRecord,
} from '../serializers/post';
import { userSummarySelect } from '../serializers/common';

export interface FeedContext {
  prisma: PrismaClient;
  redis: Redis;
  log: FastifyBaseLogger;
}

export const FOR_YOU_CACHE_KEY = 'feed:foryou:first';
export const TRENDS_CACHE_KEY = 'trends:global';
export const RANKING_DONE_KEY = 'feed:ranking:ready';

const FOR_YOU_WINDOW_DAYS = 14;

export const serializePosts = async (
  app: FeedContext,
  posts: PostRecord[],
  viewerId: string | null,
) => {
  const viewer = await buildViewerContext(app.prisma, viewerId, posts);
  return posts.map((post) => toPostDTO(post, viewer));
};

export const rankPosts = async (app: FeedContext) => {
  const since = new Date(Date.now() - FOR_YOU_WINDOW_DAYS * 86_400_000);
  const posts = await app.prisma.post.findMany({
    where: { deletedAt: null, createdAt: { gte: since } },
    select: {
      id: true,
      likeCount: true,
      commentCount: true,
      repostCount: true,
      bookmarkCount: true,
      viewCount: true,
      createdAt: true,
      type: true,
      isPremium: true,
    },
    take: 5_000,
  });

  if (posts.length === 0) {
    await app.redis.del(RANKING_DONE_KEY);
    return 0;
  }

  const now = Date.now();
  const scored = posts.map((post) => ({
    id: post.id,
    score: feedScore(
      {
        ...post,
        hasVideo: post.type === 'SHORT_VIDEO' || post.type === 'LONG_VIDEO',
      },
      now,
    ),
  }));

  const ids = scored.map((item) => item.id);
  const scores = scored.map((item) => item.score);

  await app.prisma.$executeRaw`
    UPDATE "Post" AS p
    SET score = v.score
    FROM (
      SELECT UNNEST(${ids}::text[]) AS id, UNNEST(${scores}::float8[]) AS score
    ) AS v
    WHERE p.id = v.id
  `;

  const pipeline = app.redis.pipeline();
  pipeline.del('feed:foryou:zset');
  const zsetArgs: (string | number)[] = [];
  for (const item of scored) zsetArgs.push(item.score, item.id);
  if (zsetArgs.length) pipeline.zadd('feed:foryou:zset', ...(zsetArgs as [string, number]));
  pipeline.zremrangebyrank('feed:foryou:zset', 0, -1_001);
  pipeline.set(RANKING_DONE_KEY, '1', 'EX', 900);
  await pipeline.exec();

  await rankHashtags(app);
  app.log.debug({ count: scored.length }, 'Feed ranking selesai');
  return scored.length;
};

export const rankPostsWithLock = async (app: FeedContext): Promise<number> => {
  const ttl = Math.max(10, Math.floor(env.RANKING_INTERVAL_MS / 1000) - 5);
  const lock = await app.redis.set('lock:feed-ranking', '1', 'EX', ttl, 'NX');
  if (!lock) return 0;
  try {
    return await rankPosts(app);
  } catch (error) {
    app.log.error({ err: error }, 'Ranking feed gagal');
    return 0;
  }
};

export const rankHashtags = async (app: FeedContext) => {
  const rows = await app.prisma.$queryRaw<Array<{ id: string; cnt: bigint }>>`
    SELECT h.id, COUNT(ph."postId") AS cnt
    FROM "Hashtag" h
    JOIN "PostHashtag" ph ON ph."hashtagId" = h.id
    JOIN "Post" p ON p.id = ph."postId"
    WHERE p."createdAt" > NOW() - INTERVAL '7 days' AND p."deletedAt" IS NULL
    GROUP BY h.id
    ORDER BY cnt DESC
    LIMIT 200
  `;

  if (rows.length === 0) {
    await app.redis.del(TRENDS_CACHE_KEY);
    return;
  }

  const ids = rows.map((row) => row.id);
  const counts = rows.map((row) => Number(row.cnt));
  const scores = counts.map((count, index) => count / (index + 1) ** 0.35);

  await app.prisma.$executeRaw`
    UPDATE "Hashtag" AS h
    SET "trendScore" = v.score, "postCount" = v.cnt
    FROM (
      SELECT UNNEST(${ids}::text[]) AS id,
             UNNEST(${scores}::float8[]) AS score,
             UNNEST(${counts}::int[]) AS cnt
    ) AS v
    WHERE h.id = v.id
  `;
  await app.redis.del(TRENDS_CACHE_KEY);
};

export const getForYouFeed = async (
  app: FeedContext,
  viewerId: string | null,
  cursor: string | undefined,
  limitInput?: number,
): Promise<FeedResponse> => {
  const limit = clampLimit(limitInput, 20);
  const cursorData = decodeCursor<{ score: number; id: string }>(cursor);
  const cacheKey = `${FOR_YOU_CACHE_KEY}:${limit}`;

  if (!cursor && !viewerId) {
    const cached = await app.redis.get(cacheKey);
    if (cached) {
      try {
        return JSON.parse(cached) as FeedResponse;
      } catch {
        await app.redis.del(cacheKey);
      }
    }
  }

  const ranked = await app.redis.exists(RANKING_DONE_KEY);
  const where: Prisma.PostWhereInput = {
    deletedAt: null,
    visibility: 'PUBLIC',
    createdAt: { gte: new Date(Date.now() - FOR_YOU_WINDOW_DAYS * 86_400_000) },
  };

  if (cursorData) {
    where.OR = [
      { score: { lt: cursorData.score } },
      { score: cursorData.score, id: { lt: cursorData.id } },
    ];
  }

  const posts = await app.prisma.post.findMany({
    where,
    include: postInclude,
    orderBy: ranked
      ? [{ score: 'desc' }, { id: 'desc' }]
      : [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
  });

  const hasMore = posts.length > limit;
  const page = hasMore ? posts.slice(0, limit) : posts;
  const items = await serializePosts(app, page, viewerId);
  const last = page[page.length - 1];
  const result: FeedResponse = {
    items,
    nextCursor:
      hasMore && last
        ? encodeCursor({ score: last.score, id: last.id })
        : null,
  };

  if (!cursor && !viewerId) {
    await app.redis.set(cacheKey, JSON.stringify(result), 'EX', 30);
  }
  return result;
};

export const getFollowingFeed = async (
  app: FeedContext,
  viewerId: string,
  cursor: string | undefined,
  limitInput?: number,
): Promise<FeedResponse> => {
  const limit = clampLimit(limitInput, 20);
  const cursorData = decodeCursor<{ createdAt: string; id: string }>(cursor);
  const follows = await app.prisma.follow.findMany({
    where: { followerId: viewerId },
    select: { followingId: true },
  });
  const authorIds = [viewerId, ...follows.map((follow) => follow.followingId)];

  const where: Prisma.PostWhereInput = {
    deletedAt: null,
    authorId: { in: authorIds },
    visibility: { in: ['PUBLIC', 'FOLLOWERS'] },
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
};

export const getBookmarksFeed = async (
  app: FeedContext,
  viewerId: string,
  cursor: string | undefined,
  limitInput?: number,
): Promise<FeedResponse> => {
  const limit = clampLimit(limitInput, 20);
  const cursorData = decodeCursor<{ createdAt: string; id: string }>(cursor);
  const where: Prisma.BookmarkWhereInput = { userId: viewerId };
  if (cursorData) {
    const createdAt = new Date(cursorData.createdAt);
    where.OR = [
      { createdAt: { lt: createdAt } },
      { createdAt, id: { lt: cursorData.id } },
    ];
  }
  const bookmarks = await app.prisma.bookmark.findMany({
    where,
    include: { post: { include: postInclude } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
  });

  const hasMore = bookmarks.length > limit;
  const page = hasMore ? bookmarks.slice(0, limit) : bookmarks;
  const posts = page.map((bookmark) => bookmark.post).filter((post) => !post.deletedAt);
  const last = page[page.length - 1];
  return {
    items: await serializePosts(app, posts, viewerId),
    nextCursor:
      hasMore && last
        ? encodeCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
        : null,
  };
};

export const getTrendingHashtags = async (app: FeedContext): Promise<TrendingHashtag[]> => {
  const cached = await app.redis.get(TRENDS_CACHE_KEY);
  if (cached) {
    try {
      return JSON.parse(cached) as TrendingHashtag[];
    } catch {
      await app.redis.del(TRENDS_CACHE_KEY);
    }
  }

  const hashtags = await app.prisma.hashtag.findMany({
    orderBy: [{ trendScore: 'desc' }, { postCount: 'desc' }],
    take: 10,
    select: { tag: true, postCount: true, trendScore: true },
  });
  const result = hashtags.map((hashtag) => ({
    tag: hashtag.tag,
    postCount: hashtag.postCount,
    trendScore: Number(hashtag.trendScore.toFixed(4)),
  }));
  await app.redis.set(TRENDS_CACHE_KEY, JSON.stringify(result), 'EX', 120);
  return result;
};

export const searchAll = async (
  app: FeedContext,
  query: string,
  type: 'all' | 'users' | 'posts' | 'hashtags',
  viewerId: string | null,
): Promise<SearchResponse> => {
  const q = query.trim();
  const [users, posts, hashtags] = await Promise.all([
    type === 'all' || type === 'users'
      ? app.prisma.user.findMany({
          where: {
            OR: [
              { username: { contains: q, mode: 'insensitive' } },
              { profile: { displayName: { contains: q, mode: 'insensitive' } } },
            ],
          },
          select: userSummarySelect,
          take: 10,
          orderBy: { createdAt: 'desc' },
        })
      : Promise.resolve([]),
    type === 'all' || type === 'posts'
      ? app.prisma.post.findMany({
          where: {
            deletedAt: null,
            visibility: 'PUBLIC',
            content: { contains: q, mode: 'insensitive' },
          },
          include: postInclude,
          orderBy: { createdAt: 'desc' },
          take: 20,
        })
      : Promise.resolve([]),
    type === 'all' || type === 'hashtags'
      ? app.prisma.hashtag.findMany({
          where: { tag: { contains: q.replace(/^#/, ''), mode: 'insensitive' } },
          orderBy: [{ postCount: 'desc' }],
          take: 10,
          select: { tag: true, postCount: true },
        })
      : Promise.resolve([]),
  ]);

  return {
    users: users.map((user) => ({
      id: user.id,
      username: user.username,
      displayName: user.profile?.displayName ?? user.username,
      avatarUrl: user.profile?.avatarUrl ?? null,
      isVerified: user.profile?.isVerified ?? false,
      isCreator: user.profile?.isCreator ?? false,
    })),
    posts: await serializePosts(app, posts, viewerId),
    hashtags,
  };
};

export const incrementViewCount = async (
  app: FeedContext,
  postId: string,
  viewerKey: string,
) => {
  const key = `view:${postId}:${viewerKey}`;
  const first = await app.redis.set(key, '1', 'EX', 600, 'NX');
  if (!first) return;
  await app.prisma.post.update({ where: { id: postId }, data: { viewCount: { increment: 1 } } });
};

export const logFeedError = (log: FastifyBaseLogger, error: unknown) => {
  log.error({ err: error }, 'Gagal memproses feed');
};
