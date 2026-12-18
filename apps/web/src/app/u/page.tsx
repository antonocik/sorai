'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  BadgeCheck,
  CalendarDays,
  Crown,
  Loader2,
  MapPin,
  MessageCircle,
  Settings,
  UserPlus,
} from 'lucide-react';
import type { PostDTO, TierDTO, UserDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { formatRupiah, timeAgo } from '@/lib/utils';
import { useAuth, useToast } from '@/components/providers';
import { PostCard, PostSkeleton } from '@/components/post-card';
import { PageContainer, PageHeader } from '@/components/widgets';
import { Avatar, Badge, Button, Card, EmptyState, Tabs } from '@/components/ui';

export default function ProfilePage() {
  return (
    <React.Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Memuat profil…</div>}>
      <ProfileContent />
    </React.Suspense>
  );
}

function ProfileContent() {
  const searchParams = useSearchParams();
  const username = searchParams.get('username') ?? '';
  const router = useRouter();
  const { user: viewer } = useAuth();
  const { toast } = useToast();
  const [profile, setProfile] = React.useState<UserDTO | null>(null);
  const [posts, setPosts] = React.useState<PostDTO[]>([]);
  const [tiers, setTiers] = React.useState<TierDTO[]>([]);
  const [tab, setTab] = React.useState<'posts' | 'media' | 'about'>('posts');
  const [loading, setLoading] = React.useState(true);
  const [following, setFollowing] = React.useState(false);

  const load = React.useCallback(async () => {
    if (!username) return;
    setLoading(true);
    try {
      const [user, feed, tierList] = await Promise.all([
        api.getUser(username),
        api.getUserPosts(username),
        api.getCreatorTiers(username).catch(() => []),
      ]);
      setProfile(user);
      setPosts(feed.items);
      setTiers(tierList);
      setFollowing(Boolean(user.isFollowing));
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Profil tidak ditemukan', 'error');
    } finally {
      setLoading(false);
    }
  }, [username, toast]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const isSelf = viewer?.id === profile?.id;
  const mediaPosts = posts.filter((post) => post.media.length > 0);

  const openDm = async () => {
    if (!viewer) {
      toast('Masuk dulu untuk mengirim pesan', 'error');
      return;
    }
    if (!profile) return;
    try {
      const conversation = await api.createConversation(profile.id);
      router.push(`/messages?c=${conversation.id}`);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal membuka DM', 'error');
    }
  };

  if (loading) {
    return (
      <PageContainer>
        <div className="flex justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </PageContainer>
    );
  }

  if (!profile) {
    return (
      <PageContainer>
        <div className="p-6">
          <EmptyState title="Profil tidak ditemukan" description="Periksa kembali username." />
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader title={profile.displayName} subtitle={`@${profile.username}`} back />

      <div className="relative">
        <div className="h-40 w-full overflow-hidden bg-gradient-to-br from-orange-500/40 via-pink-500/25 to-purple-500/30 sm:h-52">
          {profile.bannerUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.bannerUrl} alt="Banner" className="h-full w-full object-cover" />
          ) : null}
        </div>
        <div className="px-4 pb-4">
          <div className="flex items-end justify-between">
            <div className="-mt-12 rounded-full border-4 border-background">
              <Avatar src={profile.avatarUrl} name={profile.displayName} size="xl" />
            </div>
            <div className="flex items-center gap-2 pb-1">
              {isSelf ? (
                <Link href="/studio">
                  <Button variant="outline" size="sm">
                    <Settings className="h-4 w-4" /> Kelola profil
                  </Button>
                </Link>
              ) : (
                <>
                  <Button
                    variant={following ? 'secondary' : 'default'}
                    size="sm"
                    onClick={async () => {
                      if (!viewer) {
                        toast('Masuk dulu untuk mengikuti', 'error');
                        return;
                      }
                      try {
                        const result = following
                          ? await api.unfollow(profile.id)
                          : await api.follow(profile.id);
                        setFollowing(result.following);
                        setProfile({
                          ...profile,
                          followerCount: result.followerCount,
                        });
                      } catch (error) {
                        toast(error instanceof Error ? error.message : 'Gagal mengikuti', 'error');
                      }
                    }}
                  >
                    {following ? 'Diikuti' : <><UserPlus className="h-4 w-4" /> Ikuti</>}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => void openDm()}>
                    <MessageCircle className="h-4 w-4" /> Pesan
                  </Button>
                </>
              )}
            </div>
          </div>

          <div className="mt-3">
            <h1 className="flex items-center gap-1.5 text-xl font-extrabold">
              {profile.displayName}
              {profile.isVerified ? <BadgeCheck className="h-5 w-5 text-sky-400" /> : null}
              {profile.isCreator ? <Badge tone="accent">Kreator</Badge> : null}
              {profile.activeBadge ? <Badge tone="premium">{profile.activeBadge}</Badge> : null}
            </h1>
            <p className="text-sm text-muted-foreground">@{profile.username}</p>
            {profile.bio ? <p className="mt-2 text-sm leading-relaxed">{profile.bio}</p> : null}
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {profile.location ? (
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" /> {profile.location}
                </span>
              ) : null}
              <span className="flex items-center gap-1">
                <CalendarDays className="h-3.5 w-3.5" /> Bergabung {timeAgo(profile.createdAt)}
              </span>
              {profile.website ? (
                <a
                  href={profile.website}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary hover:underline"
                >
                  {profile.website.replace(/^https?:\/\//, '')}
                </a>
              ) : null}
            </div>
            <div className="mt-3 flex gap-4 text-sm">
              <span>
                <strong>{profile.postCount}</strong>{' '}
                <span className="text-muted-foreground">Postingan</span>
              </span>
              <span>
                <strong>{profile.followerCount}</strong>{' '}
                <span className="text-muted-foreground">Pengikut</span>
              </span>
              <span>
                <strong>{profile.followingCount}</strong>{' '}
                <span className="text-muted-foreground">Mengikuti</span>
              </span>
              {profile.totalEarnings !== '0' ? (
                <span>
                  <strong>{formatRupiah(profile.totalEarnings)}</strong>{' '}
                  <span className="text-muted-foreground">Pendapatan</span>
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {tiers.length > 0 ? (
        <div className="border-y border-border/70 px-4 py-4">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-bold">
            <Crown className="h-4 w-4 text-amber-400" /> Langganan eksklusif
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {tiers.map((tier) => (
              <Card
                key={tier.id}
                className="border-amber-500/20 bg-gradient-to-br from-amber-500/10 via-card to-pink-500/5 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-2 text-sm font-bold">
                      {tier.name}
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold text-black"
                        style={{ backgroundColor: tier.badgeColor }}
                      >
                        {tier.badgeLabel}
                      </span>
                    </p>
                    <p className="text-lg font-extrabold text-amber-300">
                      {formatRupiah(tier.priceAmount)}
                      <span className="text-xs font-normal text-muted-foreground">/bulan</span>
                    </p>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {tier.subscriberCount ?? 0} member
                  </span>
                </div>
                {tier.description ? (
                  <p className="mt-1 text-xs text-muted-foreground">{tier.description}</p>
                ) : null}
                <ul className="mt-2 space-y-1">
                  {tier.benefits.slice(0, 4).map((benefit) => (
                    <li key={benefit} className="text-xs text-foreground/80">
                      • {benefit}
                    </li>
                  ))}
                </ul>
                <Button
                  variant={tier.isSubscribed ? 'secondary' : 'gradient'}
                  size="sm"
                  className="mt-3 w-full"
                  disabled={isSelf || tier.isSubscribed}
                  onClick={async () => {
                    if (!viewer) {
                      toast('Masuk dulu untuk berlangganan', 'error');
                      return;
                    }
                    try {
                      await api.subscribe(tier.id);
                      toast(`Berlangganan ${tier.name} aktif!`, 'success');
                      void load();
                    } catch (error) {
                      toast(error instanceof Error ? error.message : 'Gagal berlangganan', 'error');
                    }
                  }}
                >
                  {tier.isSubscribed ? 'Sudah berlangganan' : 'Langganan'}
                </Button>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      <Tabs
        value={tab}
        onChange={(value) => setTab(value as typeof tab)}
        tabs={[
          { value: 'posts', label: 'Postingan', count: posts.length },
          { value: 'media', label: 'Media', count: mediaPosts.length },
          { value: 'about', label: 'Tentang' },
        ]}
        className="px-2"
      />

      {tab === 'about' ? (
        <div className="space-y-3 p-4">
          <Card className="p-4">
            <h3 className="text-sm font-bold">Tentang {profile.displayName}</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {profile.bio ?? 'Belum ada deskripsi.'}
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div>
                <dt className="text-muted-foreground">Peran</dt>
                <dd className="font-semibold">{profile.role}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Lokasi</dt>
                <dd className="font-semibold">{profile.location ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Total pendapatan</dt>
                <dd className="font-semibold">{formatRupiah(profile.totalEarnings)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Status</dt>
                <dd className="font-semibold">{profile.isVerified ? 'Terverifikasi' : 'Standar'}</dd>
              </div>
            </dl>
          </Card>
        </div>
      ) : (
        <>
          {(tab === 'posts' ? posts : mediaPosts).length === 0 ? (
            <div className="p-6">
              <EmptyState
                title={tab === 'posts' ? 'Belum ada postingan' : 'Belum ada media'}
                description="Konten akan muncul di sini."
              />
            </div>
          ) : (
            (tab === 'posts' ? posts : mediaPosts).map((post) => (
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
        </>
      )}
      {loading ? <PostSkeleton /> : null}
    </PageContainer>
  );
}
