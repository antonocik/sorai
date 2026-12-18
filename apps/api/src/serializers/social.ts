import type { Prisma } from '@prisma/client';
import type {
  ConversationDTO,
  LiveChatMessageDTO,
  LiveStreamDTO,
  MessageDTO,
  PostDTO,
} from '@sorai/shared';
import { mediaInclude, toMediaDTO, toUserSummary, userSummarySelect } from './common';

export const messageInclude = {
  media: { include: mediaInclude },
} satisfies Prisma.MessageInclude;

export type MessageRecord = Prisma.MessageGetPayload<{ include: typeof messageInclude }>;

export const toMessageDTO = (
  message: MessageRecord,
  sharedPost: PostDTO | null = null,
  clientId?: string,
): MessageDTO => ({
  id: message.id,
  conversationId: message.conversationId,
  senderId: message.senderId,
  type: message.type,
  content: message.content,
  media: message.media ? toMediaDTO(message.media) : null,
  sharedPost,
  readAt: message.readAt ? message.readAt.toISOString() : null,
  createdAt: message.createdAt.toISOString(),
  ...(clientId ? { clientId } : {}),
});

export const conversationInclude = {
  participants: {
    include: {
      user: { select: userSummarySelect },
    },
  },
  messages: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' as const },
    take: 1,
    include: messageInclude,
  },
} satisfies Prisma.ConversationInclude;

export type ConversationRecord = Prisma.ConversationGetPayload<{
  include: typeof conversationInclude;
}>;

export const toConversationDTO = (
  conversation: ConversationRecord,
  viewerId: string,
  unreadCount: number,
  sharedPost: PostDTO | null = null,
): ConversationDTO => ({
  id: conversation.id,
  type: conversation.type,
  title: conversation.title,
  participants: conversation.participants.map((participant) => toUserSummary(participant.user)),
  lastMessage: conversation.messages[0]
    ? toMessageDTO(conversation.messages[0], sharedPost)
    : null,
  lastMessageAt: conversation.lastMessageAt.toISOString(),
  unreadCount,
});

export const liveInclude = {
  host: { select: userSummarySelect },
} satisfies Prisma.LiveStreamInclude;

export type LiveRecord = Prisma.LiveStreamGetPayload<{ include: typeof liveInclude }>;

export const toLiveDTO = (
  stream: LiveRecord,
  extras: { rtmpUrl?: string; streamKey?: string } = {},
): LiveStreamDTO => ({
  id: stream.id,
  title: stream.title,
  description: stream.description,
  status: stream.status,
  isLive: stream.isLive,
  viewerCount: stream.viewerCount,
  peakViewerCount: stream.peakViewerCount,
  playbackUrl: stream.playbackUrl,
  thumbnailUrl: stream.thumbnailUrl,
  chatEnabled: stream.chatEnabled,
  tipEnabled: stream.tipEnabled,
  startedAt: stream.startedAt ? stream.startedAt.toISOString() : null,
  endedAt: stream.endedAt ? stream.endedAt.toISOString() : null,
  createdAt: stream.createdAt.toISOString(),
  host: toUserSummary(stream.host),
  postId: stream.postId,
  ...(extras.rtmpUrl ? { rtmpUrl: extras.rtmpUrl } : {}),
  ...(extras.streamKey ? { streamKey: extras.streamKey } : {}),
});

export const liveChatInclude = {
  user: { select: userSummarySelect },
} satisfies Prisma.LiveChatMessageInclude;

export type LiveChatRecord = Prisma.LiveChatMessageGetPayload<{ include: typeof liveChatInclude }>;

export const toLiveChatDTO = (message: LiveChatRecord): LiveChatMessageDTO => ({
  id: message.id,
  liveStreamId: message.liveStreamId,
  content: message.content,
  tipAmount: message.tipAmount !== null ? message.tipAmount.toString() : null,
  isHighlighted: message.isHighlighted,
  createdAt: message.createdAt.toISOString(),
  user: toUserSummary(message.user),
});
