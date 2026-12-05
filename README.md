# practice-frontend

PRACTICE web app (PWA): Next.js 16 (App Router) + React 19 + TypeScript 6 + Tailwind 4 + shadcn/ui, next-intl (es/en), Supabase SSR auth and a typed client for the FastAPI backend.

Architecture and decisions live in `docs/` (versioned in `practice-backend`, see ADR-013). Stack versions are pinned in `package.json` and `pnpm-lock.yaml` (doc `02-stack.md`).

## Home (T4.6) and streaks (T4.8)

`/stats` renders `src/features/stats` from one call, `GET /v1/stats` (TanStack Query with `keepPreviousData`, so changing the period or the instrument keeps the numbers on screen, dimmed, while the new ones load; payload validated with zod): period selector (7 days, 30 days, 90 days, 6 months, 1 year, all, custom range applied on demand and validated like the API), instrument filter (shown only with more than one instrument), the five KPI cards with their change against the previous period, the yearly activity map (53 x 7 labelled buttons, roving tabindex, arrows move a week/day, a read-out of date, sessions and time, sideways scroll starting at today on mobile), time practiced (bars as buttons, arrows/tap/hover read-out), this week/month against the same elapsed days of the previous one, sessions per instrument, Focus (average, level distribution, trend) and Mood (predominant, distribution, trend, mood vs duration only with enough data). Every chart has a text alternative: "View as table" toggles on the two big charts, labelled lists and sr-only tables on the rest; directions are icon plus signed text, never colour alone; `prefers-reduced-motion` is respected; honest empty state for a new user, skeletons and an error state with retry/reset. Charts are plain SVG/CSS (recharts from doc 02 is not installed). Pure rules (axis, deltas, heat grid, keyboard moves, range validation) are in `src/lib/stats` with tests. `/u/[nickname]` also shows the shared stats block (`public_profile_stats`: totals and streaks only; one neutral sentence when not shared).

`/` renders `src/features/home` from one call, `GET /v1/dashboard` (TanStack Query, `staleTime: 0` and refetch on mount so a practice just saved is included; payload validated with zod, a malformed one shows the error state): greeting (hour in the profile timezone), today's progress (vs the daily goal when there is one, else the 1-minute rule), streak (current/record, status copy, progress bar) with the 12-week mini heatmap, the last-5-days strip with the day's sessions inline (`aria-expanded`/`aria-controls`), recent sessions, the primary CTA `Empezar a practicar` -> `/practice`, an honest empty state for a new user, skeletons and an error state with retry. Real data only: there is no demo data in the app (demo seeds belong to local/staging SQL, never to this screen). The heatmap grid is decorative; assistive technology gets a table with the active days. Pure rules (formatting, greeting, streak copy/progress, day selection) are in `src/lib/home` with tests. The `?saved=` notice from T4.4 is kept above the screen.

## Run it with the backend (Docker, recommended)

Nothing needs to be installed on the host except Docker and the Supabase CLI.

```bash
# 1. Supabase (Postgres, Auth, Storage, Mailpit) via the CLI
cd practice-backend
npx -y supabase@3.5.0 start   # prints the publishable key

# 2. Create practice-frontend/.env.local from the template (docker compose reads it via env_file)
cp ../practice-frontend/env.example ../practice-frontend/.env.local
#    then set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to the publishable key from `npx -y supabase@3.5.0 status`.

# 3. Front (:3000) + back (:8000)
docker compose up --build
```

`practice-backend/docker-compose.yml` builds `Dockerfile.dev` (context `../practice-frontend`), mounts the source and keeps `/app/node_modules` and `/app/.next` on named volumes. After changing dependencies, recreate those volumes (`docker compose down -v`, then `docker compose up --build`), because a named volume is only seeded from the image the first time.

### Environment variables

