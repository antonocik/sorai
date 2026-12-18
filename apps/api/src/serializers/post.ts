import type { Prisma, Poll, PollOption, PostType, PostVisibility } from '@prisma/client';
import type { CommentDTO, PostDTO, PostViewerState, PollDTO } from '@sorai/shared';
import type { PrismaClient } from '@prisma/client';
import {
  mediaInclude,
  toMediaDTO,
  toUserSummary,
  userSummarySelect,
  type MediaRecord,
  type UserSummaryRecord,
} from './common';

export const shallowPostInclude = {
  author: { select: userSummarySelect },
  media: { include: mediaInclude, orderBy: { position: 'asc' } },
} satisfies Prisma.PostInclude;

export type ShallowPostRecord = Prisma.PostGetPayload<{ include: typeof shallowPostInclude }>;

export const postInclude = {
  author: { select: userSummarySelect },
  media: { include: mediaInclude, orderBy: { position: 'asc' } },
  poll: { include: { options: { orderBy: { position: 'asc' } } } },
  liveStream: true,
  replyTo: { include: shallowPostInclude },
  quoteOf: { include: shallowPostInclude },
  repostOf: { include: shallowPostInclude },
} satisfies Prisma.PostInclude;

export type PostRecord = Prisma.PostGetPayload<{ include: typeof postInclude }>;

export interface ViewerContext {
  viewerId: string | null;
  likedPostIds: Set<string>;
  bookmarkedPostIds: Set<string>;
  repostedPostIds: Set<string>;
  likedCommentIds: Set<string>;
  subscribedCreatorIds: Set<string>;
  pollVotes: Map<string, string>;
}

export const emptyViewerContext = (viewerId: string | null = null): ViewerContext => ({
  viewerId,
  likedPostIds: new Set(),
  bookmarkedPostIds: new Set(),
  repostedPostIds: new Set(),
  likedCommentIds: new Set(),
  subscribedCreatorIds: new Set(),
  pollVotes: new Map(),
});

interface ViewerPostInput {
  id: string;
  authorId: string;
  poll?: { id: string } | null;
}

export const buildViewerContext = async (
  prisma: PrismaClient,
  viewerId: string | null,
  posts: ViewerPostInput[],
): Promise<ViewerContext> => {
  const context = emptyViewerContext(viewerId);
  if (!viewerId || posts.length === 0) return context;

  const postIds = posts.map((post) => post.id);
  const pollIds = posts.map((post) => post.poll?.id).filter((id): id is string => Boolean(id));

  const [likes, bookmarks, reposts, subscriptions, votes] = await Promise.all([
    prisma.like.findMany({
      where: { userId: viewerId, postId: { in: postIds } },
      select: { postId: true },
    }),
    prisma.bookmark.findMany({
      where: { userId: viewerId, postId: { in: postIds } },
      select: { postId: true },
    }),
    prisma.post.findMany({
      where: { authorId: viewerId, repostOfId: { in: postIds }, deletedAt: null },
      select: { repostOfId: true },
    }),
    prisma.userSubscription.findMany({
      where: {
        subscriberId: viewerId,
        status: 'ACTIVE',
        currentPeriodEnd: { gt: new Date() },
      },
      select: { tier: { select: { creatorId: true } } },
    }),
    pollIds.length
      ? prisma.pollVote.findMany({
          where: { userId: viewerId, pollId: { in: pollIds } },
          select: { pollId: true, optionId: true },
        })
      : Promise.resolve([]),
  ]);

  for (const like of likes) if (like.postId) context.likedPostIds.add(like.postId);
  for (const bookmark of bookmarks) context.bookmarkedPostIds.add(bookmark.postId);
  for (const repost of reposts) if (repost.repostOfId) context.repostedPostIds.add(repost.repostOfId);
  for (const subscription of subscriptions) context.subscribedCreatorIds.add(subscription.tier.creatorId);
  for (const vote of votes) context.pollVotes.set(vote.pollId, vote.optionId);
  return context;
};

export const buildCommentViewerContext = async (
  prisma: PrismaClient,
  viewerId: string | null,
  commentIds: string[],
): Promise<Set<string>> => {
  if (!viewerId || commentIds.length === 0) return new Set();
  const likes = await prisma.like.findMany({
    where: { userId: viewerId, commentId: { in: commentIds } },
    select: { commentId: true },
  });
  return new Set(likes.map((like) => like.commentId).filter((id): id is string => Boolean(id)));
};

export const canViewPost = (
  post: { isPremium: boolean; authorId: string },
  viewer: ViewerContext,
): boolean => {
  if (!post.isPremium) return true;
  if (!viewer.viewerId) return false;
  if (post.authorId === viewer.viewerId) return true;
  return viewer.subscribedCreatorIds.has(post.authorId);
};

