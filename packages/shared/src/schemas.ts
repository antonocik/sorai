import { z } from 'zod';
import {
  LIMITS,
  MIN_TIP_AMOUNT,
  PAYMENT_PROVIDERS,
  SUBSCRIPTION_PERIOD_DAYS,
} from './constants';

const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Username minimal 3 karakter')
  .max(30, 'Username maksimal 30 karakter')
  .regex(/^[a-z0-9_]+$/, 'Username hanya boleh huruf, angka, dan underscore');

const passwordSchema = z
  .string()
  .min(8, 'Password minimal 8 karakter')
  .max(72, 'Password maksimal 72 karakter');

export const registerSchema = z.object({
  email: z.email('Email tidak valid').toLowerCase(),
  username: usernameSchema,
  password: passwordSchema,
  displayName: z.string().trim().min(1).max(LIMITS.displayNameChars),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Email atau username wajib diisi'),
  password: z.string().min(1, 'Password wajib diisi'),
  device: z.string().max(120).optional(),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(LIMITS.displayNameChars).optional(),
  bio: z.string().trim().max(LIMITS.bioChars).nullish(),
  avatarUrl: z.url().nullish(),
  bannerUrl: z.url().nullish(),
  website: z.url().nullish(),
  location: z.string().trim().max(80).nullish(),
  isCreator: z.boolean().optional(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

const pollSchema = z.object({
  question: z.string().trim().min(1).max(200),
  options: z
    .array(z.string().trim().min(1).max(80))
    .min(LIMITS.minPollOptions)
    .max(LIMITS.maxPollOptions),
  durationHours: z.coerce.number().int().min(1).max(168).default(24),
});

export const createPostSchema = z
  .object({
    type: z.enum(['TEXT', 'IMAGE', 'SHORT_VIDEO', 'LONG_VIDEO']).default('TEXT'),
    visibility: z.enum(['PUBLIC', 'FOLLOWERS', 'SUBSCRIBERS']).default('PUBLIC'),
    content: z.string().trim().max(LIMITS.postLongChars).optional(),
    title: z.string().trim().max(140).optional(),
    description: z.string().trim().max(5000).optional(),
    mediaIds: z.array(z.string().min(1)).max(LIMITS.maxImagesPerPost).default([]),
    poll: pollSchema.optional(),
    replyToId: z.string().optional(),
    quoteOfId: z.string().optional(),
    isPremium: z.boolean().default(false),
  })
  .superRefine((value, ctx) => {
    const content = value.content?.trim() ?? '';
    if (value.type === 'TEXT') {
      if (!content && !value.quoteOfId) {
        ctx.addIssue({ code: 'custom', message: 'Teks tidak boleh kosong', path: ['content'] });
      }
      if (content.length > LIMITS.postChars) {
        ctx.addIssue({
          code: 'custom',
          message: `Maksimal ${LIMITS.postChars} karakter untuk mikroblog`,
          path: ['content'],
        });
      }
      if (value.mediaIds.length > 0) {
        ctx.addIssue({ code: 'custom', message: 'Gunakan tipe IMAGE untuk unggahan foto', path: ['mediaIds'] });
      }
    }
    if (value.type === 'IMAGE') {
      if (value.mediaIds.length < 1) {
        ctx.addIssue({ code: 'custom', message: 'Pilih minimal 1 foto', path: ['mediaIds'] });
      }
      if (value.poll) {
        ctx.addIssue({ code: 'custom', message: 'Polling hanya tersedia untuk post teks', path: ['poll'] });
      }
    }
    if (value.type === 'SHORT_VIDEO' || value.type === 'LONG_VIDEO') {
      if (value.mediaIds.length !== 1) {
        ctx.addIssue({ code: 'custom', message: 'Video harus memiliki tepat 1 media', path: ['mediaIds'] });
      }
      if (value.poll) {
        ctx.addIssue({ code: 'custom', message: 'Polling tidak tersedia untuk video', path: ['poll'] });
      }
      if (value.type === 'LONG_VIDEO' && !value.title) {
        ctx.addIssue({ code: 'custom', message: 'Judul video wajib diisi', path: ['title'] });
      }
    }
    if (value.visibility === 'SUBSCRIBERS') {
      value.isPremium = true;
    }
  });
export type CreatePostInput = z.infer<typeof createPostSchema>;
export type CreatePostRequest = z.input<typeof createPostSchema>;

export const commentSchema = z.object({
  content: z.string().trim().min(1, 'Komentar tidak boleh kosong').max(LIMITS.commentChars),
  parentId: z.string().optional(),
});
export type CommentInput = z.infer<typeof commentSchema>;

export const voteSchema = z.object({ optionId: z.string().min(1) });

export const createUploadSchema = z.object({
  filename: z.string().trim().min(1).max(200),
  mimeType: z.string().trim().min(3).max(120),
  kind: z.enum(['IMAGE', 'VIDEO', 'AUDIO']),
  sizeBytes: z.coerce.number().int().min(1),
});
export type CreateUploadInput = z.infer<typeof createUploadSchema>;

export const createLiveSchema = z.object({
  title: z.string().trim().min(1).max(140),
  description: z.string().trim().max(500).optional(),
  thumbnailUrl: z.url().optional(),
  scheduledAt: z.iso.datetime().optional(),
  chatEnabled: z.boolean().default(true),
  tipEnabled: z.boolean().default(true),
});
export type CreateLiveInput = z.infer<typeof createLiveSchema>;
export type CreateLiveRequest = z.input<typeof createLiveSchema>;

export const liveChatSchema = z.object({
  content: z.string().trim().min(1).max(LIMITS.liveChatChars),
});

export const tipSchema = z.object({
  receiverId: z.string().min(1),
  amount: z.coerce.number().int().min(MIN_TIP_AMOUNT, 'Minimal tip Rp1.000'),
  message: z.string().trim().max(140).optional(),
  postId: z.string().optional(),
  liveStreamId: z.string().optional(),
  giftId: z.string().optional(),
});
export type TipInput = z.infer<typeof tipSchema>;

export const topupSchema = z.object({
  amount: z.coerce.number().int().min(10_000, 'Minimal top up Rp10.000'),
  provider: z.enum(PAYMENT_PROVIDERS).optional(),
});

export const tierSchema = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(300).optional(),
  priceAmount: z.coerce.number().int().min(1_000, 'Harga minimal Rp1.000'),
  benefits: z.array(z.string().trim().min(1).max(120)).max(10).default([]),
  badgeLabel: z.string().trim().min(1).max(30).default('Member'),
  badgeColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Warna harus format hex, contoh #f59e0b')
    .default('#f59e0b'),
});
export type TierInput = z.infer<typeof tierSchema>;
export type TierRequest = z.input<typeof tierSchema>;

export const subscribeSchema = z.object({ tierId: z.string().min(1) });

export const withdrawSchema = z.object({
  amount: z.coerce.number().int().min(1),
  bankName: z.string().trim().min(2).max(60),
  bankAccountName: z.string().trim().min(2).max(80),
  bankAccountNumber: z.string().trim().min(4).max(34),
  note: z.string().trim().max(200).optional(),
});
export type WithdrawInput = z.infer<typeof withdrawSchema>;

export const sendMessageSchema = z.object({
  conversationId: z.string().min(1),
  type: z.enum(['TEXT', 'IMAGE', 'VIDEO', 'POST_SHARE']).default('TEXT'),
  content: z.string().trim().max(LIMITS.messageChars).optional(),
  mediaId: z.string().optional(),
  sharedPostId: z.string().optional(),
});
export type SendMessageInput = z.infer<typeof sendMessageSchema>;

export const createConversationSchema = z.object({
  participantId: z.string().min(1),
});

export const searchSchema = z.object({
  q: z.string().trim().min(1).max(100),
  type: z.enum(['all', 'users', 'posts', 'hashtags']).default('all'),
});

export const feedQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const paginationSchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const subscriptionPeriodDays = SUBSCRIPTION_PERIOD_DAYS;