| Variable                               | Where                 | Example (local)                                  |
| -------------------------------------- | --------------------- | ------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`             | browser + server      | `http://localhost:54321`                         |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser + server      | `sb_publishable_...` (from `supabase status`)    |
| `NEXT_PUBLIC_API_URL`                  | browser               | `http://localhost:8000`                          |
| `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED`      | browser + server      | `false` (ADR-015; default off, no Google button) |
| `SUPABASE_INTERNAL_URL`                | server only, optional | `http://supabase_kong_practice:8000`             |
| `API_INTERNAL_URL`                     | server only, optional | `http://backend:8000`                            |

Inside Docker the Next server reaches the other containers by their internal hostnames, while the browser uses `localhost`. That is why the Supabase session cookie has an explicit name (`sb-practice-auth-token`) in the browser client, the server client and `src/proxy.ts`. Never put a `service_role` or secret key in the frontend. Variables are validated with Zod in `src/lib/env.ts` (lazily, on first use, so `next build` only needs the variables, not a running Supabase).

## Scripts

Run them in the dev container (`docker compose exec frontend pnpm <script>`) or, with Node 26 and pnpm 12 (`npm i -g pnpm@12`), directly.

| Script                      | What it does                                                                                                   |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                  | Next dev server (Turbopack)                                                                                    |
| `pnpm build` / `pnpm start` | Production build / server                                                                                      |
| `pnpm lint`                 | ESLint + `eslint-config-next` + typescript-eslint                                                              |
| `pnpm typecheck`            | `next typegen && tsc --noEmit` (strict + `noUncheckedIndexedAccess`)                                           |
| `pnpm test`                 | Vitest + Testing Library                                                                                       |
| `pnpm test:e2e`             | Playwright; the smoke test is skipped unless `E2E_BASE_URL` is set (e.g. `E2E_BASE_URL=http://localhost:3000`) |
| `pnpm format`               | Prettier                                                                                                       |

## Layout

```
src/
├── app/            routes: (app) shell + sections, (auth) screens, globals.css (design tokens)
├── proxy.ts        session refresh (getClaims) + guards for (app) routes
├── components/     ui (shadcn), layout (shell, nav, FAB), brand, providers
├── features/       one domain per folder: auth, onboarding, instruments (shared picker), profile, friends
├── lib/            supabase/, api/, query/, auth/, env.ts
├── i18n/           next-intl request config, locale resolution (cookie -> Accept-Language -> es)
├── messages/       es.json, en.json
└── config/         navigation
```

## Auth (T4.1b)

Email + password through Supabase Auth with Server Actions (`src/features/auth/actions.ts`); email confirmation is on, so registration ends on a "check your email" state. Google is behind `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED` (default `false`; ADR-015): with the flag off there is no Google button and `signInWithGoogle` refuses to run.

| Route              | Public | What it does                                                                                        |
| ------------------ | ------ | --------------------------------------------------------------------------------------------------- |
| `/login`           | yes    | Email, password (show/hide), "keep me signed in", forgot link. Honours `?next=`                     |
| `/register`        | yes    | Name, email, password with live checklist, terms. Ends on "check your email"                        |
| `/forgot-password` | yes    | Sends the reset link; the answer is the same for known and unknown emails                           |
| `/reset-password`  | yes\*  | New password (needs the session the recovery link creates; otherwise shows an "expired link" state) |
| `/auth/confirm`    | yes    | `?token_hash=&type=&next=` → `verifyOtp`. Recovery always continues to `/reset-password`            |
| `/auth/callback`   | yes    | PKCE `?code=` → `exchangeCodeForSession` (Google and the default Supabase email links)              |
| logout             | no     | `logout` Server Action (sidebar and Profile → Account); local-scope sign-out, lands on `/login`     |