const toPollDTO = (
  poll: Poll & { options: PollOption[] },
  viewer: ViewerContext,
): PollDTO => ({
  id: poll.id,
  question: poll.question,
  endsAt: poll.endsAt ? poll.endsAt.toISOString() : null,
  totalVotes: poll.totalVotes,
  options: poll.options.map((option) => ({
    id: option.id,
    label: option.label,
    voteCount: option.voteCount,
  })),
  votedOptionId: viewer.pollVotes.get(poll.id) ?? null,
});

const buildViewerState = (
  post: { id: string; authorId: string; isPremium: boolean },
  viewer: ViewerContext,
  canView: boolean,
): PostViewerState => ({
  liked: viewer.likedPostIds.has(post.id),
  bookmarked: viewer.bookmarkedPostIds.has(post.id),
  reposted: viewer.repostedPostIds.has(post.id),
  canView,
  isSubscribed: viewer.subscribedCreatorIds.has(post.authorId),
});

const baseFields = (post: {
  id: string;
  type: PostType;
  visibility: PostVisibility;
  content: string | null;
  title: string | null;
  description: string | null;
  createdAt: Date;
  isPremium: boolean;
  isPinned: boolean;
  likeCount: number;
  commentCount: number;
  repostCount: number;
  bookmarkCount: number;
  viewCount: number;
  tipTotal: bigint;
}) => ({
  id: post.id,
  type: post.type,
  visibility: post.visibility,
  title: post.title,
  description: post.description,
  createdAt: post.createdAt.toISOString(),
  isPremium: post.isPremium,
  isPinned: post.isPinned,
  counts: {
    likes: post.likeCount,
    comments: post.commentCount,
    reposts: post.repostCount,
    bookmarks: post.bookmarkCount,
    views: post.viewCount,
    tips: post.tipTotal.toString(),
  },
});

export const toShallowPostDTO = (post: ShallowPostRecord, viewer: ViewerContext): PostDTO => {
  const canView = canViewPost(post, viewer);
  return {
    ...baseFields(post),
    content: canView ? post.content : null,
    author: toUserSummary(post.author),
    media: canView ? post.media.map(toMediaDTO) : [],
    poll: null,
    liveStream: null,
    replyTo: null,
    quoteOf: null,
    repostOf: null,
    viewer: buildViewerState(post, viewer, canView),
  };
};

export const toPostDTO = (post: PostRecord, viewer: ViewerContext): PostDTO => {
  const canView = canViewPost(post, viewer);
  return {
    ...baseFields(post),
    content: canView ? post.content : null,
    author: toUserSummary(post.author),
    media: canView ? post.media.map(toMediaDTO) : [],
    poll: canView && post.poll ? toPollDTO(post.poll, viewer) : null,
    liveStream: post.liveStream
      ? {
          id: post.liveStream.id,
          title: post.liveStream.title,
          status: post.liveStream.status,
          isLive: post.liveStream.isLive,
          viewerCount: post.liveStream.viewerCount,
          playbackUrl: post.liveStream.playbackUrl,
          thumbnailUrl: post.liveStream.thumbnailUrl,
          startedAt: post.liveStream.startedAt ? post.liveStream.startedAt.toISOString() : null,
        }
      : null,
    replyTo: post.replyTo ? toShallowPostDTO(post.replyTo, viewer) : null,
    quoteOf: post.quoteOf ? toShallowPostDTO(post.quoteOf, viewer) : null,
    repostOf: post.repostOf ? toShallowPostDTO(post.repostOf, viewer) : null,
    viewer: buildViewerState(post, viewer, canView),
  };
};

export const commentInclude = {
  author: { select: userSummarySelect },
  replies: {
    where: { deletedAt: null },
    include: { author: { select: userSummarySelect } },
    orderBy: { createdAt: 'asc' as const },
    take: 3,
  },
} satisfies Prisma.CommentInclude;

export type CommentRecord = Prisma.CommentGetPayload<{ include: typeof commentInclude }>;

export const toCommentDTO = (
  comment: CommentRecord,
  likedCommentIds: Set<string>,
  includeReplies = true,
): CommentDTO => ({
  id: comment.id,
  content: comment.content,
  createdAt: comment.createdAt.toISOString(),
  author: toUserSummary(comment.author),
  likeCount: comment.likeCount,
  viewerLiked: likedCommentIds.has(comment.id),
  parentId: comment.parentId,
  ...(includeReplies
    ? {
        replies: comment.replies.map((reply) => ({
          id: reply.id,
          content: reply.content,
          createdAt: reply.createdAt.toISOString(),
          author: toUserSummary(reply.author),
          likeCount: reply.likeCount,
          viewerLiked: likedCommentIds.has(reply.id),
          parentId: reply.parentId,
        })),
      }
    : {}),
});

export type MediaRecordReExport = MediaRecord;
export type UserSummaryRecordReExport = UserSummaryRecord;
