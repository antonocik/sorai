import fp from 'fastify-plugin';
import { Server } from 'socket.io';
import { corsOrigins } from '../env';
import { registerDmNamespace } from '../sockets/dm';
import { registerLiveNamespace } from '../sockets/live';
import { setIo } from '../sockets/registry';

declare module 'fastify' {
  interface FastifyInstance {
    io: Server;
  }
}

export default fp(
  async (app) => {
    const io = new Server(app.server, {
      cors: {
        origin: corsOrigins,
        credentials: true,
      },
      path: '/socket.io',
      serveClient: false,
      pingInterval: 20_000,
      pingTimeout: 20_000,
    });

    setIo(io);
    registerDmNamespace(io, app);
    registerLiveNamespace(io, app);
    app.decorate('io', io);

    app.addHook('onClose', async () => {
      await new Promise<void>((resolve) => {
        io.close(() => resolve());
      });
    });
  },
  { name: 'socket', dependencies: ['prisma', 'redis', 'auth'] },
);
