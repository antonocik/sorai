import type { Server } from 'socket.io';
import type { FastifyInstance } from 'fastify';
import type { SendMessagePayload } from '@sorai/shared';
import { sendMessageSchema } from '@sorai/shared';
import { decodeAccessToken, type AccessTokenPayload } from '../lib/jwt';
import { parse } from '../lib/parse';
import {
  assertParticipant,
  createMessage,
  getConversationDTO,
  getUnreadCounts,
  loadConversation,
  markConversationRead,
  toMessageDtoForViewer,
} from '../services/messages';

interface DmSocketData {
  user: AccessTokenPayload;
}

type Ack = (response: { ok: boolean; error?: string; data?: unknown }) => void;

export const registerDmNamespace = (io: Server, app: FastifyInstance) => {
  const nsp = io.of('/dm');

  nsp.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    const payload = typeof token === 'string' ? decodeAccessToken(token) : null;
    if (!payload) {
      next(new Error('unauthorized'));
      return;
    }
    (socket.data as DmSocketData).user = payload;
    next();
  });

  nsp.on('connection', (socket) => {
    const { user } = socket.data as DmSocketData;
    socket.join(`user:${user.sub}`);

    socket.on('dm:join', async (conversationId: string, ack?: Ack) => {
      try {
        await assertParticipant(app.prisma, conversationId, user.sub);
        await socket.join(`conv:${conversationId}`);
        const readAt = await markConversationRead(app.prisma, conversationId, user.sub);
        socket.to(`conv:${conversationId}`).emit('dm:read', {
          conversationId,
          userId: user.sub,
          readAt: readAt.toISOString(),
        });
        ack?.({ ok: true, data: { conversationId } });
      } catch (error) {
        ack?.({ ok: false, error: error instanceof Error ? error.message : 'Gagal bergabung' });
      }
    });

    socket.on('dm:leave', (conversationId: string) => {
      void socket.leave(`conv:${conversationId}`);
    });

    socket.on('dm:send', async (payload: SendMessagePayload, ack?: Ack) => {
      try {
        const input = parse(sendMessageSchema, payload);
        if (!input.content && !input.mediaId && !input.sharedPostId) {
          throw new Error('Pesan tidak boleh kosong');
        }
        const message = await createMessage(app.prisma, {
          conversationId: input.conversationId,
          senderId: user.sub,
          type: input.type,
          content: input.content ?? null,
          mediaId: input.mediaId ?? null,
          sharedPostId: input.sharedPostId ?? null,
        });
        const messageDto = await toMessageDtoForViewer(app, message, user.sub);
        const conversation = await loadConversation(app.prisma, input.conversationId);
        const conversationDto = await getConversationDTO(app, conversation, user.sub, 0);

        nsp.to(`conv:${input.conversationId}`).emit('dm:message', {
          message: messageDto,
          conversation: conversationDto,
        });

        const participants = conversation.participants.map((participant) => participant.userId);
        const unread = await getUnreadCounts(app.prisma, user.sub, [input.conversationId]);
        for (const participantId of participants) {
          if (participantId === user.sub) continue;
          const participantUnread =
            participantId === user.sub ? 0 : (unread.get(input.conversationId) ?? 0);
          nsp.to(`user:${participantId}`).emit(
            'dm:conversation',
            await getConversationDTO(app, conversation, participantId, participantUnread),
          );
        }

        ack?.({ ok: true, data: { ...messageDto, clientId: payload.clientId } });
      } catch (error) {
        ack?.({ ok: false, error: error instanceof Error ? error.message : 'Gagal mengirim pesan' });
      }
    });

    socket.on('dm:typing', (payload: { conversationId: string; isTyping: boolean }) => {
      socket.to(`conv:${payload.conversationId}`).emit('dm:typing', {
        conversationId: payload.conversationId,
        userId: user.sub,
        isTyping: payload.isTyping,
      });
    });

    socket.on('dm:read', async (payload: { conversationId: string }, ack?: Ack) => {
      try {
        await assertParticipant(app.prisma, payload.conversationId, user.sub);
        const readAt = await markConversationRead(app.prisma, payload.conversationId, user.sub);
        nsp.to(`conv:${payload.conversationId}`).emit('dm:read', {
          conversationId: payload.conversationId,
          userId: user.sub,
          readAt: readAt.toISOString(),
        });
        ack?.({ ok: true });
      } catch (error) {
        ack?.({ ok: false, error: error instanceof Error ? error.message : 'Gagal menandai' });
      }
    });
  });
};
