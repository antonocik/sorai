import type { FastifyPluginAsync } from 'fastify';
import { paginationSchema } from '@sorai/shared';
import { clampLimit, decodeCursor, encodeCursor } from '../lib/cursor';
import { parse } from '../lib/parse';
import { notificationInclude, toNotificationDTO } from '../serializers/money';

const notificationRoutes: FastifyPluginAsync = async (app) => {
  app.get('/notifications', { preHandler: [app.authenticate] }, async (request) => {
    const query = parse(paginationSchema, request.query);
    const limit = clampLimit(query.limit, 30);
    const cursorData = decodeCursor<{ createdAt: string; id: string }>(query.cursor);
    const notifications = await app.prisma.notification.findMany({
      where: {
        userId: request.user!.sub,
        ...(cursorData
          ? {
              OR: [
                { createdAt: { lt: new Date(cursorData.createdAt) } },
                { createdAt: new Date(cursorData.createdAt), id: { lt: cursorData.id } },
              ],
            }
          : {}),
      },
      include: notificationInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = notifications.length > limit;
    const page = hasMore ? notifications.slice(0, limit) : notifications;
    const last = page[page.length - 1];
    return {
      items: page.map(toNotificationDTO),
      nextCursor:
        hasMore && last
          ? encodeCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
          : null,
    };
  });

  app.get('/notifications/unread-count', { preHandler: [app.authenticate] }, async (request) => {
    const count = await app.prisma.notification.count({
      where: { userId: request.user!.sub, readAt: null },
    });
    return { count };
  });

  app.post('/notifications/read', { preHandler: [app.authenticate] }, async (request, reply) => {
    await app.prisma.notification.updateMany({
      where: { userId: request.user!.sub, readAt: null },
      data: { readAt: new Date() },
    });
    reply.code(204).send();
  });
};

export default notificationRoutes;
