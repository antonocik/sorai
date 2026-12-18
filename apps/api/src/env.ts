import path from 'node:path';
import { config as loadEnv } from 'dotenv';
import { z } from 'zod';

loadEnv({ path: path.resolve(process.cwd(), '.env'), quiet: true });
loadEnv({ path: path.resolve(process.cwd(), '../../.env'), quiet: true });
loadEnv({ path: path.resolve(__dirname, '../../../../.env'), quiet: true });

const bool = (def: boolean) =>
  z
    .string()
    .optional()
    .transform((value) => (value === undefined ? def : ['1', 'true', 'yes'].includes(value.toLowerCase())));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_HOST: z.string().default('0.0.0.0'),
  API_PORT: z.coerce.number().int().default(4000),
  API_PUBLIC_URL: z.string().default('http://localhost:4000'),
  WEB_PUBLIC_URL: z.string().default('http://localhost:3000'),
  APP_NAME: z.string().default('Sorai'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL wajib diisi'),
  REDIS_URL: z.string().default('redis://localhost:6379'),

  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  JWT_ACCESS_TTL: z.coerce.number().int().default(900),
  JWT_REFRESH_TTL: z.coerce.number().int().default(2_592_000),

  S3_ENDPOINT: z.string().default('http://localhost:9000'),
  S3_PUBLIC_ENDPOINT: z.string().default('http://localhost:9000'),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().default('sorai-media'),
  S3_ACCESS_KEY: z.string().default('minioadmin'),
  S3_SECRET_KEY: z.string().default('minioadmin'),
  S3_FORCE_PATH_STYLE: bool(true),
  UPLOAD_URL_TTL: z.coerce.number().int().default(900),

  MEDIAMTX_RTMP_PUBLIC_URL: z.string().default('rtmp://localhost:1935'),
  MEDIAMTX_HLS_PUBLIC_URL: z.string().default('http://localhost:8888'),
  MEDIAMTX_API_URL: z.string().default('http://localhost:9997'),
  MEDIAMTX_WEBHOOK_SECRET: z.string().default('dev-mediamtx-secret'),
  LIVE_RECONCILE_INTERVAL_MS: z.coerce.number().int().default(10_000),

  PAYMENT_PROVIDER: z.enum(['midtrans', 'xendit', 'stripe']).default('midtrans'),
  MIDTRANS_SERVER_KEY: z.string().default(''),
  MIDTRANS_CLIENT_KEY: z.string().default(''),
  MIDTRANS_IS_PRODUCTION: bool(false),
  XENDIT_SECRET_KEY: z.string().default(''),
  XENDIT_CALLBACK_TOKEN: z.string().default(''),
  STRIPE_SECRET_KEY: z.string().default(''),
  STRIPE_WEBHOOK_SECRET: z.string().default(''),
  PLATFORM_FEE_PERCENT: z.coerce.number().min(0).max(50).default(10),
  PAYOUT_MIN_AMOUNT: z.coerce.number().int().default(50_000),
  IDR_PER_USD: z.coerce.number().default(16_000),

  FFMPEG_PATH: z.string().default('ffmpeg'),
  FFPROBE_PATH: z.string().default('ffprobe'),
  TRANSCODE_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(2),
  RANKING_INTERVAL_MS: z.coerce.number().int().default(60_000),
  CORS_ORIGINS: z.string().default('*'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Konfigurasi environment tidak valid:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === 'production';
export const isDevelopment = env.NODE_ENV !== 'production';
export const corsOrigins =
  env.CORS_ORIGINS === '*'
    ? true
    : env.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean);

export const publicUrlFor = (key: string) =>
  `${env.S3_PUBLIC_ENDPOINT.replace(/\/+$/, '')}/${env.S3_BUCKET}/${key.replace(/^\/+/, '')}`;
