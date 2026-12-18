# Sorai

**Satu ruang untuk semua karyamu.** Sorai adalah ekosistem media sosial hybrid yang di-host sendiri (_self-hosted_) — menggabungkan mikroblog gaya X, galeri visual gaya Instagram, video panjang & pendek gaya YouTube, live streaming, monetisasi kreator, dan Direct Message real-time dalam satu monorepo.

| Lapisan | Teknologi |
| --- | --- |
| Web | Next.js 16 (App Router), TypeScript, Tailwind CSS v4, komponen Shadcn-style, Lucide |
| Mobile | React Native 0.88 + Expo SDK 58, Expo Router, NativeWind |
| API | Node.js + Fastify 5, Prisma 6, PostgreSQL 16, Redis 7, Socket.io |
| Media | MinIO (S3), FFmpeg (HLS adaptif), MediaMTX (RTMP → HLS) |
| Pembayaran | Midtrans / Xendit / Stripe (webhook + mode simulasi lokal) |
| Monorepo | Turborepo + npm workspaces |

---

## 1. Arsitektur

```
                    ┌──────────────┐        ┌──────────────┐
                    │  apps/web    │        │ apps/mobile  │
                    │  Next.js 16  │        │ Expo SDK 58  │
                    └──────┬───────┘        └──────┬───────┘
                           │  @sorai/api-client (typed SDK + socket helpers)
                           ▼                       ▼
                    ┌──────────────────────────────────────┐
                    │            apps/api (Fastify)        │
                    │  REST /api/v1  ·  Socket.io /rt      │
                    │  auth · feed · media · live · wallet │
                    └───┬─────────┬──────────┬─────────────┘
                        │         │          │
              ┌─────────▼──┐ ┌────▼─────┐ ┌──▼──────────┐
              │ PostgreSQL │ │  Redis   │ │    MinIO    │
              │  (Prisma)  │ │cache/queue│ │  (S3 API)   │
              └────────────┘ └────┬─────┘ └─────────────┘
                                  │ BullMQ
                          ┌───────▼────────┐      ┌──────────────┐
                          │ worker (FFmpeg)│◀────▶│   MediaMTX   │
                          │  HLS 360/720/  │      │ RTMP → HLS   │
                          │  1080 + thumb  │      └──────────────┘
                          └────────────────┘
```

**Shared packages**

- `packages/shared` — tipe DTO, enum, dan skema Zod yang dipakai API, web, dan mobile.
- `packages/api-client` — SDK REST bertipe + factory Socket.io (`createDmSocket`, `createLiveSocket`) + `TokenStore`.

---

## 2. Struktur Monorepo

```
sorai/
├── apps/
│   ├── api/                 # Fastify + Prisma + Socket.io + BullMQ
│   │   ├── prisma/          # schema.prisma, migrasi, seed.ts
│   │   └── src/
│   │       ├── routes/      # auth, posts, feed, search, comments, likes,
│   │       │                # bookmarks, profiles, uploads, live, wallet,
│   │       │                # notifications, dm, webhooks
│   │       ├── services/    # feed ranking, media/FFmpeg, live, wallet, queue
│   │       ├── sockets/     # DM & live chat gateways
│   │       └── plugins/     # auth JWT, prisma, redis, storage, errors
│   ├── web/                 # Next.js App Router
│   │   └── src/
│   │       ├── app/         # /, /explore, /p/[id], /u/[username], /live,
│   │       │                # /live/[id], /messages, /notifications,
│   │       │                # /studio, /wallet, /login, /register
│   │       ├── components/  # ui, post-card, composer, gift-panel, comments,
│   │       │                # live-chat, dm-chat, media player, widgets
│   │       └── lib/         # api client, upload XHR, utils
│   └── mobile/              # Expo Router (src/app) + NativeWind
│       └── src/
│           ├── app/         # (tabs)/index|explore|live|messages|profile,
│           │                # post/[id], user/[username], live/[id],
│           │                # chat/[id], wallet, studio, notifications,
│           │                # login, register, compose
│           ├── components/  # ui, PostCard, Composer, VideoPlayer
│           └── lib/         # api (SecureStore), auth provider
├── packages/
│   ├── shared/
│   └── api-client/
├── infra/
│   ├── mediamtx.yml
│   ├── Dockerfile.api
│   └── Dockerfile.web
├── scripts/
│   └── smoke.ts             # uji end-to-end API
├── docker-compose.yml
└── turbo.json
```

---

## 3. Fitur

