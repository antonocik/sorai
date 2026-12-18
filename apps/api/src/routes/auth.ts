import type { FastifyPluginAsync } from 'fastify';
import { loginSchema, refreshSchema, registerSchema } from '@sorai/shared';
import { parse } from '../lib/parse';
import { hashPassword, verifyPassword } from '../lib/password';
import { conflict, unauthorized } from '../lib/errors';
import { buildAuthResponse, createSession, revokeSession, rotateSession } from '../services/auth';
import { toUserDTO, userDetailInclude } from '../serializers/common';

const authRoutes: FastifyPluginAsync = async (app) => {
  app.post(
    '/auth/register',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const input = parse(registerSchema, request.body);

      const existing = await app.prisma.user.findFirst({
        where: { OR: [{ email: input.email }, { username: input.username }] },
        select: { email: true, username: true },
      });
      if (existing) {
        throw conflict(
          existing.email === input.email
            ? 'Email sudah terdaftar'
            : 'Username sudah digunakan',
        );
      }

      const user = await app.prisma.user.create({
        data: {
          email: input.email,
          username: input.username,
          passwordHash: await hashPassword(input.password),
          profile: { create: { displayName: input.displayName } },
          wallet: { create: { currency: 'IDR' } },
        },
        include: userDetailInclude,
      });

      const session = await createSession(app, user, request);
      reply.code(201).send(await buildAuthResponse(app, user, session));
    },
  );

  app.post(
    '/auth/login',
    { config: { rateLimit: { max: 15, timeWindow: '1 minute' } } },
    async (request) => {
      const input = parse(loginSchema, request.body);
      const identifier = input.identifier.trim().toLowerCase();
      const user = await app.prisma.user.findFirst({
        where: { OR: [{ email: identifier }, { username: identifier }] },
        include: userDetailInclude,
      });
      if (!user || !(await verifyPassword(input.password, user.passwordHash))) {
        throw unauthorized('Email/username atau password salah');
      }
      const session = await createSession(app, user, request);
      return buildAuthResponse(app, user, session);
    },
  );

  app.post('/auth/refresh', async (request) => {
    const input = parse(refreshSchema, request.body);
    const { tokens } = await rotateSession(app, input.refreshToken, request);
    return tokens;
  });

  app.post('/auth/logout', async (request, reply) => {
    const body = (request.body ?? {}) as { refreshToken?: string };
    if (body.refreshToken) {
      const authorization = request.headers.authorization;
      const accessToken = authorization?.startsWith('Bearer ')
        ? authorization.slice(7)
        : undefined;
      await revokeSession(app, body.refreshToken, accessToken);
    }
    reply.code(204).send();
  });

  app.get('/auth/me', { preHandler: [app.authenticate] }, async (request) => {
    const user = await app.prisma.user.findUniqueOrThrow({
      where: { id: request.user!.sub },
      include: userDetailInclude,
    });
    const subscription = await app.prisma.userSubscription.findFirst({
      where: {
        subscriberId: user.id,
        status: 'ACTIVE',
        currentPeriodEnd: { gt: new Date() },
      },
      include: { tier: true },
    });
    return toUserDTO(user, {
      includeEmail: true,
      activeBadge: subscription?.tier.badgeLabel ?? null,
      isSubscribed: Boolean(subscription),
    });
  });
};

export default authRoutes;
