import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { User } from '@prisma/client';
import type { AuthResponse, AuthTokens } from '@sorai/shared';
import { env } from '../env';
import { randomToken, sha256 } from '../lib/crypto';
import { unauthorized } from '../lib/errors';
import { signAccessToken } from '../lib/jwt';
import { toUserDTO, userDetailInclude, type UserDetailRecord } from '../serializers/common';

export interface SessionBundle extends AuthTokens {
  sessionId: string;
}

const requestMeta = (request: FastifyRequest) => ({
  device: (request.headers['x-device-name'] as string | undefined)?.slice(0, 120) ?? null,
  ipAddress: request.ip,
  userAgent: request.headers['user-agent']?.slice(0, 300) ?? null,
});

export const createSession = async (
  app: FastifyInstance,
  user: Pick<User, 'id' | 'username' | 'role'>,
  request: FastifyRequest,
): Promise<SessionBundle> => {
  const refreshToken = randomToken(48);
  const session = await app.prisma.session.create({
    data: {
      userId: user.id,
      refreshTokenHash: sha256(refreshToken),
      expiresAt: new Date(Date.now() + env.JWT_REFRESH_TTL * 1000),
      ...requestMeta(request),
    },
  });

  return {
    accessToken: signAccessToken({
      sub: user.id,
      username: user.username,
      role: user.role,
      sid: session.id,
    }),
    refreshToken,
    expiresIn: env.JWT_ACCESS_TTL,
    sessionId: session.id,
  };
};

export const rotateSession = async (
  app: FastifyInstance,
  refreshToken: string,
  request: FastifyRequest,
): Promise<{ tokens: AuthTokens; user: UserDetailRecord }> => {
  const session = await app.prisma.session.findUnique({
    where: { refreshTokenHash: sha256(refreshToken) },
    include: { user: { include: userDetailInclude } },
  });
  if (!session || session.revokedAt || session.expiresAt < new Date()) {
    throw unauthorized('Refresh token tidak valid atau sudah kedaluwarsa');
  }

  await app.prisma.session.update({
    where: { id: session.id },
    data: { revokedAt: new Date(), lastUsedAt: new Date() },
  });

  const tokens = await createSession(app, session.user, request);
  return {
    tokens: {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
    },
    user: session.user,
  };
};

export const revokeSession = async (
  app: FastifyInstance,
  refreshToken: string,
  accessToken?: string,
) => {
  const session = await app.prisma.session.findUnique({
    where: { refreshTokenHash: sha256(refreshToken) },
  });
  if (!session) return;

  await app.prisma.session.update({
    where: { id: session.id },
    data: { revokedAt: new Date() },
  });
  await app.redis.set(`session:revoked:${session.id}`, '1', 'EX', env.JWT_ACCESS_TTL + 60);

  if (accessToken) {
    app.log.debug({ sessionId: session.id }, 'Sesi dicabut');
  }
};

export const buildAuthResponse = async (
  app: FastifyInstance,
  user: UserDetailRecord,
  bundle: SessionBundle,
): Promise<AuthResponse> => {
  const [subscription] = await app.prisma.userSubscription.findMany({
    where: { subscriberId: user.id, status: 'ACTIVE', currentPeriodEnd: { gt: new Date() } },
    include: { tier: true },
    take: 1,
  });
  return {
    accessToken: bundle.accessToken,
    refreshToken: bundle.refreshToken,
    expiresIn: bundle.expiresIn,
    user: toUserDTO(user, {
      includeEmail: true,
      activeBadge: subscription?.tier.badgeLabel ?? null,
      isSubscribed: Boolean(subscription),
    }),
  };
};
