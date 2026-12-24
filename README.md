<div align="center">
  <img src="https://raw.githubusercontent.com/socialreins/socialreins/main/brand/logo.svg" width="96" height="96" alt="SocialReins logo">
  <h1>SocialReins</h1>
  <p><strong>Open-source social media manager for teams.</strong><br>
  Schedule one post to 11 networks, hold approvals, and answer comments and direct messages from one inbox.</p>
  <p>
    <a href="https://socialreins.com">Website</a> ·
    <a href="https://socialreins.com/docs">Docs</a> ·
    <a href="#self-host">Self-host</a> ·
    <a href="CONTRIBUTING.md">Contributing</a>
  </p>
  <p>
    <a href="https://www.opensourcealternatives.to">
      <img src="https://www.opensourcealternatives.to/badge-osa.svg" alt="As seen on Open Source Alternatives" height="28">
    </a>
  </p>
</div>

## Run it in 5 minutes

You need Docker with Compose. Nothing else is installed on your machine. On Windows, run these commands inside WSL 2 (Ubuntu) with Docker Desktop's WSL integration switched on, in a clone made there: see [On Windows](CONTRIBUTING.md#on-windows).

```sh
git clone --recurse-submodules https://github.com/socialreins/socialreins && cd socialreins
sh scripts/init.sh        # writes .env with generated secrets; asks for your email, the server's admin
docker compose up -d      # Postgres, brain (the API) and web
```

Open http://localhost:3000, choose **Sign up** and use the email you gave `init.sh`. A new install sends no mail: **the sign-in link is in brain's log**, not in your inbox. Print it, open it and press the sign-in button:

```sh
docker compose logs brain | grep -o 'http[^ "\\]*auth/magic/[A-Za-z0-9_-]*' | tail -n 1
```

You are in, as admin of your own server. Two things are left before it is useful:

