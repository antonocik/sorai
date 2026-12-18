'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, Send } from 'lucide-react';
import type { ConversationDTO, MessageDTO } from '@sorai/shared';
import type { DmSocket } from '@sorai/api-client';
import { api } from '@/lib/api';
import { cn, timeAgo } from '@/lib/utils';
import { useAuth, useToast } from './providers';
import { Avatar, Button, Input, VerifiedBadge } from './ui';
import { postHref, profileHref } from '@/lib/routes';

const MessageBubble = ({ message, own }: { message: MessageDTO; own: boolean }) => (
  <div className={cn('flex gap-2', own ? 'justify-end' : 'justify-start')}>
    <div className={cn('max-w-[78%] space-y-1', own && 'items-end text-right')}>
      {message.sharedPost ? (
        <Link
          href={postHref(message.sharedPost.id)}
          className="block rounded-2xl border border-border bg-secondary/40 p-3 text-left hover:bg-secondary/60"
        >
          <p className="text-[11px] font-semibold text-primary">Postingan dibagikan</p>
          <p className="mt-1 text-xs font-semibold">@{message.sharedPost.author.username}</p>
          <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">
            {message.sharedPost.content ?? message.sharedPost.title}
          </p>
          {message.sharedPost.media[0]?.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={message.sharedPost.media[0].thumbnailUrl}
              alt="Pratinjau"
              className="mt-2 max-h-40 w-full rounded-lg object-cover"
            />
          ) : null}
        </Link>
      ) : null}

      {message.media?.kind === 'IMAGE' && message.media.url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={message.media.url}
          alt="Lampiran"
          className="max-h-64 rounded-2xl border border-border object-cover"
        />
      ) : null}

      {message.content ? (
        <div
          className={cn(
            'inline-block rounded-2xl px-3.5 py-2 text-sm',
            own
              ? 'rounded-br-md bg-gradient-to-br from-orange-500 to-pink-500 text-white'
              : 'rounded-bl-md bg-secondary text-foreground',
          )}
        >
          {message.content}
        </div>
      ) : null}

      <div className={cn('flex items-center gap-1 text-[10px] text-muted-foreground', own && 'justify-end')}>
        <span>{timeAgo(message.createdAt)}</span>
        {own ? <span>{message.readAt ? '· Dibaca' : '· Terkirim'}</span> : null}
      </div>
    </div>
  </div>
);

export const DmChat = ({
  conversation,
  onBack,
}: {
  conversation: ConversationDTO;
  onBack?: () => void;
}) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [messages, setMessages] = React.useState<MessageDTO[]>([]);
  const [text, setText] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [peerTyping, setPeerTyping] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const bottomRef = React.useRef<HTMLDivElement>(null);
  const typingTimeout = React.useRef<number | undefined>(undefined);
  const socketRef = React.useRef<DmSocket | null>(null);

  const peer =
    conversation.participants.find((participant) => participant.id !== user?.id) ??
    conversation.participants[0];

  React.useEffect(() => {
    let active = true;
    let socket: DmSocket | null = null;
    let hideTypingTimer: number | undefined;

    const run = async () => {
      setLoading(true);
      try {
        const page = await api.getMessages(conversation.id);
        if (active) setMessages(page.items);
      } catch {
        // ignore
      }
      socket = await api.connectDmSocket();
      if (!active) {
        socket.close();
        return;
      }
      socketRef.current = socket;
      socket.on('connect', () => socket?.emit('dm:join', conversation.id));
      socket.on('dm:message', ({ message }) => {
        if (message.conversationId !== conversation.id) return;
        setMessages((current) =>
          current.some((item) => item.id === message.id) ? current : [...current, message],
        );
        socket?.emit('dm:read', { conversationId: conversation.id });
      });
      socket.on('dm:typing', (payload) => {
        if (payload.conversationId !== conversation.id || payload.userId === user?.id) return;
        setPeerTyping(payload.isTyping);
        window.clearTimeout(hideTypingTimer);
        if (payload.isTyping) {
          hideTypingTimer = window.setTimeout(() => setPeerTyping(false), 3200);
        }
      });
      socket.on('dm:read', (payload) => {
        if (payload.conversationId !== conversation.id || payload.userId === user?.id) return;
        setMessages((current) =>
          current.map((message) =>
            message.senderId === user?.id && !message.readAt
              ? { ...message, readAt: payload.readAt }
              : message,
          ),
        );
      });
      await api.markConversationRead(conversation.id).catch(() => undefined);
      if (active) setLoading(false);
    };

    void run();
    return () => {
      active = false;
      window.clearTimeout(hideTypingTimer);
      window.clearTimeout(typingTimeout.current);
      socketRef.current = null;
      socket?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation.id, user?.id]);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, peerTyping]);

  const send = async () => {
    if (!text.trim() || sending) return;
    const content = text.trim();
    setText('');
    setSending(true);
    try {
      const created = await api.sendMessage(conversation.id, { content });
      setMessages((current) =>
        current.some((item) => item.id === created.id) ? current : [...current, created],
      );
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal mengirim pesan', 'error');
    } finally {
      setSending(false);
    }
  };

  const onTyping = (value: string) => {
    setText(value);
    const socket = socketRef.current;
    if (!socket) return;
    socket.emit('dm:typing', { conversationId: conversation.id, isTyping: value.length > 0 });
    window.clearTimeout(typingTimeout.current);
    typingTimeout.current = window.setTimeout(() => {
      socket.emit('dm:typing', { conversationId: conversation.id, isTyping: false });
    }, 1600);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-border px-3 py-2.5">
        {onBack ? (
          <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label="Kembali">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        ) : null}
        <Link href={profileHref(peer?.username)} className="flex min-w-0 items-center gap-2.5">
          <Avatar src={peer?.avatarUrl ?? null} name={peer?.displayName ?? 'Pengguna'} size="sm" />
          <span className="min-w-0">
            <span className="flex items-center gap-1 truncate text-sm font-bold">
              {peer?.displayName ?? 'Pengguna'}
              {peer?.isVerified ? <VerifiedBadge className="h-3.5 w-3.5" /> : null}
            </span>
            <span className="block truncate text-[11px] text-muted-foreground">
              {peerTyping ? 'sedang menulis...' : `@${peer?.username ?? ''}`}
            </span>
          </span>
        </Link>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-3 py-4">
        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : messages.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Belum ada pesan. Sapa {peer?.displayName} dulu!
          </p>
        ) : (
          messages.map((message) => (
            <MessageBubble key={message.id} message={message} own={message.senderId === user?.id} />
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <div className="flex items-center gap-2 border-t border-border p-2.5">
        <Input
          value={text}
          onChange={(event) => onTyping(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              void send();
            }
          }}
          placeholder="Tulis pesan..."
          maxLength={4000}
          className="h-10"
        />
        <Button
          variant="gradient"
          size="icon"
          onClick={() => void send()}
          disabled={sending || !text.trim()}
          aria-label="Kirim pesan"
        >
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
};
