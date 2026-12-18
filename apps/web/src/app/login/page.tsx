'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AudioLines, Loader2, Lock, Sparkles } from 'lucide-react';
import { useAuth } from '@/components/providers';
import { Button, Card, Input } from '@/components/ui';

const DEMO_ACCOUNTS = [
  { label: 'Kreator', identifier: 'rina@sorai.dev' },
  { label: 'Filmmaker', identifier: 'bagas@sorai.dev' },
  { label: 'Penonton', identifier: 'andi@sorai.dev' },
  { label: 'Admin', identifier: 'admin@sorai.dev' },
];

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [identifier, setIdentifier] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const submit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await login(identifier, password);
      router.push('/');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Gagal masuk');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-[calc(100vh-60px)] lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-orange-600/30 via-background to-pink-600/20 p-10 lg:flex">
        <div className="absolute -left-20 top-20 h-72 w-72 rounded-full bg-orange-500/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-pink-500 text-white">
            <AudioLines className="h-6 w-6" />
          </span>
          <span className="text-2xl font-extrabold">Sorai.</span>
        </div>
        <div className="relative space-y-4">
          <h1 className="text-balance text-4xl font-extrabold leading-tight">
            Satu ruang untuk <span className="gradient-text">semua karyamu.</span>
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
            Mikroblog, galeri visual, video panjang & pendek, live streaming, DM real-time, dan
            monetisasi kreator — semuanya berjalan di server milikmu sendiri.
          </p>
          <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-muted-foreground">
            {['Mikroblog', 'Carousel', 'Shorts', 'Live HLS', 'DM', 'Tip', 'Langganan', 'Payout'].map(
              (item) => (
                <span key={item} className="rounded-full border border-border px-2.5 py-1">
                  {item}
                </span>
              ),
            )}
          </div>
        </div>
        <p className="relative text-[11px] text-muted-foreground">
          Self-hosted dengan Next.js, Fastify, Prisma, Redis, MinIO, dan MediaMTX.
        </p>
      </div>

      <div className="flex items-center justify-center p-6">
        <Card className="w-full max-w-md p-6">
          <div className="mb-6 flex items-center gap-2 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-pink-500 text-white">
              <AudioLines className="h-5 w-5" />
            </span>
            <span className="text-xl font-extrabold">Sorai.</span>
          </div>
          <h2 className="text-2xl font-extrabold">Masuk</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Lanjutkan ke feed, DM, dan studio kreatormu.
          </p>

          <form onSubmit={submit} className="mt-5 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Email atau username
              </label>
              <Input
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                placeholder="rina@sorai.dev"
                autoComplete="username"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Password
              </label>
              <Input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Password123!"
                autoComplete="current-password"
                required
              />
            </div>
            {error ? (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </p>
            ) : null}
            <Button type="submit" variant="gradient" className="w-full" size="lg" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
              Masuk
            </Button>
          </form>

          <div className="my-4 flex items-center gap-3">
            <span className="h-px flex-1 bg-border" />
            <span className="text-[11px] text-muted-foreground">Akun demo</span>
            <span className="h-px flex-1 bg-border" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.identifier}
                type="button"
                onClick={() => {
                  setIdentifier(account.identifier);
                  setPassword('Password123!');
                  setError(null);
                }}
                className="rounded-xl border border-border px-3 py-2 text-left text-xs transition-colors hover:border-primary/40 hover:bg-secondary/40"
              >
                <span className="block font-semibold">{account.label}</span>
                <span className="block truncate text-[10px] text-muted-foreground">
                  {account.identifier}
                </span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-center text-[11px] text-muted-foreground">
            Password demo: <code>Password123!</code>
          </p>

          <p className="mt-5 text-center text-sm text-muted-foreground">
            Belum punya akun?{' '}
            <Link href="/register" className="font-semibold text-primary hover:underline">
              Daftar gratis
            </Link>
          </p>
          <p className="mt-3 flex items-center justify-center gap-1 text-center text-[11px] text-muted-foreground">
            <Sparkles className="h-3 w-3" /> Data tersimpan di infrastrukturmu sendiri.
          </p>
        </Card>
      </div>
    </div>
  );
}
