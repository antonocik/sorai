'use client';

import type {
  AuthResponse,
  CommentDTO,
  ConversationDTO,
  FeedResponse,
  LiveChatMessageDTO,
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
  TransactionDTO,
  TrendingHashtag,
  UserDTO,
  UserSummary,
  WalletDTO,
} from '@sorai/shared';
import { demoAsset } from './routes';

const iso = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();

const image = (id: string, path: string, width: number, height: number, position = 0): MediaDTO => ({
  id,
  kind: 'IMAGE',
  status: 'READY',
  url: demoAsset(path),
  thumbnailUrl: demoAsset(path),
  mimeType: 'image/jpeg',
  width,
  height,
  durationSec: null,
  hlsMasterUrl: null,
  position,
  renditions: [],
});

const video = (id: string, poster: string, position = 0): MediaDTO => ({
  id,
  kind: 'VIDEO',
  status: 'READY',
  url: demoAsset('/demo/hls/index.m3u8'),
  thumbnailUrl: demoAsset(poster),
  mimeType: 'application/x-mpegURL',
  width: 1280,
  height: 720,
  durationSec: 8,
  hlsMasterUrl: demoAsset('/demo/hls/index.m3u8'),
  position,
  renditions: [
    {
      resolution: '720p',
      width: 1280,
      height: 720,
      bitrateKbps: 1800,
      playlistUrl: demoAsset('/demo/hls/index.m3u8'),
    },
  ],
});

const users: UserDTO[] = [
  {
    id: 'u_rina',
    username: 'rina_visual',
    displayName: 'Rina Visual',
    avatarUrl: null,
    isVerified: true,
    isCreator: true,
    bio: 'Fotografer senja & jalanan. Berbagi cerita lewat cahaya.',
    bannerUrl: null,
    website: 'https://sorai.dev/rina',
    location: 'Bandung, Indonesia',
    role: 'CREATOR',
    followerCount: 128_400,
    followingCount: 312,
    postCount: 184,
    totalEarnings: '8450000',
    createdAt: iso(60 * 24 * 400),
    activeBadge: 'Kreator Terverifikasi',
  },
  {
    id: 'u_bagas',
    username: 'bagas_film',
    displayName: 'Bagas Film',
    avatarUrl: null,
    isVerified: true,
    isCreator: true,
    bio: 'Pembuat film indie. Sedang menggarap dokumenter tentang kota.',
    bannerUrl: null,
    website: null,
    location: 'Jakarta',
    role: 'CREATOR',
    followerCount: 54_200,
    followingCount: 198,
    postCount: 96,
    totalEarnings: '3120000',
    createdAt: iso(60 * 24 * 300),
  },
  {
    id: 'u_dewi',
    username: 'dewi_laras',
    displayName: 'Dewi Larasati',
    avatarUrl: null,
    isVerified: true,
    isCreator: true,
    bio: 'Penyanyi akustik. Live setiap Jumat malam.',
    bannerUrl: null,
    website: null,
    location: 'Yogyakarta',
    role: 'CREATOR',
    followerCount: 92_800,
    followingCount: 145,
    postCount: 72,
    totalEarnings: '5230000',
    createdAt: iso(60 * 24 * 260),
  },
  {
    id: 'u_andi',
    username: 'andi_nonton',
    displayName: 'Andi Pratama',
    avatarUrl: null,
    isVerified: false,
    isCreator: false,
    bio: 'Penikmat karya. Kadang bikin utas.',
    bannerUrl: null,
    website: null,
    location: 'Surabaya',
    role: 'USER',
    followerCount: 412,
    followingCount: 189,
    postCount: 41,
    totalEarnings: '0',
    createdAt: iso(60 * 24 * 120),
  },
];

const summary = (user: UserDTO): UserSummary => ({
  id: user.id,
  username: user.username,
  displayName: user.displayName,
  avatarUrl: user.avatarUrl,
  isVerified: user.isVerified,
  isCreator: user.isCreator,
});

const [rina, bagas, dewi, andi] = users;

const basePost = (overrides: Partial<PostDTO> & Pick<PostDTO, 'id' | 'author' | 'createdAt'>): PostDTO => ({
  type: 'TEXT',
  visibility: 'PUBLIC',
  content: null,
  title: null,
  description: null,
  media: [],
  poll: null,
  liveStream: null,
  replyTo: null,
  quoteOf: null,
  repostOf: null,
  counts: { likes: 0, comments: 0, reposts: 0, bookmarks: 0, views: 0, tips: '0' },
  viewer: { liked: false, bookmarked: false, reposted: false, canView: true, isSubscribed: false },
  isPremium: false,
  isPinned: false,
  ...overrides,
});

