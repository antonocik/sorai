import type { NextConfig } from 'next';

const isPages = process.env.GITHUB_PAGES === 'true';
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? (isPages ? '/sorai' : '');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  agentRules: false,
  ...(basePath ? { basePath, assetPrefix: basePath } : {}),
  ...(isPages ? { output: 'export' as const, trailingSlash: true } : {}),
  transpilePackages: ['@sorai/shared', '@sorai/api-client'],
  images: {
    unoptimized: isPages,
    remotePatterns: [
      { protocol: 'https', hostname: '**' },
      { protocol: 'http', hostname: 'localhost' },
      { protocol: 'http', hostname: '127.0.0.1' },
    ],
  },
};

export default nextConfig;
