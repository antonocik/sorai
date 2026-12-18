import { mkdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Job } from 'bullmq';
import type { PrismaClient } from '@prisma/client';
import { directorySize, processImage, transcodeVideoToHls } from '../services/transcoder';
import { contentTypeFor, storage } from '../services/storage';

const tempRoot = path.join(os.tmpdir(), 'sorai-media');

const extensionFor = (mimeType: string) => {
  if (mimeType.includes('quicktime')) return '.mov';
  if (mimeType.includes('webm')) return '.webm';
  if (mimeType.includes('matroska')) return '.mkv';
  if (mimeType.includes('png')) return '.png';
  if (mimeType.includes('webp')) return '.webp';
  if (mimeType.includes('gif')) return '.gif';
  if (mimeType.includes('avif')) return '.avif';
  return '.mp4';
};

export interface MediaJobLogger {
  info: (obj: unknown, msg?: string) => void;
  error: (obj: unknown, msg?: string) => void;
}

export const processMediaJob = async (
  job: Job<{ mediaId: string }>,
  prisma: PrismaClient,
  log: MediaJobLogger,
) => {
  const { mediaId } = job.data;
  const media = await prisma.mediaAsset.findUnique({ where: { id: mediaId } });
  if (!media) throw new Error(`Media ${mediaId} tidak ditemukan`);
  if (media.status === 'READY') return { skipped: true };

  const workDir = path.join(tempRoot, mediaId);
  await mkdir(workDir, { recursive: true });
  const inputPath = path.join(workDir, `input${extensionFor(media.mimeType)}`);

  try {
    await storage.downloadToFile(media.storageKey, inputPath);
    log.info({ mediaId, job: job.name }, 'Media diunduh, mulai diproses');

    if (job.name === 'process-image') {
      const outputDir = path.join(workDir, 'image');
      const result = await processImage({
        inputPath,
        outputDir,
        mimeType: media.mimeType,
      });
      const mainKey = `media/${mediaId}/${path.basename(result.mainPath)}`;
      const thumbKey = `media/${mediaId}/thumb.jpg`;
      const url = await storage.putFile(mainKey, result.mainPath, contentTypeFor(result.mainPath));
      const thumbnailUrl = await storage.putFile(thumbKey, result.thumbnailPath, 'image/jpeg');
      const sizeBytes = BigInt(await directorySize(outputDir));

      await prisma.mediaAsset.update({
        where: { id: mediaId },
        data: {
          status: 'READY',
          url,
          thumbnailUrl,
          width: result.width,
          height: result.height,
          sizeBytes,
          error: null,
        },
      });
      await job.updateProgress(100);
      log.info({ mediaId }, 'Gambar selesai diproses');
      return { url, thumbnailUrl };
    }

    if (job.name === 'transcode-video') {
      const outputDir = path.join(workDir, 'hls');
      const result = await transcodeVideoToHls({
        inputPath,
        outputDir,
        onProgress: (percent) => {
          void job.updateProgress(Math.min(99, percent));
        },
      });

      await storage.uploadDirectory(outputDir, `media/${mediaId}/hls`);
      const masterKey = `media/${mediaId}/hls/master.m3u8`;
      const masterUrl = storage.publicUrl(masterKey);
      const thumbnailUrl = await storage.putFile(
        `media/${mediaId}/poster.jpg`,
        result.thumbnailPath,
        'image/jpeg',
      );
      const totalSize = BigInt(await directorySize(outputDir));

      await prisma.$transaction(async (tx) => {
        await tx.videoRendition.deleteMany({ where: { mediaAssetId: mediaId } });
        for (const rendition of result.renditions) {
          const playlistUrl = storage.publicUrl(
            `media/${mediaId}/hls/${rendition.resolution}/index.m3u8`,
          );
          await tx.videoRendition.create({
            data: {
              mediaAssetId: mediaId,
              resolution: rendition.resolution,
              width: rendition.width,
              height: rendition.height,
              bitrateKbps: rendition.bitrateKbps,
              playlistUrl,
            },
          });
        }
        await tx.mediaAsset.update({
          where: { id: mediaId },
          data: {
            status: 'READY',
            url: masterUrl,
            hlsMasterUrl: masterUrl,
            thumbnailUrl,
            width: result.probe.width,
            height: result.probe.height,
            durationSec: result.probe.durationSec,
            sizeBytes: totalSize,
            error: null,
          },
        });
      });
      await job.updateProgress(100);
      log.info({ mediaId, renditions: result.renditions.length }, 'Video selesai ditranscode');
      return { masterUrl, renditions: result.renditions.length };
    }

    throw new Error(`Job media tidak dikenal: ${job.name}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Gagal memproses media';
    await prisma.mediaAsset.update({
      where: { id: mediaId },
      data: { status: 'FAILED', error: message.slice(0, 500) },
    });
    log.error({ mediaId, err: error }, 'Pemrosesan media gagal');
    throw error;
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
};
