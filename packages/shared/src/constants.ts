export const APP_NAME = 'Sorai';

export const LIMITS = {
  postChars: 500,
  postLongChars: 5000,
  commentChars: 1000,
  messageChars: 4000,
  liveChatChars: 500,
  bioChars: 300,
  displayNameChars: 60,
  maxImagesPerPost: 10,
  maxPollOptions: 4,
  minPollOptions: 2,
  imageBytes: 15 * 1024 * 1024,
  videoBytes: 500 * 1024 * 1024,
  avatarBytes: 5 * 1024 * 1024,
} as const;

export const SUPPORTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
] as const;

export const SUPPORTED_VIDEO_TYPES = [
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-matroska',
] as const;

export interface RenditionSpec {
  resolution: '360p' | '720p' | '1080p';
  width: number;
  height: number;
  bitrateKbps: number;
}

export const VIDEO_RENDITIONS: RenditionSpec[] = [
  { resolution: '360p', width: 640, height: 360, bitrateKbps: 800 },
  { resolution: '720p', width: 1280, height: 720, bitrateKbps: 2500 },
  { resolution: '1080p', width: 1920, height: 1080, bitrateKbps: 5000 },
];

export interface GiftDefinition {
  id: string;
  name: string;
  emoji: string;
  price: number;
}

export const GIFT_CATALOG: GiftDefinition[] = [
  { id: 'kopi', name: 'Kopi', emoji: '☕', price: 1_000 },
  { id: 'bunga', name: 'Bunga', emoji: '🌹', price: 5_000 },
  { id: 'roket', name: 'Roket', emoji: '🚀', price: 25_000 },
  { id: 'mahkota', name: 'Mahkota', emoji: '👑', price: 100_000 },
  { id: 'berlian', name: 'Berlian', emoji: '💎', price: 500_000 },
];

export const MIN_TIP_AMOUNT = 1_000;
export const MIN_WITHDRAW_AMOUNT = 50_000;
export const DEFAULT_PLATFORM_FEE_PERCENT = 10;
export const SUBSCRIPTION_PERIOD_DAYS = 30;
export const CURRENCIES = ['IDR', 'USD'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const POST_TYPES = ['TEXT', 'IMAGE', 'SHORT_VIDEO', 'LONG_VIDEO', 'LIVE_STREAM'] as const;
export const VISIBILITIES = ['PUBLIC', 'FOLLOWERS', 'SUBSCRIBERS'] as const;
export const PAYMENT_PROVIDERS = ['midtrans', 'xendit', 'stripe'] as const;
export type PaymentProviderName = (typeof PAYMENT_PROVIDERS)[number];

export const PAYMENT_PROVIDER_LABELS: Record<PaymentProviderName, string> = {
  midtrans: 'Midtrans (QRIS, VA, e-wallet)',
  xendit: 'Xendit (VA, e-wallet, retail)',
  stripe: 'Stripe (kartu global)',
};

export const TRENDING_WINDOW_HOURS = 24 * 7;