### 3.1 Multi-format content engine
- **Teks & utas** hingga 500 karakter, hashtag, mention, repost/quote, polling (2–4 opsi, 24 jam).
- **Foto & carousel** hingga 10 gambar, rasio fleksibel, swipe di mobile dan web.
- **Video 16:9 & Shorts 9:16** dengan thumbnail kustom, transcoding HLS adaptif (360p/720p/1080p) via FFmpeg, player kustom (kecepatan putar, PiP, autoplay muted).
- Visibilitas: `PUBLIC`, `FOLLOWERS`, `SUBSCRIBERS` (paywall).

### 3.2 Live streaming & live chat
- Kreator mendapat **stream key** + URL RTMP; kompatibel dengan OBS Studio maupun kamera HP.
- Penonton menonton via HLS (`http://localhost:8888/<key>/index.m3u8`) dengan latensi rendah.
- Live chat WebSocket, penghitung penonton real-time, hadiah tampil menonjol.
- Rekonsiliasi otomatis: MediaMTX webhook menandai siaran `LIVE`/`ENDED`.

### 3.3 Monetisasi kreator
- **Tip / sawer** pada postingan maupun saat live (virtual gift).
- **Channel membership** berlapis dengan badge khusus di komentar.
- **Creator wallet**: saldo, riwayat transaksi, pengajuan penarikan (payout) dengan fee platform.
- Top up via Midtrans / Xendit / Stripe; **mode simulasi** otomatis saat kunci provider kosong sehingga alur bisa diuji tanpa akun pembayaran.

### 3.4 Direct Message
- Percakapan 1-on-1 via Socket.io: indikator `typing…`, status terkirim/dibaca, kirim teks, bagikan postingan/video ke chat.

### 3.5 Feed & eksplorasi
- **Untuk Anda**: skor interaksi + kebaruan, di-cache di Redis dengan lock `SET NX EX`.
- **Mengikuti**: kronologis dari akun yang diikuti.
- Pencarian terpadu (akun, postingan, tagar) dan daftar trending.

---

## 4. Prasyarat

- Node.js ≥ 20.11 (diuji pada Node 24)
- npm ≥ 10 (repo memakai npm workspaces, bukan pnpm)
- Docker + Docker Compose
- FFmpeg (hanya untuk menjalankan worker di host; image API sudah memuatnya)

---

## 5. Menjalankan dari Nol (lokal)

```bash
# 1. Dependensi
npm install

# 2. Konfigurasi
cp .env.example .env        # sesuaikan bila perlu

# 3. Infrastruktur (Postgres, Redis, MinIO, bucket, MediaMTX)
npm run infra:up

# 4. Skema database + data demo
npm run db:push             # atau: npm run db:migrate
npm run db:seed

# 5. API (terminal 1)
npm run dev -w @sorai/api   # http://localhost:4000

# 6. Worker media (terminal 2)
npm run dev:worker -w @sorai/api

# 7. Web (terminal 3)
npm run dev -w @sorai/web   # http://localhost:3000

# 8. Mobile (terminal 4)
npm run start -w @sorai/mobile
```

Semua sekaligus (kecuali mobile): `npm run dev` (Turborepo menjalankan web + api; worker jalankan terpisah).

### Akun demo

| Peran | Email | Username | Password |
| --- | --- | --- | --- |
| Kreator | `rina@sorai.dev` | `rina_visual` | `Password123!` |
| Filmmaker | `bagas@sorai.dev` | `bagas_film` | `Password123!` |
| Penonton | `andi@sorai.dev` | `andi_nonton` | `Password123!` |
| Admin | `admin@sorai.dev` | `admin` | `Password123!` |

### Mobile

```bash
cd apps/mobile
EXPO_PUBLIC_API_URL=http://<IP-LAN>:4000 npx expo start
```

- Android emulator: gunakan `http://10.0.2.2:4000` (default sudah menyesuaikan platform).
- iOS simulator: `http://localhost:4000`.
- Perangkat fisik: pakai IP LAN mesin host; pastikan port 4000 dapat diakses.
- Build native: `npx expo run:android` / `npx expo run:ios` atau EAS Build.

---

## 6. Live Streaming dengan OBS

1. Masuk ke **Studio → Live → Mulai Live** (atau `POST /api/v1/live`).
2. Salin **Server RTMP** (`rtmp://localhost:1935`) dan **Stream key**.
3. Di OBS: **Settings → Stream → Service: Custom**
   - Server: `rtmp://localhost:1935`
   - Stream Key: `<stream key>`
