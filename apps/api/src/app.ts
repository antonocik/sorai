import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { corsOrigins, env, isProduction } from './env';
import { AppError } from './lib/errors';
import prismaPlugin from './plugins/prisma';
import redisPlugin from './plugins/redis';
import authPlugin from './plugins/auth';
import socketPlugin from './plugins/socket';
import authRoutes from './routes/auth';
import usersRoutes from './routes/users';
import postRoutes from './routes/posts';
import commentRoutes from './routes/comments';
import feedRoutes from './routes/feed';
import mediaRoutes from './routes/media';
import liveRoutes from './routes/live';
import conversationsRoutes from './routes/conversations';
import walletRoutes from './routes/wallet';
import notificationRoutes from './routes/notifications';
import paymentRoutes from './routes/payments';
import adminRoutes from './routes/admin';

const errorBody = (code: string, message: string, details?: unknown) => ({
  error: { code, message, ...(details ? { details } : {}) },
});

export const buildApp = async (): Promise<FastifyInstance> => {
  const app = Fastify({
    logger: isProduction
      ? { level: 'info' }
      : {
          level: 'debug',
          transport: {
            target: 'pino-pretty',
            options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
          },
        },
    trustProxy: true,
    bodyLimit: 2 * 1024 * 1024,
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });
  await app.register(cors, {
    origin: corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });
  await app.register(rateLimit, {
    max: 400,
    timeWindow: '1 minute',
    allowList: (request) => request.url.startsWith('/health'),
  });

  await app.register(prismaPlugin);
  await app.register(redisPlugin);
  await app.register(authPlugin);
  await app.register(socketPlugin);

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      return reply
        .status(error.statusCode)
        .send(errorBody(error.code, error.message, error.details));
    }

    const statusCode = (error as { statusCode?: number }).statusCode;
    if (statusCode === 429) {
      return reply.status(429).send(errorBody('rate_limited', 'Terlalu banyak permintaan'));
    }
    if (statusCode && statusCode >= 400 && statusCode < 500) {
      const message = error instanceof Error ? error.message : 'Permintaan tidak valid';
      return reply.status(statusCode).send(errorBody('bad_request', message));
    }

    const prismaCode = (error as { code?: string }).code;
    if (prismaCode === 'P2002') {
      return reply.status(409).send(errorBody('conflict', 'Data sudah ada'));
    }
    if (prismaCode === 'P2025') {
      return reply.status(404).send(errorBody('not_found', 'Data tidak ditemukan'));
    }

    request.log.error({ err: error }, 'Unhandled error');
    return reply
      .status(500)
      .send(errorBody('internal_error', 'Terjadi kesalahan pada server'));
  });

  app.setNotFoundHandler((request, reply) =>
    reply
      .status(404)
      .send(errorBody('not_found', `Route ${request.method} ${request.url} tidak ditemukan`)),
  );

  const health = async () => {
    const [db, redis] = await Promise.allSettled([
      app.prisma.$queryRaw`SELECT 1`,
      app.redis.ping(),
    ]);
    const healthy = db.status === 'fulfilled' && redis.status === 'fulfilled';
    return {
      status: healthy ? 'ok' : 'degraded',
      service: 'sorai-api',
      version: '1.0.0',
      uptime: Math.round(process.uptime()),
      services: {
        database: db.status === 'fulfilled' ? 'up' : 'down',
        redis: redis.status === 'fulfilled' ? 'up' : 'down',
      },
    };
  };

  app.get('/health', health);
  app.get('/api/v1/health', health);

  await app.register(
    async (api) => {
      await api.register(authRoutes);
      await api.register(usersRoutes);
      await api.register(postRoutes);
      await api.register(commentRoutes);
      await api.register(feedRoutes);
      await api.register(mediaRoutes);
      await api.register(liveRoutes);
      await api.register(conversationsRoutes);
      await api.register(walletRoutes);
      await api.register(notificationRoutes);
      await api.register(paymentRoutes);
      await api.register(adminRoutes);
    },
    { prefix: '/api/v1' },
  );

  return app;
};

export const appConfig = {
  name: env.APP_NAME,
  port: env.API_PORT,
  env: env.NODE_ENV,
};
