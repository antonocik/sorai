export type ID = string;

export type PostType = 'TEXT' | 'IMAGE' | 'SHORT_VIDEO' | 'LONG_VIDEO' | 'LIVE_STREAM';
export type Visibility = 'PUBLIC' | 'FOLLOWERS' | 'SUBSCRIBERS';
export type MediaKind = 'IMAGE' | 'VIDEO' | 'AUDIO';
export type MediaStatus = 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';
export type LiveStatus = 'SCHEDULED' | 'LIVE' | 'ENDED';
export type MessageType = 'TEXT' | 'IMAGE' | 'VIDEO' | 'POST_SHARE' | 'SYSTEM';
export type TxType = 'TOPUP' | 'TIP' | 'SUBSCRIPTION' | 'PAYOUT' | 'EARNING' | 'REFUND';
export type TxStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
export type SubscriptionStatus = 'ACTIVE' | 'CANCELLED' | 'EXPIRED' | 'PAST_DUE';
export type PayoutStatus = 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'PAID';
export type NotificationType =
  | 'LIKE'
  | 'COMMENT'
  | 'FOLLOW'
  | 'MENTION'
  | 'REPOST'
  | 'TIP'
  | 'SUBSCRIPTION'
  | 'LIVE'
  | 'PAYOUT'
  | 'SYSTEM';

export interface UserSummary {
  id: ID;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isVerified: boolean;
  isCreator: boolean;
}

export interface UserDTO extends UserSummary {
  bio: string | null;
  bannerUrl: string | null;
  website: string | null;
  location: string | null;
  role: 'USER' | 'CREATOR' | 'ADMIN';
  followerCount: number;
  followingCount: number;
  postCount: number;
  totalEarnings: string;
  createdAt: string;
  isFollowing?: boolean;
  isSubscribed?: boolean;
  activeBadge?: string | null;
  email?: string;
  wallet?: WalletDTO | null;
}

export interface RenditionDTO {
  resolution: string;
  width: number;
  height: number;
  bitrateKbps: number;
  playlistUrl: string;
}

export interface MediaDTO {
  id: ID;
  kind: MediaKind;
  status: MediaStatus;
  url: string | null;
  thumbnailUrl: string | null;
  mimeType: string;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  hlsMasterUrl: string | null;
  position: number;
  renditions: RenditionDTO[];
}

export interface PollOptionDTO {
  id: ID;
  label: string;
  voteCount: number;
}

export interface PollDTO {
  id: ID;
  question: string;
  endsAt: string | null;
  totalVotes: number;
  options: PollOptionDTO[];
  votedOptionId: ID | null;
}

export interface LiveStreamSummary {
  id: ID;
  title: string;
  status: LiveStatus;
  isLive: boolean;
  viewerCount: number;
  playbackUrl: string;
  thumbnailUrl: string | null;
  startedAt: string | null;
}

export interface LiveStreamDTO extends LiveStreamSummary {
  description: string | null;
  peakViewerCount: number;
  chatEnabled: boolean;
  tipEnabled: boolean;
  endedAt: string | null;
  createdAt: string;
  host: UserSummary;
  rtmpUrl?: string;
  streamKey?: string;
  postId?: string | null;
}

export interface PostCounts {
  likes: number;
  comments: number;
  reposts: number;
  bookmarks: number;
  views: number;
  tips: string;
}

export interface PostViewerState {
  liked: boolean;
  bookmarked: boolean;
  reposted: boolean;
  canView: boolean;
  isSubscribed: boolean;
}

export interface PostDTO {
  id: ID;
  type: PostType;
  visibility: Visibility;
  content: string | null;
  title: string | null;
  description: string | null;
  createdAt: string;
  author: UserSummary;
  media: MediaDTO[];
  poll: PollDTO | null;
  liveStream: LiveStreamSummary | null;
  replyTo: PostDTO | null;
  quoteOf: PostDTO | null;
  repostOf: PostDTO | null;
  counts: PostCounts;
  viewer: PostViewerState;
  isPremium: boolean;
  isPinned: boolean;
}

export interface CommentDTO {
  id: ID;
  content: string;
  createdAt: string;
  author: UserSummary;
  likeCount: number;
  viewerLiked: boolean;
  parentId: ID | null;
  replies?: CommentDTO[];
}

export interface LiveChatMessageDTO {
  id: ID;
  liveStreamId: ID;
  content: string;
  tipAmount: string | null;
  isHighlighted: boolean;
  createdAt: string;
  user: UserSummary;
}

export interface MessageDTO {
  id: ID;
  conversationId: ID;
  senderId: ID;
  type: MessageType;
  content: string | null;
  media: MediaDTO | null;
  sharedPost: PostDTO | null;
  readAt: string | null;
  createdAt: string;
  clientId?: string;
}

export interface ConversationDTO {
  id: ID;
  type: 'DIRECT' | 'GROUP';
  title: string | null;
  participants: UserSummary[];
  lastMessage: MessageDTO | null;
  lastMessageAt: string;
  unreadCount: number;
}

export interface WalletDTO {
  balance: string;
  pendingBalance: string;
  lifetimeEarned: string;
  currency: string;
}

export interface TransactionDTO {
  id: ID;
  type: TxType;
  status: TxStatus;
  amount: string;
  fee: string;
  currency: string;
  provider: string;
  description: string | null;
  createdAt: string;
}

export interface TierDTO {
  id: ID;
  name: string;
  description: string | null;
  priceAmount: string;
  currency: string;
  benefits: string[];
  badgeLabel: string;
  badgeColor: string;
  isActive: boolean;
  subscriberCount?: number;
  isSubscribed?: boolean;
}

export interface SubscriptionDTO {
  id: ID;
  status: SubscriptionStatus;
  currentPeriodEnd: string;
  tier: TierDTO;
  creator: UserSummary;
}

export interface TipDTO {
  id: ID;
  amount: string;
  message: string | null;
  createdAt: string;
  sender: UserSummary;
  receiver: UserSummary;
  liveStreamId: ID | null;
  postId: ID | null;
}

export interface PayoutDTO {
  id: ID;
  amount: string;
  fee: string;
  netAmount: string;
  status: PayoutStatus;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
  createdAt: string;
  processedAt: string | null;
}

export interface NotificationDTO {
  id: ID;
  type: NotificationType;
  message: string;
  actor: UserSummary | null;
  postId: ID | null;
  readAt: string | null;
  createdAt: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthResponse extends AuthTokens {
  user: UserDTO;
}

export interface FeedResponse {
  items: PostDTO[];
  nextCursor: string | null;
}

export interface PageResponse<T> {
  items: T[];
  nextCursor: string | null;
}

export interface SearchResponse {
  users: UserSummary[];
  posts: PostDTO[];
  hashtags: { tag: string; postCount: number }[];
}

export interface TrendingHashtag {
  tag: string;
  postCount: number;
  trendScore: number;
}

export interface LiveGiftEvent {
  liveStreamId: ID;
  messageId: ID | null;
  amount: string;
  message: string | null;
  sender: UserSummary;
  createdAt: string;
}

export interface TopupIntent {
  transactionId: ID;
  externalId: string;
  provider: string;
  redirectUrl: string | null;
  token: string | null;
  clientSecret: string | null;
  amount: string;
  currency: string;
}

export interface UploadTicket {
  media: MediaDTO;
  uploadUrl: string;
  storageKey: string;
  expiresIn: number;
}

export interface LiveCredentials {
  liveStream: LiveStreamDTO;
  rtmpUrl: string;
  streamKey: string;
  hlsUrl: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