1. **Create the network apps you need. This step is required.** Without an app for a network, nobody can connect an account on it, Bluesky, Mastodon and Telegram need none, so until you do, a fresh install connects only those three. You create each app yourself at the network's developer site, then paste its keys in the Admin console (account menu, Settings, Social apps). The [Network apps guide](https://socialreins.com/docs/self-hosted/apps) walks through every network: the accounts to have first, the steps, the addresses to register, and what to prepare for the network's review. Most networks also need a public https address (see [Domains and the reverse proxy](#domains-and-the-reverse-proxy)).
2. Add mail in the same Admin console, so sign-in links are emailed.

Then connect an account from Accounts and write your first post. Stop and delete everything, data included: `docker compose down -v`.

Prefer a hosted deploy? [Deploy](#deploy) starts the same three services from the release images. The [Self-host](#self-host) section below covers a public address with HTTPS, upgrades and backups, and the full guide is in the [docs](https://socialreins.com/docs/self-hosted).

## What it does today

<p align="center"><img src="https://raw.githubusercontent.com/socialreins/socialreins/main/public/demo/comments-inbox-poster.jpg" width="720" alt="The Comments page: two comments on an Instagram post, grouped under it, with a reply being written (sample data)"></p>

- Publish and schedule one post to several networks at once, with its own text and media for each network, from a shared calendar and queue.
- Approvals: hold a member's scheduled post until an owner or admin approves it or asks for changes.
- Inbox and automations for comments and direct messages. How far each network has come is on https://socialreins.com/app-status.
- Take down published posts, group accounts into sets and posts into ordered lists.
- Drive it all from a REST API or an MCP server, so an AI assistant can use it.

## Use it from Claude or ChatGPT

SocialReins has a built-in MCP server. On SocialReins Cloud it is at `https://brain.socialreins.com/mcp`; on a self-hosted install it is your `BRAIN_URL` followed by `/mcp`. Claude, ChatGPT and other assistants sign in when you add that address as a connector.

The official Claude Code plugin connects to SocialReins Cloud at `https://brain.socialreins.com/mcp`. For a self-hosted server, change the server URL in the plugin's MCP config to your `BRAIN_URL` plus `/mcp`, or add your server as a custom MCP connection. Claude Code signs in through the browser; no key goes in the address. Add the marketplace and install the plugin:

```sh
claude plugin marketplace add socialreins/socialreins
claude plugin install socialreins@socialreins
```

In the app, Developers > API tokens > Connect an AI assistant shows the plain MCP address and a prompt your agent can use; the assistant signs in through your browser. A client that cannot sign in can use a token in the Authorization header instead, never in the address. Ready-made plugins and extensions are in this repository for Claude Code (`plugin/`), ChatGPT and Codex (`plugins/agent/`), Grok Build (`.cursor-plugin/plugin.json`, `mcp.json`, `plugins/grok/`) and Gemini CLI (`gemini-extension.json`, `commands/socialreins/`). See the [plugins docs](https://socialreins.com/docs/plugins) and [MCP docs](https://socialreins.com/docs/mcp) for every setup.

## This repo and brain

This repo is the website and the app, built with Next.js, and the starting point: one clone gets everything. `brain/` is the API server, written in Rust, included as a git submodule of [socialreins/brain](https://github.com/socialreins/brain), pinned to the commit this repo was released with.

Update both together with `git pull && git submodule update --init`: that moves `brain/` to its pin, which `git submodule update --remote brain` would not (it jumps to brain's newest commit, a version this repo has not been tested with). Already cloned without it? Run `git submodule update --init`.

## Self-host

SocialReins runs as three containers: Postgres, brain (the API) and web. You need Docker with Compose. Images: `ghcr.io/socialreins/brain` and `ghcr.io/socialreins/web`, for `linux/amd64` and `linux/arm64`.

For a hosted deployment instead, see [Deploy](#deploy).

### Quick start

1. Get the repo:

   ```sh
   git clone --recurse-submodules https://github.com/socialreins/socialreins
   cd socialreins
   ```

2. Write `.env`:

   ```sh
   sh scripts/init.sh
   ```

   It makes `.env` from `.env.example` with a generated `POSTGRES_PASSWORD` and `ENCRYPTION_KEY` (the key encrypts connected accounts' tokens and must never change: back `.env` up with the database and keep a copy of the key in a password manager, not only on the server), asks for your email (`OWNER_EMAIL`, the server's admin) and for `WEB_URL` and `BRAIN_URL`, where people will reach web and brain (the defaults, `http://localhost:3000` and `http://localhost:8080`, work on your own machine), and never prints a secret or overwrites an existing `.env`. It needs only `openssl`, or `head`, `od` and `base64`. To do it by hand, `cp .env.example .env` and fill in what it marks REQUIRED: `POSTGRES_PASSWORD` (`openssl rand -hex 24`), `ENCRYPTION_KEY` (`openssl rand -base64 32`) and `OWNER_EMAIL`. `docker compose` refuses to start while `POSTGRES_PASSWORD` or `OWNER_EMAIL` is empty. For a personal install, also set `REGISTRATION_DISABLED=true`, so nobody but you (and people you invite) can sign up.

3. Start it:

   ```sh
   docker compose up -d
   ```

   brain creates and migrates its database on start.

4. Open `WEB_URL`, choose **Sign up**, enter your name and email (a new install has no account yet, so Sign in would only log a "No SocialReins account" notice). `.env` starts with `MAIL_LOG=true`, so the sign-in link is written to brain's log instead of sent:

   ```sh
   docker compose logs brain | grep -o 'http[^ "\\]*auth/magic/[A-Za-z0-9_-]*' | tail -n 1
   ```

   Open that link and press the sign-in button, and you land in the app with your own team. `.env` also sets `TERMS_REQUIRED=false`: the Terms and Privacy Policy the hosted service asks people to accept are not yours, so a private install skips that screen. To ask people to accept your own, open Admin, Server, switch the question on and paste the addresses of your Terms and Privacy Policy: what you save there beats `.env`.

   To send real mail, open the Admin console (account menu), Email, paste a Resend key and a From address and press Save: it works straight away, and the page can send you a test email. Or set `RESEND_API_KEY` or `SMTP_URL`, plus `MAIL_FROM`, remove `MAIL_LOG=true` (or set it to `false`), then `docker compose up -d`. With no mail and no `MAIL_LOG=true`, brain starts and logs a warning, but no sign-in links are sent (v0.4.1 and older refuse to start instead).

   The Admin console also takes media storage (a bucket), the AI key, billing, spam protection (Turnstile and the contact address) and server settings (Terms, retention and limits), each in place of its `.env` value. Billing is optional and off by default: without it the server is free with no plan limits. To charge teams on your own server, open Admin, Settings, Billing, connect your own Stripe account and prices, and tick Charge for plans; it works at once (version 0.6.0 and older need a restart). Error tracking (Sentry) is optional and has no `.env` value: it is off, and nothing is sent anywhere, until you set a DSN in the Admin console (Settings, Error tracking, no rebuild needed).

5. Create the network apps you need. **This is required:** without an app for a network, nobody can connect an account on it.
   Bluesky, Mastodon and Telegram need none. For every other network, make an app at its developer site, register the
   redirect address shown on its card in the Admin console (Settings, Social apps), paste the app's id and secret on
   that card and press Save. Most networks need a public https address first (see below). The
   [Network apps guide](https://socialreins.com/docs/self-hosted/apps) has each network's steps, test mode and review.
6. Connect an account: open Accounts, choose Add account and pick a network. Then write your first post.

### Let an AI agent do it

Paste this into Claude Code, Codex, Cursor or any agent that can run commands on your machine:

```text
Read https://socialreins.com/docs/self-hosted.md (SocialReins docs, in Markdown). Install and run SocialReins on this machine by following that page step by step. Ask me before you do anything that costs money, opens a port to the internet or needs a secret, and never print a secret back to me. Tell me the address to open when it is running.
```

To connect an AI assistant to a running install: in the app open Developers, API tokens, Connect an AI assistant. It shows the MCP address (`<BRAIN_URL>/mcp`) and a prompt your agent can follow; the assistant signs in through your browser. A client that cannot sign in can use a token in the Authorization header instead, never in the address.

### Upgrade, back up and remove

Backups, restores, upgrades, logs, security and what an install sends out are in the [Operate guide](https://socialreins.com/docs/self-hosted/operate).

To upgrade, back up the database and `.env` first, then run `git pull && docker compose pull && docker compose up -d`. Migrations only move forward and are safe to rerun, but going back to an older release means restoring the backup. The images default to the newest release your checkout knows (`SOCIALREINS_VERSION` in `docker-compose.yml`, which `git pull` moves with each release), so `docker compose pull` alone pulls the same release again. Set `SOCIALREINS_VERSION` in `.env` to pin another: a release such as `v0.4.1`, `latest` (the newest release) or `main` (the newest work, unreleased). Compose refuses to start without `OWNER_EMAIL`: an install made before that needs it added to `.env` (the first admin; without one whoever signed up first owns the install). Installs from before `ENCRYPTION_KEY` existed need it added to `.env` first, or brain will not start.

`ENCRYPTION_KEY` must never change. brain refuses to start if it does not match the key that sealed the database. If the key is lost, saved social logins and settings secrets cannot be read and every account must be reconnected: `ACCEPT_NEW_ENCRYPTION_KEY=true` starts brain on a new key after you have accepted that (brain records the new key and logs what it costs). Remove the variable after that one start. The [Operate guide](https://socialreins.com/docs/self-hosted/operate#encryption-key) has the details.

**Uploaded media lives in the `media` volume** (`/var/lib/brain/media` in the brain container). Keep it between restarts and upgrades, and back it up with the database: a draft, scheduled or queued post that names an uploaded file needs it at publish time, and a post whose file is gone fails with a 404. Remove the volume only on purpose (`docker compose down -v` does). With a bucket (Admin console, Storage; Cloudflare R2, S3 or any S3-compatible service) nothing is kept on the server's disk.

brain waits up to two minutes for posts in flight when it is stopped (`stop_grace_period: 150s`), so `docker compose up -d` can take that long to replace it. brain and web both have health checks (`brain-laravel --health` asks brain's own `/health`; web asks its home page), `web` waits for `brain` to be healthy and `brain` waits for Postgres, so `docker compose ps` shows each one as healthy once it is ready.

Remove everything, data included: `docker compose down -v`.

To build brain from the `brain/` submodule and web from this folder instead of pulling their images, run `docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build`. To update a source build, run `git pull && git submodule update --init` and then the same command.

### Domains and the reverse proxy

The ports are published on `127.0.0.1` only. For a public install, put a reverse proxy with TLS in front (Caddy, nginx, Traefik). There are two ways.

**One address (simplest).** Web passes brain's paths on over the private network, so one hostname serves both and sign-in needs no second domain. Add the override file, which publishes only web (brain gets no host port) and sets `BRAIN_PROXY_URL=http://brain:8080`:

```sh
docker compose -f docker-compose.yml -f docker-compose.single-address.yml up -d
```

Set `BRAIN_URL` and `WEB_URL` in `.env` to the same public address (`https://app.example.com`) and send that hostname to `127.0.0.1:3000`. The file also turns `TRUST_PROXY` on for brain, so your proxy must set `X-Forwarded-For` (Caddy and most others do; nginx needs `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for`). It needs Docker Compose 2.24.4 or newer. With a source build, add the build file too: `-f docker-compose.yml -f docker-compose.build.yml -f docker-compose.single-address.yml`.

**Two addresses.** One hostname for each port, for example:

| Host | Proxies to | `.env` |
|---|---|---|
| `app.example.com` | `127.0.0.1:3000` (web) | `WEB_URL=https://app.example.com` |
| `api.example.com` | `127.0.0.1:8080` (brain) | `BRAIN_URL=https://api.example.com` |

In this mode web and brain must sit on the same registrable domain: `example.com` here (web on `example.com` with brain on `api.example.com` works too). The session cookie lives on brain's host with `SameSite=Lax`, so the browser only sends it from a web page on the same site. Two unrelated domains, or a public suffix such as two `*.up.railway.app` hosts, will not keep you signed in. Set `TRUST_PROXY=true` when the proxy sets `X-Forwarded-For` and brain is reachable only through it. With Caddy:

```
app.example.com {
	reverse_proxy 127.0.0.1:3000
}
api.example.com {
	reverse_proxy 127.0.0.1:8080
}
```

### Platform apps

To connect an account on a network, you create an app with it: without an app for a network, nobody can connect an account on it, and the network shows as not configured until its app credentials are set in the Admin console (Settings, Social apps) or in `.env`. Every platform is optional, and Bluesky, Mastodon and Telegram need no app. In the console you paste the app id and secret on the network's card and it works at once; a value saved there takes the place of `.env`.

Create your own app with each platform (the [Network apps guide](https://socialreins.com/docs/self-hosted/apps) walks through each one) and register these URLs, with your `BRAIN_URL` in place of `https://api.example.com`:

| Platform | Fields on the card, or `.env` variables | Redirect URI |
|---|---|---|
| Meta (Facebook Pages, Instagram) | `META_APP_ID`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN` (needed for the Inbox and automations) | `https://api.example.com/connect/meta/callback`, webhook `https://api.example.com/webhooks/meta` |
| Threads | `THREADS_APP_ID`, `THREADS_APP_SECRET`, optional `THREADS_WEBHOOK_VERIFY_TOKEN` | `https://api.example.com/connect/threads/callback`, webhook `https://api.example.com/webhooks/threads` |
| LinkedIn profiles | `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` | `https://api.example.com/connect/linkedin/callback` |
| LinkedIn Pages (a second app, approved by LinkedIn) | `LINKEDIN_PAGES_CLIENT_ID`, `LINKEDIN_PAGES_CLIENT_SECRET` | `https://api.example.com/connect/linkedin-pages/callback` |
| X | `X_CLIENT_ID`, `X_CLIENT_SECRET` | `https://api.example.com/connect/x/callback` |
| TikTok | `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` | `https://api.example.com/connect/tiktok/callback` |
| YouTube (Google) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `https://api.example.com/connect/youtube/callback` |
| Pinterest | `PINTEREST_APP_ID`, `PINTEREST_APP_SECRET` | `https://api.example.com/connect/pinterest/callback` |

Bluesky, Mastodon and Telegram need no app: Bluesky takes a handle and an app password, Mastodon takes your server (SocialReins registers itself there), and Telegram takes the token of a bot you make with @BotFather.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md), the [Code of Conduct](CODE_OF_CONDUCT.md) and, for a map of the code, [docs/architecture.md](docs/architecture.md). To report a vulnerability, follow [SECURITY.md](SECURITY.md).

### Run it for development

Needs Docker with Compose and Node 24 (the version CI and the Dockerfile use). On Windows, run it inside WSL 2 (see [On Windows](CONTRIBUTING.md#on-windows)). One command starts Postgres and brain (from its published image, on a throwaway database) and then web with hot reload:

```sh
git clone --recurse-submodules https://github.com/socialreins/socialreins && cd socialreins
sh scripts/dev.sh        # web on http://localhost:3000, brain on http://localhost:8080
sh scripts/dev.sh link   # the sign-in link (no mail is sent; it is in brain's log)
sh scripts/dev.sh down   # stop, and delete the dev database
```

Then read [CONTRIBUTING.md](CONTRIBUTING.md): how to run the checks, what a good pull request looks like, and where to find a first issue ([`good first issue`](https://github.com/socialreins/socialreins/labels/good%20first%20issue)).

Checks, as CI runs them:

```sh
npm run lint && npm run typecheck && npm test      # a minute
npm run build && npm run test:e2e                  # Playwright against the production build
```

## Web image and environment

`Dockerfile` builds a standalone Next.js server; `railway.json` deploys it on Railway. `.github/workflows/image.yml` publishes the image to GHCR.

- **`BRAIN_URL`** (required at run time; production: `https://brain.socialreins.com`): `/config.js` hands it to the browser and `proxy.ts` puts its origin in the CSP, so one image serves any domain.
- **`BRAIN_PROXY_URL`** (optional, brain's private address, e.g. `http://brain:8080`): web passes brain's paths (`/v1`, `/auth`, `/mcp`, `/connect`, `/webhooks`, `/media` and a few more, see `lib/brain-proxy.ts`) on to brain, streaming bodies both ways, so one public address serves both and sign-in needs no second domain. Set `BRAIN_URL` and brain's `WEB_URL` to that address. Unset, web forwards nothing.
- **`WEB_SERVER_KEY`** (optional, at least 32 characters, `openssl rand -hex 32`, the same value as brain's): sent as `X-Web-Key` on the server's own reads of a link in bio page and of a short link (`/l/<code>`), so a visitor's page view or click does not use up brain's per-IP limit (every read comes from this one address). Unset, those reads are limited like any other.
- **`INDEXNOW_KEY`** (optional): serves `/indexnow.txt` for IndexNow pings (send `keyLocation=https://<your host>/indexnow.txt` with each ping). Unset, it returns 404.
- **`GA_MEASUREMENT_ID`** (optional, a GA4 `G-` id): turns on Google Analytics for the public marketing pages only (never the signed-in app, `/p/` pages or addresses with a token); `proxy.ts` then allows Google's script and hits in the CSP.
- **`STATUS_URL`** (optional, an `https` address): links to your status page from the Docs menu and the Cmd or Ctrl + K menu. Unset, no status link is shown.
- **`SOCIALREINS_EDITION`** (optional, `cloud` or `self-hosted`): overrides how the install chooses its edition. Normally any hostname other than `socialreins.com` is self-hosted: `/` redirects to sign-in and the Cloud marketing pages answer 404. Set `cloud` only for website work on localhost or a preview deploy.

Every response carries `Strict-Transport-Security: max-age=31536000` (no `includeSubDomains`): browsers ignore it over plain http, and once they see it over https they use https for that hostname, on every port, for a year.

## Deploy

Hosted deployment options for the same three services from the release images. More than one badge can sit here as templates become available.

<p>
  <a href="https://railway.com/new/template/socialreins"><img src="https://railway.com/button.svg" alt="Deploy on Railway" height="32"></a>
  <!-- Add more hosting badges in a row here as templates become available. -->
</p>

**Railway:** one click starts Postgres, brain (the API) and web from the release images and asks for your email. The sign-in link is in the `brain` service's deploy log.

Web is the only public address and passes brain's paths on over Railway's private network, so sign-in works on the default Railway address. A custom domain is optional. Railway domains are routing changes and do not update service variables, so set `BRAIN_URL` and `WEB_URL` on brain, and `BRAIN_URL` on web, to the custom address and restart brain. Brain puts `BRAIN_URL` in emailed sign-in links and `WEB_URL` in the redirect after sign-in. Do this before you remove the default address: a stale `BRAIN_URL` keeps sending new links to a host you deleted.

## Sponsor

SocialReins is free and open source. If it helps you, you can support its development through [GitHub Sponsors](https://github.com/sponsors/HarunRRayhan).

## License

SocialReins is licensed under the [GNU AGPL-3.0](LICENSE). In plain words: you may use, study, change and self-host it for free, for yourself or for your clients. If you run a changed version as a service that other people use over a network, you must offer those users the source of your changes under the same license. The license text governs; this is not legal advice. brain is under the same license.
