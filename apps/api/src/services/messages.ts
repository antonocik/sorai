import type { FastifyInstance } from 'fastify';
import type { MessageType, PrismaClient } from '@prisma/client';
import type { ConversationDTO, MessageDTO, PostDTO } from '@sorai/shared';
import { forbidden, notFound } from '../lib/errors';
import { buildViewerContext, postInclude, toPostDTO } from '../serializers/post';
import {
  conversationInclude,
  messageInclude,
  toConversationDTO,
  toMessageDTO,
  type ConversationRecord,
  type MessageRecord,
} from '../serializers/social';

export const assertParticipant = async (
  prisma: PrismaClient,
  conversationId: string,
  userId: string,
) => {
  const participant = await prisma.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
  });
  if (!participant) throw forbidden('Anda bukan peserta percakapan ini');
  return participant;
};

export interface CreateMessageInput {
  conversationId: string;
  senderId: string;
  type?: MessageType;
  content?: string | null;
  mediaId?: string | null;
  sharedPostId?: string | null;
}

export const createMessage = async (
  prisma: PrismaClient,
  input: CreateMessageInput,
): Promise<MessageRecord> => {
  await assertParticipant(prisma, input.conversationId, input.senderId);

  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({
      data: {
        conversationId: input.conversationId,
        senderId: input.senderId,
        type: input.type ?? 'TEXT',
        content: input.content ?? null,
        mediaId: input.mediaId ?? null,
        sharedPostId: input.sharedPostId ?? null,
      },
      include: messageInclude,
    });
    await tx.conversation.update({
      where: { id: input.conversationId },
      data: { lastMessageAt: created.createdAt },
    });
    return created;
  });

  return message;
};

export const loadSharedPosts = async (
  app: FastifyInstance,
  messages: Array<{ sharedPostId: string | null }>,
  viewerId: string | null,
): Promise<Map<string, PostDTO>> => {
  const ids = Array.from(
    new Set(
      messages
        .map((message) => message.sharedPostId)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  if (ids.length === 0) return new Map();

  const posts = await app.prisma.post.findMany({
    where: { id: { in: ids }, deletedAt: null },
    include: postInclude,
  });
  const viewer = await buildViewerContext(app.prisma, viewerId, posts);
  return new Map(posts.map((post) => [post.id, toPostDTO(post, viewer)]));
};

export const getUnreadCounts = async (
  prisma: PrismaClient,
  userId: string,
  conversationIds: string[],
): Promise<Map<string, number>> => {
  if (conversationIds.length === 0) return new Map();
  const grouped = await prisma.message.groupBy({
    by: ['conversationId'],
    where: {
      conversationId: { in: conversationIds },
      senderId: { not: userId },
      readAt: null,
      deletedAt: null,
    },
    _count: { _all: true },
  });
  return new Map(grouped.map((row) => [row.conversationId, row._count._all]));
};

export const getConversationDTO = async (
  app: FastifyInstance,
  conversation: ConversationRecord,
  viewerId: string,
  unreadCount = 0,
): Promise<ConversationDTO> => {
  const shared = await loadSharedPosts(app, conversation.messages, viewerId);
  const lastMessage = conversation.messages[0];
  const sharedPost = lastMessage?.sharedPostId ? shared.get(lastMessage.sharedPostId) ?? null : null;
  return toConversationDTO(conversation, viewerId, unreadCount, sharedPost);
};

export const loadConversation = async (
  prisma: PrismaClient,
  conversationId: string,
): Promise<ConversationRecord> => {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: conversationInclude,
  });
  if (!conversation) throw notFound('Percakapan tidak ditemukan');
  return conversation;
};

export const markConversationRead = async (
  prisma: PrismaClient,
  conversationId: string,
  userId: string,
) => {
  const readAt = new Date();
  await prisma.$transaction([
    prisma.conversationParticipant.updateMany({
      where: { conversationId, userId },
      data: { lastReadAt: readAt },
    }),
    prisma.message.updateMany({
      where: { conversationId, senderId: { not: userId }, readAt: null },
      data: { readAt },
    }),
  ]);
  return readAt;
};

export const toMessageDtoForViewer = async (
  app: FastifyInstance,
  message: MessageRecord,
  viewerId: string,
): Promise<MessageDTO> => {
  const shared = await loadSharedPosts(app, [message], viewerId);
  return toMessageDTO(
    message,
    message.sharedPostId ? shared.get(message.sharedPostId) ?? null : null,
  );
};