const liveStream: LiveStreamDTO = {
  id: 'live_dewi_1',
  title: 'Live Akustik Jumat: Rindu Senja',
  description: 'Set akustik santai menemani senja. Request lagu di chat!',
  status: 'LIVE',
  isLive: true,
  viewerCount: 128,
  peakViewerCount: 214,
  playbackUrl: demoAsset('/demo/hls/index.m3u8'),
  thumbnailUrl: demoAsset('/demo/feed-3.jpg'),
  startedAt: iso(24),
  endedAt: null,
  createdAt: iso(180),
  chatEnabled: true,
  tipEnabled: true,
  host: summary(dewi),
  rtmpUrl: 'rtmp://live.sorai.dev/live',
  streamKey: 'demo_stream_key',
};

const posts: PostDTO[] = [
  basePost({
    id: 'p_1',
    type: 'IMAGE',
    author: summary(rina),
    createdAt: iso(18),
    content:
      'Senja di utara kota selalu punya cara sendiri untuk pulang. Tiga bingkai dari sore ini 🌇 #senja #visual #sorai',
    media: [
      image('m_1', '/demo/feed-1.jpg', 1080, 1080, 0),
      image('m_2', '/demo/feed-2.jpg', 1080, 1080, 1),
      image('m_3', '/demo/feed-3.jpg', 1080, 1080, 2),
    ],
    counts: { likes: 1284, comments: 42, reposts: 96, bookmarks: 210, views: 18400, tips: '150000' },
  }),
  basePost({
    id: 'p_2',
    type: 'LONG_VIDEO',
    author: summary(bagas),
    createdAt: iso(64),
    title: 'Dokumenter pendek: Kota yang Tidak Pernah Tidur',
    description:
      'Tiga malam menyusuri pasar, terminal, dan warung kopi. Hasilnya satu potret kecil tentang kota ini.',
    media: [video('m_4', '/demo/feed-4.jpg')],
    counts: { likes: 842, comments: 63, reposts: 121, bookmarks: 340, views: 26400, tips: '275000' },
  }),
  basePost({
    id: 'p_3',
    type: 'SHORT_VIDEO',
    author: summary(dewi),
    createdAt: iso(96),
    content: 'Potongan lagu baru: “Rindu Senja”. Full-nya nanti malam di live ya 🎸 #akustik #sorai',
    media: [video('m_5', '/demo/feed-5.jpg')],
    counts: { likes: 2310, comments: 118, reposts: 214, bookmarks: 402, views: 61200, tips: '410000' },
  }),
  basePost({
    id: 'p_4',
    type: 'LIVE_STREAM',
    author: summary(dewi),
    createdAt: iso(24),
    content: 'Live sekarang! Request lagu di chat, sawer masuk ke layar 🎤',
    liveStream: {
      id: liveStream.id,
      title: liveStream.title,
      status: 'LIVE',
      isLive: true,
      viewerCount: liveStream.viewerCount,
      playbackUrl: liveStream.playbackUrl,
      thumbnailUrl: liveStream.thumbnailUrl,
      startedAt: liveStream.startedAt,
    },
    counts: { likes: 512, comments: 87, reposts: 34, bookmarks: 61, views: 9800, tips: '325000' },
  }),
  basePost({
    id: 'p_5',
    type: 'TEXT',
    author: summary(andi),
    createdAt: iso(140),
    content:
      'Utas kecil: 5 alasan kenapa karya lokal layak dapat ruang lebih besar di beranda kita. (1) ceritanya dekat, (2) prosesnya transparan, (3)…',
    poll: {
      id: 'poll_1',
      question: 'Konten apa yang paling ingin kamu lihat di Sorai?',
      endsAt: iso(-1440),
      totalVotes: 1284,
      options: [
        { id: 'opt_1', label: 'Video dokumenter', voteCount: 512 },
        { id: 'opt_2', label: 'Live musik', voteCount: 388 },
        { id: 'opt_3', label: 'Fotografi jalanan', voteCount: 254 },
        { id: 'opt_4', label: 'Tutorial kreator', voteCount: 130 },
      ],
      votedOptionId: null,
    },
    counts: { likes: 96, comments: 21, reposts: 12, bookmarks: 18, views: 3400, tips: '0' },
  }),
  basePost({
    id: 'p_6',
    type: 'TEXT',
    author: summary(rina),
    createdAt: iso(220),
    content:
      'Besok saya buka sesi kurasi foto gratis untuk 10 kreator pemula. Kirim satu karya terbaikmu di balasan utas ini 📷 #sorai #komunitas',
    counts: { likes: 421, comments: 154, reposts: 88, bookmarks: 132, views: 12400, tips: '75000' },
  }),
  basePost({
    id: 'p_7',
    type: 'IMAGE',
    author: summary(andi),
    createdAt: iso(300),
    content: 'Meja kerja hari ini: kopi, buku catatan, dan satu lagu yang diputar berulang ☕ #visual',
    media: [image('m_6', '/demo/feed-6.jpg', 1080, 1350, 0)],
    counts: { likes: 73, comments: 9, reposts: 4, bookmarks: 11, views: 1900, tips: '0' },
  }),
  basePost({
    id: 'p_8',
    type: 'SHORT_VIDEO',
    author: summary(bagas),
    createdAt: iso(420),
    content: 'Di balik layar: satu menit mengambil gambar senja dengan kamera tua 🎥 #filmindie',
    media: [video('m_7', '/demo/feed-7.jpg')],
    counts: { likes: 638, comments: 37, reposts: 55, bookmarks: 90, views: 15800, tips: '120000' },
  }),
];

