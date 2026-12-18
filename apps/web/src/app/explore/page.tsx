'use client';

import * as React from 'react';
import Link from 'next/link';
import { Loader2, Search, TrendingUp, Users } from 'lucide-react';
import type { SearchResponse, TrendingHashtag } from '@sorai/shared';
import { api } from '@/lib/api';
import { useToast } from '@/components/providers';
import { PostCard } from '@/components/post-card';
import { PageContainer, PageHeader } from '@/components/widgets';
import { Avatar, Button, Card, EmptyState, Input, Tabs, VerifiedBadge } from '@/components/ui';
import { profileHref } from '@/lib/routes';

export default function ExplorePage() {
  const { toast } = useToast();
  const [query, setQuery] = React.useState('');
  const [submitted, setSubmitted] = React.useState('');
  const [type, setType] = React.useState<'all' | 'users' | 'posts' | 'hashtags'>('all');
  const [result, setResult] = React.useState<SearchResponse | null>(null);
  const [trends, setTrends] = React.useState<TrendingHashtag[]>([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get('q') ?? '';
    setQuery(initial);
    setSubmitted(initial);
    api
      .getTrends()
      .then(setTrends)
      .catch(() => undefined);
  }, []);

  React.useEffect(() => {
    if (!submitted.trim()) {
      setResult(null);
      return;
    }
    let active = true;
    setLoading(true);
    api
      .search(submitted.trim(), type)
      .then((response) => {
        if (active) setResult(response);
      })
      .catch((error) => {
        toast(error instanceof Error ? error.message : 'Pencarian gagal', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [submitted, type, toast]);

  const pickTag = (tag: string) => {
    setQuery(tag);
    setSubmitted(tag);
  };

  return (
    <PageContainer
      aside={
        <Card className="p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold">
            <TrendingUp className="h-4 w-4 text-primary" /> Topik hangat
          </h2>
          <div className="space-y-2">
            {trends.map((trend) => (
              <button
                key={trend.tag}
                type="button"
                onClick={() => pickTag(trend.tag)}
                className="flex w-full items-center justify-between rounded-lg px-1 py-1 text-left hover:bg-secondary/50"
              >
                <span className="text-sm font-semibold">#{trend.tag}</span>
                <span className="text-[11px] text-muted-foreground">{trend.postCount} post</span>
              </button>
            ))}
          </div>
        </Card>
      }
    >
      <PageHeader title="Jelajah" subtitle="Cari akun, postingan, dan tagar" />

      <div className="p-4">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setSubmitted(query);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari di Sorai..."
              className="pl-9"
            />
          </div>
          <Button type="submit" variant="gradient">
            Cari
          </Button>
        </form>
      </div>

      <Tabs
        value={type}
        onChange={(value) => setType(value as typeof type)}
        tabs={[
          { value: 'all', label: 'Semua' },
          { value: 'users', label: 'Akun' },
          { value: 'posts', label: 'Postingan' },
          { value: 'hashtags', label: 'Tagar' },
        ]}
        className="px-2"
      />

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : !submitted ? (
        <div className="p-4">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-bold">
            <TrendingUp className="h-4 w-4 text-primary" /> Trending sekarang
          </h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {trends.map((trend, index) => (
              <button
                key={trend.tag}
                type="button"
                onClick={() => pickTag(trend.tag)}
                className="rounded-2xl border border-border bg-card/70 p-3 text-left transition-colors hover:border-primary/40"
              >
                <p className="text-[11px] text-muted-foreground">#{index + 1} Trending</p>
                <p className="truncate text-sm font-bold">#{trend.tag}</p>
                <p className="text-[11px] text-muted-foreground">{trend.postCount} post</p>
              </button>
            ))}
          </div>
        </div>
      ) : result ? (
        <div>
          {result.users.length > 0 ? (
            <section className="border-b border-border/70 p-4">
              <h2 className="mb-2 flex items-center gap-2 text-sm font-bold">
                <Users className="h-4 w-4" /> Akun
              </h2>
              <div className="space-y-1">
                {result.users.map((account) => (
                  <Link
                    key={account.id}
                    href={profileHref(account.username)}
                    className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-secondary/50"
                  >
                    <Avatar src={account.avatarUrl} name={account.displayName} size="sm" />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 truncate text-sm font-semibold">
                        {account.displayName}
                        {account.isVerified ? <VerifiedBadge className="h-3.5 w-3.5" /> : null}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">@{account.username}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {result.hashtags.length > 0 ? (
            <section className="border-b border-border/70 p-4">
              <h2 className="mb-2 text-sm font-bold">Tagar</h2>
              <div className="flex flex-wrap gap-2">
                {result.hashtags.map((tag) => (
                  <button
                    key={tag.tag}
                    type="button"
                    onClick={() => pickTag(tag.tag)}
                    className="rounded-full border border-border px-3 py-1 text-xs font-medium hover:border-primary/50 hover:text-primary"
                  >
                    #{tag.tag} · {tag.postCount}
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          {result.posts.length > 0 ? (
            <section>
              <h2 className="px-4 pt-4 text-sm font-bold">Postingan</h2>
              {result.posts.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </section>
          ) : null}

          {result.users.length === 0 && result.posts.length === 0 && result.hashtags.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Search className="h-6 w-6" />}
                title={`Tidak ada hasil untuk "${submitted}"`}
                description="Coba kata kunci lain atau jelajahi topik trending."
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </PageContainer>
  );
}
