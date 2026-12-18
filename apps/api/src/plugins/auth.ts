import fp from 'fastify-plugin';
import type { preHandlerHookHandler } from 'fastify';
import { verifyAccessToken, type AccessTokenPayload } from '../lib/jwt';
import { forbidden, unauthorized } from '../lib/errors';

declare module 'fastify' {
  interface FastifyRequest {
    user: AccessTokenPayload | null;
  }
  interface FastifyInstance {
    authenticate: preHandlerHookHandler;
    optionalAuth: preHandlerHookHandler;
    requireAdmin: preHandlerHookHandler;
  }
}

const readToken = (authorization?: string): string | null => {
  if (!authorization) return null;
  const [scheme, token] = authorization.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token;
};

export default fp(
  async (app) => {
    app.decorateRequest('user', null);

    app.decorate('optionalAuth', async (request) => {
      const token = readToken(request.headers.authorization);
      if (!token) return;
      const payload = verifyAccessToken(token);
      const revoked = await app.redis.get(`session:revoked:${payload.sid}`);
      request.user = revoked ? null : payload;
    });

    app.decorate('authenticate', async (request) => {
      const token = readToken(request.headers.authorization);
      if (!token) throw unauthorized();
      const payload = verifyAccessToken(token);
      const revoked = await app.redis.get(`session:revoked:${payload.sid}`);
      if (revoked) throw unauthorized('Sesi sudah berakhir, silakan login kembali');
      request.user = payload;
    });

    app.decorate('requireAdmin', async (request) => {
      if (!request.user) throw unauthorized();
      if (request.user.role !== 'ADMIN') throw forbidden('Hanya admin yang dapat mengakses');
    });
  },
  { name: 'auth', dependencies: ['redis'] },
);
