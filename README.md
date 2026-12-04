# practice-frontend

PRACTICE web app (PWA): Next.js 16 (App Router) + React 19 + TypeScript 6 + Tailwind 4 + shadcn/ui, next-intl (es/en), Supabase SSR auth and a typed client for the FastAPI backend.

Architecture and decisions live in `docs/` (versioned in `practice-backend`, see ADR-013). Stack versions are pinned in `package.json` and `pnpm-lock.yaml` (doc `02-stack.md`).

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

| Variable                               | Where                 | Example (local)                               |
| -------------------------------------- | --------------------- | --------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | browser + server      | `http://localhost:54321`                      |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser + server      | `sb_publishable_...` (from `supabase status`) |
| `NEXT_PUBLIC_API_URL`                  | browser               | `http://localhost:8000`                       |
| `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED`      | browser               | `false` (ADR-015; defaults to `false`)        |
| `SUPABASE_INTERNAL_URL`                | server only, optional | `http://supabase_kong_practice:8000`          |
| `API_INTERNAL_URL`                     | server only, optional | `http://backend:8000`                         |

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
├── app/            routes: (app) shell + sections, (auth) placeholders, globals.css (design tokens)
├── proxy.ts        session refresh (getClaims) + guards for (app) routes
├── components/     ui (shadcn), layout (shell, nav, FAB), brand, providers
├── features/       one domain per folder (empty until Phase 4)
├── lib/            supabase/, api/, query/, auth/, env.ts
├── i18n/           next-intl request config, locale resolution (cookie -> Accept-Language -> es)
├── messages/       es.json, en.json
└── config/         navigation
```

Public routes (no session): `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/*`, `/u/*`. Everything else requires a session and redirects to `/login?next=...`.

## Status

Phase 3 foundation. Section pages are honest "coming soon" states; login/register are placeholders (task T4.1). Not installed yet on purpose: PWA/Serwist, Dexie, Recharts, TanStack persister, react-hook-form, Zustand.
