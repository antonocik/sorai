import type { FastifyInstance } from 'fastify';
import type { LiveStream, PrismaClient } from '@prisma/client';
import type { CreateLiveInput, LiveCredentials, LiveStreamDTO } from '@sorai/shared';
import { env } from '../env';
import { generateStreamKey } from '../lib/crypto';
import { forbidden, notFound } from '../lib/errors';
import { liveInclude, toLiveDTO, type LiveRecord } from '../serializers/social';
import { emitToLive } from '../sockets/registry';

export const playbackUrlFor = (streamKey: string) =>
  `${env.MEDIAMTX_HLS_PUBLIC_URL.replace(/\/+$/, '')}/${streamKey}/index.m3u8`;

export const createLiveStream = async (
  app: FastifyInstance,
  userId: string,
  input: CreateLiveInput,
): Promise<LiveCredentials> => {
  const streamKey = generateStreamKey();
  const playbackUrl = playbackUrlFor(streamKey);

  const liveStream = await app.prisma.$transaction(async (tx) => {
    const post = await tx.post.create({
      data: {
        authorId: userId,
        type: 'LIVE_STREAM',
        content: input.title,
        title: input.title,
        description: input.description ?? null,
        visibility: 'PUBLIC',
      },
    });
    return tx.liveStream.create({
      data: {
        hostId: userId,
        postId: post.id,
        title: input.title,
        description: input.description ?? null,
        streamKey,
        playbackUrl,
        thumbnailUrl: input.thumbnailUrl ?? null,
        scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
        chatEnabled: input.chatEnabled,
        tipEnabled: input.tipEnabled,
      },
      include: liveInclude,
    });
  });

  return {
    liveStream: toLiveDTO(liveStream, { rtmpUrl: env.MEDIAMTX_RTMP_PUBLIC_URL, streamKey }),
    rtmpUrl: env.MEDIAMTX_RTMP_PUBLIC_URL,
    streamKey,
    hlsUrl: playbackUrl,
  };
};

const assertHost = (
  stream: LiveStream,
  userId: string,
  role?: string,
): void => {
  if (stream.hostId !== userId && role !== 'ADMIN') {
    throw forbidden('Hanya host yang dapat mengubah status siaran');
  }
};

export const startLiveStream = async (
  app: FastifyInstance,
  id: string,
  userId: string,
  role?: string,
): Promise<LiveStreamDTO> => {
  const existing = await app.prisma.liveStream.findUnique({ where: { id } });
  if (!existing) throw notFound('Siaran tidak ditemukan');
  assertHost(existing, userId, role);

  const stream = await app.prisma.liveStream.update({
    where: { id },
    data: {
      status: 'LIVE',
      isLive: true,
      startedAt: existing.startedAt ?? new Date(),
      endedAt: null,
    },
    include: liveInclude,
  });

  emitToLive(stream.id, 'live:status', {
    liveStreamId: stream.id,
    isLive: true,
    status: 'LIVE',
  });

  const followers = await app.prisma.follow.findMany({
    where: { followingId: userId },
    select: { followerId: true },
    take: 500,
  });
  if (followers.length) {
    const hostName = stream.host.profile?.displayName ?? stream.host.username;
    await app.prisma.notification.createMany({
      data: followers.map((follower) => ({
        userId: follower.followerId,
        actorId: userId,
        type: 'LIVE' as const,
        message: `${hostName} sedang live: ${stream.title}`,
        postId: stream.postId,
        data: { liveStreamId: stream.id },
      })),
    });
  }

  return toLiveDTO(stream);
};