const tiers: TierDTO[] = [
  {
    id: 'tier_1',
    name: 'Pendukung',
    description: 'Akses postingan khusus pelanggan dan badge pendukung.',
    priceAmount: '25000',
    currency: 'IDR',
    benefits: ['Postingan khusus pelanggan', 'Badge pendukung di komentar'],
    badgeLabel: 'Pendukung',
    badgeColor: '#38bdf8',
    isActive: true,
    subscriberCount: 128,
  },
  {
    id: 'tier_2',
    name: 'Penikmat',
    description: 'Semua benefit Pendukung plus sesi tanya jawab bulanan.',
    priceAmount: '75000',
    currency: 'IDR',
    benefits: ['Semua benefit Pendukung', 'Sesi tanya jawab bulanan', 'Prioritas request karya'],
    badgeLabel: 'Penikmat',
    badgeColor: '#f97316',
    isActive: true,
    subscriberCount: 64,
  },
  {
    id: 'tier_3',
    name: 'Patron',
    description: 'Dukungan penuh plus nama di kredit karya.',
    priceAmount: '250000',
    currency: 'IDR',
    benefits: ['Semua benefit Penikmat', 'Nama di kredit karya', 'Akses arsip mentah'],
    badgeLabel: 'Patron',
    badgeColor: '#ec4899',
    isActive: true,
    subscriberCount: 21,
  },
];

const wallet: WalletDTO = {
  balance: '1250000',
  pendingBalance: '150000',
  lifetimeEarned: '8450000',
  currency: 'IDR',
};

const transactions: TransactionDTO[] = [
  {
    id: 'tx_1',
    type: 'EARNING',
    status: 'SUCCESS',
    amount: '225000',
    fee: '25000',
    currency: 'IDR',
    provider: 'internal',
    description: 'Sawer live "Live Akustik Jumat"',
    createdAt: iso(35),
  },
  {
    id: 'tx_2',
    type: 'SUBSCRIPTION',
    status: 'SUCCESS',
    amount: '75000',
    fee: '7500',
    currency: 'IDR',
    provider: 'midtrans',
    description: 'Langganan tier Penikmat',
    createdAt: iso(180),
  },
  {
    id: 'tx_3',
    type: 'TIP',
    status: 'SUCCESS',
    amount: '50000',
    fee: '5000',
    currency: 'IDR',
    provider: 'midtrans',
    description: 'Sawer untuk postingan senja',
    createdAt: iso(420),
  },
  {
    id: 'tx_4',
    type: 'PAYOUT',
    status: 'SUCCESS',
    amount: '2000000',
    fee: '100000',
    currency: 'IDR',
    provider: 'xendit',
    description: 'Penarikan ke BCA ****8891',
    createdAt: iso(2880),
  },
  {
    id: 'tx_5',
    type: 'TOPUP',
    status: 'SUCCESS',
    amount: '500000',
    fee: '0',
    currency: 'IDR',
    provider: 'midtrans',
    description: 'Top up saldo',
    createdAt: iso(4320),
  },
];

const payouts: PayoutDTO[] = [
  {
    id: 'po_1',
    amount: '2000000',
    fee: '100000',
    netAmount: '1900000',
    status: 'PAID',
    bankName: 'BCA',
    bankAccountName: 'Rina Visual',
    bankAccountNumber: '****8891',
    createdAt: iso(2880),
    processedAt: iso(2800),
  },
];

