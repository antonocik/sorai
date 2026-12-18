import { PrismaClient } from '@prisma/client';
import { Worker } from 'bullmq';
import pino from 'pino';
import { env, isProduction } from './env';
import { createRedisConnection } from './plugins/redis';
import { rankPostsWithLock } from './services/feed';
import {
  QUEUE_NAMES,
  closeQueues,
  createQueueConnection,
  scheduleRankingJob,
} from './services/queue';
import { processMediaJob } from './workers/processors';

const log = pino(
  isProduction
    ? { level: 'info' }
    : {
        level: 'debug',
        transport: {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
        },
      },
);

const prisma = new PrismaClient();
const redis = createRedisConnection();
const feedContext = { prisma, redis, log };

const main = async () => {
  const mediaWorker = new Worker(
    QUEUE_NAMES.media,
    async (job) => processMediaJob(job, prisma, log),
    {
      connection: createQueueConnection(),
      concurrency: env.TRANSCODE_CONCURRENCY,
      lockDuration: 10 * 60_000,
    },
  );

  const rankingWorker = new Worker(
    QUEUE_NAMES.ranking,
    async () => rankPostsWithLock(feedContext),
    { connection: createQueueConnection(), concurrency: 1 },
  );

  mediaWorker.on('failed', (job, error) => {
    log.error({ jobId: job?.id, err: error }, 'Job media gagal');
  });
  rankingWorker.on('failed', (_job, error) => {
    log.error({ err: error }, 'Job ranking gagal');
  });

  await scheduleRankingJob();
  await rankPostsWithLock(feedContext);
  log.info(
    { concurrency: env.TRANSCODE_CONCURRENCY, queues: Object.values(QUEUE_NAMES) },
    'Sorai worker siap (transcoding + ranking)',
  );

  const shutdown = async (signal: string) => {
    log.info({ signal }, 'Menghentikan worker...');
    await mediaWorker.close();
    await rankingWorker.close();
    await closeQueues();
    await prisma.$disconnect();
    redis.disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
};

main().catch((error) => {
  log.error({ err: error }, 'Worker gagal dijalankan');
  process.exit(1);
});
