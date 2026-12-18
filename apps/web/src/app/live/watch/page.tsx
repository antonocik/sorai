'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Copy, Loader2, Radio, RadioIcon, Users } from 'lucide-react';
import type { LiveStreamDTO } from '@sorai/shared';
import type { LiveSocket } from '@sorai/api-client';
import { api } from '@/lib/api';
import { liveHref } from '@/lib/routes';
import { compactNumber } from '@/lib/utils';
import { useAuth, useToast } from '@/components/providers';
import { HlsVideo } from '@/components/media';
import { LiveChatPanel } from '@/components/live-chat';
import { PageHeader } from '@/components/widgets';
import { Avatar, Badge, Button, Card, VerifiedBadge } from '@/components/ui';
import { profileHref } from '@/lib/routes';

export default function LiveWatchPage() {
  return (
    <React.Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Memuat siaran…</div>}>
      <LiveWatchContent />
    </React.Suspense>
  );
}

function LiveWatchContent() {
  const searchParams = useSearchParams();
  const id = searchParams.get('id') ?? undefined;
  const { user } = useAuth();
  const { toast } = useToast();
  const [stream, setStream] = React.useState<LiveStreamDTO | null>(null);
  const [socket, setSocket] = React.useState<LiveSocket | null>(null);
  const [viewers, setViewers] = React.useState(0);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    if (!id) return;
    try {
      setStream(await api.getLive(id));
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Siaran tidak ditemukan', 'error');
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    if (!id) return;
    let active = true;
    let liveSocket: LiveSocket | null = null;
    void (async () => {
      liveSocket = await api.connectLiveSocket();
      if (!active) {
        liveSocket.close();
        return;
      }
      liveSocket.on('connect', () => liveSocket?.emit('live:join', { liveStreamId: id }));
      liveSocket.on('live:viewers', (payload) => {
        if (payload.liveStreamId === id) setViewers(payload.viewerCount);
      });
      liveSocket.on('live:status', (payload) => {
        if (payload.liveStreamId !== id) return;
        setStream((current) =>
          current
            ? {
                ...current,
                isLive: payload.isLive,
                status: payload.status as LiveStreamDTO['status'],
              }
            : current,
        );
      });
      liveSocket.on('live:ended', (payload) => {
        if (payload.liveStreamId === id) void load();
      });
      setSocket(liveSocket);
    })();
    return () => {
      active = false;
      liveSocket?.close();
      setSocket(null);
    };
  }, [id, load]);

  const isHost = Boolean(user && stream && user.id === stream.host.id);

  const toggleLive = async () => {
    if (!stream) return;
    try {
      if (stream.isLive) {
        await api.endLive(stream.id);
        toast('Siaran dihentikan', 'success');
      } else {
        await api.startLive(stream.id);
        toast('Siaran ditandai live. Pastikan OBS sudah terhubung.', 'success');
      }
      void load();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal mengubah status', 'error');
    }
  };

  const copy = async (value: string, label: string) => {
    await navigator.clipboard.writeText(value).catch(() => undefined);
    toast(`${label} disalin`, 'success');
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!stream) {
    return (
      <div className="p-8 text-center text-sm text-muted-foreground">Siaran tidak ditemukan.</div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1180px]">
      <PageHeader
        title={stream.title}
        subtitle={`@${stream.host.username} · ${compactNumber(viewers || stream.viewerCount)} penonton`}
        back
        action={
          isHost ? (
            <Button
              variant={stream.isLive ? 'destructive' : 'gradient'}
              size="sm"
              onClick={() => void toggleLive()}
            >
              <Radio className="h-4 w-4" />
              {stream.isLive ? 'Akhiri' : 'Mulai'}
            </Button>
          ) : null
        }
      />

      <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <div className="relative bg-black">
            {stream.isLive ? (
              <HlsVideo
                src={stream.playbackUrl}
                poster={stream.thumbnailUrl}
                className="aspect-video w-full"
              />
            ) : (
              <div className="relative flex aspect-video w-full flex-col items-center justify-center gap-3 overflow-hidden bg-gradient-to-br from-orange-500/20 via-black to-pink-500/15 text-center">
                {stream.thumbnailUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={stream.thumbnailUrl}
                    alt={stream.title}
                    className="absolute inset-0 h-full w-full object-cover opacity-30"
                  />
                ) : null}
                <div className="relative z-10 px-4">
                  <RadioIcon className="mx-auto h-10 w-10 text-white/80" />
                  <p className="mt-2 text-lg font-bold">
                    {stream.status === 'ENDED' ? 'Siaran telah berakhir' : 'Menunggu siaran dimulai'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {stream.status === 'ENDED'
                      ? 'Terima kasih sudah menonton!'
                      : isHost
                        ? 'Hubungkan OBS dengan stream key, lalu tekan Mulai.'
                        : 'Host akan segera memulai siaran.'}
                  </p>
                </div>
              </div>
            )}
            {stream.isLive ? (
              <div className="absolute left-3 top-3 flex items-center gap-2">
                <Badge tone="live">
                  <span className="animate-live mr-1 h-1.5 w-1.5 rounded-full bg-white" /> Live
                </Badge>
                <span className="flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] text-white">
                  <Users className="h-3 w-3" /> {compactNumber(viewers || stream.viewerCount)}
                </span>
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-3 border-b border-border p-4">
            <Link href={profileHref(stream.host.username)}>
              <Avatar
                src={stream.host.avatarUrl}
                name={stream.host.displayName}
                size="md"
                ring={stream.isLive}
              />
            </Link>
            <div className="min-w-0 flex-1">
              <Link
                href={profileHref(stream.host.username)}
                className="flex items-center gap-1 text-sm font-bold"
              >
                {stream.host.displayName}
                {stream.host.isVerified ? <VerifiedBadge className="h-3.5 w-3.5" /> : null}
              </Link>
              <p className="truncate text-xs text-muted-foreground">
                @{stream.host.username} · {compactNumber(stream.peakViewerCount)} puncak penonton
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const value = `${window.location.origin}${liveHref(stream.id)}`;
                void copy(value, 'Tautan siaran');
              }}
            >
              <Copy className="h-3.5 w-3.5" /> Bagikan
            </Button>
          </div>

          {stream.description ? (
            <p className="border-b border-border p-4 text-sm text-muted-foreground">
              {stream.description}
            </p>
          ) : null}

          {isHost ? (
            <Card className="m-4 space-y-2 p-4">
              <h2 className="text-sm font-bold">Kredensial siaran</h2>
              {stream.streamKey ? (
                <div className="flex items-center gap-2 rounded-xl border border-border bg-secondary/40 px-3 py-2">
                  <code className="min-w-0 flex-1 truncate text-xs">{stream.streamKey}</code>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => void copy(stream.streamKey!, 'Stream key')}
                    aria-label="Salin stream key"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Stream key hanya ditampilkan saat siaran dibuat. Buat siaran baru jika perlu key
                  baru.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void copy('rtmp://localhost:1935', 'Server RTMP')}
                >
                  <Copy className="h-3.5 w-3.5" /> Salin RTMP
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void copy(stream.playbackUrl, 'URL HLS')}
                >
                  <Copy className="h-3.5 w-3.5" /> Salin HLS
                </Button>
              </div>
            </Card>
          ) : null}
        </div>

        <div className="h-[520px] border-l border-border lg:h-[calc(100vh-120px)]">
          <LiveChatPanel
            liveStreamId={stream.id}
            hostId={stream.host.id}
            socket={socket}
            tipEnabled={stream.tipEnabled}
          />
        </div>
      </div>
    </div>
  );
}