const conversations: ConversationDTO[] = [
  {
    id: 'conv_1',
    type: 'DIRECT',
    title: null,
    participants: [summary(rina), summary(bagas)],
    lastMessage: null,
    lastMessageAt: iso(12),
    unreadCount: 2,
  },
  {
    id: 'conv_2',
    type: 'DIRECT',
    title: null,
    participants: [summary(rina), summary(dewi)],
    lastMessage: null,
    lastMessageAt: iso(220),
    unreadCount: 0,
  },
];

const message = (
  id: string,
  conversationId: string,
  senderId: string,
  content: string,
  minutesAgo: number,
  read = true,
): MessageDTO => ({
  id,
  conversationId,
  senderId,
  type: 'TEXT',
  content,
  media: null,
  sharedPost: null,
  readAt: read ? iso(minutesAgo - 1) : null,
  createdAt: iso(minutesAgo),
});

const messages: Record<string, MessageDTO[]> = {
  conv_1: [
    message('msg_1', 'conv_1', 'u_bagas', 'Rina, frame senja kamu di utas tadi bagus banget. Boleh dipakai jadi referensi grading?', 26),
    message('msg_2', 'conv_1', 'u_rina', 'Boleh banget! Nanti aku kirim file RAW-nya ya.', 20),
    message('msg_3', 'conv_1', 'u_bagas', 'Siap, makasih banyak 🙏', 12, false),
  ],
  conv_2: [
    message('msg_4', 'conv_2', 'u_dewi', 'Jumat malam live lagi, mau ikut nimbrung di chat?', 240),
    message('msg_5', 'conv_2', 'u_rina', 'Insyaallah! Aku share juga ke follower ya.', 220),
  ],
};
conversations[0].lastMessage = messages.conv_1[2];
conversations[1].lastMessage = messages.conv_2[1];

const comments: Record<string, CommentDTO[]> = {
  p_1: [
    {
      id: 'c_1',
      content: 'Warnanya hangat banget, seperti lukisan 🧡',
      createdAt: iso(15),
      author: summary(andi),
      likeCount: 24,
      viewerLiked: false,
      parentId: null,
      replies: [],
    },
    {
      id: 'c_2',
      content: 'Frame kedua paling kuat komposisinya!',
      createdAt: iso(12),
      author: summary(bagas),
      likeCount: 41,
      viewerLiked: false,
      parentId: null,
      replies: [],
    },
  ],
};

const notifications: NotificationDTO[] = [
  {
    id: 'n_1',
    type: 'TIP',
    message: 'Andi Pratama mengirim sawer Rp50.000 untuk postingan senja',
    actor: summary(andi),
    postId: 'p_1',
    readAt: null,
    createdAt: iso(8),
  },
  {
    id: 'n_2',
    type: 'COMMENT',
    message: 'Bagas Film mengomentari karyamu',
    actor: summary(bagas),
    postId: 'p_1',
    readAt: null,
    createdAt: iso(12),
  },
  {
    id: 'n_3',
    type: 'FOLLOW',
    message: 'Dewi Larasati mulai mengikuti kamu',
    actor: summary(dewi),
    postId: null,
    readAt: null,
    createdAt: iso(90),
  },
  {
    id: 'n_4',
    type: 'SUBSCRIPTION',
    message: 'Andi Pratama berlangganan tier Penikmat',
    actor: summary(andi),
    postId: null,
    readAt: iso(200),
    createdAt: iso(220),
  },
  {
    id: 'n_5',
    type: 'LIVE',
    message: 'Dewi Larasati sedang live: Live Akustik Jumat',
    actor: summary(dewi),
    postId: 'p_4',
    readAt: iso(300),
    createdAt: iso(24),
  },
];

const trends: TrendingHashtag[] = [
  { tag: 'senja', postCount: 12_840, trendScore: 98 },
  { tag: 'sorai', postCount: 9_420, trendScore: 92 },
  { tag: 'akustik', postCount: 7_310, trendScore: 87 },
  { tag: 'filmindie', postCount: 4_120, trendScore: 74 },
  { tag: 'visual', postCount: 3_980, trendScore: 71 },
];

const state = {
  posts,
  comments,
  conversations,
  messages,
  notifications,
  wallet: { ...wallet },
  transactions: [...transactions],
  payouts: [...payouts],
  liveStream,
  liveChat: [
    {
      id: 'lc_1',
      liveStreamId: liveStream.id,
      content: 'Suaranya bagus banget malam ini!',
      tipAmount: null,
      isHighlighted: false,
      createdAt: iso(18),
      user: summary(andi),
    },
    {
      id: 'lc_2',
      liveStreamId: liveStream.id,
      content: 'Request lagu Rindu Senja dong 🎶',
      tipAmount: '25000',
      isHighlighted: true,
      createdAt: iso(14),
      user: summary(bagas),
    },
    {
      id: 'lc_3',
      liveStreamId: liveStream.id,
      content: 'Sudah sawer, semoga masuk layar 🙌',
      tipAmount: '50000',
      isHighlighted: true,
      createdAt: iso(9),
      user: summary(andi),
    },
  ] as LiveChatMessageDTO[],
};

