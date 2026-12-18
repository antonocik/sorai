'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Radio, Sparkles, TrendingUp, UserPlus, Wallet } from 'lucide-react';
import type { LiveStreamDTO, TrendingHashtag, UserSummary } from '@sorai/shared';
import { api } from '@/lib/api';
import { cn, compactNumber, formatRupiah } from '@/lib/utils';
import { useAuth, useToast } from './providers';
import { Avatar, Badge, Button, Card, VerifiedBadge } from './ui';
import { liveHref, profileHref } from '@/lib/routes';

export const PageContainer = ({
  children,
  aside,
}: {
  children: React.ReactNode;
  aside?: React.ReactNode;
}) => (
  <div className="mx-auto flex w-full max-w-[1120px] gap-6 px-0 sm:px-4 lg:px-6">
    <div className="min-w-0 flex-1">{children}</div>
    {aside ? (
      <aside className="hidden w-[320px] shrink-0 xl:block">
        <div className="sticky top-4 space-y-4 pb-6">{aside}</div>
      </aside>
    ) : null}
  </div>
);

export const PageHeader = ({
  title,
  subtitle,
  back = false,
  action,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  action?: React.ReactNode;
}) => (
  <div className="sticky top-0 z-20 flex items-center gap-3 border-b border-border/70 bg-background/85 px-4 py-3 backdrop-blur-xl sm:px-5">
    {back ? (
      <button
        type="button"
        onClick={() => window.history.back()}
        className="rounded-full p-1.5 hover:bg-secondary"
        aria-label="Kembali"
      >
        <ArrowLeft className="h-5 w-5" />
      </button>
    ) : null}
    <div className="min-w-0 flex-1">
      <h1 className="truncate text-lg font-extrabold tracking-tight">{title}</h1>
      {subtitle ? <p className="truncate text-xs text-muted-foreground">{subtitle}</p> : null}
    </div>
    {action}
  </div>
);

export const TrendsCard = () => {
  const [trends, setTrends] = React.useState<TrendingHashtag[]>([]);

  React.useEffect(() => {
    api
      .getTrends()
      .then(setTrends)
      .catch(() => undefined);
  }, []);

  return (
    <Card className="p-4">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold">
        <TrendingUp className="h-4 w-4 text-primary" /> Trending di Sorai
      </h2>
      <div className="space-y-2.5">
        {trends.length === 0 ? (
          <p className="text-xs text-muted-foreground">Belum ada topik trending.</p>
        ) : (
          trends.map((trend, index) => (
            <Link
              key={trend.tag}
              href={`/explore?q=${encodeURIComponent(trend.tag)}`}
              className="flex items-start justify-between gap-2 rounded-lg px-1 py-0.5 hover:bg-secondary/40"
            >
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">#{index + 1} Trending</p>
                <p className="truncate text-sm font-bold">#{trend.tag}</p>
              </div>
              <span className="shrink-0 text-[11px] text-muted-foreground">
                {compactNumber(trend.postCount)} post
              </span>
            </Link>
          ))
        )}
      </div>
    </Card>
  );
};

