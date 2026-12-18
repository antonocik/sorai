import { io, type Socket } from 'socket.io-client';
import type {
  AuthResponse,
  AuthTokens,
  CommentDTO,
  ConversationDTO,
  CreateLiveRequest,
  CreatePostRequest,
  CreateUploadInput,
  DmClientToServerEvents,
  DmServerToClientEvents,
  FeedResponse,
  LiveChatMessageDTO,
  LiveClientToServerEvents,
  LiveCredentials,
  LiveServerToClientEvents,
  LiveStreamDTO,
  MediaDTO,
  MessageDTO,
  NotificationDTO,
  PageResponse,
  PayoutDTO,
  PostDTO,
  SearchResponse,
  SubscriptionDTO,
  TierDTO,
  TierRequest,
  TipDTO,
  TipInput,
  TopupIntent,
  TransactionDTO,
  TrendingHashtag,
  UpdateProfileInput,
  UploadTicket,
  UserDTO,
  UserSummary,
  WalletDTO,
  WithdrawInput,
} from '@sorai/shared';

export type DmSocket = Socket<DmServerToClientEvents, DmClientToServerEvents>;
export type LiveSocket = Socket<LiveServerToClientEvents, LiveClientToServerEvents>;

export interface TokenStore {
  getAccessToken(): string | null | Promise<string | null>;
  getRefreshToken(): string | null | Promise<string | null>;
  setTokens(tokens: AuthTokens): void | Promise<void>;
  clear(): void | Promise<void>;
}

export class MemoryTokenStore implements TokenStore {
  private access: string | null = null;
  private refresh: string | null = null;

  getAccessToken() {
    return this.access;
  }
  getRefreshToken() {
    return this.refresh;
  }
  setTokens(tokens: AuthTokens) {
    this.access = tokens.accessToken;
    this.refresh = tokens.refreshToken;
  }
  clear() {
    this.access = null;
    this.refresh = null;
  }
}

export class SoraiApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'SoraiApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface SoraiClientOptions {
  baseUrl: string;
  wsUrl?: string;
  tokenStore?: TokenStore;
  fetchImpl?: typeof fetch;
  onAuthChange?: (user: UserDTO | null) => void;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  auth?: boolean;
  retryOn401?: boolean;
}

const trimSlash = (value: string) => value.replace(/\/+$/, '');

export class SoraiClient {
  readonly baseUrl: string;
  readonly wsUrl: string;
  readonly tokenStore: TokenStore;
  private readonly fetchImpl: typeof fetch;
  private readonly onAuthChange?: (user: UserDTO | null) => void;
  private refreshPromise: Promise<boolean> | null = null;

  constructor(options: SoraiClientOptions) {
    this.baseUrl = trimSlash(options.baseUrl);
    this.wsUrl = trimSlash(options.wsUrl ?? options.baseUrl);
    this.tokenStore = options.tokenStore ?? new MemoryTokenStore();
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.onAuthChange = options.onAuthChange;
  }