const DEMO_USER_KEY = 'sorai.demo.user';

const currentUser = (): UserDTO => {
  const username =
    typeof window === 'undefined' ? null : window.localStorage.getItem(DEMO_USER_KEY);
  return users.find((user) => user.username === username) ?? rina;
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const noContent = () => new Response(null, { status: 204 });

const fail = (status: number, code: string, message: string) =>
  json({ error: { code, message } }, status);

const readBody = <T,>(init?: RequestInit): T => {
  if (!init?.body || typeof init.body !== 'string') return {} as T;
  try {
    return JSON.parse(init.body) as T;
  } catch {
    return {} as T;
  }
};

const feed = (items: PostDTO[]): FeedResponse => ({ items, nextCursor: null });

const page = <T,>(items: T[]): PageResponse<T> => ({ items, nextCursor: null });

const publicUser = (user: UserDTO): UserDTO => ({
  ...user,
  isFollowing: state.conversations.length > 0 ? user.id !== currentUser().id : false,
  wallet: user.id === currentUser().id ? state.wallet : null,
  email: user.id === currentUser().id ? `${user.username}@sorai.dev` : undefined,
});

const nextId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`;

const findPost = (id: string) => state.posts.find((post) => post.id === id);

export const isDemoMode = () => process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

export const demoFetch: typeof fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input.toString());
  const path = url.pathname.replace(/^\/api\/v1/, '');
  const method = (init?.method ?? 'GET').toUpperCase();
  const user = currentUser();

  if (path === '/auth/login' || path === '/auth/register') {
    const body = readBody<{ email?: string; username?: string }>(init);
    const identifier = (body.email ?? body.username ?? '').toLowerCase();
    const account =
      users.find((item) => item.username.toLowerCase() === identifier) ??
      users.find((item) => identifier.startsWith(item.username.split('_')[0])) ??
      rina;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DEMO_USER_KEY, account.username);
    }
    const response: AuthResponse = {
      accessToken: 'demo-access-token',
      refreshToken: 'demo-refresh-token',
      expiresIn: 86_400,
      user: publicUser(account),
    };
    return json(response);
  }

  if (path === '/auth/refresh') {
    return json({
      accessToken: 'demo-access-token',
      refreshToken: 'demo-refresh-token',
      expiresIn: 86_400,
    });
  }

  if (path === '/auth/logout') {
    if (typeof window !== 'undefined') window.localStorage.removeItem(DEMO_USER_KEY);
    return noContent();
  }

  if (path === '/auth/me') return json(publicUser(user));

  if (path === '/feed/for-you' || path === '/feed/following') {
    return json(feed(state.posts.filter((post) => post.viewer.canView)));
  }

  if (path === '/feed/bookmarks') {
    return json(feed(state.posts.filter((post) => post.viewer.bookmarked)));
  }

  if (path === '/trends') return json(trends);

  if (path === '/search') {
    const query = (url.searchParams.get('q') ?? '').toLowerCase();
    const matches = (value: string | null) => (value ?? '').toLowerCase().includes(query);
    const result: SearchResponse = {
      users: users.filter((item) => matches(item.username) || matches(item.displayName)).map(summary),
      posts: state.posts.filter((post) => matches(post.content) || matches(post.title)),
      hashtags: trends
        .filter((item) => item.tag.includes(query))
        .map((item) => ({ tag: item.tag, postCount: item.postCount })),
    };
    return json(result);
  }

  if (path === '/users/suggested') {
    return json(users.filter((item) => item.id !== user.id).map(summary));
  }

  if (path === '/users' && method === 'GET') return json(users.map(summary));

  const userMatch = path.match(/^\/users\/([^/]+)$/);
  if (userMatch && method === 'GET') {
    const found = users.find((item) => item.username === decodeURIComponent(userMatch[1]));
    return found ? json(publicUser(found)) : fail(404, 'user_not_found', 'Pengguna tidak ditemukan');
  }

  const userPostsMatch = path.match(/^\/users\/([^/]+)\/posts$/);
  if (userPostsMatch) {
    const username = decodeURIComponent(userPostsMatch[1]);
    return json(feed(state.posts.filter((post) => post.author.username === username)));
  }

  const creatorTiersMatch = path.match(/^\/creators\/([^/]+)\/tiers$/);
  if (creatorTiersMatch && method === 'GET') return json(tiers);
  if (path === '/creators/tiers' && method === 'POST') {
    const body = readBody<{ name?: string; priceAmount?: number; description?: string; benefits?: string[] }>(init);
    const created: TierDTO = {
      id: nextId('tier'),
      name: body.name ?? 'Tier baru',
      description: body.description ?? null,
      priceAmount: String(body.priceAmount ?? 25000),
      currency: 'IDR',
      benefits: body.benefits ?? [],
      badgeLabel: body.name ?? 'Pendukung',
      badgeColor: '#f97316',
      isActive: true,
      subscriberCount: 0,
    };
    tiers.push(created);
    return json(created);
  }
  const tierMatch = path.match(/^\/creators\/tiers\/([^/]+)$/);
  if (tierMatch && method === 'PATCH') {
    const found = tiers.find((tier) => tier.id === tierMatch[1]);
    return found ? json(found) : fail(404, 'tier_not_found', 'Tier tidak ditemukan');
  }
  if (tierMatch && method === 'DELETE') return noContent();

  const followMatch = path.match(/^\/users\/([^/]+)\/follow$/);
  if (followMatch) {
    if (method === 'POST') return json({ following: true, followerCount: rina.followerCount + 1 });
    if (method === 'DELETE') return json({ following: false, followerCount: rina.followerCount });
  }

  const followersMatch = path.match(/^\/users\/([^/]+)\/(followers|following)$/);
  if (followersMatch) return json(page(users.filter((item) => item.id !== user.id).map(summary)));

  if (path === '/posts' && method === 'POST') {
    const body = readBody<{ content?: string; title?: string; type?: PostDTO['type']; visibility?: PostDTO['visibility'] }>(init);
    const created: PostDTO = basePost({
      id: nextId('p'),
      author: summary(user),
      createdAt: new Date().toISOString(),
      type: body.type ?? 'TEXT',
      visibility: body.visibility ?? 'PUBLIC',
      content: body.content ?? null,
      title: body.title ?? null,
      counts: { likes: 0, comments: 0, reposts: 0, bookmarks: 0, views: 0, tips: '0' },
    });
    state.posts = [created, ...state.posts];
    return json(created);
  }

  const postMatch = path.match(/^\/posts\/([^/]+)$/);
  if (postMatch) {
    const id = postMatch[1];
    const found = findPost(id);
    if (!found) return fail(404, 'post_not_found', 'Postingan tidak ditemukan');
    if (method === 'GET') return json(found);
    if (method === 'DELETE') {
      state.posts = state.posts.filter((post) => post.id !== id);
      return noContent();
    }
  }

  const postActionMatch = path.match(/^\/posts\/([^/]+)\/(like|bookmark|repost|vote)$/);
  if (postActionMatch) {
    const [, id, action] = postActionMatch;
    const found = findPost(id);
    if (!found) return fail(404, 'post_not_found', 'Postingan tidak ditemukan');

    if (action === 'like') {
      const liked = method === 'POST';
      found.viewer.liked = liked;
      found.counts.likes = Math.max(0, found.counts.likes + (liked ? 1 : -1));
      return json({ liked, likeCount: found.counts.likes });
    }
    if (action === 'bookmark') {
      const bookmarked = method === 'POST';
      found.viewer.bookmarked = bookmarked;
      found.counts.bookmarks = Math.max(0, found.counts.bookmarks + (bookmarked ? 1 : -1));
      return json({ bookmarked, bookmarkCount: found.counts.bookmarks });
    }
    if (action === 'repost') {
      found.counts.reposts += 1;
      return json(found);
    }
    if (action === 'vote') {
      const body = readBody<{ optionId?: string }>(init);
      if (found.poll && body.optionId) {
        found.poll.votedOptionId = body.optionId;
        found.poll.options = found.poll.options.map((option) =>
          option.id === body.optionId ? { ...option, voteCount: option.voteCount + 1 } : option,
        );
        found.poll.totalVotes += 1;
      }
      return json(found);
    }
  }

  const commentsMatch = path.match(/^\/posts\/([^/]+)\/comments$/);
  if (commentsMatch) {
    const id = commentsMatch[1];
    if (method === 'GET') return json(page(state.comments[id] ?? []));
    const body = readBody<{ content?: string; parentId?: string }>(init);
    const created: CommentDTO = {
      id: nextId('c'),
      content: body.content ?? '',
      createdAt: new Date().toISOString(),
      author: summary(user),
      likeCount: 0,
      viewerLiked: false,
      parentId: body.parentId ?? null,
      replies: [],
    };
    state.comments[id] = [created, ...(state.comments[id] ?? [])];
    const post = findPost(id);
    if (post) post.counts.comments += 1;
    return json(created);
  }

  const commentLikeMatch = path.match(/^\/comments\/([^/]+)\/like$/);
  if (commentLikeMatch) return json({ liked: method === 'POST', likeCount: 1 });

  if (path === '/live' && method === 'GET') return json([state.liveStream]);
  if (path === '/live' && method === 'POST') {
    return json({ liveStream: state.liveStream, rtmpUrl: 'rtmp://live.sorai.dev/live', streamKey: 'demo_stream_key', hlsUrl: state.liveStream.playbackUrl });
  }

  const liveMatch = path.match(/^\/live\/([^/]+)$/);
  if (liveMatch && method === 'GET') return json(state.liveStream);

  const liveActionMatch = path.match(/^\/live\/([^/]+)\/(start|end)$/);
  if (liveActionMatch) {
    state.liveStream = {
      ...state.liveStream,
      status: liveActionMatch[2] === 'start' ? 'LIVE' : 'ENDED',
      isLive: liveActionMatch[2] === 'start',
    };
    return json(state.liveStream);
  }

  const liveChatMatch = path.match(/^\/live\/([^/]+)\/chat$/);
  if (liveChatMatch) {
    if (method === 'GET') return json(page(state.liveChat));
    const body = readBody<{ content?: string }>(init);
    const created: LiveChatMessageDTO = {
      id: nextId('lc'),
      liveStreamId: liveChatMatch[1],
      content: body.content ?? '',
      tipAmount: null,
      isHighlighted: false,
      createdAt: new Date().toISOString(),
      user: summary(user),
    };
    state.liveChat = [...state.liveChat, created];
    return json(created);
  }

  if (path === '/conversations' && method === 'GET') return json(state.conversations);
  if (path === '/conversations' && method === 'POST') {
    const body = readBody<{ participantId?: string }>(init);
    const existing = state.conversations.find((conversation) =>
      conversation.participants.some((participant) => participant.id === body.participantId),
    );
    if (existing) return json(existing);
    const peer = users.find((item) => item.id === body.participantId) ?? andi;
    const created: ConversationDTO = {
      id: nextId('conv'),
      type: 'DIRECT',
      title: null,
      participants: [summary(user), summary(peer)],
      lastMessage: null,
      lastMessageAt: new Date().toISOString(),
      unreadCount: 0,
    };
    state.conversations = [created, ...state.conversations];
    state.messages[created.id] = [];
    return json(created);
  }

  const dmMessagesMatch = path.match(/^\/conversations\/([^/]+)\/messages$/);
  if (dmMessagesMatch) {
    const conversationId = dmMessagesMatch[1];
    if (method === 'GET') return json(page(state.messages[conversationId] ?? []));
    const body = readBody<{ content?: string; type?: MessageDTO['type'] }>(init);
    const created: MessageDTO = {
      id: nextId('msg'),
      conversationId,
      senderId: user.id,
      type: body.type ?? 'TEXT',
      content: body.content ?? null,
      media: null,
      sharedPost: null,
      readAt: null,
      createdAt: new Date().toISOString(),
    };
    state.messages[conversationId] = [...(state.messages[conversationId] ?? []), created];
    return json(created);
  }

  const dmReadMatch = path.match(/^\/conversations\/([^/]+)\/read$/);
  if (dmReadMatch) return noContent();

  if (path === '/wallet') return json(state.wallet);
  if (path === '/wallet/transactions') return json(page(state.transactions));
  if (path === '/wallet/payouts' && method === 'GET') return json(state.payouts);
  if (path === '/wallet/withdraw' && method === 'POST') {
    const body = readBody<{ amount?: number; bankName?: string; bankAccountName?: string; bankAccountNumber?: string }>(init);
    const amount = body.amount ?? 0;
    const fee = Math.round(amount * 0.05);
    const created: PayoutDTO = {
      id: nextId('po'),
      amount: String(amount),
      fee: String(fee),
      netAmount: String(amount - fee),
      status: 'REQUESTED',
      bankName: body.bankName ?? 'BCA',
      bankAccountName: body.bankAccountName ?? user.displayName,
      bankAccountNumber: body.bankAccountNumber ?? '****0000',
      createdAt: new Date().toISOString(),
      processedAt: null,
    };
    state.payouts = [created, ...state.payouts];
    return json(created);
  }

  if (path === '/wallet/topup') {
    const body = readBody<{ amount?: number }>(init);
    const amount = body.amount ?? 0;
    state.wallet = { ...state.wallet, balance: String(Number(state.wallet.balance) + amount) };
    state.transactions = [
      {
        id: nextId('tx'),
        type: 'TOPUP',
        status: 'SUCCESS',
        amount: String(amount),
        fee: '0',
        currency: 'IDR',
        provider: 'demo',
        description: 'Top up saldo (demo)',
        createdAt: new Date().toISOString(),
      },
      ...state.transactions,
    ];
    return json({
      transactionId: nextId('tx'),
      externalId: nextId('demo'),
      provider: 'demo',
      redirectUrl: null,
      token: null,
      clientSecret: null,
      amount: String(amount),
      currency: 'IDR',
    });
  }

  if (path === '/tips') {
    const body = readBody<{ amount?: number; postId?: string; liveStreamId?: string; message?: string }>(init);
    return json({
      id: nextId('tip'),
      amount: String(body.amount ?? 0),
      message: body.message ?? null,
      createdAt: new Date().toISOString(),
      sender: summary(user),
      receiver: summary(rina),
      liveStreamId: body.liveStreamId ?? null,
      postId: body.postId ?? null,
    });
  }

  if (path === '/tips/received') return json(page([]));

  if (path === '/subscriptions' && method === 'POST') {
    const body = readBody<{ tierId?: string }>(init);
    const tier = tiers.find((item) => item.id === body.tierId) ?? tiers[0];
    const created: SubscriptionDTO = {
      id: nextId('sub'),
      status: 'ACTIVE',
      currentPeriodEnd: iso(-43_200),
      tier,
      creator: summary(rina),
    };
    return json(created);
  }

  if (path === '/subscriptions/me') return json([]);
  const subscriptionMatch = path.match(/^\/subscriptions\/([^/]+)$/);
  if (subscriptionMatch && method === 'DELETE') {
    return json({
      id: subscriptionMatch[1],
      status: 'CANCELLED',
      currentPeriodEnd: iso(-43_200),
      tier: tiers[0],
      creator: summary(rina),
    });
  }

  if (path === '/notifications') return json(page(state.notifications));
  if (path === '/notifications/read') {
    state.notifications = state.notifications.map((item) => ({
      ...item,
      readAt: item.readAt ?? new Date().toISOString(),
    }));
    return noContent();
  }

  if (path === '/creator/overview') {
    return json({
      wallet: state.wallet,
      totalTips: '1250000',
      subscriberCount: 213,
      activeStreams: state.liveStream.isLive ? 1 : 0,
      recentTransactions: state.transactions.slice(0, 5),
      tiers,
    });
  }

  if (path === '/users/me' && method === 'PATCH') {
    const body = readBody<{ displayName?: string; bio?: string; website?: string; location?: string }>(init);
    const target = users.find((item) => item.id === user.id) ?? rina;
    Object.assign(target, {
      displayName: body.displayName ?? target.displayName,
      bio: body.bio ?? target.bio,
      website: body.website ?? target.website,
      location: body.location ?? target.location,
    });
    return json(publicUser(target));
  }

  if (path.startsWith('/media') || path.startsWith('/uploads')) {
    return fail(501, 'demo_upload_disabled', 'Unggah media dinonaktifkan pada demo statis.');
  }

  return fail(404, 'demo_route_missing', `Endpoint demo belum tersedia: ${method} ${path}`);
};

type Handler = (...args: never[]) => void;

export const createDemoSocket = () => {
  const handlers = new Map<string, Set<Handler>>();
  const socket = {
    connected: true,
    id: 'demo-socket',
    on(event: string, handler: Handler) {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event)!.add(handler);
      return socket;
    },
    off(event: string, handler?: Handler) {
      if (handler) handlers.get(event)?.delete(handler);
      else handlers.delete(event);
      return socket;
    },
    emit(event: string, payload?: unknown, ack?: (value: { ok: boolean }) => void) {
      if (event === 'live:chat' && payload && typeof payload === 'object') {
        const body = payload as { liveStreamId?: string; content?: string };
        const created: LiveChatMessageDTO = {
          id: nextId('lc'),
          liveStreamId: body.liveStreamId ?? state.liveStream.id,
          content: body.content ?? '',
          tipAmount: null,
          isHighlighted: false,
          createdAt: new Date().toISOString(),
          user: summary(currentUser()),
        };
        state.liveChat = [...state.liveChat, created];
        handlers.get('live:chat')?.forEach((handler) =>
          (handler as unknown as (value: LiveChatMessageDTO) => void)(created),
        );
      }
      ack?.({ ok: true });
      return socket;
    },
    close() {
      socket.connected = false;
      return socket;
    },
    disconnect() {
      socket.connected = false;
    },
  };
  return socket;
};
