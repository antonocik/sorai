import { buildApp } from './app';
import { env } from './env';
import { rankPostsWithLock } from './services/feed';
import { reconcileLiveStreams } from './services/live';
import { storage } from './services/storage';

const main = async () => {
  const app = await buildApp();

  const bucketReady = await storage.ensureBucket();
  if (!bucketReady) {
    app.log.warn(
      { endpoint: env.S3_ENDPOINT, bucket: env.S3_BUCKET },
      'Bucket storage tidak dapat dipastikan — periksa MinIO/S3',
    );
  }

  await app.listen({ port: env.API_PORT, host: env.API_HOST });
  app.log.info(`Sorai API siap di ${env.API_PUBLIC_URL}`);

  await rankPostsWithLock(app);

  const rankingTimer = setInterval(() => {
    void rankPostsWithLock(app);
  }, env.RANKING_INTERVAL_MS);

  const liveTimer = setInterval(() => {
    void reconcileLiveStreams(app);
  }, env.LIVE_RECONCILE_INTERVAL_MS);

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Mematikan Sorai API...');
    clearInterval(rankingTimer);
    clearInterval(liveTimer);
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
};

main().catch((error) => {
  console.error('Gagal menjalankan Sorai API:', error);
  process.exit(1);
});
