import type { Server } from 'socket.io';
import type { FastifyInstance } from 'fastify';
import { liveChatSchema } from '@sorai/shared';
import { decodeAccessToken, type AccessTokenPayload } from '../lib/jwt';
import { parse } from '../lib/parse';
import { liveChatInclude, toLiveChatDTO } from '../serializers/social';

interface LiveSocketData {
  user: AccessTokenPayload | null;
  lastChatAt?: number;
}

type Ack = (response: { ok: boolean; error?: string; data?: unknown }) => void;

export const registerLiveNamespace = (io: Server, app: FastifyInstance) => {
  const nsp = io.of('/live');

  nsp.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    const payload = typeof token === 'string' ? decodeAccessToken(token) : null;
    (socket.data as LiveSocketData).user = payload;
    next();
  });

  const refreshViewers = async (liveStreamId: string) => {
    const room = `live:${liveStreamId}`;
    const sockets = await nsp.in(room).fetchSockets();
    const viewerCount = sockets.length;
    const stream = await app.prisma.liveStream.findUnique({
      where: { id: liveStreamId },
      select: { peakViewerCount: true },
    });
    if (!stream) return viewerCount;
    await app.prisma.liveStream.update({
      where: { id: liveStreamId },
      data: {
        viewerCount,
        peakViewerCount: Math.max(stream.peakViewerCount, viewerCount),
      },
    });
    nsp.to(room).emit('live:viewers', { liveStreamId, viewerCount });
    return viewerCount;
  };

  nsp.on('connection', (socket) => {
    const joined = new Set<string>();

    socket.on('live:join', async (payload: { liveStreamId: string }, ack?: Ack) => {
      try {
        const stream = await app.prisma.liveStream.findUnique({
          where: { id: payload.liveStreamId },
          select: { id: true, status: true },
        });
        if (!stream) throw new Error('Siaran tidak ditemukan');
        await socket.join(`live:${payload.liveStreamId}`);
        joined.add(payload.liveStreamId);
        const viewerCount = await refreshViewers(payload.liveStreamId);
        ack?.({ ok: true, data: { viewerCount } });
      } catch (error) {
        ack?.({ ok: false, error: error instanceof Error ? error.message : 'Gagal bergabung' });
      }
    });

    socket.on('live:leave', async (payload: { liveStreamId: string }) => {
      joined.delete(payload.liveStreamId);
      await socket.leave(`live:${payload.liveStreamId}`);
      await refreshViewers(payload.liveStreamId);
    });

    socket.on(
      'live:chat',
      async (payload: { liveStreamId: string; content: string; clientId?: string }, ack?: Ack) => {
        try {
          const data = socket.data as LiveSocketData;
          if (!data.user) throw new Error('Login diperlukan untuk mengirim pesan');
          const input = parse(liveChatSchema, { content: payload.content });
          const now = Date.now();
          if (data.lastChatAt && now - data.lastChatAt < 900) {
            throw new Error('Terlalu cepat, tunggu sebentar');
          }
          data.lastChatAt = now;

          const stream = await app.prisma.liveStream.findUnique({
            where: { id: payload.liveStreamId },
            select: { id: true, chatEnabled: true },
          });
          if (!stream) throw new Error('Siaran tidak ditemukan');
          if (!stream.chatEnabled) throw new Error('Chat dinonaktifkan oleh host');

          const message = await app.prisma.liveChatMessage.create({
            data: {
              liveStreamId: payload.liveStreamId,
              userId: data.user.sub,
              content: input.content,
            },
            include: liveChatInclude,
          });
          const dto = toLiveChatDTO(message);
          nsp.to(`live:${payload.liveStreamId}`).emit('live:chat', dto);
          ack?.({ ok: true, data: { ...dto, clientId: payload.clientId } });
        } catch (error) {
          ack?.({ ok: false, error: error instanceof Error ? error.message : 'Gagal mengirim chat' });
        }
      },
    );

    socket.on('disconnect', () => {
      for (const liveStreamId of joined) {
        void refreshViewers(liveStreamId);
      }
    });
  });
};
