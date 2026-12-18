import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from '@/components/providers';
import { AppShell } from '@/components/app-shell';

export const metadata: Metadata = {
  title: 'Sorai — Satu ruang untuk semua karyamu',
  description:
    'Ekosistem media sosial hybrid: mikroblog, galeri visual, video pendek & panjang, live streaming, DM, dan monetisasi kreator.',
  applicationName: 'Sorai',
  icons: {
    icon: [
      {
        url: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%23f97316'/%3E%3Cstop offset='1' stop-color='%23ec4899'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' rx='16' fill='url(%23g)'/%3E%3Cpath d='M20 42c8 4 16 3 24-4-4 8-11 12-19 11-2 0-4-3-5-7Z' fill='%2307070a'/%3E%3Ccircle cx='24' cy='24' r='4' fill='%2307070a'/%3E%3C/svg%3E",
        type: 'image/svg+xml',
      },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: '#07070a',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        {process.env.NEXT_PUBLIC_DEMO_MODE === 'true' ? (
          <div className="border-b border-orange-500/25 bg-orange-500/10 px-4 py-1.5 text-center text-[11px] text-orange-200">
            Mode demo statis · data contoh, perubahan hanya tersimpan di peramban ·{' '}
            <a className="underline" href="https://github.com/antonocik/sorai">
              kode sumber
            </a>
          </div>
        ) : null}
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
