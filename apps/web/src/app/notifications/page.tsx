'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Bell,
  CheckCheck,
  Heart,
  Loader2,
  MessageCircle,
  Repeat2,
  Sparkles,
  UserPlus,
  Wallet,
} from 'lucide-react';
import type { NotificationDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/utils';
import { useAuth, useToast } from '@/components/providers';
import { PageContainer, PageHeader } from '@/components/widgets';
import { Avatar, Button, EmptyState } from '@/components/ui';
import { postHref, profileHref } from '@/lib/routes';

const iconFor = (type: NotificationDTO['type']) => {
  switch (type) {
    case 'LIKE':
      return <Heart className="h-4 w-4 text-pink-400" />;
    case 'COMMENT':
    case 'MENTION':
      return <MessageCircle className="h-4 w-4 text-sky-400" />;
    case 'FOLLOW':
      return <UserPlus className="h-4 w-4 text-emerald-400" />;
    case 'REPOST':
      return <Repeat2 className="h-4 w-4 text-emerald-400" />;
    case 'TIP':
    case 'PAYOUT':
      return <Wallet className="h-4 w-4 text-amber-400" />;
    case 'LIVE':
      return <Sparkles className="h-4 w-4 text-red-400" />;
    default:
      return <Bell className="h-4 w-4 text-muted-foreground" />;
  }
};

export default function NotificationsPage() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const [items, setItems] = React.useState<NotificationDTO[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    let active = true;
    api
      .getNotifications()
      .then(async (page) => {
        if (!active) return;
        setItems(page.items);
        await api.markNotificationsRead().catch(() => undefined);
      })
      .catch((error) => {
        toast(error instanceof Error ? error.message : 'Gagal memuat notifikasi', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, user, toast]);

  return (
    <PageContainer>
      <PageHeader
        title="Notifikasi"
        subtitle="Aktivitas terbaru di akunmu"
        action={
          <Button
            variant="ghost"
            size="sm"
            onClick={async () => {
              await api.markNotificationsRead().catch(() => undefined);
              setItems((current) => current.map((item) => ({ ...item, readAt: new Date().toISOString() })));
              toast('Semua notifikasi ditandai dibaca', 'success');
            }}
          >
            <CheckCheck className="h-4 w-4" /> Tandai dibaca
          </Button>
        }
      />

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : !user ? (
        <div className="p-6">
          <EmptyState
            icon={<Bell className="h-7 w-7" />}
            title="Masuk untuk melihat notifikasi"
            action={
              <Link href="/login">
                <Button variant="gradient">Masuk</Button>
              </Link>
            }
          />
        </div>
      ) : items.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<Bell className="h-7 w-7" />}
            title="Belum ada notifikasi"
            description="Interaksi pada postinganmu akan muncul di sini."
          />
        </div>
      ) : (
        <div className="divide-y divide-border/60">
          {items.map((item) => {
            const href = item.postId
              ? postHref(item.postId)
              : item.actor
                ? profileHref(item.actor.username)
                : '/';
            return (
              <Link
                key={item.id}
                href={href}
                className={`flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-secondary/40 ${
                  !item.readAt ? 'bg-primary/5' : ''
                }`}
              >
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary">
                  {iconFor(item.type)}
                </span>
                {item.actor ? (
                  <Avatar src={item.actor.avatarUrl} name={item.actor.displayName} size="sm" />
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="text-sm">{item.message}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{timeAgo(item.createdAt)}</p>
                </div>
                {!item.readAt ? <span className="mt-2 h-2 w-2 rounded-full bg-primary" /> : null}
              </Link>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
