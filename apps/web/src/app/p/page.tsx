'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import type { PostDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { useToast } from '@/components/providers';
import { PostCard, PostSkeleton } from '@/components/post-card';
import { CommentSection } from '@/components/comments';
import { PostComposer } from '@/components/post-composer';
import { PageContainer, PageHeader, TrendsCard } from '@/components/widgets';
import { EmptyState } from '@/components/ui';

export default function PostDetailPage() {
  return (
    <React.Suspense fallback={<PostSkeleton />}>
      <PostDetailContent />
    </React.Suspense>
  );
}

function PostDetailContent() {
  const searchParams = useSearchParams();
  const postId = searchParams.get('id') ?? undefined;
  const { toast } = useToast();
  const [post, setPost] = React.useState<PostDTO | null>(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    if (!postId) return;
    setLoading(true);
    try {
      setPost(await api.getPost(postId));
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Postingan tidak ditemukan', 'error');
      setPost(null);
    } finally {
      setLoading(false);
    }
  }, [postId, toast]);

  React.useEffect(() => {
    void load();
  }, [load]);

  return (
    <PageContainer aside={<TrendsCard />}>
      <PageHeader title="Postingan" subtitle="Percakapan dan balasan" back />
      {loading ? (
        <PostSkeleton />
      ) : !post ? (
        <div className="p-6">
          <EmptyState title="Postingan tidak tersedia" description="Mungkin sudah dihapus." />
        </div>
      ) : (
        <>
          <PostCard post={post} detail onUpdate={setPost} />
          <div className="border-b border-border/70">
            <PostComposer replyTo={post} onCreated={() => void load()} />
          </div>
          <CommentSection
            postId={post.id}
            onCountChange={(delta) =>
              setPost((current) =>
                current
                  ? {
                      ...current,
                      counts: { ...current.counts, comments: current.counts.comments + delta },
                    }
                  : current,
              )
            }
          />
        </>
      )}
      {loading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : null}
    </PageContainer>
  );
}