4. Tekan **Start Streaming** di OBS, lalu **Mulai** di Sorai (status siaran menjadi LIVE).
5. Penonton membuka `/live/<id>`; HLS tersedia di `http://localhost:8888/<streamKey>/index.m3u8`.

Uji cepat tanpa OBS:

```bash
ffmpeg -re -f lavfi -i testsrc=size=1280x720:rate=30 -f lavfi -i sine=frequency=440 \
  -c:v libx264 -preset veryfast -tune zerolatency -c:a aac \
  -f flv rtmp://localhost:1935/<streamKey>
```

---

## 7. Pembayaran & Webhook

`PAYMENT_PROVIDER` menentukan penyedia default: `midtrans`, `xendit`, atau `stripe`.

- **Mode simulasi**: bila kunci provider kosong, top up langsung dikreditkan dan tip/langganan diproses internal — cocok untuk demo.
- **Produksi**: isi kunci pada `.env`, lalu daftarkan webhook:
  - Midtrans → `POST /api/v1/webhooks/midtrans`
  - Xendit → `POST /api/v1/webhooks/xendit`
  - Stripe → `POST /api/v1/webhooks/stripe` (verifikasi signature `Stripe-Signature`)
- Komisi platform diatur lewat `PLATFORM_FEE_PERCENT`; minimum penarikan lewat `PAYOUT_MIN_AMOUNT`.

---

## 8. Menjalankan Seluruh Stack dengan Docker

```bash
cp .env.example .env
npm run stack:up          # build & jalankan postgres, redis, minio, mediamtx, api, worker, web
npm run db:seed           # isi data demo (setelah container api sehat)
```

- Web: http://localhost:3000
- API: http://localhost:4000 (health: `/health`)
- MinIO Console: http://localhost:9001 (`minioadmin` / `minioadmin`)
- HLS: http://localhost:8888
- RTMP: `rtmp://localhost:1935`

Hentikan: `npm run stack:down` (menghapus volume).

> Catatan: `NEXT_PUBLIC_*` dibaca saat **build** web. Jika API tidak berada di `localhost:4000`, set variabel tersebut sebelum `docker compose build`.

---

## 9. API Ringkas

Semua endpoint berada di bawah `/api/v1` (kecuali health & webhook). Autentikasi memakai `Authorization: Bearer <accessToken>`.

| Modul | Endpoint utama |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` |
| Posts | `GET/POST /posts`, `GET/DELETE /posts/:id`, `POST /posts/:id/like`, `POST /posts/:id/bookmark`, `POST /posts/:id/repost`, `POST /posts/:id/vote` |
| Comments | `GET/POST /posts/:id/comments`, `POST /comments/:id/like` |
| Feed | `GET /feed/for-you`, `GET /feed/following` |
| Search | `GET /search?q=&type=`, `GET /trends` |
| Profil | `GET /users/:username`, `GET /users/:username/posts`, `POST/DELETE /users/:id/follow`, `GET /users/suggested` |
| Media | `POST /uploads`, `POST /uploads/:id/complete`, `GET /media/:id` |
| Live | `GET/POST /live`, `GET /live/:id`, `POST /live/:id/start`, `POST /live/:id/end`, `GET /live/:id/chat`, `POST /live/:id/chat` |
| Wallet | `GET /wallet`, `GET /wallet/transactions`, `POST /wallet/topup`, `POST /wallet/tips`, `POST /wallet/subscriptions/:tierId`, `GET /wallet/payouts`, `POST /wallet/payouts` |
| Tier | `GET /users/:username/tiers`, `POST /tiers`, `PATCH/DELETE /tiers/:id` |
| Creator | `GET /creator/overview` |
| Notifikasi | `GET /notifications`, `POST /notifications/read` |
| DM | `GET /dm/conversations`, `POST /dm/conversations`, `GET /dm/conversations/:id/messages`, `POST /dm/conversations/:id/messages`, `POST /dm/conversations/:id/read` |
| Webhook | `POST /webhooks/midtrans`, `POST /webhooks/xendit`, `POST /webhooks/stripe` |

### Socket.io

Namespace default, autentikasi via `auth.token`:

| Event | Arah | Keterangan |
| --- | --- | --- |
| `dm:join` / `dm:message` / `dm:typing` / `dm:read` | ⇄ | DM real-time |
| `live:join` / `live:chat` / `live:gift` / `live:viewers` / `live:status` / `live:ended` | ⇄ | Live chat & status |

---

## 10. Pengujian

```bash
# Typecheck seluruh workspace
npm run typecheck

