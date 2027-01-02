# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm ci               # Install exactly what package-lock.json pins (use after pulling; npm install can rewrite the lockfile)
npm run dev          # Start development server
npm run build        # Production build
npm run start        # Serve production build (server.js)
npm run test:unit    # Unit tests next to the code in app/ (*.test.js, node --test)
npm run test:server  # Test server.js against the production build (run npm run build first)
npm run lint         # ESLint across app/ and server.js
npm run typecheck    # Generate route types + tsc
npm run commit       # Interactive conventional commit (Commitizen)
npm test             # Playwright e2e (needs a running API; credentials in .env.test)
```

Playwright specs live in `tests/` and log in as `TEST_EMAIL` / `TEST_PASSWORD`. In CI (`.github/workflows/ci.yml`) they run against the API's `develop` branch (`main` for PRs into `main`), with the test user, a garden and plants created by `.github/scripts/seed_e2e.py`.

Node 24 everywhere: `.nvmrc`, `engines`, `@types/node` and `NODE_VERSION` in the workflows move together.

## Environment setup

Copy `.env.example` to `.env` and set:
- `API_BASE_URL` — base URL for the backend REST API
- `SESSION_SECRET` — secret key for cookie session signing; the server refuses to start if it is unset or under 32 characters
- `SESSION_SECRET_PREVIOUS` (optional) — the old secret while rotating, so cookies signed with it stay valid

For e2e tests, create `.env.test` (gitignored; `playwright.config.ts` loads it, real env vars win) with:
- `TEST_EMAIL` / `TEST_PASSWORD` — an existing user on the API at `API_BASE_URL`; garden/plant specs skip themselves if that user has no garden
- `E2E_INVITE_EMAIL` / `E2E_INVITE_TOKEN` (optional) — an unused site invitation; the invite registration spec skips without them. CI seeds one. Invitations are single-use, so the spec passes once per database
- `E2E_MEMBER_EMAIL` / `E2E_MEMBER_PASSWORD` / `E2E_GARDEN_INVITE_TOKEN` (optional) — another existing user and a garden invitation sent to their email, for a garden named "CI Garden"; the garden invite spec skips without them. CI seeds them
- `E2E_FIXTURE_PASSWORD` / `E2E_FIXTURE_TOKEN` (optional) — shared password and token prefix of the fixtures for the admin, garden access, invitation accept, password reset and 401 specs, which skip without them. `seed_e2e.py` creates them: `e2e-admin@example.com`, `e2e-owner@example.com` (owns "E2E Private Garden"), and the single-use `e2e-{accept,reset,delete}-<attempt>@example.com` accounts with their tokens. `tests/helpers/fixtures.ts` derives the same names. There is one single-use set per CI attempt, so locally these specs pass once per database

To get every fixture locally, run `seed_e2e.py` against an empty, migrated database with the variables above set (see its docstring). Run that API with `RATE_LIMIT_ENABLED=false`: the specs can log in more often than it allows.

`npm test` starts `npm run dev` on :5173 itself (or reuses one already running). Run `npx playwright install chromium` once to fetch the browser.

`build/` and `.react-router/` are generated (`npm run build`, `react-router typegen`) and gitignored; the server builds on deploy (`docs/deploy.md`).

## Architecture

This is a **React Router v7 framework-mode** app (SSR). All routing is defined in `app/routes.ts` using the declarative config API.

### Request flow

1. Route loaders call `requireToken({ request, url })` from `app/.server/session.ts` to get the session Bearer token (or redirect to login, which returns the user to the page afterwards via `?redirectTo=`; see `app/lib/return-to.ts`). Take the page's path from the `url` argument, not `request.url`, which is the raw `.data` URL on client-side navigations (`v8_passThroughRequests`).
2. Loaders call server-only API functions from `app/.server/api.ts`, which call the external REST backend.
3. Components render using `useLoaderData`. Form submissions go through route actions in the same pattern.

### Production server

`server.js` (Express) replaces `react-router-serve`, which logs full URLs. It logs paths only and redacts the token in `/invitations/:token` and `/accept-invitation/:token`. A new route with a secret in its path must be added to `TOKEN_ROUTES` there and to `server.test.js`. `handleError` in `app/entry.server.tsx` skips the router's own 4xx errors, because their messages quote the path.

It also replaces `X-Forwarded-For` with the visitor's IP: the last entry, which our reverse proxy added, and only on connections from loopback. `authClient(request)` in `app/.server/api.ts` forwards it to the API, which rate-limits the auth routes per IP. A new call to an IP-limited API route must go through it too.

### Server boundary

- `app/.server/` — server-only modules. `api.ts` is the facade over all backend endpoints; `session.ts` manages the httpOnly cookie session (`__hf_session`), which expires with the API token. Only a POST to `/auth/logout` signs out; a GET shows a confirm page.
- `app/lib/api-client.ts` — thin fetch wrapper (`createApiClient`) used only by `api.ts`. Throws `ApiClientError` on non-2xx; `api.ts` wraps every call in a `guard()` that clears the session and redirects to `/auth/login` on 401.
- `app/lib/types.ts` — all shared TypeScript types (domain models and request payloads). Import from here, don't redefine locally.

### Route layout

Authenticated routes use `routes/_app.tsx` as a layout, which calls `requireToken` and fetches the current user. All child routes under `gardens/` inherit this layout and can rely on the user/token being present.

Auth routes (`auth/login`, `auth/register`, `auth/logout`) are outside the layout and use `AuthShell`.

### Components

- `app/components/layout/` — `AppShell` (authenticated) and `AuthShell` (unauthenticated)
- `app/components/ui/` — primitive UI components (`Button`, `Input`, `Card`, `FormError`)
- `app/components/gardens/` and `app/components/plants/` — domain-specific form and card components

Use the `~` alias for imports (maps to `app/`).

## Commit conventions

Commits are enforced via commitlint + Commitizen. Use `npm run commit` for the interactive prompt, or write commits manually following [Conventional Commits](https://www.conventionalcommits.org). Pre-commit runs ESLint with `--max-warnings=0`.


## Last session

claude --resume f455fc9f-1086-4c9e-9802-5f8520a832a0

