import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { server: 'src/server.ts', worker: 'src/worker.ts' },
  format: ['cjs'],
  target: 'node20',
  platform: 'node',
  sourcemap: true,
  clean: true,
  dts: false,
  splitting: false,
  noExternal: [/^@sorai\//],
  external: ['@prisma/client', 'sharp', 'bullmq', 'ioredis', 'socket.io', 'fastify'],
  banner: {
    js: "/* Sorai API — bundled build */",
  },
});