  private async buildUrl(path: string, query?: RequestOptions['query']): Promise<string> {
    const url = new URL(`${this.baseUrl}/api/v1${path}`);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null && value !== '') {
          url.searchParams.set(key, String(value));
        }
      }
    }
    return url.toString();
  }

  private async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { method = 'GET', body, query, auth = true, retryOn401 = true } = options;
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    if (auth) {
      const token = await this.tokenStore.getAccessToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }

    const response = await this.fetchImpl(await this.buildUrl(path, query), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    if (response.status === 401 && auth && retryOn401 && (await this.tryRefresh())) {
      return this.request<T>(path, { ...options, retryOn401: false });
    }

    if (!response.ok) {
      let code = 'request_failed';
      let message = `Request gagal (${response.status})`;
      let details: unknown;
      try {
        const payload = (await response.json()) as {
          error?: { code?: string; message?: string; details?: unknown };
        };
        code = payload.error?.code ?? code;
        message = payload.error?.message ?? message;
        details = payload.error?.details;
      } catch {
        // response body is not JSON
      }
      throw new SoraiApiError(response.status, code, message, details);
    }

    if (response.status === 204) return undefined as T;
    const text = await response.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }

  private async tryRefresh(): Promise<boolean> {
    if (!this.refreshPromise) {
      this.refreshPromise = (async () => {
        const refreshToken = await this.tokenStore.getRefreshToken();
        if (!refreshToken) return false;
        try {
          const tokens = await this.request<AuthTokens>('/auth/refresh', {
            method: 'POST',
            body: { refreshToken },
            auth: false,
            retryOn401: false,
          });
          await this.tokenStore.setTokens(tokens);
          return true;
        } catch {
          await this.tokenStore.clear();
          this.onAuthChange?.(null);
          return false;
        }
      })().finally(() => {
        this.refreshPromise = null;
      });
    }
    return this.refreshPromise;
  }

  // ───────────────────────────── auth ─────────────────────────────

  async register(input: {
    email: string;
    username: string;
    password: string;
    displayName: string;
  }): Promise<AuthResponse> {
    const result = await this.request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: input,
      auth: false,
    });
    await this.tokenStore.setTokens(result);
    this.onAuthChange?.(result.user);
    return result;
  }

  async login(input: {
    identifier: string;
    password: string;
    device?: string;
  }): Promise<AuthResponse> {
    const result = await this.request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: input,
      auth: false,
    });
    await this.tokenStore.setTokens(result);
    this.onAuthChange?.(result.user);
    return result;
  }

  async logout(): Promise<void> {
    const refreshToken = await this.tokenStore.getRefreshToken();
    try {
      if (refreshToken) {
        await this.request<void>('/auth/logout', {
          method: 'POST',
          body: { refreshToken },
          auth: false,
        });
      }
    } finally {
      await this.tokenStore.clear();
      this.onAuthChange?.(null);
    }
  }

  me(): Promise<UserDTO> {
    return this.request<UserDTO>('/auth/me');
  }

  async restoreSession(): Promise<UserDTO | null> {
    const token = await this.tokenStore.getAccessToken();
    const refresh = await this.tokenStore.getRefreshToken();
    if (!token && !refresh) return null;
    try {
      const user = await this.me();
      this.onAuthChange?.(user);
      return user;
    } catch {
      return null;
    }
  }

  // ───────────────────────────── users ─────────────────────────────

  getUser(username: string): Promise<UserDTO> {
    return this.request<UserDTO>(`/users/${encodeURIComponent(username)}`);
  }

  updateProfile(input: UpdateProfileInput): Promise<UserDTO> {
    return this.request<UserDTO>('/users/me', { method: 'PATCH', body: input });
  }

  follow(userId: string): Promise<{ following: boolean; followerCount: number }> {
    return this.request(`/users/${userId}/follow`, { method: 'POST' });
  }

  unfollow(userId: string): Promise<{ following: boolean; followerCount: number }> {
    return this.request(`/users/${userId}/follow`, { method: 'DELETE' });
  }

  suggestedUsers(): Promise<UserSummary[]> {
    return this.request<UserSummary[]>('/users/suggested');
  }

  getUserPosts(username: string, cursor?: string): Promise<FeedResponse> {
    return this.request<FeedResponse>(`/users/${encodeURIComponent(username)}/posts`, {
      query: { cursor },
    });
  }

  getFollowers(username: string, cursor?: string): Promise<PageResponse<UserSummary>> {
    return this.request<PageResponse<UserSummary>>(
      `/users/${encodeURIComponent(username)}/followers`,
      { query: { cursor } },
    );
  }

  getFollowing(username: string, cursor?: string): Promise<PageResponse<UserSummary>> {
    return this.request<PageResponse<UserSummary>>(
      `/users/${encodeURIComponent(username)}/following`,
      { query: { cursor } },
    );
  }

  // ───────────────────────────── posts ─────────────────────────────

  createPost(input: CreatePostRequest): Promise<PostDTO> {
    return this.request<PostDTO>('/posts', { method: 'POST', body: input });
  }

  getPost(id: string): Promise<PostDTO> {
    return this.request<PostDTO>(`/posts/${id}`);
  }

  deletePost(id: string): Promise<void> {
    return this.request<void>(`/posts/${id}`, { method: 'DELETE' });
  }

  likePost(id: string): Promise<{ liked: boolean; likeCount: number }> {
    return this.request(`/posts/${id}/like`, { method: 'POST' });
  }

  unlikePost(id: string): Promise<{ liked: boolean; likeCount: number }> {
    return this.request(`/posts/${id}/like`, { method: 'DELETE' });
  }

  bookmarkPost(id: string): Promise<{ bookmarked: boolean; bookmarkCount: number }> {
    return this.request(`/posts/${id}/bookmark`, { method: 'POST' });
  }

  unbookmarkPost(id: string): Promise<{ bookmarked: boolean; bookmarkCount: number }> {
    return this.request(`/posts/${id}/bookmark`, { method: 'DELETE' });
  }

  repost(id: string, content?: string): Promise<PostDTO> {
    return this.request<PostDTO>(`/posts/${id}/repost`, { method: 'POST', body: { content } });
  }

  vote(postId: string, optionId: string): Promise<PostDTO> {
    return this.request<PostDTO>(`/posts/${postId}/vote`, { method: 'POST', body: { optionId } });
  }

  getComments(postId: string, cursor?: string): Promise<PageResponse<CommentDTO>> {
    return this.request<PageResponse<CommentDTO>>(`/posts/${postId}/comments`, {
      query: { cursor },
    });
  }

  createComment(postId: string, content: string, parentId?: string): Promise<CommentDTO> {
    return this.request<CommentDTO>(`/posts/${postId}/comments`, {
      method: 'POST',
      body: { content, parentId },
    });
  }

  deleteComment(commentId: string): Promise<void> {
    return this.request<void>(`/comments/${commentId}`, { method: 'DELETE' });
  }

  likeComment(commentId: string): Promise<{ liked: boolean; likeCount: number }> {
    return this.request(`/comments/${commentId}/like`, { method: 'POST' });
  }

  unlikeComment(commentId: string): Promise<{ liked: boolean; likeCount: number }> {
    return this.request(`/comments/${commentId}/like`, { method: 'DELETE' });
  }

  getForYou(cursor?: string, limit = 20): Promise<FeedResponse> {
    return this.request<FeedResponse>('/feed/for-you', { query: { cursor, limit } });
  }

  getFollowingFeed(cursor?: string, limit = 20): Promise<FeedResponse> {
    return this.request<FeedResponse>('/feed/following', { query: { cursor, limit } });
  }

  getBookmarks(cursor?: string): Promise<FeedResponse> {
    return this.request<FeedResponse>('/feed/bookmarks', { query: { cursor } });
  }

  getTrends(): Promise<TrendingHashtag[]> {
    return this.request<TrendingHashtag[]>('/trends', { auth: false });
  }

  search(
    query: string,
    type: 'all' | 'users' | 'posts' | 'hashtags' = 'all',
  ): Promise<SearchResponse> {
    return this.request<SearchResponse>('/search', { query: { q: query, type } });
  }

  // ───────────────────────────── media ─────────────────────────────

  createUpload(input: CreateUploadInput): Promise<UploadTicket> {
    return this.request<UploadTicket>('/media/uploads', { method: 'POST', body: input });
  }

  completeUpload(mediaId: string): Promise<MediaDTO> {
    return this.request<MediaDTO>(`/media/${mediaId}/complete`, { method: 'POST' });
  }

  getMedia(mediaId: string): Promise<MediaDTO> {
    return this.request<MediaDTO>(`/media/${mediaId}`);
  }

  async uploadBlob(input: {
    blob: Blob;
    filename: string;
    mimeType: string;
    kind: 'IMAGE' | 'VIDEO' | 'AUDIO';
    sizeBytes: number;
  }): Promise<MediaDTO> {
    const ticket = await this.createUpload({
      filename: input.filename,
      mimeType: input.mimeType,
      kind: input.kind,
      sizeBytes: input.sizeBytes,
    });
    const upload = await this.fetchImpl(ticket.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': input.mimeType },
      body: input.blob,
    });
    if (!upload.ok) {
      throw new SoraiApiError(upload.status, 'upload_failed', 'Gagal mengunggah file ke storage');
    }
    return this.completeUpload(ticket.media.id);
  }

  // ───────────────────────────── live ─────────────────────────────

  listLive(): Promise<LiveStreamDTO[]> {
    return this.request<LiveStreamDTO[]>('/live', { auth: false });
  }

  createLive(input: CreateLiveRequest): Promise<LiveCredentials> {
    return this.request<LiveCredentials>('/live', { method: 'POST', body: input });
  }

  getLive(id: string): Promise<LiveStreamDTO> {
    return this.request<LiveStreamDTO>(`/live/${id}`, { auth: false });
  }

  startLive(id: string): Promise<LiveStreamDTO> {
    return this.request<LiveStreamDTO>(`/live/${id}/start`, { method: 'POST' });
  }

  endLive(id: string): Promise<LiveStreamDTO> {
    return this.request<LiveStreamDTO>(`/live/${id}/end`, { method: 'POST' });
  }

  getLiveChat(id: string, cursor?: string): Promise<PageResponse<LiveChatMessageDTO>> {
    return this.request<PageResponse<LiveChatMessageDTO>>(`/live/${id}/chat`, {
      query: { cursor },
      auth: false,
    });
  }

  sendLiveChat(id: string, content: string): Promise<LiveChatMessageDTO> {
    return this.request<LiveChatMessageDTO>(`/live/${id}/chat`, {
      method: 'POST',
      body: { content },
    });
  }

  // ─────────────────────── direct messages ───────────────────────

  listConversations(): Promise<ConversationDTO[]> {
    return this.request<ConversationDTO[]>('/conversations');
  }

  createConversation(participantId: string): Promise<ConversationDTO> {
    return this.request<ConversationDTO>('/conversations', {
      method: 'POST',
      body: { participantId },
    });
  }

  getMessages(conversationId: string, cursor?: string): Promise<PageResponse<MessageDTO>> {
    return this.request<PageResponse<MessageDTO>>(`/conversations/${conversationId}/messages`, {
      query: { cursor },
    });
  }

  sendMessage(
    conversationId: string,
    input: {
      content?: string;
      type?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'POST_SHARE';
      mediaId?: string;
      sharedPostId?: string;
    },
  ): Promise<MessageDTO> {
    return this.request<MessageDTO>(`/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: input,
    });
  }

  markConversationRead(conversationId: string): Promise<void> {
    return this.request<void>(`/conversations/${conversationId}/read`, { method: 'POST' });
  }

  // ─────────────────────── monetization ───────────────────────

  getWallet(): Promise<WalletDTO> {
    return this.request<WalletDTO>('/wallet');
  }

  getTransactions(cursor?: string): Promise<PageResponse<TransactionDTO>> {
    return this.request<PageResponse<TransactionDTO>>('/wallet/transactions', {
      query: { cursor },
    });
  }

  topup(amount: number, provider?: string): Promise<TopupIntent> {
    return this.request<TopupIntent>('/wallet/topup', {
      method: 'POST',
      body: { amount, provider },
    });
  }

  withdraw(input: WithdrawInput): Promise<PayoutDTO> {
    return this.request<PayoutDTO>('/wallet/withdraw', { method: 'POST', body: input });
  }

  getPayouts(): Promise<PayoutDTO[]> {
    return this.request<PayoutDTO[]>('/wallet/payouts');
  }

  sendTip(input: TipInput): Promise<TipDTO> {
    return this.request<TipDTO>('/tips', { method: 'POST', body: input });
  }

  receivedTips(cursor?: string): Promise<PageResponse<TipDTO>> {
    return this.request<PageResponse<TipDTO>>('/tips/received', { query: { cursor } });
  }

  getCreatorTiers(username: string): Promise<TierDTO[]> {
    return this.request<TierDTO[]>(`/creators/${encodeURIComponent(username)}/tiers`);
  }

  createTier(input: TierRequest): Promise<TierDTO> {
    return this.request<TierDTO>('/creators/tiers', { method: 'POST', body: input });
  }

  updateTier(
    tierId: string,
    input: Partial<{ name: string; priceAmount: number; isActive: boolean }>,
  ): Promise<TierDTO> {
    return this.request<TierDTO>(`/creators/tiers/${tierId}`, {
      method: 'PATCH',
      body: input,
    });
  }

  deleteTier(tierId: string): Promise<void> {
    return this.request<void>(`/creators/tiers/${tierId}`, { method: 'DELETE' });
  }

  subscribe(tierId: string): Promise<SubscriptionDTO> {
    return this.request<SubscriptionDTO>('/subscriptions', { method: 'POST', body: { tierId } });
  }

  mySubscriptions(): Promise<SubscriptionDTO[]> {
    return this.request<SubscriptionDTO[]>('/subscriptions/me');
  }

  cancelSubscription(id: string): Promise<SubscriptionDTO> {
    return this.request<SubscriptionDTO>(`/subscriptions/${id}`, { method: 'DELETE' });
  }

  getCreatorOverview(): Promise<{
    wallet: WalletDTO;
    totalTips: string;
    subscriberCount: number;
    activeStreams: number;
    recentTransactions: TransactionDTO[];
    tiers: TierDTO[];
  }> {
    return this.request('/creator/overview');
  }

  // ─────────────────────── notifications ───────────────────────

  getNotifications(cursor?: string): Promise<PageResponse<NotificationDTO>> {
    return this.request<PageResponse<NotificationDTO>>('/notifications', { query: { cursor } });
  }

  markNotificationsRead(): Promise<void> {
    return this.request<void>('/notifications/read', { method: 'POST' });
  }

  // ───────────────────────────── sockets ─────────────────────────────

  async connectDmSocket(): Promise<DmSocket> {
    const token = (await this.tokenStore.getAccessToken()) ?? '';
    return createDmSocket({ url: this.wsUrl, token });
  }

  async connectLiveSocket(): Promise<LiveSocket> {
    const token = (await this.tokenStore.getAccessToken()) ?? '';
    return createLiveSocket({ url: this.wsUrl, token });
  }
}

export function createDmSocket(options: { url: string; token: string }): DmSocket {
  return io(`${trimSlash(options.url)}/dm`, {
    auth: { token: options.token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelayMax: 5000,
  }) as unknown as DmSocket;
}

export function createLiveSocket(options: { url: string; token: string }): LiveSocket {
  return io(`${trimSlash(options.url)}/live`, {
    auth: { token: options.token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelayMax: 5000,
  }) as unknown as LiveSocket;
}

export function createSoraiClient(options: SoraiClientOptions): SoraiClient {
  return new SoraiClient(options);
}

export * from '@sorai/shared';
