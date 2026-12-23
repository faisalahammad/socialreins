# How SocialReins is organised

A map for contributors. It is deliberately short: [AGENTS.md](../AGENTS.md) has the long, detailed version (written for AI coding assistants), and brain has [its own map](https://github.com/socialreins/brain/blob/main/docs/architecture.md).

## The three processes

```
browser ──► web (this repo, Next.js) ──► brain (socialreins/brain, Rust) ──► Postgres
```

- **Postgres** holds all state. Nothing else needs a disk (uploads can sit in a bucket).
- **brain** is the whole API: sign-in, teams, posts, the inbox, automations, connections to each network, and the scheduler that publishes. One Rust binary. Its REST API is under `/v1`, its OpenAPI document at `/openapi.json`, its MCP server at `/mcp`.
- **web** is this repo: the marketing site, the docs, and the signed-in app. It is a Next.js 16 app that renders pages and calls brain. It has almost no server logic of its own.

brain lives in `brain/`, a git submodule pinned to one commit (see [CONTRIBUTING.md](../CONTRIBUTING.md#brain-and-web-the-submodule)). web never imports brain's code; they meet only over HTTP.

## One request, start to finish

1. The browser opens a page, for example `/t/<team>/posts`. `proxy.ts` runs first: it sets the Content-Security-Policy (with a fresh nonce, naming brain's origin from `BRAIN_URL` at run time), redirects old addresses, and handles short links and link-in-bio pages.
2. The page is a Next.js route in `app/`. The signed-in app is `app/(app)/` inside `components/app-shell.tsx` (sidebar, team switcher, session check); the admin console is `app/admin/`.
3. The page is mostly a client component (`components/<area>.tsx`) that calls brain through a typed helper in `lib/<area>.ts`. Calls go to `{BRAIN_URL}/v1/...` with the session cookie (`credentials: "include"`) and the team's code in `X-Team`.
4. brain answers JSON; the component renders it.

Two addresses (`app.example.com` for web, `api.example.com` for brain) is the default. With `BRAIN_PROXY_URL` set, web forwards brain's paths (`/v1`, `/auth`, `/mcp`, `/connect`, `/webhooks`, `/media` and a few more; the list is in `lib/brain-proxy.ts`) to brain over the private network, so one address serves both and sign-in needs no second domain.

## Top-level layout

| Path | What is in it |
|---|---|
| `app/` | Routes. `app/(app)/` the signed-in app (`t/[team]/<page>`), `app/admin/` the admin console, `app/login`, `app/signup`, `app/docs`, `app/guides`, `app/compare`, `app/pricing` and the other public pages. `app/version`, `app/config.js` and `app/brain-proxy` are the few server routes. |
| `components/` | UI. Usually one file per page or feature (`posts.tsx`, `inbox.tsx`, `admin-email.tsx`); `docs.tsx` and `guide-articles.tsx` hold the docs and guide text; `ui.tsx` has shared states. |
| `lib/` | One file per feature: brain's API as typed functions (`lib/posts.ts`), plus shared logic (`lib/team-path.ts` builds every team address, `lib/setup.ts` the admin checklist, `lib/networks.ts` the per-network facts). |
| `proxy.ts`, `next.config.ts` | The CSP, redirects and rewrites. |
| `tests/unit/` | Vitest. Pure logic, components in jsdom, and the shell scripts (`self-host-scripts.test.ts`, `dev-script.test.ts`). |
| `tests/e2e/` | Playwright against the production build, with brain mocked per test. |
| `docker-compose*.yml`, `scripts/`, `.env.example` | Self-hosting and development. |
| `brain/` | The brain submodule. Never edited here. |

## Where to add things

- **A page in the app.** `app/(app)/t/[team]/<page>/page.tsx` renders a component from `components/<page>.tsx`, which calls `lib/<page>.ts`. Add it to the sidebar in `components/app-shell.tsx` (`nav`) with an icon, and an e2e spec that mocks brain's calls. Link with `TeamLink` or `useTeamPath`, never a bare `/posts`.
- **A new call to brain.** A typed function in `lib/<area>.ts`. If brain needs a new endpoint, that is a brain pull request first (see its architecture doc), merged before the web one.
- **A server route in web.** Rare: a file under `app/<name>/route.ts` (see `app/version/route.ts`). Anything that needs the database or a secret belongs in brain.
- **A network.** brain does the work (a connector, its connect routes, its entry in the apps registry). web adds the network's card to the connections page (`lib/connections.ts`, `components/connections.tsx`), its public page and facts (`lib/networks.ts`, `lib/posts.ts` for limits and media types), and its section of the docs (`components/docs.tsx`, the Network apps guide).
- **An admin setting.** brain defines it (`services/settings.rs`, `DEFS`). web shows it on its page under `app/admin/settings/<group>/` with `components/admin-<group>.tsx`; a secret uses `SecretField` (never show a stored secret). New pages go in `adminNav`.
- **A docs page.** `components/docs.tsx` (pages of `/docs/...`); a Markdown copy is served at `/docs/<page>.md` for AI agents. Run `npm test`: `tests/unit/self-host-docs.test.ts` and its neighbours check the self-hosting docs against the compose files and `.env.example`.
- **A database migration.** brain only (`app/database/migrations/` there). web has no database.

## Tests and CI

`.github/workflows/ci.yml` runs on every pull request. All its jobs start at once, so a run takes as long as its slowest job:

| Job | What it runs |
|---|---|
| `check` | `npm ci`, `npm run lint`, `npm run typecheck`, `shellcheck`, `npm test` (the unit tests) and `docker build .` (the production image builds). `npm run check` is lint, typecheck and the unit tests. |
| `e2e-shards` | Six runners side by side, each: `npm run build`, then its share of `npm run test:e2e` (`--shard=N/6`, sized by measured runtime with `PWTEST_SHARD_WEIGHTS`): every Playwright spec in Chromium against the production build, with brain mocked. Playwright runs the tests in parallel and deals them out to the workers; the three specs with a local stand-in server on port 8080 stay in one worker each. |
| `e2e` | The required check: green when all six `e2e-shards` are. |
| `e2e-engines` | Four shards, each the same build, then the tests tagged `@cross-browser` in WebKit and Firefox, inside Playwright's own image. |

`audit.yml` checks dependencies; `image.yml` publishes `ghcr.io/socialreins/web` on pushes to `main` and on tags (and refuses a tag whose pinned brain commit is not brain's tag). After a merge to `main`, Railway deploys socialreins.com; `/version` on web and on brain show the deployed commit.
