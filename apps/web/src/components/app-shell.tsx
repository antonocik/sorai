'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  AudioLines,
  Bell,
  Compass,
  Home,
  LogIn,
  LogOut,
  MessageCircle,
  Plus,
  Radio,
  Search,
  Sparkles,
  UserRound,
  Wallet,
} from 'lucide-react';
import { useAuth } from './providers';
import { Avatar, Button } from './ui';
import { cn } from '@/lib/utils';
import { profileHref } from '@/lib/routes';

const NAV_ITEMS = [
  { href: '/', label: 'Beranda', icon: Home },
  { href: '/explore', label: 'Jelajah', icon: Compass },
  { href: '/live', label: 'Live', icon: Radio },
  { href: '/messages', label: 'Pesan', icon: MessageCircle },
  { href: '/notifications', label: 'Notifikasi', icon: Bell },
  { href: '/studio', label: 'Studio', icon: Sparkles },
  { href: '/wallet', label: 'Dompet', icon: Wallet },
];

export const AppShell = ({ children }: { children: React.ReactNode }) => {
  const pathname = usePathname();
  const { user, loading, logout } = useAuth();

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <div className="mx-auto flex w-full max-w-[1380px]">
      <aside className="sticky top-0 hidden h-screen w-[250px] shrink-0 flex-col justify-between border-r border-border/70 px-4 py-6 lg:flex">
        <div>
          <Link href="/" className="mb-8 flex items-center gap-2.5 px-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-pink-500 text-white shadow-lg shadow-orange-500/20">
              <AudioLines className="h-5 w-5" />
            </span>
            <span className="text-xl font-extrabold tracking-tight">
              Sorai<span className="text-primary">.</span>
            </span>
          </Link>

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground',
                    isActive(item.href) && 'bg-secondary text-foreground',
                  )}
                >
                  <Icon
                    className={cn('h-5 w-5', isActive(item.href) && 'text-primary')}
                    strokeWidth={2.1}
                  />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <Link href="/studio" className="mt-6 block">
            <Button variant="gradient" className="w-full" size="lg">
              <Plus className="h-5 w-5" />
              Buat Karya
            </Button>
          </Link>
        </div>

        {loading ? (
          <div className="h-14 animate-pulse rounded-xl bg-secondary/60" />
        ) : user ? (
          <div className="rounded-2xl border border-border bg-card/70 p-3">
            <Link href={profileHref(user.username)} className="flex items-center gap-3">
              <Avatar src={user.avatarUrl} name={user.displayName} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{user.displayName}</p>
                <p className="truncate text-xs text-muted-foreground">@{user.username}</p>
              </div>
            </Link>
            <div className="mt-3 flex items-center justify-between border-t border-border/70 pt-2">
              <Link
                href={profileHref(user.username)}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Lihat profil
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-red-400"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </div>
          </div>
        ) : (
          <Link href="/login">
            <Button variant="outline" className="w-full">
              <LogIn className="h-4 w-4" />
              Masuk / Daftar
            </Button>
          </Link>
        )}
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border/70 bg-background/80 px-4 py-3 backdrop-blur-xl lg:hidden">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-pink-500 text-white">
              <AudioLines className="h-4 w-4" />
            </span>
            <span className="text-lg font-extrabold tracking-tight">Sorai.</span>
          </Link>
          <div className="flex items-center gap-1">
            <Link href="/explore" aria-label="Cari">
              <Button variant="ghost" size="icon">
                <Search className="h-5 w-5" />
              </Button>
            </Link>
            <Link href={user ? profileHref(user.username) : '/login'} aria-label="Profil">
              <Button variant="ghost" size="icon">
                {user ? (
                  <Avatar src={user.avatarUrl} name={user.displayName} size="xs" />
                ) : (
                  <UserRound className="h-5 w-5" />
                )}
              </Button>
            </Link>
          </div>
        </header>

        <main className="min-h-screen pb-24 lg:pb-10">{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-border/70 bg-background/90 px-2 py-2 backdrop-blur-xl lg:hidden">
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[10px] font-medium text-muted-foreground',
                isActive(item.href) && 'text-primary',
              )}
            >
              <Icon className="h-5 w-5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
};
