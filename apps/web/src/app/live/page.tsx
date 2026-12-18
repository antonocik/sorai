'use client';

import * as React from 'react';
import Link from 'next/link';
import { Copy, Loader2, Radio, Sparkles, Tv } from 'lucide-react';
import type { LiveCredentials, LiveStreamDTO } from '@sorai/shared';
import { api } from '@/lib/api';
import { compactNumber, timeAgo } from '@/lib/utils';
import { useAuth, useToast } from '@/components/providers';
import { PageContainer, PageHeader } from '@/components/widgets';
import { Avatar, Badge, Button, Card, Dialog, EmptyState, Input, Textarea } from '@/components/ui';
import { liveHref } from '@/lib/routes';

export default function LivePage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [streams, setStreams] = React.useState<LiveStreamDTO[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [creating, setCreating] = React.useState(false);
  const [credentials, setCredentials] = React.useState<LiveCredentials | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      setStreams(await api.listLive());
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal memuat siaran', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    if (!user) {
      toast('Masuk dulu untuk memulai siaran', 'error');
      return;
    }
    if (!title.trim()) {
      toast('Judul siaran wajib diisi', 'error');
      return;
    }
    setCreating(true);
    try {
      const result = await api.createLive({
        title: title.trim(),
        description: description.trim() || undefined,
      });
      setCredentials(result);
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      void load();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal membuat siaran', 'error');
    } finally {
      setCreating(false);
    }
  };

  const copy = async (value: string, label: string) => {
    await navigator.clipboard.writeText(value).catch(() => undefined);
    toast(`${label} disalin`, 'success');
  };

  return (
    <PageContainer>
      <PageHeader
        title="Live"
        subtitle="Siaran langsung dari kreator Sorai"
        action={
          <Button variant="gradient" size="sm" onClick={() => setCreateOpen(true)}>
            <Radio className="h-4 w-4" /> Mulai Live
          </Button>
        }
      />

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : streams.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<Tv className="h-7 w-7" />}
            title="Belum ada siaran"
            description="Jadilah yang pertama memulai siaran langsung di Sorai."
            action={
              <Button variant="gradient" onClick={() => setCreateOpen(true)}>
                Mulai Live
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          {streams.map((stream) => (
            <Link key={stream.id} href={liveHref(stream.id)}>
              <Card className="group overflow-hidden transition-colors hover:border-primary/40">
                <div className="relative aspect-video bg-secondary">
                  {stream.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={stream.thumbnailUrl}
                      alt={stream.title}
                      className="h-full w-full object-cover transition-transform group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-gradient-to-br from-orange-500/30 to-pink-500/20">
                      <Radio className="h-10 w-10 text-white/70" />
                    </div>
                  )}
                  <div className="absolute left-2 top-2 flex gap-1">
                    {stream.isLive ? (
                      <Badge tone="live">
                        <span className="animate-live mr-1 h-1.5 w-1.5 rounded-full bg-white" />
                        Live
                      </Badge>
                    ) : (
                      <Badge>Terjadwal</Badge>
                    )}
                  </div>
                  {stream.isLive ? (
                    <span className="absolute right-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">
                      {compactNumber(stream.viewerCount)} penonton
                    </span>
                  ) : null}
                </div>
                <div className="p-3">
                  <p className="line-clamp-1 text-sm font-bold">{stream.title}</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <Avatar src={stream.host.avatarUrl} name={stream.host.displayName} size="xs" />
                    <span className="truncate text-xs text-muted-foreground">
                      {stream.host.displayName} ·{' '}
                      {stream.isLive
                        ? `mulai ${timeAgo(stream.startedAt ?? stream.createdAt)} lalu`
                        : 'segera hadir'}
                    </span>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Mulai siaran langsung"
        description="Dapatkan stream key lalu hubungkan OBS atau kamera HP."
      >
        <div className="space-y-3">
          <Input
            placeholder="Judul siaran"
            value={title}
            maxLength={140}
            onChange={(event) => setTitle(event.target.value)}
          />
          <Textarea
            placeholder="Deskripsi (opsional)"
            value={description}
            maxLength={500}
            onChange={(event) => setDescription(event.target.value)}
          />
          <Button
            variant="gradient"
            className="w-full"
            onClick={() => void create()}
            disabled={creating}
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Buat siaran
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(credentials)}
        onClose={() => setCredentials(null)}
        title="Stream key kamu"
        description="Masukkan ke OBS Studio: Settings → Stream → Custom."
      >
        {credentials ? (
          <div className="space-y-3">
            {[
              { label: 'Server RTMP', value: credentials.rtmpUrl },
              { label: 'Stream key', value: credentials.streamKey },
              { label: 'URL HLS', value: credentials.hlsUrl },
            ].map((item) => (
              <div key={item.label} className="space-y-1">
                <p className="text-xs text-muted-foreground">{item.label}</p>
                <div className="flex items-center gap-2 rounded-xl border border-border bg-secondary/40 px-3 py-2">
                  <code className="min-w-0 flex-1 truncate text-xs">{item.value}</code>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => void copy(item.value, item.label)}
                    aria-label={`Salin ${item.label}`}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
            <Link href={liveHref(credentials.liveStream.id)}>
              <Button variant="gradient" className="w-full">
                Buka halaman siaran
              </Button>
            </Link>
          </div>
        ) : null}
      </Dialog>
    </PageContainer>
  );
}
