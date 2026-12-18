import path from 'node:path';
import { config as loadEnv } from 'dotenv';
import { PrismaClient, type PostType } from '@prisma/client';
import bcrypt from 'bcryptjs';

loadEnv({ path: path.resolve(process.cwd(), '.env'), quiet: true });
loadEnv({ path: path.resolve(process.cwd(), '../../.env'), quiet: true });

const prisma = new PrismaClient();
const PASSWORD = 'Password123!';

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);
const image = (seed: string, width = 1080, height = 1350) =>
  `https://picsum.photos/seed/${seed}/${width}/${height}`;
const avatar = (seed: number) => `https://i.pravatar.cc/240?img=${seed}`;
const DEMO_HLS = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';

async function main() {
  console.log('Membersihkan data lama...');
  await prisma.$transaction([
    prisma.notification.deleteMany(),
    prisma.liveChatMessage.deleteMany(),
    prisma.tip.deleteMany(),
    prisma.payoutRequest.deleteMany(),
    prisma.userSubscription.deleteMany(),
    prisma.subscriptionTier.deleteMany(),
    prisma.transaction.deleteMany(),
    prisma.wallet.deleteMany(),
    prisma.message.deleteMany(),
    prisma.conversationParticipant.deleteMany(),
    prisma.conversation.deleteMany(),
    prisma.videoRendition.deleteMany(),
    prisma.mediaAsset.deleteMany(),
    prisma.pollVote.deleteMany(),
    prisma.pollOption.deleteMany(),
    prisma.poll.deleteMany(),
    prisma.postHashtag.deleteMany(),
    prisma.hashtag.deleteMany(),
    prisma.like.deleteMany(),
    prisma.bookmark.deleteMany(),
    prisma.comment.deleteMany(),
    prisma.liveStream.deleteMany(),
    prisma.post.deleteMany(),
    prisma.follow.deleteMany(),
    prisma.session.deleteMany(),
    prisma.profile.deleteMany(),
    prisma.user.deleteMany(),
  ]);

  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  const seedUser = async (input: {
    email: string;
    username: string;
    displayName: string;
    role: 'USER' | 'CREATOR' | 'ADMIN';
    bio: string;
    avatarSeed: number;
    bannerSeed: string;
    location: string;
    balance: number;
    lifetimeEarned?: number;
    isVerified?: boolean;
  }) =>
    prisma.user.create({
      data: {
        email: input.email,
        username: input.username,
        passwordHash,
        role: input.role,
        emailVerifiedAt: new Date(),
        profile: {
          create: {
            displayName: input.displayName,
            bio: input.bio,
            avatarUrl: avatar(input.avatarSeed),
            bannerUrl: image(input.bannerSeed, 1600, 500),
            location: input.location,
            isVerified: input.isVerified ?? false,
            isCreator: input.role !== 'USER',
          },
        },
        wallet: {
          create: {
            currency: 'IDR',
            balance: BigInt(input.balance),
            lifetimeEarned: BigInt(input.lifetimeEarned ?? 0),
          },
        },
      },
    });

  console.log('Membuat pengguna demo...');
  const admin = await seedUser({
    email: 'admin@sorai.dev',
    username: 'admin',
    displayName: 'Admin Sorai',
    role: 'ADMIN',
    bio: 'Menjaga ekosistem Sorai tetap sehat.',
    avatarSeed: 68,
    bannerSeed: 'sorai-admin-banner',
    location: 'Jakarta',
    balance: 0,
    isVerified: true,
  });
  const rina = await seedUser({
    email: 'rina@sorai.dev',
    username: 'rina_visual',
    displayName: 'Rina Prameswari',
    role: 'CREATOR',
    bio: 'Fotografer visual & storyteller. Berburu cahaya senja di seluruh Indonesia.',
    avatarSeed: 47,
    bannerSeed: 'sorai-rina-banner',
    location: 'Bandung',
    balance: 1_250_000,
    lifetimeEarned: 8_400_000,
    isVerified: true,
  });
  const bagas = await seedUser({
    email: 'bagas@sorai.dev',
    username: 'bagas_film',
    displayName: 'Bagas Aditama',
    role: 'CREATOR',
    bio: 'Filmmaker independen. Shorts tiap Selasa, film panjang tiap bulan.',
    avatarSeed: 12,
    bannerSeed: 'sorai-bagas-banner',
    location: 'Yogyakarta',
    balance: 640_000,
    lifetimeEarned: 5_100_000,
    isVerified: true,
  });
  const dewi = await seedUser({
    email: 'dewi@sorai.dev',
    username: 'dewi_musik',
    displayName: 'Dewi Larasati',
    role: 'CREATOR',
    bio: 'Penyanyi & penulis lagu. Live akustik setiap Jumat malam.',
    avatarSeed: 32,
    bannerSeed: 'sorai-dewi-banner',
    location: 'Surabaya',
    balance: 320_000,
    lifetimeEarned: 2_200_000,
  });
  const sari = await seedUser({
    email: 'sari@sorai.dev',
    username: 'sari_kuliner',
    displayName: 'Sari Wulandari',
    role: 'CREATOR',
    bio: 'Kuliner rumahan Nusantara. Resep simpel, rasa juara.',
    avatarSeed: 5,
    bannerSeed: 'sorai-sari-banner',
    location: 'Semarang',
    balance: 150_000,
    lifetimeEarned: 900_000,
  });
  const andi = await seedUser({
    email: 'andi@sorai.dev',
    username: 'andi_nonton',
    displayName: 'Andi Pratama',
    role: 'USER',
    bio: 'Penonton setia. Suka film, kopi, dan live musik.',
    avatarSeed: 15,
    bannerSeed: 'sorai-andi-banner',
    location: 'Jakarta',
    balance: 500_000,
  });
  const budi = await seedUser({
    email: 'budi@sorai.dev',
    username: 'budi_tech',
    displayName: 'Budi Santoso',
    role: 'USER',
    bio: 'Engineer yang hobi ngoprek dan nonton dokumenter.',
    avatarSeed: 60,
    bannerSeed: 'sorai-budi-banner',
    location: 'Tangerang',
    balance: 250_000,
  });
  void admin;

  const followPairs: Array<[string, string]> = [
    [andi.id, rina.id],
    [andi.id, bagas.id],
    [andi.id, dewi.id],
    [budi.id, rina.id],
    [budi.id, bagas.id],
    [sari.id, rina.id],
    [rina.id, bagas.id],
    [bagas.id, rina.id],
    [dewi.id, rina.id],
    [rina.id, dewi.id],
  ];
  await prisma.follow.createMany({
    data: followPairs.map(([followerId, followingId]) => ({ followerId, followingId })),
  });
  for (const [followerId, followingId] of followPairs) {
    await prisma.profile.update({
      where: { userId: followerId },
      data: { followingCount: { increment: 1 } },
    });
    await prisma.profile.update({
      where: { userId: followingId },
      data: { followerCount: { increment: 1 } },
    });
  }

  const createPost = async (input: {
    authorId: string;
    type: PostType;
    content?: string;
    title?: string;
    description?: string;
    visibility?: 'PUBLIC' | 'FOLLOWERS' | 'SUBSCRIBERS';
    isPremium?: boolean;
    createdAt: Date;
    media?: Array<{
      kind: 'IMAGE' | 'VIDEO';
      url: string;
      thumbnailUrl?: string;
      hlsMasterUrl?: string;
      width?: number;
      height?: number;
      durationSec?: number;
    }>;
    poll?: { question: string; options: string[]; totalVotes: number };
    hashtags?: string[];
    replyToId?: string;
    quoteOfId?: string;
  }) => {
    const post = await prisma.post.create({
      data: {
        authorId: input.authorId,
        type: input.type,
        content: input.content,
        title: input.title,
        description: input.description,
        visibility: input.visibility ?? 'PUBLIC',
        isPremium: input.isPremium ?? input.visibility === 'SUBSCRIBERS',
        createdAt: input.createdAt,
        replyToId: input.replyToId,
        quoteOfId: input.quoteOfId,
        media: input.media
          ? {
              create: input.media.map((media, index) => ({
                ownerId: input.authorId,
                kind: media.kind,
                status: 'READY',
                storageKey: `seed/${input.authorId}/${index}`,
                bucket: 'sorai-media',
                url: media.url,
                thumbnailUrl: media.thumbnailUrl ?? media.url,
                hlsMasterUrl: media.hlsMasterUrl,
                mimeType: media.kind === 'VIDEO' ? 'video/mp4' : 'image/jpeg',
                width: media.width,
                height: media.height,
                durationSec: media.durationSec,
                position: index,
              })),
            }
          : undefined,
        poll: input.poll
          ? {
              create: {
                question: input.poll.question,
                totalVotes: input.poll.totalVotes,
                endsAt: new Date(Date.now() + 2 * 86_400_000),
                options: {
                  create: input.poll.options.map((label, index) => ({
                    label,
                    position: index,
                    voteCount: Math.round(input.poll!.totalVotes / input.poll!.options.length),
                  })),
                },
              },
            }
          : undefined,
      },
    });

    for (const tag of input.hashtags ?? []) {
      const hashtag = await prisma.hashtag.upsert({
        where: { tag },
        update: { postCount: { increment: 1 }, lastUsedAt: input.createdAt },
        create: { tag, postCount: 1, lastUsedAt: input.createdAt },
      });
      await prisma.postHashtag.create({ data: { postId: post.id, hashtagId: hashtag.id } });
    }
    await prisma.profile.update({
      where: { userId: input.authorId },
      data: { postCount: { increment: 1 } },
    });
    return post;
  };

  console.log('Membuat konten...');
  const rinaCarousel = await createPost({
    authorId: rina.id,
    type: 'IMAGE',
    content:
      'Senja di Ciwidey selalu punya cara sendiri untuk membuatku berhenti sejenak. Geser untuk lihat 4 bingkai terakhir. #fotografi #senja #bandung',
    createdAt: hoursAgo(2),
    hashtags: ['fotografi', 'senja', 'bandung'],
    media: [1, 2, 3, 4].map((index) => ({
      kind: 'IMAGE' as const,
      url: image(`sorai-senja-${index}`),
      width: 1080,
      height: 1350,
    })),
  });

  const bagasShort = await createPost({
    authorId: bagas.id,
    type: 'SHORT_VIDEO',
    content: '60 detik: cara aku menyiapkan shot sinematik cuma pakai HP. #filmmaking #shorts',
    createdAt: hoursAgo(5),
    hashtags: ['filmmaking', 'shorts'],
    media: [
      {
        kind: 'VIDEO',
        url: DEMO_HLS,
        hlsMasterUrl: DEMO_HLS,
        thumbnailUrl: image('sorai-short-thumb', 720, 1280),
        width: 720,
        height: 1280,
        durationSec: 62,
      },
    ],
  });

  const dewiPoll = await createPost({
    authorId: dewi.id,
    type: 'TEXT',
    content:
      'Setlist live akustik Jumat ini: pilih mana yang mau dibawakan lebih dulu? #musik #live',
    createdAt: hoursAgo(8),
    hashtags: ['musik', 'live'],
    poll: {
      question: 'Lagu pembuka live Jumat?',
      options: ['Rindu Senja', 'Kota Tanpa Lampu', 'Pulang'],
      totalVotes: 128,
    },
  });

  const rinaThread = await createPost({
    authorId: rina.id,
    type: 'TEXT',
    content:
      'Utas kecil tentang kenapa aku selalu memotret di jam 17.30. Cahayanya lembut, bayangannya panjang, dan orang-orang terlihat lebih jujur. #fotografi',
    createdAt: hoursAgo(11),
    hashtags: ['fotografi'],
  });
  await createPost({
    authorId: rina.id,
    type: 'TEXT',
    content:
      'Coba bandingkan dengan jam 12 siang: kontras keras, ekspresi kaku. Coba sendiri dan tag aku ya. #tipsfoto',
    createdAt: hoursAgo(10),
    hashtags: ['tipsfoto'],
    replyToId: rinaThread.id,
  });
  await prisma.post.update({
    where: { id: rinaThread.id },
    data: { commentCount: { increment: 1 } },
  });

  const bagasLong = await createPost({
    authorId: bagas.id,
    type: 'LONG_VIDEO',
    title: 'Di Balik Layar: Film Pendek "Pulang" (Full Documentary)',
    description:
      'Perjalanan 3 bulan produksi film pendek Pulang, dari riset lokasi di Yogyakarta sampai color grading. Ada sesi tanya jawab di menit 18.',
    content: 'Dokumenter produksi film pendek terbaru kami. Selamat menonton!',
    createdAt: hoursAgo(20),
    hashtags: ['filmmaking', 'dokumenter'],
    media: [
      {
        kind: 'VIDEO',
        url: DEMO_HLS,
        hlsMasterUrl: DEMO_HLS,
        thumbnailUrl: image('sorai-long-thumb', 1280, 720),
        width: 1920,
        height: 1080,
        durationSec: 1_284,
      },
    ],
  });

  const sariFood = await createPost({
    authorId: sari.id,
    type: 'IMAGE',
    content: 'Soto ayam kampung dengan kuah kuning bening. Resep lengkap di komentar ya! #kuliner #resep',
    createdAt: hoursAgo(26),
    hashtags: ['kuliner', 'resep'],
    media: [
      {
        kind: 'IMAGE',
        url: image('sorai-soto', 1080, 1080),
        width: 1080,
        height: 1080,
      },
    ],
  });

  const andiText = await createPost({
    authorId: andi.id,
    type: 'TEXT',
    content:
      'Baru selesai nonton dokumenter Pulang. Bagian color grading-nya bikin merinding. @bagas_film keren banget!',
    createdAt: hoursAgo(30),
  });

  const rinaPremium = await createPost({
    authorId: rina.id,
    type: 'IMAGE',
    content:
      'Lightroom preset "Golden Hour" + 12 foto RAW eksklusif untuk member VIP. Terima kasih sudah mendukung!',
    visibility: 'SUBSCRIBERS',
    isPremium: true,
    createdAt: hoursAgo(36),
    media: [
      {
        kind: 'IMAGE',
        url: image('sorai-premium'),
        width: 1080,
        height: 1350,
      },
    ],
  });

  const bagasQuote = await createPost({
    authorId: bagas.id,
    type: 'TEXT',
    content: 'Setuju banget. Cahaya itu soal timing, bukan gear.',
    createdAt: hoursAgo(9),
    hashtags: ['filmmaking'],
    quoteOfId: rinaThread.id,
  });

  console.log('Membuat komentar, like, bookmark...');
  const comment1 = await prisma.comment.create({
    data: {
      postId: rinaCarousel.id,
      authorId: andi.id,
      content: 'Frame ketiga juara! Tone warnanya hangat banget.',
      createdAt: hoursAgo(1),
      likeCount: 2,
    },
  });
  await prisma.comment.create({
    data: {
      postId: rinaCarousel.id,
      authorId: rina.id,
      parentId: comment1.id,
      content: 'Makasih Andi! Itu diambil pas matahari baru turun 5 menit.',
      createdAt: hoursAgo(1),
    },
  });
  await prisma.comment.create({
    data: {
      postId: dewiPoll.id,
      authorId: sari.id,
      content: 'Rindu Senja dong!',
      createdAt: hoursAgo(6),
    },
  });
  await prisma.comment.create({
    data: {
      postId: bagasLong.id,
      authorId: budi.id,
      content: 'Sesi color grading-nya sangat detail. Ditunggu filmnya!',
      createdAt: hoursAgo(12),
      likeCount: 2,
    },
  });

  const likePairs: Array<[string, string]> = [
    [andi.id, rinaCarousel.id],
    [budi.id, rinaCarousel.id],
    [dewi.id, rinaCarousel.id],
    [sari.id, rinaCarousel.id],
    [andi.id, bagasShort.id],
    [budi.id, bagasShort.id],
    [rina.id, bagasShort.id],
    [andi.id, dewiPoll.id],
    [sari.id, dewiPoll.id],
    [budi.id, bagasLong.id],
    [andi.id, bagasLong.id],
    [rina.id, bagasLong.id],
    [andi.id, sariFood.id],
    [rina.id, andiText.id],
    [bagas.id, andiText.id],
    [andi.id, rinaPremium.id],
    [budi.id, rinaPremium.id],
    [budi.id, bagasQuote.id],
  ];
  await prisma.like.createMany({
    data: likePairs.map(([userId, postId]) => ({ userId, postId })),
  });
  const likeCounts = new Map<string, number>();
  for (const [, postId] of likePairs) likeCounts.set(postId, (likeCounts.get(postId) ?? 0) + 1);
  for (const [postId, count] of likeCounts) {
    await prisma.post.update({ where: { id: postId }, data: { likeCount: count } });
  }
  await prisma.like.createMany({
    data: [
      { userId: rina.id, commentId: comment1.id },
      { userId: budi.id, commentId: comment1.id },
    ],
  });

  const bookmarkPairs: Array<[string, string]> = [
    [andi.id, rinaCarousel.id],
    [andi.id, bagasLong.id],
    [budi.id, bagasLong.id],
    [sari.id, rinaCarousel.id],
  ];
  await prisma.bookmark.createMany({
    data: bookmarkPairs.map(([userId, postId]) => ({ userId, postId })),
  });
  const bookmarkCounts = new Map<string, number>();
  for (const [, postId] of bookmarkPairs) {
    bookmarkCounts.set(postId, (bookmarkCounts.get(postId) ?? 0) + 1);
  }
  for (const [postId, count] of bookmarkCounts) {
    await prisma.post.update({ where: { id: postId }, data: { bookmarkCount: count } });
  }

  await prisma.post.update({
    where: { id: rinaCarousel.id },
    data: { commentCount: 2, viewCount: 1_240 },
  });
  await prisma.post.update({ where: { id: bagasShort.id }, data: { viewCount: 8_900 } });
  await prisma.post.update({
    where: { id: bagasLong.id },
    data: { viewCount: 15_600, commentCount: 1 },
  });
  await prisma.post.update({
    where: { id: dewiPoll.id },
    data: { viewCount: 620, commentCount: 1 },
  });
  await prisma.post.update({ where: { id: sariFood.id }, data: { viewCount: 480 } });
  await prisma.post.update({ where: { id: rinaPremium.id }, data: { viewCount: 310 } });

  console.log('Membuat tier langganan, tip, transaksi...');
  const rinaFan = await prisma.subscriptionTier.create({
    data: {
      creatorId: rina.id,
      name: 'Fan Fotografi',
      description: 'Dukung karya mingguan dan dapat behind the scene.',
      priceAmount: 25_000n,
      benefits: ['Preset Lightroom bulanan', 'Behind the scene', 'Badge Fan'],
      badgeLabel: 'Fan',
      badgeColor: '#38bdf8',
    },
  });
  await prisma.subscriptionTier.create({
    data: {
      creatorId: rina.id,
      name: 'VIP Golden Hour',
      description: 'Akses penuh ke semua konten eksklusif dan sesi tanya jawab.',
      priceAmount: 75_000n,
      benefits: ['Semua benefit Fan', '12 foto RAW per bulan', 'Sesi Q&A bulanan', 'Badge VIP'],
      badgeLabel: 'VIP',
      badgeColor: '#f59e0b',
    },
  });
  const bagasDirector = await prisma.subscriptionTier.create({
    data: {
      creatorId: bagas.id,
      name: 'Sutradara Muda',
      description: 'Bedah naskah dan storyboard eksklusif.',
      priceAmount: 50_000n,
      benefits: ['Bedah naskah bulanan', 'Template storyboard', 'Badge Sutradara'],
      badgeLabel: 'Sutradara',
      badgeColor: '#a855f7',
    },
  });

  await prisma.userSubscription.create({
    data: {
      subscriberId: andi.id,
      tierId: rinaFan.id,
      status: 'ACTIVE',
      currentPeriodStart: daysAgo(4),
      currentPeriodEnd: new Date(Date.now() + 26 * 86_400_000),
    },
  });
  await prisma.userSubscription.create({
    data: {
      subscriberId: sari.id,
      tierId: bagasDirector.id,
      status: 'ACTIVE',
      currentPeriodStart: daysAgo(10),
      currentPeriodEnd: new Date(Date.now() + 20 * 86_400_000),
    },
  });

  await prisma.tip.create({
    data: {
      senderId: andi.id,
      receiverId: rina.id,
      postId: rinaCarousel.id,
      amount: 50_000n,
      message: 'Karyanya selalu bikin tenang. Semangat terus!',
      createdAt: hoursAgo(1),
    },
  });
  await prisma.tip.create({
    data: {
      senderId: budi.id,
      receiverId: bagas.id,
      postId: bagasLong.id,
      amount: 100_000n,
      message: 'Dokumenter terbaik yang aku tonton bulan ini.',
      createdAt: hoursAgo(10),
    },
  });
  await prisma.post.update({
    where: { id: rinaCarousel.id },
    data: { tipTotal: 50_000n },
  });
  await prisma.post.update({ where: { id: bagasLong.id }, data: { tipTotal: 100_000n } });

  const andiWallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: andi.id } });
  const rinaWallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: rina.id } });
  const bagasWallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: bagas.id } });
  await prisma.transaction.createMany({
    data: [
      {
        walletId: andiWallet.id,
        userId: andi.id,
        type: 'TOPUP',
        status: 'SUCCESS',
        amount: 500_000n,
        currency: 'IDR',
        provider: 'MIDTRANS',
        externalId: 'TOPUP-SEED-ANDI',
        description: 'Top up saldo Sorai',
        createdAt: daysAgo(7),
        settledAt: daysAgo(7),
      },
      {
        walletId: rinaWallet.id,
        userId: rina.id,
        type: 'EARNING',
        status: 'SUCCESS',
        amount: 45_000n,
        fee: 5_000n,
        currency: 'IDR',
        provider: 'INTERNAL',
        description: 'Pendapatan tip dari @andi_nonton',
        createdAt: hoursAgo(1),
        settledAt: hoursAgo(1),
      },
      {
        walletId: rinaWallet.id,
        userId: rina.id,
        type: 'EARNING',
        status: 'SUCCESS',
        amount: 22_500n,
        fee: 2_500n,
        currency: 'IDR',
        provider: 'INTERNAL',
        description: 'Pendapatan langganan Fan Fotografi',
        createdAt: daysAgo(4),
        settledAt: daysAgo(4),
      },
      {
        walletId: bagasWallet.id,
        userId: bagas.id,
        type: 'PAYOUT',
        status: 'SUCCESS',
        amount: 300_000n,
        currency: 'IDR',
        provider: 'INTERNAL',
        description: 'Penarikan ke BCA ****8891',
        createdAt: daysAgo(3),
        settledAt: daysAgo(2),
      },
    ],
  });

  console.log('Membuat siaran langsung demo...');
  const livePost = await createPost({
    authorId: dewi.id,
    type: 'LIVE_STREAM',
    title: 'Live Akustik Jumat: Rindu Senja',
    content: 'Live akustik Jumat malam. Request lagu di chat ya!',
    createdAt: hoursAgo(3),
  });
  const live = await prisma.liveStream.create({
    data: {
      hostId: dewi.id,
      postId: livePost.id,
      title: 'Live Akustik Jumat: Rindu Senja',
      description: 'Live akustik Jumat malam. Request lagu di chat ya!',
      streamKey: 'sorai_demo_live_key',
      playbackUrl: 'http://localhost:8888/sorai_demo_live_key/index.m3u8',
      thumbnailUrl: image('sorai-live-thumb', 1280, 720),
      status: 'SCHEDULED',
      scheduledAt: new Date(Date.now() + 3 * 3_600_000),
    },
  });
  await prisma.liveChatMessage.createMany({
    data: [
      {
        liveStreamId: live.id,
        userId: andi.id,
        content: 'Hadir! Request Rindu Senja dong kak',
        createdAt: hoursAgo(2),
      },
      {
        liveStreamId: live.id,
        userId: budi.id,
        content: 'Siap nonton sambil kerja.',
        createdAt: hoursAgo(2),
      },
    ],
  });

  console.log('Membuat percakapan DM...');
  const conversation = await prisma.conversation.create({
    data: {
      type: 'DIRECT',
      createdById: andi.id,
      lastMessageAt: hoursAgo(1),
      participants: { create: [{ userId: andi.id }, { userId: rina.id }] },
    },
  });
  await prisma.message.createMany({
    data: [
      {
        conversationId: conversation.id,
        senderId: andi.id,
        type: 'TEXT',
        content: 'Kak, preset Golden Hour masih tersedia untuk member Fan?',
        createdAt: hoursAgo(2),
        readAt: hoursAgo(2),
      },
      {
        conversationId: conversation.id,
        senderId: rina.id,
        type: 'TEXT',
        content: 'Masih dong! Sudah aku kirim link-nya di post khusus member ya',
        createdAt: hoursAgo(1),
      },
    ],
  });
  await prisma.message.create({
    data: {
      conversationId: conversation.id,
      senderId: andi.id,
      type: 'POST_SHARE',
      content: 'Yang ini maksudnya?',
      sharedPostId: rinaPremium.id,
      createdAt: hoursAgo(1),
    },
  });

  const conversation2 = await prisma.conversation.create({
    data: {
      type: 'DIRECT',
      createdById: budi.id,
      lastMessageAt: hoursAgo(5),
      participants: { create: [{ userId: budi.id }, { userId: bagas.id }] },
    },
  });
  await prisma.message.create({
    data: {
      conversationId: conversation2.id,
      senderId: budi.id,
      type: 'TEXT',
      content: 'Bang, sesi color grading di dokumenter itu pakai LUT apa?',
      createdAt: hoursAgo(5),
    },
  });

  await prisma.notification.createMany({
    data: [
      {
        userId: rina.id,
        actorId: andi.id,
        type: 'TIP',
        message: '@andi_nonton mengirim tip Rp50.000',
        postId: rinaCarousel.id,
        createdAt: hoursAgo(1),
      },
      {
        userId: rina.id,
        actorId: sari.id,
        type: 'FOLLOW',
        message: '@sari_kuliner mulai mengikuti Anda',
        createdAt: hoursAgo(3),
      },
      {
        userId: rina.id,
        actorId: budi.id,
        type: 'LIKE',
        message: '@budi_tech menyukai postingan Anda',
        postId: rinaCarousel.id,
        createdAt: hoursAgo(4),
      },
      {
        userId: bagas.id,
        actorId: andi.id,
        type: 'COMMENT',
        message: '@andi_nonton mengomentari postingan Anda',
        postId: bagasLong.id,
        createdAt: hoursAgo(12),
      },
    ],
  });

  console.log('\nSeed selesai!');
  console.log('----------------------------------------------');
  console.log(`Semua akun memakai password: ${PASSWORD}`);
  console.log('  Admin    : admin@sorai.dev');
  console.log('  Kreator  : rina@sorai.dev');
  console.log('  Kreator  : bagas@sorai.dev');
  console.log('  Kreator  : dewi@sorai.dev');
  console.log('  Penonton : andi@sorai.dev');
  console.log('----------------------------------------------');
  console.log('Live demo stream key: sorai_demo_live_key');
  console.log('  RTMP : rtmp://localhost:1935');
  console.log('  HLS  : http://localhost:8888/sorai_demo_live_key/index.m3u8');
  console.log('----------------------------------------------');
}

main()
  .catch((error) => {
    console.error('Seed gagal:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
