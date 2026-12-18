import type { FastifyPluginAsync } from 'fastify';
import { createUploadSchema } from '@sorai/shared';
import { randomUUID } from 'node:crypto';
import { env } from '../env';
import { notFound } from '../lib/errors';
import { parse } from '../lib/parse';
import { slugifyFilename } from '../lib/crypto';
import { mediaInclude, toMediaDTO } from '../serializers/common';
import { completeMediaUpload, mediaUploadKey, uploadTtl, validateUpload } from '../services/media';
import { storage } from '../services/storage';

const mediaRoutes: FastifyPluginAsync = async (app) => {
  app.post('/media/uploads', { preHandler: [app.authenticate] }, async (request, reply) => {
    const input = parse(createUploadSchema, request.body);
    validateUpload(input);
    const userId = request.user!.sub;

    const mediaId = randomUUID();
    const filename = slugifyFilename(input.filename) || 'upload';
    const storageKey = mediaUploadKey(userId, mediaId, filename);
    const uploadUrl = await storage.presignPut(storageKey, input.mimeType);

    const media = await app.prisma.mediaAsset.create({
      data: {
        id: mediaId,
        ownerId: userId,
        kind: input.kind,
        status: 'PENDING',
        storageKey,
        bucket: env.S3_BUCKET,
        mimeType: input.mimeType,
        sizeBytes: BigInt(input.sizeBytes),
      },
      include: mediaInclude,
    });

    reply.code(201);
    return {
      media: toMediaDTO(media),
      uploadUrl,
      storageKey,
      expiresIn: uploadTtl,
    };
  });

  app.post('/media/:id/complete', { preHandler: [app.authenticate] }, async (request) => {
    const { id } = request.params as { id: string };
    return completeMediaUpload(app, id, request.user!.sub);
  });

  app.get('/media/:id', { preHandler: [app.optionalAuth] }, async (request) => {
    const { id } = request.params as { id: string };
    const media = await app.prisma.mediaAsset.findUnique({
      where: { id },
      include: mediaInclude,
    });
    if (!media) throw notFound('Media tidak ditemukan');
    return toMediaDTO(media);
  });
};

export default mediaRoutes;
