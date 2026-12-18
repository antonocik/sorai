export interface FeedScoreInput {
  likeCount: number;
  commentCount: number;
  repostCount: number;
  bookmarkCount: number;
  viewCount: number;
  createdAt: Date | string;
  hasVideo?: boolean;
  isPremium?: boolean;
}

/**
 * Engagement weighted by recency. Mirrors the ranking worker in apps/api so
 * clients can explain (and tests can assert) why a post ranks where it does.
 */
export function feedScore(input: FeedScoreInput, now: number = Date.now()): number {
  const created = typeof input.createdAt === 'string' ? new Date(input.createdAt) : input.createdAt;
  const ageHours = Math.max(0, (now - created.getTime()) / 3_600_000);
  const engagement =
    input.likeCount * 1 +
    input.commentCount * 2.5 +
    input.repostCount * 4 +
    input.bookmarkCount * 2 +
    input.viewCount * 0.02;
  const recency = Math.pow(ageHours + 2, -1.35);
  const mediaBoost = input.hasVideo ? 1.15 : 1;
  const premiumBoost = input.isPremium ? 0.92 : 1;
  return Number((((engagement + 3) * recency * mediaBoost) / premiumBoost).toFixed(6));
}
