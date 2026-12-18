'use client';

import * as React from 'react';
import Hls from 'hls.js';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { MediaDTO, PollDTO } from '@sorai/shared';
import { cn, compactNumber } from '@/lib/utils';
import { Button } from './ui';

export const HlsVideo = ({
  src,
  poster,
  className,
  autoPlayMuted = false,
  loop = false,
  showControls = true,
}: {
  src: string;
  poster?: string | null;
  className?: string;
  autoPlayMuted?: boolean;
  loop?: boolean;
  showControls?: boolean;
}) => {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const shellRef = React.useRef<HTMLDivElement>(null);
  const hlsRef = React.useRef<Hls | null>(null);
  const [playing, setPlaying] = React.useState(false);
  const [muted, setMuted] = React.useState(autoPlayMuted);
  const [speed, setSpeed] = React.useState(1);
  const [levels, setLevels] = React.useState<Array<{ index: number; height: number }>>([]);
  const [level, setLevel] = React.useState(-1);
  const [fullscreen, setFullscreen] = React.useState(false);
  const [progress, setProgress] = React.useState(0);

  React.useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src;
    } else if (Hls.isSupported()) {
      const hls = new Hls({
        lowLatencyMode: true,
        enableWorker: true,
        backBufferLength: 30,
      });
      hls.loadSource(src);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        setLevels(
          data.levels
            .map((item, index) => ({ index, height: item.height }))
            .sort((a, b) => b.height - a.height),
        );
      });
      hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => setLevel(data.level));
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) hls.startLoad();
          else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
        }
      });
      hlsRef.current = hls;
    } else {
      video.src = src;
    }

    return () => {
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [src]);

  React.useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = muted;
    video.playbackRate = speed;
  }, [muted, speed]);

  React.useEffect(() => {
    const shell = shellRef.current;
    const video = videoRef.current;
    if (!shell || !video || !autoPlayMuted) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            void video.play().catch(() => undefined);
          } else {
            video.pause();
          }
        }
      },
      { threshold: 0.55 },
    );
    observer.observe(shell);
    return () => observer.disconnect();
  }, [autoPlayMuted]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => undefined);
    else video.pause();
  };

  const toggleFullscreen = async () => {
    const shell = shellRef.current;
    if (!shell) return;
    if (!document.fullscreenElement) {
      await shell.requestFullscreen().catch(() => undefined);
      setFullscreen(true);
    } else {
      await document.exitFullscreen().catch(() => undefined);
      setFullscreen(false);
    }
  };

  const togglePip = async () => {
    const video = videoRef.current as (HTMLVideoElement & { requestPictureInPicture?: () => Promise<unknown> }) | null;
    if (!video) return;
    if (document.pictureInPictureElement) await document.exitPictureInPicture().catch(() => undefined);
    else await video.requestPictureInPicture?.().catch(() => undefined);
  };

  return (
    <div
      ref={shellRef}
      className={cn('group relative overflow-hidden bg-black', className)}
      onDoubleClick={toggleFullscreen}
    >
      <video
        ref={videoRef}
        poster={poster ?? undefined}
        playsInline
        loop={loop}
        muted={muted}
        className="h-full w-full object-contain"
        onClick={togglePlay}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(event) => {
          const video = event.currentTarget;
          setProgress(video.duration ? (video.currentTime / video.duration) * 100 : 0);
        }}
      />

      {!playing ? (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Putar video"
          className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors hover:bg-black/30"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/15 backdrop-blur-md">
            <Play className="ml-1 h-7 w-7 fill-white text-white" />
          </span>
        </button>
      ) : null}

      {showControls ? (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-2 pt-8 opacity-100 transition-opacity">
          <div className="mb-1.5 h-1 w-full overflow-hidden rounded-full bg-white/20">
            <div className="h-full bg-white/90" style={{ width: `${progress}%` }} />
          </div>
          <div className="flex items-center gap-1 text-white">
            <Button variant="ghost" size="icon-sm" onClick={togglePlay} className="text-white hover:bg-white/15">
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setMuted((value) => !value)}
              className="text-white hover:bg-white/15"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </Button>
            <select
              value={speed}
              onChange={(event) => setSpeed(Number(event.target.value))}
              className="rounded-md bg-black/40 px-1.5 py-1 text-[11px] text-white outline-none"
              aria-label="Kecepatan putar"
            >
              {[0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => (
                <option key={value} value={value}>
                  {value}x
                </option>
              ))}
            </select>
            {levels.length > 1 ? (
              <select
                value={level}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setLevel(value);
                  if (hlsRef.current) hlsRef.current.currentLevel = value;
                }}
                className="rounded-md bg-black/40 px-1.5 py-1 text-[11px] text-white outline-none"
                aria-label="Kualitas video"
              >
                <option value={-1}>Auto</option>
                {levels.map((item) => (
                  <option key={item.index} value={item.index}>
                    {item.height}p
                  </option>
                ))}
              </select>
            ) : null}
            <div className="flex-1" />
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={togglePip}
              className="text-white hover:bg-white/15"
              aria-label="Picture in picture"
            >
              <PictureInPicture2 className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={toggleFullscreen}
              className="text-white hover:bg-white/15"
              aria-label="Layar penuh"
            >
              {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export const MediaGallery = ({ media }: { media: MediaDTO[] }) => {
  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const [active, setActive] = React.useState(0);

  if (media.length === 0) return null;

  const video = media.find((item) => item.kind === 'VIDEO');
  if (video) {
    const isShort = (video.height ?? 0) > (video.width ?? 0);
    return (
      <div className="mt-3 overflow-hidden rounded-2xl border border-border">
        <HlsVideo
          src={video.hlsMasterUrl ?? video.url ?? ''}
          poster={video.thumbnailUrl}
          autoPlayMuted
          loop={isShort}
          className={cn('w-full', isShort ? 'mx-auto aspect-[9/16] max-h-[560px]' : 'aspect-video')}
        />
      </div>
    );
  }

  const scrollTo = (index: number) => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const child = scroller.children[index] as HTMLElement | undefined;
    child?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  };

  if (media.length === 1) {
    const item = media[0]!;
    const ratio = item.width && item.height ? item.width / item.height : 4 / 5;
    return (
      <div className="mt-3 overflow-hidden rounded-2xl border border-border bg-black/40">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={item.url ?? ''}
          alt="Lampiran postingan"
          className="max-h-[620px] w-full object-cover"
          style={{ aspectRatio: `${Math.min(Math.max(ratio, 0.6), 1.91)}` }}
          loading="lazy"
        />
      </div>
    );
  }

  return (
    <div className="relative mt-3 overflow-hidden rounded-2xl border border-border bg-black/40">
      <div
        ref={scrollerRef}
        className="scrollbar-hide flex snap-x snap-mandatory overflow-x-auto"
        onScroll={(event) => {
          const target = event.currentTarget;
          const index = Math.round(target.scrollLeft / target.clientWidth);
          setActive(Math.min(media.length - 1, Math.max(0, index)));
        }}
      >
        {media.map((item, index) => (
          <div key={item.id} className="w-full shrink-0 snap-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.url ?? ''}
              alt={`Lampiran ${index + 1}`}
              className="aspect-[4/5] w-full object-cover"
              loading="lazy"
            />
          </div>
        ))}
      </div>

      <button
        type="button"
        aria-label="Sebelumnya"
        onClick={() => scrollTo(Math.max(0, active - 1))}
        className="absolute left-2 top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur group-hover:flex sm:flex"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label="Berikutnya"
        onClick={() => scrollTo(Math.min(media.length - 1, active + 1))}
        className="absolute right-2 top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur group-hover:flex sm:flex"
      >
        <ChevronRight className="h-4 w-4" />
      </button>

      <div className="absolute inset-x-0 top-2 flex items-center justify-center gap-1">
        {media.map((item, index) => (
          <span
            key={item.id}
            className={cn(
              'h-1.5 rounded-full transition-all',
              index === active ? 'w-4 bg-white' : 'w-1.5 bg-white/50',
            )}
          />
        ))}
      </div>
      <div className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">
        {active + 1}/{media.length}
      </div>
    </div>
  );
};

