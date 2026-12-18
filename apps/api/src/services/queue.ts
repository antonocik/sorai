import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { env } from '../env';

export const QUEUE_NAMES = {
  media: 'sorai-media-processing',
  ranking: 'sorai-feed-ranking',
} as const;

let mediaQueueRef: Queue | null = null;
let rankingQueueRef: Queue | null = null;

export const createQueueConnection = () =>
  new Redis(env.REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: true });

export const getMediaQueue = () => {
  if (!mediaQueueRef) {
    mediaQueueRef = new Queue(QUEUE_NAMES.media, {
      connection: createQueueConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5_000 },
        removeOnComplete: 200,
        removeOnFail: 500,
      },
    });
  }
  return mediaQueueRef;
};

export const getRankingQueue = () => {
  if (!rankingQueueRef) {
    rankingQueueRef = new Queue(QUEUE_NAMES.ranking, {
      connection: createQueueConnection(),
      defaultJobOptions: {
        attempts: 2,
        removeOnComplete: 50,
        removeOnFail: 100,
      },
    });
  }
  return rankingQueueRef;
};

export type MediaJobName = 'process-image' | 'transcode-video';

export const enqueueMediaJob = async (name: MediaJobName, mediaId: string) =>
  getMediaQueue().add(name, { mediaId }, { jobId: `${name}:${mediaId}:${Date.now()}` });

export const scheduleRankingJob = async () => {
  const queue = getRankingQueue();
  await queue.upsertJobScheduler(
    'ranking-scheduler',
    { every: env.RANKING_INTERVAL_MS },
    { name: 'rank', data: {} },
  );
};

export const closeQueues = async () => {
  await mediaQueueRef?.close();
  await rankingQueueRef?.close();
  mediaQueueRef = null;
  rankingQueueRef = null;
};
