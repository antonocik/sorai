import type { FastifyPluginAsync } from 'fastify';
import { notFound } from '../lib/errors';
import { toPayoutDTO } from '../serializers/money';
import { processPayout } from '../services/wallet';

const adminRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', app.authenticate);
  app.addHook('preHandler', app.requireAdmin);

  app.get('/admin/payouts', async (request) => {
    const query = request.query as { status?: string };
    const payouts = await app.prisma.payoutRequest.findMany({
      where: query.status ? { status: query.status as never } : {},
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return payouts.map(toPayoutDTO);
  });

  app.post('/admin/payouts/:id/approve', async (request) => {
    const { id } = request.params as { id: string };
    return processPayout(app, id, true);
  });

  app.post('/admin/payouts/:id/reject', async (request) => {
    const { id } = request.params as { id: string };
    return processPayout(app, id, false);
  });

  app.get('/admin/stats', async () => {
    const [users, posts, liveStreams, tips, topups] = await Promise.all([
      app.prisma.user.count(),
      app.prisma.post.count({ where: { deletedAt: null } }),
      app.prisma.liveStream.count({ where: { isLive: true } }),
      app.prisma.tip.aggregate({ _sum: { amount: true } }),
      app.prisma.transaction.aggregate({
        where: { type: 'TOPUP', status: 'SUCCESS' },
        _sum: { amount: true },
      }),
    ]);
    return {
      users,
      posts,
      liveStreams,
      tipsTotal: (tips._sum.amount ?? 0n).toString(),
      topupTotal: (topups._sum.amount ?? 0n).toString(),
    };
  });

  app.get('/admin/payouts/:id', async (request) => {
    const { id } = request.params as { id: string };
    const payout = await app.prisma.payoutRequest.findUnique({ where: { id } });
    if (!payout) throw notFound('Penarikan tidak ditemukan');
    return toPayoutDTO(payout);
  });
};

export default adminRoutes;
