import type { FastifyPluginAsync } from 'fastify';
import type { Prisma } from '@prisma/client';
import {
  createConversationSchema,
  paginationSchema,
  sendMessageSchema,
} from '@sorai/shared';
import { clampLimit, decodeCursor, encodeCursor } from '../lib/cursor';
import { badRequest, notFound } from '../lib/errors';
import { parse } from '../lib/parse';
import {
  assertParticipant,
  createMessage,
  getConversationDTO,
  getUnreadCounts,
  loadConversation,
  loadSharedPosts,
  markConversationRead,
  toMessageDtoForViewer,
} from '../services/messages';
import { conversationInclude, toMessageDTO } from '../serializers/social';
import { emitToConversation, emitToUser } from '../sockets/registry';

const conversationsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/conversations', { preHandler: [app.authenticate] }, async (request) => {
    const userId = request.user!.sub;
    const participations = await app.prisma.conversationParticipant.findMany({
      where: { userId },
      include: { conversation: { include: conversationInclude } },
      orderBy: { conversation: { lastMessageAt: 'desc' } },
      take: 50,
    });
    const ids = participations.map((item) => item.conversationId);
    const unread = await getUnreadCounts(app.prisma, userId, ids);
    const shared = await loadSharedPosts(
      app,
      participations.flatMap((item) => item.conversation.messages),
      userId,
    );

    return participations.map((item) => {
      const conversation = item.conversation;
      const lastMessage = conversation.messages[0];
      return {
        id: conversation.id,
        type: conversation.type,
        title: conversation.title,
        participants: conversation.participants.map((participant) => ({
          id: participant.user.id,
          username: participant.user.username,
          displayName: participant.user.profile?.displayName ?? participant.user.username,
          avatarUrl: participant.user.profile?.avatarUrl ?? null,
          isVerified: participant.user.profile?.isVerified ?? false,
          isCreator: participant.user.profile?.isCreator ?? false,
        })),
        lastMessage: lastMessage
          ? toMessageDTO(
              lastMessage,
              lastMessage.sharedPostId ? shared.get(lastMessage.sharedPostId) ?? null : null,
            )
          : null,
        lastMessageAt: conversation.lastMessageAt.toISOString(),
        unreadCount: unread.get(conversation.id) ?? 0,
      };
    });
  });

  app.post('/conversations', { preHandler: [app.authenticate] }, async (request, reply) => {
    const userId = request.user!.sub;
    const input = parse(createConversationSchema, request.body);
    if (input.participantId === userId) throw badRequest('Tidak dapat memulai chat dengan diri sendiri');

    const target = await app.prisma.user.findUnique({ where: { id: input.participantId } });
    if (!target) throw notFound('Pengguna tidak ditemukan');

    const existing = await app.prisma.conversation.findFirst({
      where: {
        type: 'DIRECT',
        AND: [
          { participants: { some: { userId } } },
          { participants: { some: { userId: input.participantId } } },
        ],
      },
      include: conversationInclude,
    });

    if (existing) {
      const unread = await getUnreadCounts(app.prisma, userId, [existing.id]);
      return getConversationDTO(app, existing, userId, unread.get(existing.id) ?? 0);
    }

    const conversation = await app.prisma.conversation.create({
      data: {
        type: 'DIRECT',
        createdById: userId,
        participants: {
          create: [{ userId }, { userId: input.participantId }],
        },
      },
      include: conversationInclude,
    });

    const dto = await getConversationDTO(app, conversation, userId, 0);
    const recipientDto = await getConversationDTO(app, conversation, input.participantId, 0);
    emitToUser(input.participantId, 'dm:conversation', recipientDto);
    emitToUser(userId, 'dm:conversation', dto);
    reply.code(201);
    return dto;
  });

  app.get(
    '/conversations/:id/messages',
    { preHandler: [app.authenticate] },
    async (request) => {
      const { id } = request.params as { id: string };
      const userId = request.user!.sub;
      await assertParticipant(app.prisma, id, userId);

      const query = parse(paginationSchema, request.query);
      const limit = clampLimit(query.limit, 30);
      const cursorData = decodeCursor<{ createdAt: string; id: string }>(query.cursor);
      const where: Prisma.MessageWhereInput = { conversationId: id, deletedAt: null };
      if (cursorData) {
        const createdAt = new Date(cursorData.createdAt);
        where.OR = [
          { createdAt: { lt: createdAt } },
          { createdAt, id: { lt: cursorData.id } },
        ];
      }

      const messages = await app.prisma.message.findMany({
        where,
        include: { media: { include: { renditions: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      });
      const hasMore = messages.length > limit;
      const page = (hasMore ? messages.slice(0, limit) : messages).reverse();
      const shared = await loadSharedPosts(app, page, userId);
      const oldest = page[0];

      return {
        items: page.map((message) =>
          toMessageDTO(
            message,
            message.sharedPostId ? shared.get(message.sharedPostId) ?? null : null,
          ),
        ),
        nextCursor:
          hasMore && oldest
            ? encodeCursor({ createdAt: oldest.createdAt.toISOString(), id: oldest.id })
            : null,
      };
    },
  );

  app.post(
    '/conversations/:id/messages',
    { preHandler: [app.authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const userId = request.user!.sub;
      const input = parse(sendMessageSchema, { ...(request.body as object), conversationId: id });
      if (!input.content && !input.mediaId && !input.sharedPostId) {
        throw badRequest('Pesan tidak boleh kosong');
      }

      const message = await createMessage(app.prisma, {
        conversationId: id,
        senderId: userId,
        type: input.type,
        content: input.content ?? null,
        mediaId: input.mediaId ?? null,
        sharedPostId: input.sharedPostId ?? null,
      });
      const messageDto = await toMessageDtoForViewer(app, message, userId);
      const conversation = await loadConversation(app.prisma, id);
      const conversationDto = await getConversationDTO(app, conversation, userId, 0);

      emitToConversation(id, 'dm:message', {
        message: messageDto,
        conversation: conversationDto,
      });
      for (const participant of conversation.participants) {
        if (participant.userId === userId) continue;
        const unread = await getUnreadCounts(app.prisma, participant.userId, [id]);
        emitToUser(
          participant.userId,
          'dm:conversation',
          await getConversationDTO(app, conversation, participant.userId, unread.get(id) ?? 0),
        );
      }

      reply.code(201);
      return messageDto;
    },
  );

  app.post(
    '/conversations/:id/read',
    { preHandler: [app.authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const userId = request.user!.sub;
      await assertParticipant(app.prisma, id, userId);
      const readAt = await markConversationRead(app.prisma, id, userId);
      emitToConversation(id, 'dm:read', {
        conversationId: id,
        userId,
        readAt: readAt.toISOString(),
      });
      reply.code(204).send();
    },
  );
};

export default conversationsRoutes;
