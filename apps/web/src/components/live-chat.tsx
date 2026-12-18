'use client';

import * as React from 'react';
import Link from 'next/link';
import { Gift, Loader2, Send, Sparkles } from 'lucide-react';
import type { LiveChatMessageDTO, LiveGiftEvent, LiveSocket } from '@sorai/api-client';
import { GIFT_CATALOG } from '@sorai/shared';
import { api } from '@/lib/api';
import { cn, formatRupiah } from '@/lib/utils';
import { useAuth, useToast } from './providers';
import { Avatar, Button, Input } from './ui';
import { GiftPanel } from './gift-panel';
import { profileHref } from '@/lib/routes';

export const LiveChatPanel = ({
  liveStreamId,
  hostId,
  socket,
  tipEnabled = true,
}: {
  liveStreamId: string;
  hostId: string;
  socket: LiveSocket | null;
  tipEnabled?: boolean;
}) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [messages, setMessages] = React.useState<LiveChatMessageDTO[]>([]);
  const [text, setText] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [giftOpen, setGiftOpen] = React.useState(false);
  const [gifts, setGifts] = React.useState<Array<LiveGiftEvent & { key: number }>>([]);
  const listRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    api
      .getLiveChat(liveStreamId)
      .then((page) => setMessages(page.items))
      .catch(() => undefined);
  }, [liveStreamId]);

  React.useEffect(() => {
    if (!socket) return;
    const onChat = (message: LiveChatMessageDTO) => {
      setMessages((current) => [...current, message].slice(-200));
    };
    const onGift = (gift: LiveGiftEvent) => {
      const key = Date.now() + Math.random();
      setGifts((current) => [...current, { ...gift, key }]);
      setTimeout(() => {
        setGifts((current) => current.filter((item) => item.key !== key));
      }, 2600);
    };
    socket.on('live:chat', onChat);
    socket.on('live:gift', onGift);
    return () => {
      socket.off('live:chat', onChat);
      socket.off('live:gift', onGift);
    };
  }, [socket]);

  React.useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages]);

  const send = async () => {
    if (!user) {
      toast('Masuk dulu untuk ikut chat', 'error');
      return;
    }
    if (!text.trim() || sending) return;
    setSending(true);
    const content = text.trim();
    setText('');
    try {
      if (socket?.connected) {
        socket.emit('live:chat', { liveStreamId, content }, (ack) => {
          if (!ack?.ok) toast(ack?.error ?? 'Gagal mengirim chat', 'error');
        });
      } else {
        await api.sendLiveChat(liveStreamId, content);
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal mengirim chat', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="relative flex-1 overflow-hidden">
        <div ref={listRef} className="scrollbar-hide h-full space-y-2 overflow-y-auto px-3 py-3">
          {messages.map((message) => (
            <div
              key={message.id}
              className={cn(
                'flex items-start gap-2 rounded-xl px-2 py-1.5',
                message.isHighlighted && 'border border-amber-500/40 bg-amber-500/10',
              )}
            >
              <Avatar src={message.user.avatarUrl} name={message.user.displayName} size="xs" />
              <div className="min-w-0">
                <Link
                  href={profileHref(message.user.username)}
                  className={cn(
                    'text-xs font-semibold hover:underline',
                    message.isHighlighted ? 'text-amber-300' : 'text-foreground/90',
                  )}
                >
                  {message.user.displayName}
                </Link>
                <p className="break-words text-sm text-foreground/90">{message.content}</p>
                {message.tipAmount ? (
                  <p className="text-[11px] font-semibold text-amber-400">
                    🎁 {formatRupiah(message.tipAmount)}
                  </p>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-4 flex flex-col items-center gap-2">
          {gifts.slice(-3).map((gift) => (
            <div
              key={`${gift.createdAt}-${gift.key}`}
              className="animate-gift flex items-center gap-2 rounded-full bg-black/70 px-4 py-2 text-sm font-semibold text-amber-200 backdrop-blur"
            >
              <Sparkles className="h-4 w-4" />
              {gift.sender.displayName} mengirim {formatRupiah(gift.amount)}
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-border p-2">
        <div className="mb-2 flex gap-1 overflow-x-auto scrollbar-hide">
          {GIFT_CATALOG.slice(0, 4).map((gift) => (
            <button
              key={gift.id}
              type="button"
              onClick={() => setGiftOpen(true)}
              className="flex shrink-0 items-center gap-1 rounded-full border border-border px-2 py-1 text-[11px] hover:bg-secondary/60"
            >
              <span>{gift.emoji}</span>
              {new Intl.NumberFormat('id-ID', { notation: 'compact' }).format(gift.price)}
            </button>
          ))}
          {tipEnabled ? (
            <Button variant="ghost" size="icon-sm" onClick={() => setGiftOpen(true)} aria-label="Kirim hadiah">
              <Gift className="h-4 w-4 text-amber-400" />
            </Button>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <Input
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
            placeholder={user ? 'Tulis pesan...' : 'Masuk untuk chat'}
            disabled={!user}
            maxLength={500}
            className="h-10"
          />
          <Button
            variant="gradient"
            size="icon"
            onClick={() => void send()}
            disabled={sending || !user}
            aria-label="Kirim chat"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      {giftOpen ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-6">
          <div className="w-full max-w-md rounded-t-3xl border border-border bg-popover p-5 sm:rounded-3xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold">Kirim hadiah</h3>
              <Button variant="ghost" size="sm" onClick={() => setGiftOpen(false)}>
                Tutup
              </Button>
            </div>
            <GiftPanel
              receiverId={hostId}
              liveStreamId={liveStreamId}
              onSent={() => setGiftOpen(false)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
};
