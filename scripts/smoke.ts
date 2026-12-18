/**
 * Sorai end-to-end smoke test.
 * Requires the API, worker, Postgres, Redis and S3-compatible storage running.
 *   npx tsx scripts/smoke.ts
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  createDmSocket,
  createLiveSocket,
  createSoraiClient,
  type DmSocket,
  type LiveSocket,
  type SoraiClient,
} from '@sorai/api-client';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';
const WS_URL = process.env.WS_URL ?? API_URL;
const PASSWORD = 'Password123!';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let failures = 0;
const check = (condition: unknown, label: string) => {
  if (condition) {
    console.log(`  OK   ${label}`);
  } else {
    failures += 1;
    console.error(`  FAIL ${label}`);
  }
};

const login = async (identifier: string) => {
  const client = createSoraiClient({ baseUrl: API_URL, wsUrl: WS_URL });
  await client.login({ identifier, password: PASSWORD });
  return client;
};

const waitConnected = (socket: DmSocket | LiveSocket) =>
  socket.connected ? Promise.resolve() : waitForEvent(socket, 'connect');

const waitForEvent = <T>(socket: DmSocket | LiveSocket, event: string, timeout = 6000) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout menunggu ${event}`)), timeout);
    (socket as unknown as { once: (name: string, handler: (payload: T) => void) => void }).once(
      event,
      (payload: T) => {
        clearTimeout(timer);
        resolve(payload);
      },
    );
  });

const uploadAndWait = async (
  client: SoraiClient,
  filePath: string,
  mimeType: string,
  kind: 'IMAGE' | 'VIDEO',
) => {
  const bytes = readFileSync(filePath);
  const media = await client.uploadBlob({
    blob: new Blob([new Uint8Array(bytes)], { type: mimeType }),
    filename: path.basename(filePath),
    mimeType,
    kind,
    sizeBytes: bytes.byteLength,
  });
  let current = media;
  for (let attempt = 0; attempt < 90; attempt += 1) {
    if (current.status === 'READY' || current.status === 'FAILED') break;
    await sleep(1000);
    current = await client.getMedia(media.id);
  }
  return current;
};

const main = async () => {
  console.log(`\nSorai smoke test -> ${API_URL}\n`);

  const health = (await fetch(`${API_URL}/health`).then((response) => response.json())) as {
    status: string;
    services: { database: string; redis: string };
  };
  check(health.status === 'ok', 'health endpoint');
  check(health.services.database === 'up', 'PostgreSQL connected');
  check(health.services.redis === 'up', 'Redis connected');

  const rina = await login('rina@sorai.dev');
  const bagas = await login('bagas@sorai.dev');
  const andi = await login('andi@sorai.dev');

  const me = await rina.me();
  check(me.username === 'rina_visual', 'login + /auth/me');

  const forYou = await rina.getForYou();
  check(forYou.items.length > 0, `For You feed returns ${forYou.items.length} posts`);
  check(
    forYou.items.some((post) => post.author.username === 'rina_visual'),
    'feed contains seeded creator',
  );

  const trends = await rina.getTrends();
  check(trends.length > 0, `trending hashtags (${trends[0]?.tag ?? '-'})`);

  const search = await rina.search('fotografi');
  check(search.posts.length > 0 || search.hashtags.length > 0, 'unified search');

  const profile = await rina.getUser('rina_visual');
  check(profile.followerCount >= 3, 'profile follower count');

  const created = await rina.createPost({
    type: 'TEXT',
    content: `Smoke test ${Date.now()} #smoketest`,
    visibility: 'PUBLIC',
  });
  check(Boolean(created.id), 'create text post');

  const liked = await rina.likePost(created.id);
  check(liked.liked && liked.likeCount === 1, 'like post');
  const comment = await rina.createComment(created.id, 'Komentar smoke test');
  check(Boolean(comment.id), 'create comment');
  const bookmarked = await rina.bookmarkPost(created.id);
  check(bookmarked.bookmarked, 'bookmark post');
  await rina.unlikePost(created.id);
  await rina.unbookmarkPost(created.id);

  const walletBefore = await andi.getWallet();
  const topup = await andi.topup(100_000);
  check(topup.redirectUrl !== null, 'dev topup intent created');
  const walletAfter = await andi.getWallet();
  check(
    BigInt(walletAfter.balance) > BigInt(walletBefore.balance),
    `wallet credited (${walletBefore.balance} -> ${walletAfter.balance})`,
  );

  const bagasLong = (await bagas.getUserPosts('bagas_film')).items.find(
    (post) => post.type === 'LONG_VIDEO',
  );
  check(Boolean(bagasLong), 'seeded long video post');
  const tip = await andi.sendTip({
    receiverId: bagasLong!.author.id,
    amount: 5_000,
    message: 'Tip dari smoke test',
    postId: bagasLong!.id,
  });
  check(tip.amount === '5000', 'send tip');

  const conversation = await andi.createConversation(bagasLong!.author.id);
  check(Boolean(conversation.id), 'create DM conversation');
  const message = await andi.sendMessage(conversation.id, { content: 'Halo dari smoke test' });
  check(message.content === 'Halo dari smoke test', 'send DM over REST');

  const live = await rina.createLive({ title: `Smoke Live ${Date.now()}` });
  check(live.streamKey.startsWith('sorai_'), 'live stream key generated');
  check(live.hlsUrl.includes(live.streamKey), 'HLS playback URL points at stream key');

  const image = await uploadAndWait(rina, '/tmp/sorai-test.jpg', 'image/jpeg', 'IMAGE');
  check(image.status === 'READY', `image processed (${image.status})`);
  check(Boolean(image.url && image.thumbnailUrl), 'image URL + thumbnail generated');

  const video = await uploadAndWait(rina, '/tmp/sorai-test.mp4', 'video/mp4', 'VIDEO');
  check(video.status === 'READY', `video transcoded (${video.status})`);
  check(Boolean(video.hlsMasterUrl), 'HLS master playlist URL');
  check(
    (video.renditions?.length ?? 0) >= 1,
    `renditions: ${video.renditions.map((r) => r.resolution).join(', ')}`,
  );

  if (video.hlsMasterUrl) {
    const playlist = await fetch(video.hlsMasterUrl).then((response) => response.text());
    check(playlist.includes('#EXT-X-STREAM-INF'), 'master playlist is valid HLS');
  }

  const imagePost = await rina.createPost({
    type: 'IMAGE',
    content: 'Postingan gambar dari smoke test',
    visibility: 'PUBLIC',
    mediaIds: [image.id],
  });
  check(imagePost.media.length === 1, 'attach processed media to post');

  console.log('\n  Socket.IO checks');

  const rinaToken = (await rina.tokenStore.getAccessToken()) ?? '';
  const bagasToken = (await bagas.tokenStore.getAccessToken()) ?? '';
  const andiToken = (await andi.tokenStore.getAccessToken()) ?? '';

  const bagasSocket = createDmSocket({ url: WS_URL, token: bagasToken });
  const andiSocket = createDmSocket({ url: WS_URL, token: andiToken });
  await Promise.all([waitConnected(bagasSocket), waitConnected(andiSocket)]);
  await new Promise<void>((resolve, reject) => {
    andiSocket.emit('dm:join', conversation.id, (ack) =>
      ack?.ok ? resolve() : reject(new Error(ack?.error)),
    );
  });
  const received = waitForEvent<{ message: { content: string } }>(andiSocket, 'dm:message');
  await new Promise<void>((resolve, reject) => {
    bagasSocket.emit(
      'dm:send',
      { conversationId: conversation.id, content: 'Pesan realtime via socket', clientId: 'smoke-1' },
      (ack) => (ack?.ok ? resolve() : reject(new Error(ack?.error))),
    );
  });
  const dmEvent = await received;
  check(dmEvent.message.content === 'Pesan realtime via socket', 'DM delivered over WebSocket');

  const rinaLiveSocket = createLiveSocket({ url: WS_URL, token: rinaToken });
  const viewerLiveSocket = createLiveSocket({ url: WS_URL, token: andiToken });
  await Promise.all([waitConnected(rinaLiveSocket), waitConnected(viewerLiveSocket)]);
  const viewers = waitForEvent<{ viewerCount: number }>(viewerLiveSocket, 'live:viewers');
  await new Promise<void>((resolve, reject) => {
    viewerLiveSocket.emit('live:join', { liveStreamId: live.liveStream.id }, (ack) =>
      ack?.ok ? resolve() : reject(new Error(ack?.error)),
    );
  });
  const chatReceived = waitForEvent<{ content: string }>(viewerLiveSocket, 'live:chat');
  await new Promise<void>((resolve, reject) => {
    rinaLiveSocket.emit(
      'live:chat',
      { liveStreamId: live.liveStream.id, content: 'Halo penonton!' },
      (ack) => (ack?.ok ? resolve() : reject(new Error(ack?.error))),
    );
  });
  const chat = await chatReceived;
  check(chat.content === 'Halo penonton!', 'live chat delivered over WebSocket');
  const viewerState = await viewers;
  check(viewerState.viewerCount >= 1, `live viewer count = ${viewerState.viewerCount}`);

  for (const socket of [bagasSocket, andiSocket, rinaLiveSocket, viewerLiveSocket]) socket.close();

  console.log(`\n${failures === 0 ? 'SEMUA TES LULUS' : `${failures} TES GAGAL`}\n`);
  process.exit(failures === 0 ? 0 : 1);
};

main().catch((error) => {
  console.error('\nSmoke test gagal:', error);
  process.exit(1);
});