# Build web + api
npm run build

# Smoke test end-to-end (API harus berjalan di :4000)
npx tsx scripts/smoke.ts
```

Smoke test memverifikasi: health, koneksi DB/Redis, auth, feed For You, trending, pencarian, profil, like/komentar/bookmark, top up, dompet, DM via REST, stream key + HLS, serta pipeline gambar sampai `READY` dengan thumbnail.

---

## 11. Variabel Lingkungan Penting

| Variabel | Fungsi |
| --- | --- |
| `DATABASE_URL` / `REDIS_URL` | Koneksi Postgres & Redis |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | Tanda tangan token (wajib diganti di produksi) |
| `S3_*` | MinIO/S3 endpoint, bucket, kredensial |
| `MEDIAMTX_*` | URL RTMP/HLS publik + API internal |
| `PAYMENT_PROVIDER`, `MIDTRANS_*`, `XENDIT_*`, `STRIPE_*` | Monetisasi |
| `PLATFORM_FEE_PERCENT`, `PAYOUT_MIN_AMOUNT` | Kebijakan ekonomi kreator |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL` | Endpoint yang dipakai browser |
| `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WS_URL` | Endpoint yang dipakai aplikasi mobile |

---

## 12. Troubleshooting

| Gejala | Penyebab & solusi |
| --- | --- |
| HLS 404 di `/live/<id>` | Belum ada publisher RTMP. Jalankan OBS/ffmpeg dengan stream key yang benar; MediaMTX hanya menyediakan HLS saat siaran aktif. |
| Video tetap `PROCESSING` | Worker tidak berjalan. Jalankan `npm run dev:worker -w @sorai/api`; pastikan `ffmpeg` tersedia. |
| `P2002` saat top up | Sudah diperbaiki: transaksi simulasi memakai `externalId` unik berprefix `DEV-SIMULATED-`. |
| Mobile tidak bisa terhubung | Gunakan IP LAN host, bukan `localhost`, untuk perangkat fisik; Android emulator memakai `10.0.2.2`. |
| Gambar MinIO 403 | Bucket harus publik-read (dibuat oleh layanan `minio-init`) atau gunakan presigned URL. |
| Web build gagal karena env | Variabel `NEXT_PUBLIC_*` harus diset saat build, bukan hanya runtime. |

---

## 13. Catatan Keamanan

- Ganti seluruh secret default sebelum produksi (`JWT_*`, `MEDIAMTX_WEBHOOK_SECRET`, kunci pembayaran).
- Rate limit aktif untuk auth dan endpoint tulis; pertimbangkan menambah WAF/reverse proxy (Caddy/Nginx) untuk TLS.
- Stream key bersifat rahasia; hanya ditampilkan kepada host siaran.
- Webhook pembayaran diverifikasi signature-nya sebelum saldo dikreditkan.

---

## 14. Demo Publik di GitHub Pages

Demo statis: **https://antonocik.github.io/sorai/**

GitHub Pages hanya menyajikan berkas statis, jadi demo berjalan dalam mode demo:

- `GITHUB_PAGES=true` → `next build` dengan `output: 'export'` dan `basePath=/sorai`.
- `NEXT_PUBLIC_DEMO_MODE=true` → lapisan HTTP diganti fixtures in-browser (feed, profil, live, DM, dompet, studio) plus HLS contoh di `apps/web/public/demo`.
- Aksi tulis (posting, like, komentar, top up) tersimpan di memori peramban dan kembali ke data awal saat muat ulang; unggah media dinonaktifkan.
- Deploy otomatis lewat `.github/workflows/pages.yml` pada setiap push ke `main` atau `workflow_dispatch`.

Build lokal:

```bash
GITHUB_PAGES=true NEXT_PUBLIC_BASE_PATH=/sorai NEXT_PUBLIC_DEMO_MODE=true \
NEXT_PUBLIC_API_URL=https://api.sorai.invalid npm run build -w @sorai/web
# hasil: apps/web/out, sajikan pada prefiks /sorai
```

Untuk memakai API sungguhan, host `apps/api` di server publik, ganti
`NEXT_PUBLIC_API_URL`/`NEXT_PUBLIC_WS_URL` di workflow, dan set `NEXT_PUBLIC_DEMO_MODE=false`.

---

## 15. Lisensi

Dirilis untuk keperluan demonstrasi arsitektur. Sesuaikan lisensi sebelum distribusi publik.