export const SuggestedCreators = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [creators, setCreators] = React.useState<UserSummary[]>([]);
  const [following, setFollowing] = React.useState<Set<string>>(new Set());

  React.useEffect(() => {
    api
      .suggestedUsers()
      .then(setCreators)
      .catch(() => undefined);
  }, []);

  if (creators.length === 0) return null;

  return (
    <Card className="p-4">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold">
        <Sparkles className="h-4 w-4 text-accent" /> Kreator untuk diikuti
      </h2>
      <div className="space-y-3">
        {creators.map((creator) => (
          <div key={creator.id} className="flex items-center gap-2.5">
            <Link href={profileHref(creator.username)}>
              <Avatar src={creator.avatarUrl} name={creator.displayName} size="sm" />
            </Link>
            <div className="min-w-0 flex-1">
              <Link href={profileHref(creator.username)} className="flex items-center gap-1">
                <span className="truncate text-sm font-semibold">{creator.displayName}</span>
                {creator.isVerified ? <VerifiedBadge className="h-3.5 w-3.5" /> : null}
              </Link>
              <p className="truncate text-[11px] text-muted-foreground">@{creator.username}</p>
            </div>
            <Button
              size="sm"
              variant={following.has(creator.id) ? 'secondary' : 'default'}
              onClick={async () => {
                if (!user) {
                  toast('Masuk dulu untuk mengikuti', 'error');
                  return;
                }
                try {
                  if (following.has(creator.id)) {
                    await api.unfollow(creator.id);
                    setFollowing((current) => {
                      const next = new Set(current);
                      next.delete(creator.id);
                      return next;
                    });
                  } else {
                    await api.follow(creator.id);
                    setFollowing((current) => new Set(current).add(creator.id));
                  }
                } catch (error) {
                  toast(error instanceof Error ? error.message : 'Gagal mengikuti', 'error');
                }
              }}
            >
              {following.has(creator.id) ? 'Diikuti' : <><UserPlus className="h-3 w-3" /> Ikuti</>}
            </Button>
          </div>
        ))}
      </div>
    </Card>
  );
};

export const LiveNowCard = () => {
  const [streams, setStreams] = React.useState<LiveStreamDTO[]>([]);

  React.useEffect(() => {
    api
      .listLive()
      .then((items) => setStreams(items.filter((item) => item.isLive).slice(0, 3)))
      .catch(() => undefined);
  }, []);

  if (streams.length === 0) return null;

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <span className="animate-live h-2 w-2 rounded-full bg-red-500" />
        <h2 className="text-sm font-bold">Sedang Live</h2>
      </div>
      <div className="divide-y divide-border/60">
        {streams.map((stream) => (
          <Link
            key={stream.id}
            href={liveHref(stream.id)}
            className="flex items-center gap-3 p-3 hover:bg-secondary/40"
          >
            <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-secondary">
              {stream.thumbnailUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={stream.thumbnailUrl} alt={stream.title} className="h-full w-full object-cover" />
              ) : null}
              <Badge tone="live" className="absolute left-1 top-1">
                Live
              </Badge>
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold">{stream.title}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                @{stream.host.username} · {compactNumber(stream.viewerCount)} penonton
              </p>
            </div>
          </Link>
        ))}
      </div>
    </Card>
  );
};

export const WalletMiniCard = () => {
  const { user } = useAuth();
  const [balance, setBalance] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!user) return;
    api
      .getWallet()
      .then((wallet) => setBalance(wallet.balance))
      .catch(() => undefined);
  }, [user]);

  if (!user) return null;

  return (
    <Card className="bg-gradient-to-br from-orange-500/15 via-card to-pink-500/10 p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Wallet className="h-3.5 w-3.5" /> Saldo dompet
          </p>
          <p className="mt-1 text-xl font-extrabold">
            {balance !== null ? formatRupiah(balance) : '—'}
          </p>
        </div>
        <Link href="/wallet">
          <Button size="sm" variant="gradient">
            Top up
          </Button>
        </Link>
      </div>
    </Card>
  );
};

export const StatPill = ({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string;
  tone?: 'default' | 'live';
}) => (
  <div
    className={cn(
      'rounded-xl border border-border bg-card/70 px-3 py-2',
      tone === 'live' && 'border-red-500/30 bg-red-500/10',
    )}
  >
    <p className="text-[11px] text-muted-foreground">{label}</p>
    <p className={cn('text-base font-bold', tone === 'live' && 'text-red-300')}>{value}</p>
  </div>
);

export const LiveBadge = ({ viewers }: { viewers: number }) => (
  <span className="inline-flex items-center gap-1 rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
    <Radio className="h-3 w-3" />
    {compactNumber(viewers)}
  </span>
);
