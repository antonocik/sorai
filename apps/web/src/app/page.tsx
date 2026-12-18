'use client';

import * as React from 'react';
import Link from 'next/link';
import { Loader2, Plus, Sparkles } from 'lucide-react';
import type { PostDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { useAuth, useToast } from '@/components/providers';
import { PostCard, PostSkeleton } from '@/components/post-card';
import { PostComposer } from '@/components/post-composer';
import {
  LiveNowCard,
  PageContainer,
  PageHeader,
  SuggestedCreators,
  TrendsCard,
  WalletMiniCard,
} from '@/components/widgets';
import { Button, EmptyState, Tabs } from '@/components/ui';

export default function HomePage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [tab, setTab] = React.useState<'for-you' | 'following'>('for-you');
  const [posts, setPosts] = React.useState<PostDTO[]>([]);
  const [cursor, setCursor] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const sentinel = React.useRef<HTMLDivElement>(null);

  const load = React.useCallback(
    async (reset: boolean, activeTab: 'for-you' | 'following') => {
      if (reset) setLoading(true);
      else setLoadingMore(true);
      try {
        const page =
          activeTab === 'following'
            ? await api.getFollowingFeed(reset ? undefined : cursor ?? undefined)
            : await api.getForYou(reset ? undefined : cursor ?? undefined);
        setPosts((current) => (reset ? page.items : [...current, ...page.items]));
        setCursor(page.nextCursor);
      } catch (error) {
        if (reset) setPosts([]);
        toast(error instanceof Error ? error.message : 'Gagal memuat feed', 'error');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [cursor, toast],
  );

  React.useEffect(() => {
    setPosts([]);
    setCursor(null);
    void load(true, tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  React.useEffect(() => {
    const node = sentinel.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && cursor && !loading && !loadingMore) {
          void load(false, tab);
        }
      },
      { rootMargin: '400px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [cursor, loading, loadingMore, load, tab]);

  return (
    <PageContainer
      aside={
        <>
          <WalletMiniCard />
          <TrendsCard />
          <LiveNowCard />
          <SuggestedCreators />
          <p className="px-2 text-[11px] leading-relaxed text-muted-foreground">
            Sorai adalah ekosistem mandiri: mikroblog, galeri visual, video, live streaming, dan DM
            dalam satu tempat.
          </p>
        </>
      }
    >
      <PageHeader
        title="Beranda"
        subtitle="Sorotan dari kreator dan orang yang kamu ikuti"
        action={
          <Link href="/studio">
            <Button variant="gradient" size="sm">
              <Plus className="h-4 w-4" /> Buat
            </Button>
          </Link>
        }
      />

      <div className="sticky top-[57px] z-10 border-b border-border/70 bg-background/85 backdrop-blur-xl">
        <Tabs
          value={tab}
          onChange={(value) => setTab(value as 'for-you' | 'following')}
          tabs={[
            { value: 'for-you', label: 'Untuk Anda', icon: <Sparkles className="h-3.5 w-3.5" /> },
            { value: 'following', label: 'Mengikuti' },
          ]}
          className="border-b-0 px-2"
        />
      </div>

      <PostComposer
        onCreated={(post) => {
          setPosts((current) => [post, ...current]);
          setTab('for-you');
        }}
      />

      {loading ? (
        <>
          <PostSkeleton />
          <PostSkeleton />
          <PostSkeleton />
        </>
      ) : !user && tab === 'following' ? (
        <div className="p-6">
          <EmptyState
            title="Masuk untuk melihat feed Mengikuti"
            description="Feed Mengikuti menampilkan postingan dari akun yang kamu ikuti."
            action={
              <Link href="/login">
                <Button variant="gradient">Masuk</Button>
              </Link>
            }
          />
        </div>
      ) : posts.length === 0 ? (
        <div className="p-6">
          <EmptyState
            title="Belum ada postingan"
            description="Ikuti beberapa kreator atau buat postingan pertamamu."
            action={
              <Link href="/explore">
                <Button variant="outline">Jelajahi Sorai</Button>
              </Link>
            }
          />
        </div>
      ) : (
        posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            onUpdate={(updated) =>
              setPosts((current) =>
                current.map((item) => (item.id === post.id ? updated : item)),
              )
            }
          />
        ))
      )}

      <div ref={sentinel} className="flex justify-center py-6">
        {loadingMore ? <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /> : null}
        {!cursor && posts.length > 0 ? (
          <p className="text-xs text-muted-foreground">Kamu sudah di ujung feed ✨</p>
        ) : null}
      </div>
    </PageContainer>
  );
}