All post-auth redirects go through `sanitizeNext` via `resolvePostAuthPath` (`src/lib/auth/post-auth.ts`), and `/onboarding` (T4.1c: 3-step wizard, standalone layout) which finishes through the `complete_onboarding` RPC; the `(app)` layout redirects users without `onboarding_completed_at` there (UX guard only: the column is user-writable, so it is not a security boundary), and `/onboarding` redirects completed users to `/`. `isPublicPath` (`src/lib/auth/routes.ts`) lists `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/*`, `/u/*`; everything else requires a session and redirects to `/login?next=...`. The `(app)` layout verifies claims again (`getClaims`) instead of trusting the proxy alone.

"Keep me signed in" is on by default (persistent cookies). Off sets a session-only marker cookie (`practice-session-mode`) and the auth cookies are then written without `maxAge`/`expires` (`src/lib/supabase/session-mode.ts`, applied in the server client and `proxy.ts`).

Email templates: the default Supabase links go through `/auth/callback` (PKCE, same browser only). For links that also work from another device, set the Supabase templates to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email` (signup) and `...&type=recovery` (reset). Redirect URLs must be allow-listed in Supabase (`/auth/callback`, `/auth/confirm`, `/reset-password`).

### Security headers

`src/proxy.ts` issues a per-request nonce and sends `Content-Security-Policy` (built in `src/lib/security/headers.ts`: scripts `self` + nonce + `strict-dynamic`, no `unsafe-inline`; `unsafe-eval` only in development; `connect-src` limited to self, Supabase and the API; `frame-ancestors 'none'`). `next.config.ts` adds `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (microphone for self only) and, in production only, `Strict-Transport-Security`. `getSession()` is used only in `src/lib/api/server.ts` and `browser.ts`, where the raw access token is needed for the API's `Authorization` header; identity checks use `getClaims()`.

## Profile and instruments (T4.2, T4.3)

`/profile` (`src/app/(app)/profile/page.tsx`) reads the own profile, settings, preferences and instruments under RLS (`src/features/profile/data.ts`) and renders: public data (photo, name, nickname with `is_nickname_available`, bio ≤ 280, optional country; the registration date is read-only), the instrument picker (reuses `InstrumentPicker` and the selection rules of `lib/onboarding/rules`; saves through the `set_instruments` RPC; custom instruments are inserted as own rows with `sort_order` 1000), and preferences that save on change (language -> `user_settings.locale` + `NEXT_LOCALE` cookie, theme, note names and A4 -> `practice_preferences`, profile/stats visibility, searchable). Photos go straight to the `avatars` bucket (`<uid>/avatar-<timestamp>.<ext>`, JPG/PNG/WebP up to 2 MB, validated in the browser and by Storage); pure rules live in `src/lib/profile/rules.ts`.

`/u/[nickname]` is public to the router but reads only `public_profile_card` (SQL decides visibility). Anonymous visitors are sent to `/login?next=...`; unknown, private and not-visible profiles all render the same 404 (`not-found.tsx`). The shared stats block comes from `public_profile_stats` (visibility is decided in SQL: profile AND stats). The daily goal is not part of this screen yet (Goals module).

## Friends (T4.11)

`/friends` (`src/features/friends`, rules in `src/lib/friends`) is the screen of mockup 06 on top of the friends API (`GET /v1/friends`, `GET /v1/friend-requests?box=`, `GET /v1/users/search`, `POST /v1/friend-requests`, `POST /v1/friend-requests/{id}/accept|decline|cancel`, `DELETE /v1/friends/{nickname}`; payloads validated with zod): nickname search (300 ms debounce, nothing is sent below 3 valid characters, one action per result by relationship: send, request sent, accept, already friends), friend cards (photo from the `avatars` bucket through `avatarPublicUrl`, nickname, primary instrument, current streak and last-7-days time, or a "Private stats" pill when that friend hides stats; each card links to `/u/<nickname>`), received requests (accept / decline) and sent ones (cancel), and a confirmation (Radix `AlertDialog`: focus trap, Escape, focus returns to the trigger) before removing a friend. Every action is optimistic with rollback on failure and a refetch afterwards; errors are mapped from the API `code` to localized sentences (never the raw message); stale-state errors (the other person acted first) refetch. Below 1024px the two lists are tabs, on desktop they sit side by side. The Friends nav item shows a badge with the pending received requests (the same query as the screen, 30 s fresh; nothing is shown for 0 or on error). Honest empty states, skeletons and an error state with retry; no demo data. People only appear in search if they enabled "Let people find me by searching for my nickname" in their profile.

