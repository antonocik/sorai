'use client';

import * as React from 'react';
import Link from 'next/link';
import { Loader2, MessageCircle, Plus, Search } from 'lucide-react';
import type { ConversationDTO, UserSummary } from '@sorai/shared';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/utils';
import { useAuth, useToast } from '@/components/providers';
import { DmChat } from '@/components/dm-chat';
import { Avatar, Button, Dialog, EmptyState, Input, VerifiedBadge } from '@/components/ui';

export default function MessagesPage() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const [conversations, setConversations] = React.useState<ConversationDTO[]>([]);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [newOpen, setNewOpen] = React.useState(false);
  const [creators, setCreators] = React.useState<UserSummary[]>([]);
  const [search, setSearch] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const items = await api.listConversations();
      setConversations(items);
      const fromUrl = new URLSearchParams(window.location.search).get('c');
      setSelectedId(fromUrl ?? items[0]?.id ?? null);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal memuat pesan', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    void load();
  }, [authLoading, user, load]);

  const openNew = async () => {
    setNewOpen(true);
    try {
      setCreators(await api.suggestedUsers());
    } catch {
      setCreators([]);
    }
  };

  const startChat = async (participant: UserSummary) => {
    try {
      const conversation = await api.createConversation(participant.id);
      setConversations((current) =>
        current.some((item) => item.id === conversation.id)
          ? current
          : [conversation, ...current],
      );
      setSelectedId(conversation.id);
      setNewOpen(false);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal memulai chat', 'error');
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="p-8">
        <EmptyState
          icon={<MessageCircle className="h-7 w-7" />}
          title="Masuk untuk membuka pesan"
          description="DM di Sorai bersifat real-time dengan indikator menulis dan status dibaca."
          action={
            <Link href="/login">
              <Button variant="gradient">Masuk</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const selected = conversations.find((item) => item.id === selectedId) ?? null;

  return (
    <div className="mx-auto flex h-[calc(100vh-60px)] w-full max-w-[1120px] lg:h-screen">
      <div
        className={`w-full shrink-0 border-r border-border/70 sm:w-[320px] ${
          selected ? 'hidden sm:flex sm:flex-col' : 'flex flex-col'
        }`}
      >
        <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
          <h1 className="text-lg font-extrabold">Pesan</h1>
          <Button variant="ghost" size="icon-sm" onClick={() => void openNew()} aria-label="Chat baru">
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : conversations.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              Belum ada percakapan. Mulai chat dengan kreator.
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
                  onClick={() => setSelectedId(conversation.id)}
                  className={`flex w-full items-center gap-3 border-b border-border/40 px-4 py-3 text-left transition-colors hover:bg-secondary/40 ${
                    selectedId === conversation.id ? 'bg-secondary/60' : ''
                  }`}
                >
                  <Avatar src={other?.avatarUrl ?? null} name={other?.displayName ?? 'Pengguna'} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-1 truncate text-sm font-semibold">
                        {other?.displayName ?? 'Pengguna'}
                        {other?.isVerified ? <VerifiedBadge className="h-3 w-3" /> : null}
                      </p>
                      <span className="shrink-0 text-[10px] text-muted-foreground">
                        {timeAgo(conversation.lastMessageAt)}
                      </span>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {conversation.lastMessage?.content ??
                        (conversation.lastMessage?.sharedPost ? 'Membagikan postingan' : 'Belum ada pesan')}
                    </p>
                  </div>
                  {conversation.unreadCount > 0 ? (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
                      {conversation.unreadCount}
                    </span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      </div>

      <div className={`min-w-0 flex-1 ${selected ? 'block' : 'hidden sm:block'}`}>
        {selected ? (
          <DmChat conversation={selected} onBack={() => setSelectedId(null)} />
        ) : (
          <div className="flex h-full items-center justify-center p-6">
            <EmptyState
              icon={<MessageCircle className="h-7 w-7" />}
              title="Pilih percakapan"
              description="Pesan terenkripsi di server Sorai milikmu sendiri."
            />
          </div>
        )}
      </div>

      <Dialog
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="Percakapan baru"
        description="Pilih kreator untuk memulai DM."
      >
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari kreator..."
            className="pl-9"
          />
        </div>
        <div className="max-h-[50vh] space-y-1 overflow-y-auto">
          {creators
            .filter(
              (creator) =>
                !search ||
                creator.username.includes(search.toLowerCase()) ||
                creator.displayName.toLowerCase().includes(search.toLowerCase()),
            )
            .map((creator) => (
              <button
                key={creator.id}
                type="button"
                onClick={() => void startChat(creator)}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-secondary/60"
              >
                <Avatar src={creator.avatarUrl} name={creator.displayName} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{creator.displayName}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    @{creator.username}
                  </span>
                </span>
              </button>
            ))}
        </div>
      </Dialog>
    </div>
  );
}
