import type { FastifyPluginAsync } from 'fastify';
import { createLiveSchema, liveChatSchema, paginationSchema } from '@sorai/shared';
import { clampLimit, decodeCursor, encodeCursor } from '../lib/cursor';
import { badRequest, notFound, unauthorized } from '../lib/errors';
import { parse } from '../lib/parse';
import { liveChatInclude, liveInclude, toLiveChatDTO, toLiveDTO } from '../serializers/social';
import {
  authorizeMediaMtx,
  createLiveStream,
  endLiveStream,
  startLiveStream,
} from '../services/live';
import { emitToLive } from '../sockets/registry';
import { env } from '../env';
import { safeEqual } from '../lib/crypto';

const liveRoutes: FastifyPluginAsync = async (app) => {
  app.get('/live', async () => {
    const streams = await app.prisma.liveStream.findMany({
      where: { status: { in: ['LIVE', 'SCHEDULED'] } },
      include: liveInclude,
      orderBy: [{ isLive: 'desc' }, { startedAt: 'desc' }, { createdAt: 'desc' }],
      take: 24,
    });
    return streams.map((stream) => toLiveDTO(stream));
  });

  app.post('/live', { preHandler: [app.authenticate] }, async (request, reply) => {
    const input = parse(createLiveSchema, request.body);
    const credentials = await createLiveStream(app, request.user!.sub, input);
    reply.code(201);
    return credentials;
  });

  // MediaMTX calls this endpoint for every publish/read attempt. The stream key
  // is the path name, so only known, non-ended keys are authorized.
  app.post('/live/mediamtx/auth', async (request, reply) => {
    const allowed = await authorizeMediaMtx(
      app.prisma,
      (request.body ?? {}) as { action?: string; path?: string; name?: string; password?: string },
    );
    reply.code(allowed ? 200 : 401).send();
  });

  app.post('/live/mediamtx/hook', async (request, reply) => {
    const secret = request.headers['x-mediamtx-secret'];
    if (typeof secret !== 'string' || !safeEqual(secret, env.MEDIAMTX_WEBHOOK_SECRET)) {
      throw unauthorized('Secret hook tidak valid');
    }
    const body = (request.body ?? {}) as { event?: string; path?: string };
    if (!body.path) throw badRequest('path wajib diisi');
    const stream = await app.prisma.liveStream.findUnique({
      where: { streamKey: body.path },
    });
    if (!stream) throw notFound('Siaran tidak ditemukan');

    if (body.event === 'ready') {
      await startLiveStream(app, stream.id, stream.hostId, 'ADMIN');
    } else if (body.event === 'notready') {
      await endLiveStream(app, stream.id, stream.hostId, 'ADMIN');
    }
    return { ok: true };
  });

  app.get('/live/:id', async (request) => {
    const { id } = request.params as { id: string };
    const stream = await app.prisma.liveStream.findUnique({
      where: { id },
      include: liveInclude,
    });
    if (!stream) throw notFound('Siaran tidak ditemukan');
    return toLiveDTO(stream);
  });

  app.post('/live/:id/start', { preHandler: [app.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    return startLiveStream(app, id, request.user!.sub, request.user!.role);
  });

  app.post('/live/:id/end', { preHandler: [app.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    return endLiveStream(app, id, request.user!.sub, request.user!.role);
  });

  app.get('/live/:id/chat', async (request) => {
    const { id } = request.params as { id: string };
    const query = parse(paginationSchema, request.query);
    const limit = clampLimit(query.limit, 50);
    const cursorData = decodeCursor<{ createdAt: string; id: string }>(query.cursor);
    const where = { liveStreamId: id, ...(cursorData ? {} : {}) };

    const messages = await app.prisma.liveChatMessage.findMany({
      where: cursorData
        ? {
            ...where,
            OR: [
              { createdAt: { lt: new Date(cursorData.createdAt) } },
              { createdAt: new Date(cursorData.createdAt), id: { lt: cursorData.id } },
            ],
          }
        : where,
      include: liveChatInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = messages.length > limit;
    const page = (hasMore ? messages.slice(0, limit) : messages).reverse();
    const oldest = page[0];
    return {
      items: page.map(toLiveChatDTO),
      nextCursor:
        hasMore && oldest
          ? encodeCursor({ createdAt: oldest.createdAt.toISOString(), id: oldest.id })
          : null,
    };
  });

  app.post('/live/:id/chat', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const input = parse(liveChatSchema, request.body);
    const stream = await app.prisma.liveStream.findUnique({
      where: { id },
      select: { id: true, chatEnabled: true },
    });
    if (!stream) throw notFound('Siaran tidak ditemukan');
    if (!stream.chatEnabled) throw badRequest('Chat dinonaktifkan oleh host');

    const message = await app.prisma.liveChatMessage.create({
      data: { liveStreamId: id, userId: request.user!.sub, content: input.content },
      include: liveChatInclude,
    });
    const dto = toLiveChatDTO(message);
    emitToLive(id, 'live:chat', dto);
    reply.code(201);
    return dto;
  });
};

export default liveRoutes;
