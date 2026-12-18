'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  BarChart3,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type { MediaDTO, PostDTO } from '@sorai/shared';
import { LIMITS } from '@sorai/shared';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { uploadFileWithProgress } from '@/lib/upload';
import { useAuth, useToast } from './providers';
import { Avatar, Button, Input, Progress, Textarea } from './ui';

interface UploadingFile {
  id: string;
  name: string;
  progress: number;
}

export const PostComposer = ({
  onCreated,
  replyTo,
  quoteOf,
  autoFocus = false,
}: {
  onCreated?: (post: PostDTO) => void;
  replyTo?: PostDTO | null;
  quoteOf?: PostDTO | null;
  autoFocus?: boolean;
}) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [content, setContent] = React.useState('');
  const [kind, setKind] = React.useState<'TEXT' | 'IMAGE' | 'VIDEO'>('TEXT');
  const [videoFormat, setVideoFormat] = React.useState<'SHORT_VIDEO' | 'LONG_VIDEO'>('SHORT_VIDEO');
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [visibility, setVisibility] = React.useState<'PUBLIC' | 'FOLLOWERS' | 'SUBSCRIBERS'>(
    'PUBLIC',
  );
  const [media, setMedia] = React.useState<MediaDTO[]>([]);
  const [uploading, setUploading] = React.useState<UploadingFile[]>([]);
  const [poll, setPoll] = React.useState<{ question: string; options: string[] } | null>(null);
  const [posting, setPosting] = React.useState(false);
  const imageInput = React.useRef<HTMLInputElement>(null);
  const videoInput = React.useRef<HTMLInputElement>(null);

  const limit = kind === 'TEXT' ? LIMITS.postChars : LIMITS.postLongChars;
  const busy = uploading.length > 0;

  const uploadImages = async (files: FileList | null) => {
    if (!files?.length) return;
    const selected = Array.from(files).slice(0, LIMITS.maxImagesPerPost - media.length);
    setKind('IMAGE');
    for (const file of selected) {
      const id = `${file.name}-${Date.now()}`;
      setUploading((current) => [...current, { id, name: file.name, progress: 0 }]);
      try {
        const uploaded = await uploadFileWithProgress(file, (percent) =>
          setUploading((current) =>
            current.map((item) => (item.id === id ? { ...item, progress: percent } : item)),
          ),
        );
        setMedia((current) => [...current, uploaded]);
      } catch (error) {
        toast(error instanceof Error ? error.message : 'Gagal mengunggah gambar', 'error');
      } finally {
        setUploading((current) => current.filter((item) => item.id !== id));
      }
    }
  };

  const uploadVideo = async (file: File | undefined) => {
    if (!file) return;
    setKind('VIDEO');
    const id = `${file.name}-${Date.now()}`;
    setUploading((current) => [...current, { id, name: file.name, progress: 0 }]);
    try {
      const duration = await new Promise<number>((resolve) => {
        const element = document.createElement('video');
        element.preload = 'metadata';
        element.onloadedmetadata = () => resolve(element.duration || 0);
        element.onerror = () => resolve(0);
        element.src = URL.createObjectURL(file);
      });
      setVideoFormat(duration > 180 ? 'LONG_VIDEO' : 'SHORT_VIDEO');
      const uploaded = await uploadFileWithProgress(file, (percent) =>
        setUploading((current) =>
          current.map((item) => (item.id === id ? { ...item, progress: percent } : item)),
        ),
      );
      setMedia([uploaded]);
      toast('Video diunggah. Transcoding HLS berjalan di latar belakang.', 'info');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal mengunggah video', 'error');
    } finally {
      setUploading((current) => current.filter((item) => item.id !== id));
    }
  };

  const submit = async () => {
    if (!user || posting) return;
    if (!content.trim() && media.length === 0 && !quoteOf && !poll) {
      toast('Tulis sesuatu atau lampirkan media', 'error');
      return;
    }
    if (kind === 'TEXT' && content.length > LIMITS.postChars) {
      toast(`Maksimal ${LIMITS.postChars} karakter untuk post teks`, 'error');
      return;
    }
    if (kind === 'VIDEO' && media.length !== 1) {
      toast('Pilih satu video', 'error');
      return;
    }
    if (videoFormat === 'LONG_VIDEO' && !title.trim()) {
      toast('Judul video panjang wajib diisi', 'error');
      return;
    }
    if (
      poll &&
      (poll.question.trim().length === 0 || poll.options.filter((option) => option.trim()).length < 2)
    ) {
      toast('Polling butuh pertanyaan dan minimal 2 opsi', 'error');
      return;
    }

    setPosting(true);
    try {
      const type = kind === 'IMAGE' ? 'IMAGE' : kind === 'VIDEO' ? videoFormat : 'TEXT';
      const post = await api.createPost({
        type,
        visibility,
        content: content.trim() || undefined,
        title: kind === 'VIDEO' ? title.trim() || undefined : undefined,
        description: kind === 'VIDEO' ? description.trim() || undefined : undefined,
        mediaIds: media.map((item) => item.id),
        replyToId: replyTo?.id,
        quoteOfId: quoteOf?.id,
        poll:
          kind === 'TEXT' && poll
            ? {
                question: poll.question.trim(),
                options: poll.options.map((option) => option.trim()).filter(Boolean),
                durationHours: 24,
              }
            : undefined,
      });
      toast('Postingan terbit!', 'success');
      setContent('');
      setMedia([]);
      setPoll(null);
      setTitle('');
      setDescription('');
      setKind('TEXT');
      setVisibility('PUBLIC');
      onCreated?.(post);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Gagal membuat postingan', 'error');
    } finally {
      setPosting(false);
    }
  };

  if (!user) {
    return (
      <div className="flex flex-col items-center gap-3 border-b border-border/70 px-5 py-8 text-center">
        <Sparkles className="h-6 w-6 text-primary" />
        <p className="text-sm font-semibold">Bergabunglah di Sorai</p>
        <p className="max-w-sm text-xs text-muted-foreground">
          Buat akun untuk memposting, mengirim hadiah, dan berlangganan kreator favoritmu.
        </p>
        <div className="flex gap-2">
          <Link href="/login">
            <Button variant="gradient">Masuk</Button>
          </Link>
          <Link href="/register">
            <Button variant="outline">Daftar</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="border-b border-border/70 px-4 py-4 sm:px-5">
      {replyTo ? (
        <p className="mb-2 pl-12 text-xs text-muted-foreground">
          Membalas <span className="font-semibold text-foreground">@{replyTo.author.username}</span>
        </p>
      ) : null}
      <div className="flex gap-3">
        <Avatar src={user.avatarUrl} name={user.displayName} size="md" />
        <div className="min-w-0 flex-1">
          <Textarea
            value={content}
            autoFocus={autoFocus}
            onChange={(event) => setContent(event.target.value)}
            placeholder={
              replyTo
                ? 'Tulis balasan...'
                : quoteOf
                  ? 'Tambahkan komentar tentang postingan ini...'
                  : 'Apa yang sedang terjadi? Gunakan #tagar dan @mention'
            }
            className="min-h-[80px] border-0 bg-transparent px-0 text-[15px] focus-visible:ring-0"
          />

          {media.length > 0 ? (
            <div className="mb-2 grid grid-cols-3 gap-2">
              {media.map((item) => (
                <div
                  key={item.id}
                  className="relative overflow-hidden rounded-xl border border-border bg-secondary/40"
                >
                  {item.kind === 'VIDEO' ? (
                    <div className="flex aspect-square flex-col items-center justify-center gap-1 text-xs text-muted-foreground">
                      <Video className="h-6 w-6" />
                      {item.status === 'PROCESSING' ? 'Transcoding...' : 'Video siap'}
                    </div>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.thumbnailUrl ?? item.url ?? ''}
                      alt="Pratinjau"
                      className="aspect-square w-full object-cover"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setMedia((current) => current.filter((entry) => entry.id !== item.id))
                    }
                    className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white hover:bg-red-500"
                    aria-label="Hapus media"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          {uploading.map((item) => (
            <div key={item.id} className="mb-2 space-y-1 rounded-xl border border-border p-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="truncate">{item.name}</span>
                <span>{item.progress}%</span>
              </div>
              <Progress value={item.progress} />
            </div>
          ))}

          {quoteOf ? (
            <div className="mb-2 rounded-xl border border-border bg-secondary/30 p-3 text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">@{quoteOf.author.username}</span>{' '}
              {quoteOf.content?.slice(0, 160)}
            </div>
          ) : null}

          {poll ? (
            <div className="mb-2 space-y-2 rounded-xl border border-border p-3">
              <Input
                placeholder="Pertanyaan polling"
                value={poll.question}
                maxLength={200}
                onChange={(event) => setPoll({ ...poll, question: event.target.value })}
              />
              {poll.options.map((option, index) => (
                <div key={index} className="flex items-center gap-2">
                  <Input
                    placeholder={`Opsi ${index + 1}`}
                    value={option}
                    maxLength={80}
                    onChange={(event) => {
                      const options = [...poll.options];
                      options[index] = event.target.value;
                      setPoll({ ...poll, options });
                    }}
                  />
                  {poll.options.length > 2 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setPoll({ ...poll, options: poll.options.filter((_, i) => i !== index) })
                      }
                      className="text-muted-foreground hover:text-red-400"
                      aria-label="Hapus opsi"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              ))}
              {poll.options.length < 4 ? (
                <button
                  type="button"
                  onClick={() => setPoll({ ...poll, options: [...poll.options, ''] })}
                  className="flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" /> Tambah opsi
                </button>
              ) : null}
            </div>
          ) : null}

          {kind === 'VIDEO' ? (
            <div className="mb-2 space-y-2 rounded-xl border border-border bg-secondary/20 p-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setVideoFormat('SHORT_VIDEO')}
                  className={cn(
                    'flex-1 rounded-lg border px-3 py-2 text-xs font-semibold',
                    videoFormat === 'SHORT_VIDEO'
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border',
                  )}
                >
                  Shorts 9:16
                </button>
                <button
                  type="button"
                  onClick={() => setVideoFormat('LONG_VIDEO')}
                  className={cn(
                    'flex-1 rounded-lg border px-3 py-2 text-xs font-semibold',
                    videoFormat === 'LONG_VIDEO'
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border',
                  )}
                >
                  Video 16:9
                </button>
              </div>
              {videoFormat === 'LONG_VIDEO' ? (
                <>
                  <Input
                    placeholder="Judul video"
                    maxLength={140}
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                  />
                  <Textarea
                    placeholder="Deskripsi video"
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    className="min-h-[64px]"
                  />
                </>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1">
              <input
                ref={imageInput}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(event) => {
                  void uploadImages(event.target.files);
                  event.target.value = '';
                }}
              />
              <input
                ref={videoInput}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(event) => {
                  void uploadVideo(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => imageInput.current?.click()}
                aria-label="Tambah foto"
                className="text-sky-400 hover:bg-sky-500/10"
              >
                <ImagePlus className="h-[18px] w-[18px]" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => videoInput.current?.click()}
                aria-label="Tambah video"
                className="text-pink-400 hover:bg-pink-500/10"
              >
                <Video className="h-[18px] w-[18px]" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setPoll(poll ? null : { question: '', options: ['', ''] })}
                aria-label="Tambah polling"
                className={cn('text-amber-400 hover:bg-amber-500/10', poll && 'bg-amber-500/10')}
              >
                <BarChart3 className="h-[18px] w-[18px]" />
              </Button>
              <select
                value={visibility}
                onChange={(event) =>
                  setVisibility(event.target.value as 'PUBLIC' | 'FOLLOWERS' | 'SUBSCRIBERS')
                }
                className="rounded-full border border-border bg-transparent px-2 py-1 text-[11px] text-muted-foreground outline-none"
                aria-label="Visibilitas"
              >
                <option value="PUBLIC">Publik</option>
                <option value="FOLLOWERS">Pengikut</option>
                <option value="SUBSCRIBERS">Pelanggan</option>
              </select>
              {visibility === 'SUBSCRIBERS' ? <Lock className="h-3.5 w-3.5 text-amber-400" /> : null}
            </div>

            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'text-[11px]',
                  content.length > limit ? 'text-red-400' : 'text-muted-foreground',
                )}
              >
                {content.length}/{limit}
              </span>
              <Button
                variant="gradient"
                size="sm"
                onClick={() => void submit()}
                disabled={posting || busy || content.length > limit}
              >
                {posting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {replyTo ? 'Balas' : 'Posting'}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