export const PollCard = ({
  poll,
  onVote,
  disabled,
}: {
  poll: PollDTO;
  onVote: (optionId: string) => Promise<void>;
  disabled?: boolean;
}) => {
  const [pending, setPending] = React.useState<string | null>(null);
  const ended = poll.endsAt ? new Date(poll.endsAt) < new Date() : false;
  const voted = Boolean(poll.votedOptionId);

  return (
    <div className="mt-3 space-y-2 rounded-2xl border border-border bg-secondary/30 p-3">
      <p className="text-sm font-semibold">{poll.question}</p>
      {poll.options.map((option) => {
        const percent = poll.totalVotes ? Math.round((option.voteCount / poll.totalVotes) * 100) : 0;
        const selected = poll.votedOptionId === option.id;
        return (
          <button
            key={option.id}
            type="button"
            disabled={disabled || voted || ended || pending !== null}
            onClick={async () => {
              setPending(option.id);
              try {
                await onVote(option.id);
              } finally {
                setPending(null);
              }
            }}
            className={cn(
              'relative w-full overflow-hidden rounded-xl border px-3 py-2.5 text-left text-sm transition-colors',
              selected ? 'border-primary/60 bg-primary/10' : 'border-border hover:bg-secondary/60',
            )}
          >
            {voted || ended ? (
              <span
                className={cn(
                  'absolute inset-y-0 left-0 -z-0 transition-all',
                  selected ? 'bg-primary/20' : 'bg-secondary',
                )}
                style={{ width: `${percent}%` }}
              />
            ) : null}
            <span className="relative flex items-center justify-between gap-2">
              <span className={cn('font-medium', selected && 'text-primary')}>{option.label}</span>
              {voted || ended ? (
                <span className="text-xs text-muted-foreground">{percent}%</span>
              ) : null}
            </span>
          </button>
        );
      })}
      <p className="text-[11px] text-muted-foreground">
        {compactNumber(poll.totalVotes)} suara {ended ? '• polling berakhir' : ''}
      </p>
    </div>
  );
};
