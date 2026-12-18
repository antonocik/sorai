import * as React from 'react';
import {
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { ConversationDTO, PostDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Avatar, Badge, Button, Input, compact, formatRupiah, timeAgo } from './ui';
import { VideoPlayer } from './VideoPlayer';
import { cn } from './cn';

const GIFT_AMOUNTS = [5_000, 10_000, 25_000, 50_000, 100_000];
const SCREEN_WIDTH = Dimensions.get('window').width;

const RichText = ({ text }: { text: string }) => {
  const router = useRouter();
  return (
    <Text className="mt-2 text-[15px] leading-6 text-foreground">
      {text.split(/(\s+)/).map((token, index) => {
        if (/^#[\w]+$/.test(token)) {
          return (
            <Text
              key={index}
              className="font-semibold text-primary"
              onPress={() => router.push(`/explore?q=${encodeURIComponent(token.slice(1))}`)}
            >
              {token}
            </Text>
          );
        }
        if (/^@[\w.]+$/.test(token)) {
          return (
            <Text
              key={index}
              className="font-semibold text-sky-400"
              onPress={() => router.push(`/user/${token.slice(1)}`)}
            >
              {token}
            </Text>
          );
        }
        return <Text key={index}>{token}</Text>;
      })}
    </Text>
  );
};

const TipModal = ({
  visible,
  post,
  onClose,
}: {
  visible: boolean;
  post: PostDTO;
  onClose: () => void;
}) => {
  const { user } = useAuth();
  const [amount, setAmount] = React.useState(10_000);
  const [message, setMessage] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [status, setStatus] = React.useState<string | null>(null);

  const send = async () => {
    if (!user) {
      setStatus('Masuk dulu untuk mengirim hadiah');
      return;
    }
    setSending(true);
    setStatus(null);
    try {
      await api.sendTip({ receiverId: post.author.id, postId: post.id, amount, message });
      setStatus(`Hadiah ${formatRupiah(amount)} terkirim!`);
      setMessage('');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Gagal mengirim hadiah');
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 justify-end bg-black/70" onPress={onClose}>
        <Pressable className="rounded-t-3xl border border-border bg-surface p-5" onPress={() => undefined}>
          <Text className="text-lg font-extrabold text-foreground">
            Kirim hadiah ke {post.author.displayName}
          </Text>
          <View className="mt-4 flex-row flex-wrap gap-2">
            {GIFT_AMOUNTS.map((value) => (
              <Pressable
                key={value}
                onPress={() => setAmount(value)}
                className={cn(
                  'rounded-full border px-3 py-2',
                  amount === value ? 'border-primary bg-primary/15' : 'border-border',
                )}
              >
                <Text className={cn('text-xs font-bold', amount === value ? 'text-primary' : 'text-foreground')}>
                  {formatRupiah(value)}
                </Text>
              </Pressable>
            ))}
          </View>
          <View className="mt-3">
            <Input
              placeholder="Pesan singkat (opsional)"
              value={message}
              maxLength={140}
              onChangeText={setMessage}
            />
          </View>
          {status ? <Text className="mt-2 text-xs text-muted">{status}</Text> : null}
          <View className="mt-4">
            <Button
              label={`Kirim ${formatRupiah(amount)}`}
              onPress={() => void send()}
              loading={sending}
              icon="gift"
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const ShareModal = ({
  visible,
  post,
  onClose,
}: {
  visible: boolean;
  post: PostDTO;
  onClose: () => void;
}) => {
  const { user } = useAuth();
  const [conversations, setConversations] = React.useState<ConversationDTO[]>([]);
  const [status, setStatus] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!visible || !user) return;
    api
      .listConversations()
      .then(setConversations)
      .catch(() => setConversations([]));
  }, [visible, user]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 justify-end bg-black/70" onPress={onClose}>
        <Pressable className="max-h-[70%] rounded-t-3xl border border-border bg-surface p-5" onPress={() => undefined}>
          <Text className="text-lg font-extrabold text-foreground">Bagikan ke DM</Text>
          {status ? <Text className="mt-1 text-xs text-muted">{status}</Text> : null}
          <ScrollView className="mt-3">
            {conversations.length === 0 ? (
              <Text className="py-6 text-center text-xs text-muted">Belum ada percakapan.</Text>
            ) : (
              conversations.map((conversation) => {
                const other =
                  conversation.participants.find((participant) => participant.id !== user?.id) ??
                  conversation.participants[0];
                return (
                  <Pressable
                    key={conversation.id}
                    className="flex-row items-center gap-3 rounded-xl px-2 py-2 active:bg-elevated"
                    onPress={async () => {
                      try {
                        await api.sendMessage(conversation.id, {
                          sharedPostId: post.id,
                          type: 'POST_SHARE',
                        });
                        setStatus('Postingan dikirim ke DM');
                      } catch (error) {
                        setStatus(error instanceof Error ? error.message : 'Gagal membagikan');
                      }
                    }}
                  >
                    <Avatar uri={other?.avatarUrl} name={other?.displayName ?? 'Pengguna'} size={36} />
                    <View className="flex-1">
                      <Text className="text-sm font-semibold text-foreground">
                        {other?.displayName ?? 'Pengguna'}
                      </Text>
                      <Text className="text-[11px] text-muted">@{other?.username}</Text>
                    </View>
                    <Ionicons name="send" size={16} color="#9b9aa3" />
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

export const PostCard = ({
  post: initialPost,
  onUpdate,
}: {
  post: PostDTO;
  onUpdate?: (post: PostDTO) => void;
}) => {
  const router = useRouter();
  const { user } = useAuth();
  const [post, setPost] = React.useState(initialPost);
  const [tipOpen, setTipOpen] = React.useState(false);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [activeImage, setActiveImage] = React.useState(0);

  React.useEffect(() => setPost(initialPost), [initialPost]);

  const target = post.repostOf ?? post;
  const author = target.author;

  const commit = (updated: PostDTO) => {
    const next = post.repostOf ? { ...post, repostOf: updated } : updated;
    setPost(next);
    onUpdate?.(next);
  };

  const act = async (action: 'like' | 'bookmark' | 'repost') => {
    if (!user || busy) return;
    setBusy(true);
    try {
      if (action === 'like') {
        const result = target.viewer.liked
          ? await api.unlikePost(target.id)
          : await api.likePost(target.id);
        commit({
          ...target,
          viewer: { ...target.viewer, liked: result.liked },
          counts: { ...target.counts, likes: result.likeCount },
        });
      } else if (action === 'bookmark') {
        const result = target.viewer.bookmarked
          ? await api.unbookmarkPost(target.id)
          : await api.bookmarkPost(target.id);
        commit({
          ...target,
          viewer: { ...target.viewer, bookmarked: result.bookmarked },
          counts: { ...target.counts, bookmarks: result.bookmarkCount },
        });
      } else {
        await api.repost(target.id);
        commit({ ...target, counts: { ...target.counts, reposts: target.counts.reposts + 1 } });
      }
    } catch {
      // keep UI stable; errors surface on the detail screen
    } finally {
      setBusy(false);
    }
  };

  const media = target.media;
  const video = media.find((item) => item.kind === 'VIDEO');
  const images = media.filter((item) => item.kind === 'IMAGE');
  const carouselWidth = SCREEN_WIDTH - 32;

  return (
    <View className="border-b border-border px-4 py-4">
      {post.repostOf ? (
        <View className="mb-2 flex-row items-center gap-1 pl-11">
          <Ionicons name="repeat" size={12} color="#9b9aa3" />
          <Text className="text-[11px] text-muted">{post.author.displayName} merepost</Text>
        </View>
      ) : null}

      <View className="flex-row gap-3">
        <Pressable onPress={() => router.push(`/user/${author.username}`)}>
          <Avatar uri={author.avatarUrl} name={author.displayName} size={44} />
        </Pressable>
        <View className="flex-1">
          <View className="flex-row flex-wrap items-center gap-x-1.5">
            <Text
              className="text-sm font-bold text-foreground"
              onPress={() => router.push(`/user/${author.username}`)}
            >
              {author.displayName}
            </Text>
            {author.isVerified ? <Ionicons name="checkmark-circle" size={14} color="#38bdf8" /> : null}
            {author.isCreator ? <Badge label="Kreator" /> : null}
            <Text className="text-xs text-muted">@{author.username}</Text>
            <Text className="text-xs text-muted">· {timeAgo(target.createdAt)}</Text>
          </View>

          {target.liveStream ? (
            <Pressable
              onPress={() => router.push(`/live/${target.liveStream!.id}`)}
              className="mt-2 flex-row items-center justify-between rounded-xl border border-live/40 bg-live/10 px-3 py-2"
            >
              <View className="flex-row items-center gap-2">
                <View className="h-2 w-2 rounded-full bg-live" />
                <Text className="text-xs font-bold text-foreground">
                  {target.liveStream.isLive ? 'Sedang LIVE' : 'Siaran terjadwal'}
                </Text>
              </View>
              <Text className="text-[11px] text-muted">{compact(target.liveStream.viewerCount)} penonton</Text>
            </Pressable>
          ) : null}

          {target.title ? (
            <Text
              className="mt-2 text-base font-bold text-foreground"
              onPress={() => router.push(`/post/${target.id}`)}
            >
              {target.title}
            </Text>
          ) : null}

          {target.content && target.viewer.canView ? <RichText text={target.content} /> : null}

          {!target.viewer.canView ? (
            <View className="mt-3 flex-row items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-3">
              <Ionicons name="lock-closed" size={18} color="#f59e0b" />
              <View className="flex-1">
                <Text className="text-sm font-bold text-foreground">Konten khusus pelanggan</Text>
                <Text className="text-[11px] text-muted">
                  Berlangganan {author.displayName} untuk membuka.
                </Text>
              </View>
              <Button
                label="Langganan"
                size="sm"
                onPress={() => router.push(`/user/${author.username}`)}
              />
            </View>
          ) : null}

          {target.viewer.canView && video ? (
            <VideoPlayer
              uri={video.hlsMasterUrl ?? video.url ?? ''}
              aspectRatio={
                (video.width ?? 16) < (video.height ?? 9) ? 9 / 16 : 16 / 9
              }
              loop={(video.height ?? 0) > (video.width ?? 0)}
            />
          ) : null}

          {target.viewer.canView && !video && images.length > 0 ? (
            <View className="mt-3">
              {images.length === 1 ? (
                <View className="overflow-hidden rounded-2xl border border-border">
                  <Image
                    source={{ uri: images[0]!.url ?? '' }}
                    style={{ width: '100%', aspectRatio: 4 / 5 }}
                    contentFit="cover"
                    transition={200}
                  />
                </View>
              ) : (
                <>
                  <ScrollView
                    horizontal
                    pagingEnabled
                    showsHorizontalScrollIndicator={false}
                    onMomentumScrollEnd={(event) =>
                      setActiveImage(Math.round(event.nativeEvent.contentOffset.x / carouselWidth))
                    }
                    className="rounded-2xl border border-border"
                  >
                    {images.map((item) => (
                      <Image
                        key={item.id}
                        source={{ uri: item.url ?? '' }}
                        style={{ width: carouselWidth, aspectRatio: 4 / 5 }}
                        contentFit="cover"
                        transition={200}
                      />
                    ))}
                  </ScrollView>
                  <View className="mt-2 flex-row justify-center gap-1">
                    {images.map((item, index) => (
                      <View
                        key={item.id}
                        className={cn(
                          'h-1.5 rounded-full',
                          index === activeImage ? 'w-4 bg-foreground' : 'w-1.5 bg-muted/40',
                        )}
                      />
                    ))}
                  </View>
                </>
              )}
            </View>
          ) : null}

          {target.poll && target.viewer.canView ? (
            <View className="mt-3 gap-2 rounded-2xl border border-border bg-elevated/60 p-3">
              <Text className="text-sm font-bold text-foreground">{target.poll.question}</Text>
              {target.poll.options.map((option) => {
                const percent = target.poll!.totalVotes
                  ? Math.round((option.voteCount / target.poll!.totalVotes) * 100)
                  : 0;
                const selected = target.poll!.votedOptionId === option.id;
                return (
                  <Pressable
                    key={option.id}
                    disabled={Boolean(target.poll!.votedOptionId) || !user}
                    onPress={async () => {
                      try {
                        commit(await api.vote(target.id, option.id));
                      } catch {
                        // ignore
                      }
                    }}
                    className={cn(
                      'rounded-xl border px-3 py-2',
                      selected ? 'border-primary bg-primary/15' : 'border-border',
                    )}
                  >
                    <View className="flex-row items-center justify-between">
                      <Text className="text-xs font-semibold text-foreground">{option.label}</Text>
                      {target.poll!.votedOptionId ? (
                        <Text className="text-[11px] text-muted">{percent}%</Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
              <Text className="text-[11px] text-muted">{compact(target.poll.totalVotes)} suara</Text>
            </View>
          ) : null}

          {target.quoteOf ? (
            <Pressable
              onPress={() => router.push(`/post/${target.quoteOf!.id}`)}
              className="mt-3 rounded-xl border border-border bg-elevated/40 p-3"
            >
              <Text className="text-xs font-bold text-foreground">
                @{target.quoteOf.author.username}
              </Text>
              <Text className="mt-1 text-xs text-muted" numberOfLines={3}>
                {target.quoteOf.content}
              </Text>
            </Pressable>
          ) : null}

          <View className="mt-3 flex-row items-center justify-between">
            <Pressable
              onPress={() => router.push(`/post/${target.id}`)}
              className="flex-row items-center gap-1 px-2 py-1"
            >
              <Ionicons name="chatbubble-outline" size={17} color="#9b9aa3" />
              <Text className="text-[11px] text-muted">{compact(target.counts.comments)}</Text>
            </Pressable>
            <Pressable onPress={() => void act('repost')} className="flex-row items-center gap-1 px-2 py-1">
              <Ionicons name="repeat" size={18} color={target.viewer.reposted ? '#34d399' : '#9b9aa3'} />
              <Text className="text-[11px] text-muted">{compact(target.counts.reposts)}</Text>
            </Pressable>
            <Pressable onPress={() => void act('like')} className="flex-row items-center gap-1 px-2 py-1">
              <Ionicons
                name={target.viewer.liked ? 'heart' : 'heart-outline'}
                size={18}
                color={target.viewer.liked ? '#ec4899' : '#9b9aa3'}
              />
              <Text className="text-[11px] text-muted">{compact(target.counts.likes)}</Text>
            </Pressable>
            <Pressable onPress={() => setTipOpen(true)} className="flex-row items-center gap-1 px-2 py-1">
              <Ionicons name="gift-outline" size={18} color="#f59e0b" />
              <Text className="text-[11px] text-muted">
                {target.counts.tips !== '0' ? compact(Number(target.counts.tips)) : ''}
              </Text>
            </Pressable>
            <Pressable onPress={() => void act('bookmark')} className="px-2 py-1">
              <Ionicons
                name={target.viewer.bookmarked ? 'bookmark' : 'bookmark-outline'}
                size={18}
                color={target.viewer.bookmarked ? '#f97316' : '#9b9aa3'}
              />
            </Pressable>
            <Pressable onPress={() => setShareOpen(true)} className="px-2 py-1">
              <Ionicons name="share-social-outline" size={18} color="#9b9aa3" />
            </Pressable>
          </View>
        </View>
      </View>

      <TipModal visible={tipOpen} post={target} onClose={() => setTipOpen(false)} />
      <ShareModal visible={shareOpen} post={target} onClose={() => setShareOpen(false)} />
    </View>
  );
};
