'use client';

import * as React from 'react';
import Link from 'next/link';
import { Heart, Loader2, MessageCircle, Send } from 'lucide-react';
import type { CommentDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { cn, compactNumber, timeAgo } from '@/lib/utils';
import { useAuth, useToast } from './providers';
import { Avatar, Button, EmptyState, Textarea, VerifiedBadge } from './ui';
import { profileHref } from '@/lib/routes';

const CommentRow = ({
  comment,
  onLike,
  onReply,
}: {
  comment: CommentDTO;
  onLike: (comment: CommentDTO) => void;
  onReply: (comment: CommentDTO) => void;
}) => (
  <div className="flex gap-3 py-3">
    <Link href={profileHref(comment.author.username)} className="shrink-0">
      <Avatar src={comment.author.avatarUrl} name={comment.author.displayName} size="sm" />
    </Link>
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-1.5 text-sm">
        <Link href={profileHref(comment.author.username)} className="font-semibold hover:underline">
          {comment.author.displayName}
        </Link>
        {comment.author.isVerified ? <VerifiedBadge className="h-3.5 w-3.5" /> : null}
        <span className="text-xs text-muted-foreground">@{comment.author.username}</span>
        <span className="text-xs text-muted-foreground">· {timeAgo(comment.createdAt)}</span>
      </div>
      <p className="mt-0.5 whitespace-pre-wrap text-sm text-foreground/90">{comment.content}</p>
      <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
        <button
          type="button"
          onClick={() => onLike(comment)}
          className={cn('flex items-center gap-1 hover:text-pink-400', comment.viewerLiked && 'text-pink-500')}
        >
          <Heart className={cn('h-3.5 w-3.5', comment.viewerLiked && 'fill-pink-500')} />
          {compactNumber(comment.likeCount)}
        </button>
        <button type="button" onClick={() => onReply(comment)} className="hover:text-foreground">
          Balas
        </button>
      </div>

      {comment.replies?.length ? (
        <div className="mt-2 space-y-2 border-l border-border pl-3">
          {comment.replies.map((reply) => (
            <div key={reply.id} className="flex gap-2">
              <Avatar src={reply.author.avatarUrl} name={reply.author.displayName} size="xs" />
              <div className="min-w-0">
                <p className="text-xs">
                  <Link href={profileHref(reply.author.username)} className="font-semibold hover:underline">
                    {reply.author.displayName}
                  </Link>{' '}
                  <span className="text-muted-foreground">@{reply.author.username}</span>
                </p>
                <p className="text-sm text-foreground/90">{reply.content}</p>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  </div>
);

export const CommentSection = ({
  postId,
  onCountChange,
}: {
  postId: string;
  onCountChange?: (delta: number) => void;
}) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [comments, setComments] = React.useState<CommentDTO[]>([]);
  const [cursor, setCursor] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [text, setText] = React.useState('');
  const [replyTo, setReplyTo] = React.useState<CommentDTO | null>(null);
  const [sending, setSending] = React.useState(false);

  const load = React.useCallback(
    async (reset = false) => {
      setLoading(true);
      try {
        const page = await api.getComments(postId, reset ? undefined : cursor ?? undefined);
        setComments((current) => (reset ? page.items : [...current, ...page.items]));
        setCursor(page.nextCursor);
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    },
    [postId, cursor],
  );

  React.useEffect(() => {
    setComments([]);
    setCursor(null);
    void load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId]);

  const submit = async () => {
    if (!user) {
      toast('Masuk dulu untuk berkomentar', 'error');
      return;
    }
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      const created = await api.createComment(postId, text.trim(), replyTo?.id);
      if (replyTo) {
        setComments((current) =>
          current.map((comment) =>
            comment.id === replyTo.id
              ? { ...comment, replies: [...(comment.replies ?? []), created] }
              : comment,
          ),
        );
      } else {
        setComments((current) => [created, ...current]);
      }
      setText('');
      setReplyTo(null);
      onCountChange?.(1);
      toast('Komentar dikirim', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal berkomentar', 'error');
    } finally {
      setSending(false);
    }
  };

  const like = async (comment: CommentDTO) => {
    if (!user) {
      toast('Masuk dulu untuk menyukai komentar', 'error');
      return;
    }
    try {
      const result = comment.viewerLiked
        ? await api.unlikeComment(comment.id)
        : await api.likeComment(comment.id);
      setComments((current) =>
        current.map((item) =>
          item.id === comment.id
            ? { ...item, viewerLiked: result.liked, likeCount: result.likeCount }
            : item,
        ),
      );
    } catch {
      // ignore
    }
  };

  return (
    <section className="px-4 py-4 sm:px-5">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-bold">
        <MessageCircle className="h-4 w-4" /> Komentar
      </h2>

      <div className="flex gap-3">
        <Avatar src={user?.avatarUrl ?? null} name={user?.displayName ?? 'Tamu'} size="sm" />
        <div className="flex-1">
          {replyTo ? (
            <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
              <span>Membalas @{replyTo.author.username}</span>
              <button type="button" onClick={() => setReplyTo(null)} className="hover:text-foreground">
                Batal
              </button>
            </div>
          ) : null}
          <Textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={user ? 'Tulis komentar...' : 'Masuk untuk berkomentar'}
            disabled={!user}
            className="min-h-[64px]"
            maxLength={1000}
          />
          <div className="mt-2 flex justify-end">
            <Button size="sm" variant="gradient" onClick={() => void submit()} disabled={sending}>
              {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Kirim
            </Button>
          </div>
        </div>
      </div>

      <div className="mt-3 divide-y divide-border/60">
        {comments.map((comment) => (
          <CommentRow key={comment.id} comment={comment} onLike={like} onReply={setReplyTo} />
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-4">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : comments.length === 0 ? (
        <EmptyState
          icon={<MessageCircle className="h-6 w-6" />}
          title="Belum ada komentar"
          description="Jadilah yang pertama berkomentar."
        />
      ) : cursor ? (
        <div className="flex justify-center pt-2">
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Muat komentar lain
          </Button>
        </div>
      ) : null}
    </section>
  );
};