Manual check with two accounts: sign in as A in one browser and as B in a private window, both with finished onboarding; in B's profile enable the search option; as A search for B's nickname and send the request; as B open Friends, accept; both see each other with streak and 7-day time (according to each one's stats visibility); remove the friend from either side.

## Practice: timer and session recording (T4.4, T4.5)

`/practice` (`src/features/practice`) is one flow: **setup** (instrument = last used, else primary; free stopwatch or countdown with 15/30/45/60/120 min or custom, defaulting to `practice_preferences`) -> **timer** (big clock, pause/resume/finish, piece and goal, quick notes, links to metronome/tuner) -> **summary** (editable saved duration with the measured time shown apart and an "Adjusted" badge, mood, focus, private notes) -> `POST /v1/sessions` -> Home with a localized confirmation (`/?saved=<seconds>`).

- **Accurate time**: the state is a list of `{start, end}` timestamps (`src/lib/practice/session.ts`, pure functions); elapsed time is recomputed from them on every render, never accumulated by ticks, so tab throttling, app switches and screen lock cannot drift it. The 250 ms interval only re-renders.
- **Survives reloads**: the active practice is persisted in `localStorage` (`practice.active-session.v1`, zod-validated; corrupt data is ignored) on every transition, every 10 s, and on `visibilitychange`/`pagehide`. Other tabs follow through the `storage` event. `ActiveSessionBanner` (app shell) offers "Continue" on any other screen. `beforeunload` is guarded while the clock runs; the screen Wake Lock is requested only while running and when `keep_screen_awake` is on.
- **Countdown** never finishes by itself: at zero it alerts once (sound, vibration, a local notification only if permission was already granted), turns into "Goal reached" and counts the extra time. If the goal was reached while the screen was locked it says "You reached your goal at HH:MM" instead of beeping late.
- **Accessibility**: the clock is `role="timer" aria-live="off"`; a separate polite status speaks only on start/pause/resume/goal and every 5 minutes. 44 px targets, native selects and radio groups, `prefers-reduced-motion` respected (no transitions on the timer).
- **Saving**: `client_id` is created when the practice starts, so a retry after a network failure is idempotent. On failure the practice stays on the device with a localized message. The save goes through the FastAPI API (doc 03), not straight to Supabase.
- **Offline**: when the browser is offline, or the save fails with a network error, 5xx or 429, the full payload goes to the on-device outbox (see _PWA and offline_) and the user sees "saved on this device, pending sync" instead of an error; the practice leaves the active-session storage only after the outbox accepted it. A 4xx refusal (422) or a 401 is shown as before and nothing is queued.
- Not here yet: sessions list / detail / edit / delete UI and manual entry ("I forgot to start the app" beyond editing the duration).

## Metronome and tuner (T4.9, T4.10)

Client-side audio tools under `src/app/(app)/tools/*`, independent of the practice timer. The practice screen links to both. Pure logic lives in `src/lib/metronome` and `src/lib/tuner` (unit-tested); Web Audio and React sit in `src/features/metronome` and `src/features/tuner`. Design notes and deviations: `practice-backend/docs/architecture/05-pwa-offline-audio.md` §4-§5.

- **Metronome** (`/tools/metronome`): BPM 20-300 (slider, typed, ±1/±5, tap tempo), time signatures (presets + 1-12 beats over 4 or 8), accents per beat (strong/normal/soft/silent), subdivisions (quarter, eighth, triplet, sixteenth), three synthesized sounds, volume. Clicks are scheduled on the Web Audio clock (`osc.start(time)`) by a lookahead scheduler; a Worker timer only tops up the queue, with a longer lookahead while the tab is hidden. The `AudioContext` is created and resumed by the first play press/key, never on load. The beat indicator follows the audio clock minus output latency and is only a color change under `prefers-reduced-motion`. Keyboard: Space start/stop, arrows ±1 BPM, Shift+arrows ±5. Settings are saved (debounced) in `practice_preferences.metronome` under RLS; whatever is read back is validated field by field.
- **Tuner** (`/tools/tuner`): microphone only after pressing "Turn on microphone", with explicit states and recovery steps (prompt, requesting, denied, no device, in use, device lost, error, insecure context, unsupported). YIN pitch detection (own implementation, no dependency) over an `AnalyserNode` window of 4096 samples, raw audio constraints (no echo cancellation / noise suppression / AGC), median + octave-jump filter + short hold. Shows note, octave, Hz, signed cents, a ±50 cents gauge and flat/in tune/sharp. A4 (415-466 Hz) and English/Latin naming come from `practice_preferences`; guided mode uses the `tunings` rows of the user's instruments (catalog and own); custom tunings are inserted/deleted in `tunings` under RLS. Tracks, `AudioContext` and the timer are released on stop, when the tab goes to the background and on unmount.
- Not here: Voice counting sound, transposing-instrument written notes, an embedded metronome/tuner panel inside the practice screen (it links to the pages). Both work offline (see _PWA and offline_).

## PWA and offline (T4.12)

Design and deviations: `practice-backend/docs/architecture/05-pwa-offline-audio.md` §1-§2. Everything offline is progressive enhancement: with no IndexedDB or no service worker the app behaves as before.

- **Installable**: `src/app/manifest.ts` (`/manifest.webmanifest`: standalone, `start_url /?source=pwa`, shortcuts to Practice / Metronome / Tuner, colors from the Bitácora tokens), icons in `public/icons` (192/512 `any`, 512 `maskable`, 180 apple-touch, SVG; sources `icon.svg` and `icon-maskable.svg` are the Logo mark, PNGs were rendered from them with headless Chrome). `src/features/offline/components/install-card.tsx` is a small dismissible card in Profile: the browser's `beforeinstallprompt` button on Chromium, the Share -> Add to Home Screen steps on iOS Safari; hidden once installed or for 30 days after dismissing.
- **Service worker** (Serwist, `src/app/sw.ts`, built by `src/app/serwist/[path]/route.ts` and served at `/serwist/sw.js`, **production only**): precaches the hashed build output (JS, CSS, fonts), `public/` images and the `/~offline` page; at runtime it only caches same-origin `GET` of `/_next/static/*` and `/icons/*` (`src/lib/offline/sw-policy.ts`, pure and unit-tested). It never stores API responses, signed-in HTML, RSC payloads, auth endpoints or anything from another origin, and it refuses responses marked `no-store` / `private`. Navigations are network-only; if the network fails the precached `/~offline` page answers. Old runtime caches are removed on `activate`. Updates wait: a "new version available" toast calls `skipWaiting` only when the user taps Update (disabled while a practice is in progress), then the page reloads once.
- **Offline shell** (`/~offline`, public, same for everybody): reads the URL that was asked for and renders client-side from THIS device's data: `/tools/metronome` and `/tools/tuner` (their JS is precached; the tuner still asks for the microphone), `/practice` (the stopwatch, with the instruments saved the last time Practice was opened online), `/` and `/stats` (the last copy of that user's data, labelled "Data from <date>"). `/profile`, `/friends`, `/u/*` and the rest show an honest "not available offline" state. Limitations: the first load of a device must be online (to install the worker and save the data), a signed-out device is asked to sign in once, and a page that was never opened online has no saved copy.
- **Local data** (`src/lib/offline`, Dexie): one database, `practice-offline` (v1: `outbox`, `snapshots`, `notices`), every row keyed by the user id taken from the verified JWT claims. Versioned (`version(n)` + `upgrade()`); if it cannot be opened (corrupt, newer schema) it is deleted and created again; rows that no longer validate are dropped. The TanStack Query cache of `dashboard`, `stats`, `instruments` and `me` is persisted per user (7 days, buster `QUERY_CACHE_VERSION`); friends, requests and search are never persisted.
- **Sync** (`sync-controller.ts` + `sync-engine.ts`): flushes the outbox in order, in batches of at most 50, through `POST /v1/sessions/sync`, on app start, `online`, `visibilitychange`, a manual "Sync now", and every minute while something is pending. Failures: network/5xx/429 -> stays queued, exponential backoff 1 s .. 5 min with jitter; 4xx/validation -> "needs attention" with the reason (retry or discard, never retried automatically); 401 -> pauses until the user signs in again, data kept; duplicate (`client_id` already stored) -> success; edit conflict (`If-Match` 409/404) -> the server wins and a note is shown. Background Sync is only a wake-up for an open tab. One flush at a time across tabs (Web Locks).
- **Status chip** in the app shell (`SyncChip`): online/offline, N pending, syncing, error with retry, sign-in needed; polite live region that announces changes only; panel with the queue, "Sync now", retry/discard.
- **Logout and account switch wipe the device**: `LogoutForm` asks first if practices are unsynced, then removes the database, the persisted query cache, in-memory query data, every `practice.*` localStorage key (the active practice included) and the worker's runtime caches, and only then runs the sign-out action. `OfflineProvider` does the same when the verified user id differs from the one the device held.
- Try it: the service worker only exists in production builds. In dev (`docker compose up`, :3000) DevTools -> Network -> Offline still shows the outbox ("saved on this device") and the cached Home/Stats of the signed-in user; for the offline pages/tools run a production build, e.g. `docker compose run --rm -p 3100:3000 frontend sh -c "pnpm build && pnpm start -p 3000 -H 0.0.0.0"`, sign in at http://localhost:3100, open Home, Stats, Practice, the Metronome and the Tuner once, then stop the server or use DevTools -> Application -> Service Workers -> Offline and reload. (Note: since T6 the production CSP adds `upgrade-insecure-requests` only when the request is HTTPS (`x-forwarded-proto`), so `pnpm start` over plain http on localhost works.)
- Not here: optimistic Home numbers for pending practices (they count once synced; the chip lists them), session edit UI (the outbox and engine already support edits with `If-Match`), offline friends, Lighthouse/PWA audit (phase 5), splash screens for iOS.

