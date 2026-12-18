import type { FastifyInstance } from 'fastify';
import { LIMITS, SUPPORTED_IMAGE_TYPES, SUPPORTED_VIDEO_TYPES } from '@sorai/shared';
import { env } from '../env';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { enqueueMediaJob } from './queue';
import { storage } from './storage';
import { mediaInclude, toMediaDTO } from '../serializers/common';

export const validateUpload = (input: {
  kind: 'IMAGE' | 'VIDEO' | 'AUDIO';
  mimeType: string;
  sizeBytes: number;
}) => {
  if (input.kind === 'IMAGE') {
    if (!(SUPPORTED_IMAGE_TYPES as readonly string[]).includes(input.mimeType)) {
      throw badRequest(`Format gambar tidak didukung: ${input.mimeType}`);
    }
    if (input.sizeBytes > LIMITS.imageBytes) {
      throw badRequest('Ukuran gambar maksimal 15 MB');
    }
  }
  if (input.kind === 'VIDEO') {
    if (!(SUPPORTED_VIDEO_TYPES as readonly string[]).includes(input.mimeType)) {
      throw badRequest(`Format video tidak didukung: ${input.mimeType}`);
    }
    if (input.sizeBytes > LIMITS.videoBytes) {
      throw badRequest('Ukuran video maksimal 500 MB');
    }
  }
  if (input.kind === 'AUDIO' && input.sizeBytes > LIMITS.videoBytes) {
    throw badRequest('Ukuran audio terlalu besar');
  }
};

export const completeMediaUpload = async (
  app: FastifyInstance,
  mediaId: string,
  userId: string,
) => {
  const media = await app.prisma.mediaAsset.findUnique({ where: { id: mediaId } });
  if (!media) throw notFound('Media tidak ditemukan');
  if (media.ownerId !== userId) throw forbidden('Media bukan milik Anda');

  if (media.status === 'READY' || media.status === 'PROCESSING') {
    const current = await app.prisma.mediaAsset.findUniqueOrThrow({
      where: { id: mediaId },
      include: mediaInclude,
    });
    return toMediaDTO(current);
  }

  const exists = await storage.exists(media.storageKey);
  if (!exists) throw badRequest('File belum selesai diunggah ke storage');
  const sizeBytes = BigInt(await storage.sizeOf(media.storageKey));

  if (media.kind === 'IMAGE' || media.kind === 'VIDEO') {
    const updated = await app.prisma.mediaAsset.update({
      where: { id: mediaId },
      data: { status: 'PROCESSING', sizeBytes, error: null },
      include: mediaInclude,
    });
    await enqueueMediaJob(
      media.kind === 'IMAGE' ? 'process-image' : 'transcode-video',
      mediaId,
    );
    return toMediaDTO(updated);
  }

  const updated = await app.prisma.mediaAsset.update({
    where: { id: mediaId },
    data: {
      status: 'READY',
      sizeBytes,
      url: storage.publicUrl(media.storageKey),
    },
    include: mediaInclude,
  });
  return toMediaDTO(updated);
};

export const mediaUploadKey = (userId: string, mediaId: string, filename: string) =>
  `uploads/${userId}/${mediaId}/${filename}`;

export const uploadTtl = env.UPLOAD_URL_TTL;
