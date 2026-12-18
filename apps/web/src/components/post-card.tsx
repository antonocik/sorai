'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Bookmark,
  Eye,
  Gift,
  Heart,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Radio,
  Repeat2,
  Send,
  Share2,
  Trash2,
} from 'lucide-react';
import type { ConversationDTO, PostDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { cn, compactNumber, formatRupiah, renderRichText, timeAgo } from '@/lib/utils';
import { useAuth, useToast } from './providers';
import { Avatar, Badge, Button, Dialog, VerifiedBadge } from './ui';
import { MediaGallery, PollCard } from './media';
import { GiftPanel } from './gift-panel';
import { liveHref, postHref, profileHref } from '@/lib/routes';

const RichText = ({ text }: { text: string }) => (
  <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed text-foreground/95">
    {renderRichText(text).map((token, index) => {
      if (token.type === 'hashtag') {
        return (
          <Link
            key={`${token.value}-${index}`}
            href={`/explore?q=${encodeURIComponent(token.value)}`}
            className="font-medium text-primary hover:underline"
          >
            #{token.value}
          </Link>
        );
      }
      if (token.type === 'mention') {
        return (
          <Link
            key={`${token.value}-${index}`}
            href={profileHref(token.value)}
            className="font-medium text-sky-400 hover:underline"
          >
            @{token.value}
          </Link>
        );
      }
      return <React.Fragment key={index}>{token.value}</React.Fragment>;
    })}
  </p>
);

export const PostCard = ({
  post: initialPost,
  onUpdate,
  detail = false,
}: {
  post: PostDTO;
  onUpdate?: (post: PostDTO) => void;
  detail?: boolean;
}) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [post, setPost] = React.useState(initialPost);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [giftOpen, setGiftOpen] = React.useState(false);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [conversations, setConversations] = React.useState<ConversationDTO[]>([]);
  const [sharing, setSharing] = React.useState<string | null>(null);

  React.useEffect(() => setPost(initialPost), [initialPost]);

  const target = post.repostOf ?? post;
  const author = target.author;
  const isOwn = user?.id === author.id;

  const commit = (updated: PostDTO) => {
    const next = post.repostOf ? { ...post, repostOf: updated } : updated;
    setPost(next);
    onUpdate?.(next);
  };

  const requireAuth = () => {
    if (user) return true;
    toast('Masuk dulu untuk berinteraksi', 'error');
    return false;
  };

  const toggleLike = async () => {
    if (!requireAuth() || busy) return;
    setBusy('like');
    try {
      if (target.viewer.liked) {
        const result = await api.unlikePost(target.id);
        commit({
          ...target,
          viewer: { ...target.viewer, liked: false },
          counts: { ...target.counts, likes: result.likeCount },
        });
      } else {
        const result = await api.likePost(target.id);
        commit({
          ...target,
          viewer: { ...target.viewer, liked: true },
          counts: { ...target.counts, likes: result.likeCount },
        });
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal menyukai', 'error');
    } finally {
      setBusy(null);
    }
  };

  const toggleBookmark = async () => {
    if (!requireAuth() || busy) return;
    setBusy('bookmark');
    try {
      if (target.viewer.bookmarked) {
        const result = await api.unbookmarkPost(target.id);
        commit({
          ...target,
          viewer: { ...target.viewer, bookmarked: false },
          counts: { ...target.counts, bookmarks: result.bookmarkCount },
        });
      } else {
        const result = await api.bookmarkPost(target.id);
        commit({
          ...target,
          viewer: { ...target.viewer, bookmarked: true },
          counts: { ...target.counts, bookmarks: result.bookmarkCount },
        });
        toast('Disimpan ke bookmark', 'success');
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal menyimpan', 'error');
    } finally {
      setBusy(null);
    }
  };

  const repost = async () => {
    if (!requireAuth() || busy) return;
    setBusy('repost');
    try {
      await api.repost(target.id);
      commit({ ...target, counts: { ...target.counts, reposts: target.counts.reposts + 1 } });
      toast('Kamu merepost ini', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal merepost', 'error');
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!isOwn) return;
    if (!window.confirm('Hapus postingan ini?')) return;
    try {
      await api.deletePost(target.id);
      toast('Postingan dihapus', 'success');
      setPost((current) => ({ ...current, content: null, media: [] }));
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal menghapus', 'error');
    }
  };

  const openShare = async () => {
    if (!requireAuth()) return;
    setShareOpen(true);
    try {
      setConversations(await api.listConversations());
    } catch {
      setConversations([]);
    }
  };

  const shareTo = async (conversation: ConversationDTO) => {
    setSharing(conversation.id);
    try {
      await api.sendMessage(conversation.id, { sharedPostId: target.id, type: 'POST_SHARE' });
      toast('Postingan dikirim ke DM', 'success');
      setShareOpen(false);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal membagikan', 'error');
    } finally {
      setSharing(null);
    }
  };

  return (
    <>
      <article
        className={cn(
          'border-b border-border/70 px-4 py-4 transition-colors sm:px-5',
          detail ? 'border-b-0' : 'hover:bg-card/40',
        )}
      >
        {post.repostOf ? (
          <div className="mb-2 flex items-center gap-1.5 pl-12 text-xs font-medium text-muted-foreground">
            <Repeat2 className="h-3.5 w-3.5" />
            <Link href={profileHref(post.author.username)} className="hover:underline">
              {post.author.displayName}
            </Link>{' '}
            merepost
          </div>
        ) : null}

        <div className="flex gap-3">
          <Link href={profileHref(author.username)} className="shrink-0">
            <Avatar src={author.avatarUrl} name={author.displayName} size={detail ? 'lg' : 'md'} />
          </Link>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
                <Link href={profileHref(author.username)} className="truncate font-bold hover:underline">
                  {author.displayName}
                </Link>
                {author.isVerified ? <VerifiedBadge /> : null}
                {author.isCreator ? <Badge tone="accent">Kreator</Badge> : null}
                <span className="truncate text-muted-foreground">@{author.username}</span>
                <span className="text-muted-foreground">·</span>
                <Link href={postHref(target.id)} className="text-muted-foreground hover:underline">
                  {timeAgo(target.createdAt)}
                </Link>
              </div>
              {isOwn ? (
                <button
                  type="button"
                  onClick={() => void remove()}
                  className="rounded-full p-1.5 text-muted-foreground hover:bg-secondary hover:text-red-400"
                  aria-label="Hapus postingan"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  className="rounded-full p-1.5 text-muted-foreground hover:bg-secondary"
                  aria-label="Opsi lainnya"
                  onClick={() => toast('Gunakan tombol bagikan atau kirim hadiah', 'info')}
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              )}
            </div>

            {target.liveStream ? (
              <Link
                href={liveHref(target.liveStream.id)}
                className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2"
              >
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <span className="animate-live h-2 w-2 rounded-full bg-red-500" />
                  {target.liveStream.isLive ? 'Sedang LIVE' : 'Siaran terjadwal'}
                </span>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Eye className="h-3.5 w-3.5" />
                  {compactNumber(target.liveStream.viewerCount)}
                </span>
              </Link>
            ) : null}

            {target.title ? (
              <Link href={postHref(target.id)} className="mt-2 block">
                <h3 className="text-lg font-bold leading-snug hover:text-primary">{target.title}</h3>
              </Link>
            ) : null}

            {target.content && target.viewer.canView ? <RichText text={target.content} /> : null}

            {!target.viewer.canView ? (
              <div className="mt-3 flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-3">
                <Lock className="h-5 w-5 shrink-0 text-amber-400" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">Konten khusus pelanggan</p>
                  <p className="text-xs text-muted-foreground">
                    Berlangganan {author.displayName} untuk membuka postingan ini.
                  </p>
                </div>
                <Link href={profileHref(author.username)}>
                  <Button size="sm" variant="gradient">
                    Langganan
                  </Button>
                </Link>
              </div>
            ) : null}

            {target.viewer.canView ? <MediaGallery media={target.media} /> : null}

            {target.poll && target.viewer.canView ? (
              <PollCard
                poll={target.poll}
                disabled={!user}
                onVote={async (optionId) => {
                  try {
                    const updated = await api.vote(target.id, optionId);
                    commit(updated);
                    toast('Suara tercatat', 'success');
                  } catch (error) {
                    toast(error instanceof Error ? error.message : 'Gagal memilih', 'error');
                  }
                }}
              />
            ) : null}

            {target.quoteOf ? (
              <Link
                href={postHref(target.quoteOf.id)}
                className="mt-3 block rounded-xl border border-border bg-secondary/20 p-3 transition-colors hover:bg-secondary/40"
              >
                <div className="flex items-center gap-1.5 text-xs">
                  <Avatar
                    src={target.quoteOf.author.avatarUrl}
                    name={target.quoteOf.author.displayName}
                    size="xs"
                  />
                  <span className="font-semibold">{target.quoteOf.author.displayName}</span>
                  <span className="text-muted-foreground">@{target.quoteOf.author.username}</span>
                </div>
                <p className="mt-1.5 line-clamp-3 text-sm text-muted-foreground">
                  {target.quoteOf.content}
                </p>
              </Link>
            ) : null}

            {target.description ? (
              <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{target.description}</p>
            ) : null}

            <div className="mt-3 flex items-center justify-between gap-1">
              <Link
                href={postHref(target.id)}
                className="group flex items-center gap-1.5 rounded-full px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-sky-500/10 hover:text-sky-400"
              >
                <MessageCircle className="h-[18px] w-[18px]" />
                {compactNumber(target.counts.comments)}
              </Link>

              <button
                type="button"
                onClick={() => void repost()}
                className={cn(
                  'flex items-center gap-1.5 rounded-full px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-emerald-500/10 hover:text-emerald-400',
                  target.viewer.reposted && 'text-emerald-400',
                )}
                aria-label="Repost"
              >
                <Repeat2 className="h-[18px] w-[18px]" />
                {compactNumber(target.counts.reposts)}
              </button>

              <button
                type="button"
                onClick={() => void toggleLike()}
                className={cn(
                  'flex items-center gap-1.5 rounded-full px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-pink-500/10 hover:text-pink-400',
                  target.viewer.liked && 'text-pink-500',
                )}
                aria-label="Suka"
              >
                <Heart className={cn('h-[18px] w-[18px]', target.viewer.liked && 'fill-pink-500')} />
                {compactNumber(target.counts.likes)}
              </button>

              <button
                type="button"
                onClick={() => setGiftOpen(true)}
                className="flex items-center gap-1.5 rounded-full px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-amber-500/10 hover:text-amber-400"
                aria-label="Kirim hadiah"
              >
                <Gift className="h-[18px] w-[18px]" />
                {target.counts.tips !== '0' ? formatRupiah(target.counts.tips) : ''}
              </button>

              <button
                type="button"
                onClick={() => void toggleBookmark()}
                className={cn(
                  'flex items-center gap-1.5 rounded-full px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary',
                  target.viewer.bookmarked && 'text-primary',
                )}
                aria-label="Simpan"
              >
                <Bookmark
                  className={cn('h-[18px] w-[18px]', target.viewer.bookmarked && 'fill-primary')}
                />
              </button>

              <button
                type="button"
                onClick={() => void openShare()}
                className="flex items-center gap-1.5 rounded-full px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                aria-label="Bagikan"
              >
                <Share2 className="h-[18px] w-[18px]" />
              </button>
            </div>
          </div>
        </div>
      </article>

      <Dialog
        open={giftOpen}
        onClose={() => setGiftOpen(false)}
        title={`Kirim hadiah ke ${author.displayName}`}
        description="Hadiah langsung masuk ke dompet kreator."
      >
        <GiftPanel
          receiverId={author.id}
          postId={target.id}
          onSent={() => {
            setGiftOpen(false);
            void api
              .getPost(target.id)
              .then((updated) => commit(updated))
              .catch(() => undefined);
          }}
        />
      </Dialog>

      <Dialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title="Bagikan ke DM"
        description="Kirim postingan ini ke percakapan yang sudah ada."
      >
        <div className="max-h-[50vh] space-y-1 overflow-y-auto">
          {conversations.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Belum ada percakapan. Mulai DM dari profil kreator.
            </p>
          ) : (
            conversations.map((conversation) => {
              const other =
                conversation.participants.find((participant) => participant.id !== user?.id) ??
                conversation.participants[0];
              return (
                <button
                  key={conversation.id}
                  type="button"
                  disabled={sharing !== null}
                  onClick={() => void shareTo(conversation)}
                  className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-secondary/60"
                >
                  <Avatar
                    src={other?.avatarUrl ?? null}
                    name={other?.displayName ?? 'Pengguna'}
                    size="sm"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {other?.displayName ?? 'Pengguna'}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      @{other?.username}
                    </span>
                  </span>
                  <Send className="h-4 w-4 text-muted-foreground" />
                </button>
              );
            })
          )}
        </div>
      </Dialog>
    </>
  );
};

export const PostSkeleton = () => (
  <div className="flex gap-3 border-b border-border/70 px-4 py-4">
    <div className="h-11 w-11 animate-pulse rounded-full bg-secondary/70" />
    <div className="flex-1 space-y-2">
      <div className="h-3 w-40 animate-pulse rounded bg-secondary/70" />
      <div className="h-3 w-full animate-pulse rounded bg-secondary/60" />
      <div className="h-3 w-4/5 animate-pulse rounded bg-secondary/50" />
      <div className="h-40 w-full animate-pulse rounded-xl bg-secondary/40" />
    </div>
  </div>
);

export const LiveNowBadge = ({ count }: { count: number }) => (
  <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-400">
    <Radio className="h-3.5 w-3.5" />
    {compactNumber(count)}
  </span>
);

export const AnalyticsHint = ({ views }: { views: number }) => (
  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
    <BarChart3 className="h-3.5 w-3.5" />
    {compactNumber(views)} tayangan
  </span>
);