## Status

Phase 3 foundation plus auth (T4.1b). Section pages are honest "coming soon" states; the onboarding wizard (T4.1c) is in `src/features/onboarding`; the wizard still offers only catalog instruments (custom ones are created from the profile). Not installed on purpose: Recharts, react-hook-form, Zustand. PWA/offline (T4.12) added `serwist`, `@serwist/turbopack` (+ `esbuild`, its peer), `dexie`, `@tanstack/react-query-persist-client` and, for tests, `fake-indexeddb`.

## Deploy (Vercel, T6)

Prepared, not deployed. Full runbook in `practice-backend/docs/deploy/` (start with `README.md`; this repo: `01-vercel-frontend.md`, `05-domain-https-pwa.md`).
No `vercel.json`: the Next.js preset is enough; headers live in `next.config.ts` / `src/proxy.ts`. `NEXT_PUBLIC_*` are public and inlined at build time (a change needs a redeploy); with `VERCEL_ENV=production` `src/lib/env.ts` rejects http/localhost URLs, placeholder keys and secret keys. Auth cookies get `Secure` on HTTPS (`src/lib/supabase/cookies.ts`; they are not HttpOnly by design). The service worker route (`/serwist/*`) is served with `Cache-Control: public, max-age=0, must-revalidate` and `Service-Worker-Allowed: /`. Env table: `practice-backend/docs/deploy/04-env-vars.md`.
