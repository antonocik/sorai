# AGENTS.md — Sorai repository memory

Self-hosted hybrid social platform (microblog + gallery + video + live + monetization + DM) as an npm-workspaces Turborepo.

## Commands

```bash
npm install                                  # root, installs all workspaces
npm run infra:up                             # docker compose: postgres, redis, minio(+bucket), mediamtx
npm run db:push && npm run db:seed           # schema + demo data (users, posts, tiers, live, DMs)
npm run dev -w @sorai/api                    # Fastify on :4000 (tsx watch)
npm run dev:worker -w @sorai/api             # BullMQ worker (ffmpeg, feed ranking)
npm run dev -w @sorai/web                    # Next.js on :3000
npm run start -w @sorai/mobile               # Expo (Metro); bundle check: npx expo export --platform android
npm run typecheck                            # turbo: api + web + mobile + packages
npm run build                                # turbo build (api via tsup, web via next build)
npm run smoke                                # scripts/smoke.ts end-to-end API test (needs API up)
npm run stack:up                             # full docker stack (api, worker, web included)
```

## Layout

- `apps/api` — Fastify 5, Prisma 6, Socket.io, BullMQ. Routes in `src/routes`, business logic in `src/services`, sockets in `src/sockets`, JWT/prisma/redis/storage plugins in `src/plugins`.
- `apps/web` — Next.js 16 App Router, Tailwind v4 (`@import 'tailwindcss'` in `globals.css`), components in `src/components`, pages in `src/app`.
- `apps/mobile` — Expo SDK 58 + expo-router (`src/app`) + NativeWind v4. `main` is `expo-router/entry`; Metro is monorepo-aware (`watchFolders` + `nodeModulesPaths`).
- `packages/shared` — zod schemas + DTOs; `packages/api-client` — typed REST SDK + `createDmSocket`/`createLiveSocket`.
- `infra/` — mediamtx config + Dockerfiles for api/web.

## Conventions & invariants

- DTO field names are shared: `PostDTO.counts.{likes,comments,reposts,bookmarks,tips}`, `viewer.{liked,bookmarked,reposted,canView}`; media uses `kind: IMAGE|VIDEO`, `url`, `thumbnailUrl`, `hlsMasterUrl`, `status: PROCESSING|READY|FAILED`.
- Money is stored as Prisma `Decimal`; the API serializes to strings (`formatRupiah` on clients). Never do float math on balances.
- Tips/subscriptions credit the creator minus `PLATFORM_FEE_PERCENT`; payouts subtract a fee and require `PAYOUT_MIN_AMOUNT`.
- Dev-mode payments (no provider keys) are simulated and must use unique `externalId` values (`DEV-SIMULATED-<uuid>`), otherwise the `Transaction.externalId` unique constraint fails.
- Feed ranking (`services/feed.ts`) caches For You in Redis under a `SET NX EX` lock (`lock:feed-ranking`); ranking TTL is env-driven.
- Live status is reconciled from MediaMTX path state; HLS 404 is expected until a publisher connects.
- Socket.io auth is `auth.token`; DM rooms `dm:<conversationId>`, live rooms `live:<liveStreamId>`.

## Gotchas

- No pnpm in this environment; use npm workspaces only.
- Large heredocs in shell occasionally truncate/corrupt files (seen twice: `app.authenticate`, `api-client/src/index.ts`). Prefer the file editor for big files, then verify with `wc -l`/`tsc`.
- Next 16 regenerates `apps/web/AGENTS.md` unless `agentRules: false` is set in `next.config.ts` (already set).
- Mobile uses TypeScript 6: no `baseUrl` (deprecated) — path alias `@/*` is declared without it.
- `expo-video`'s `VideoView` has no `allowsFullscreen` prop; use `nativeControls` + `allowsPictureInPicture`.
- RN 0.88 `ScrollView` refs must be typed `React.ComponentRef<typeof ScrollView>`.
- `NEXT_PUBLIC_*` values are baked at build time (Docker web image takes them as build args).
- Expo on a physical device needs the host LAN IP, not `localhost` (Android emulator: `10.0.2.2`).

## Demo accounts

`rina@sorai.dev` (creator), `bagas@sorai.dev` (filmmaker), `andi@sorai.dev` (viewer), `admin@sorai.dev` — password `Password123!`.

## GitHub Pages demo (static)

- Live at https://antonocik.github.io/sorai/; deployed by `.github/workflows/pages.yml` on every push to `main`.
- Build flags: `GITHUB_PAGES=true` (→ `output: 'export'`, `trailingSlash`), `NEXT_PUBLIC_BASE_PATH=/sorai`, `NEXT_PUBLIC_DEMO_MODE=true`.
- Pages serves static files only — no API/DB/Redis/MinIO/MediaMTX. `apps/web/src/lib/demo.ts` replaces HTTP with fixtures and stubs sockets; writes live in memory.
- Detail routes are query-param based (`/p?id=`, `/u?username=`, `/live/watch?id=`) because dynamic segments cannot be exported. Use helpers in `src/lib/routes.ts`, never hardcode `/p/${id}` links.
- Demo media lives in `apps/web/public/demo` (gradients + 8s HLS). `public` is excluded in `apps/web/tsconfig.json` because `seg0.ts` looks like a TS file.
- The `github-pages` environment only allows deployments from branches listed in its deployment branch policies (main and feat/sorai-platform).
- To use the real API instead, host `apps/api` publicly, set `NEXT_PUBLIC_API_URL`/`NEXT_PUBLIC_WS_URL` in the workflow and `NEXT_PUBLIC_DEMO_MODE=false`.