export const endLiveStream = async (
  app: FastifyInstance,
  id: string,
  userId: string,
  role?: string,
): Promise<LiveStreamDTO> => {
  const existing = await app.prisma.liveStream.findUnique({ where: { id } });
  if (!existing) throw notFound('Siaran tidak ditemukan');
  assertHost(existing, userId, role);

  const stream = await app.prisma.liveStream.update({
    where: { id },
    data: { status: 'ENDED', isLive: false, endedAt: new Date(), viewerCount: 0 },
    include: liveInclude,
  });
  emitToLive(stream.id, 'live:status', {
    liveStreamId: stream.id,
    isLive: false,
    status: 'ENDED',
  });
  emitToLive(stream.id, 'live:ended', { liveStreamId: stream.id });
  return toLiveDTO(stream);
};

interface MediaMtxPath {
  name: string;
  ready?: boolean;
  online?: boolean;
  readers?: unknown[];
  readerCount?: number;
}

export const reconcileLiveStreams = async (app: FastifyInstance): Promise<void> => {
  let paths: Map<string, MediaMtxPath>;
  try {
    const response = await fetch(`${env.MEDIAMTX_API_URL.replace(/\/+$/, '')}/v3/paths/list`, {
      signal: AbortSignal.timeout(3_000),
    });
    if (!response.ok) return;
    const payload = (await response.json()) as { items?: MediaMtxPath[] };
    paths = new Map((payload.items ?? []).map((item) => [item.name, item]));
  } catch {
    return;
  }

  const streams = await app.prisma.liveStream.findMany({
    where: { status: { not: 'ENDED' } },
  });

  for (const stream of streams) {
    const path = paths.get(stream.streamKey);
    const ready = Boolean(path?.ready ?? path?.online);
    const readers = Array.isArray(path?.readers)
      ? path!.readers!.length
      : (path?.readerCount ?? 0);

    if (ready && !stream.isLive) {
      await app.prisma.liveStream.update({
        where: { id: stream.id },
        data: {
          status: 'LIVE',
          isLive: true,
          startedAt: stream.startedAt ?? new Date(),
        },
      });
      emitToLive(stream.id, 'live:status', {
        liveStreamId: stream.id,
        isLive: true,
        status: 'LIVE',
      });
      app.log.info({ liveStreamId: stream.id }, 'Siaran terdeteksi live via MediaMTX');
    } else if (
      !ready &&
      stream.isLive &&
      stream.startedAt &&
      Date.now() - stream.startedAt.getTime() > 15_000
    ) {
      await app.prisma.liveStream.update({
        where: { id: stream.id },
        data: { status: 'ENDED', isLive: false, endedAt: new Date(), viewerCount: 0 },
      });
      emitToLive(stream.id, 'live:status', {
        liveStreamId: stream.id,
        isLive: false,
        status: 'ENDED',
      });
      emitToLive(stream.id, 'live:ended', { liveStreamId: stream.id });
      app.log.info({ liveStreamId: stream.id }, 'Siaran berakhir via MediaMTX');
    }

    const viewerCount = Math.max(readers, stream.isLive ? stream.viewerCount : 0);
    if (ready && viewerCount !== stream.viewerCount) {
      await app.prisma.liveStream.update({
        where: { id: stream.id },
        data: {
          viewerCount,
          peakViewerCount: Math.max(stream.peakViewerCount, viewerCount),
        },
      });
    }
  }
};

interface MediaMtxAuthBody {
  action?: string;
  path?: string;
  name?: string;
  password?: string;
  protocol?: string;
  query?: string;
}

export const authorizeMediaMtx = async (
  prisma: PrismaClient,
  body: MediaMtxAuthBody,
): Promise<boolean> => {
  const action = body.action ?? '';
  if (!['publish', 'read', 'playback'].includes(action)) return false;
  const pathName = body.path ?? body.name;
  if (!pathName) return false;

  const stream = await prisma.liveStream.findUnique({ where: { streamKey: pathName } });
  if (!stream || stream.status === 'ENDED') return false;

  if (action === 'publish') {
    if (body.password && body.password !== stream.streamKey) return false;
    return true;
  }
  return true;
};

export const findLiveByKey = (prisma: PrismaClient, streamKey: string) =>
  prisma.liveStream.findUnique({ where: { streamKey } });

export type LiveRecordReExport = LiveRecord;
