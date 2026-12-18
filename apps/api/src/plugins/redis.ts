import fp from 'fastify-plugin';
import Redis from 'ioredis';
import { env } from '../env';

declare module 'fastify' {
  interface FastifyInstance {
    redis: Redis;
  }
}

export const createRedisConnection = () =>
  new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: false,
  });

export default fp(
  async (app) => {
    const redis = createRedisConnection();
    redis.on('error', (error) => app.log.error({ err: error }, 'Redis error'));
    app.decorate('redis', redis);
    app.addHook('onClose', async () => {
      redis.disconnect();
    });
    app.log.info('Redis terhubung');
  },
  { name: 'redis' },
);
