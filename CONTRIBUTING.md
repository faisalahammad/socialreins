# Contributing to SocialReins

Thanks for helping. SocialReins lives in two public repos, and this guide covers both:

| Repo | What it is | Stack |
|---|---|---|
| [socialreins](https://github.com/socialreins/socialreins) | The website and the app, and the main repo | Next.js 16, TypeScript, Node 24 |
| [brain](https://github.com/socialreins/brain) | The API server: posting, inbox, automations, auth | Rust, Postgres |

brain's own [CONTRIBUTING.md](https://github.com/socialreins/brain/blob/main/CONTRIBUTING.md) stands alone, with the same rules, for someone who only touches the API.

## Ways to help

- **Fix something small** (a typo, a clear bug, a missing test): open a pull request straight away.
- **Pick up an issue.** [`good first issue`](https://github.com/socialreins/socialreins/labels/good%20first%20issue) means small, well described and with file pointers; [`help wanted`](https://github.com/socialreins/socialreins/labels/help%20wanted) is anything we would like help with. Comment on the issue to say you are taking it, so two people do not do the same work.
- **Report a bug, or ask a question**: [open an issue](https://github.com/socialreins/socialreins/issues/new/choose) (bug, feature or question). A good bug report says what you did, what you expected, what happened, and the version (the image tag, or the commit). Issues go in socialreins unless you know the problem is in the API, then brain.
- **Improve the docs.** The user docs are pages of this repo (`components/docs.tsx`, `/docs`); a page that confused you is a bug. A gap in this guide counts too.
- **Anything bigger** (a feature, a new network, a change to how something works): open an issue first and wait for a maintainer to agree on the approach. It saves you from writing code we cannot merge.

Where to ask: in an issue with the `question` label. There is no chat to join.

**Security problems never go in an issue or a pull request.** See [Security](#security).

## Set up: three commands

You need Docker with Compose and Node 24. No Rust is needed to work on the web app.

```sh
git clone --recurse-submodules https://github.com/socialreins/socialreins && cd socialreins
sh scripts/dev.sh
```

`scripts/dev.sh` starts Postgres and brain (from its published image, for the brain commit this checkout pins) on a throwaway database, runs `npm ci` the first time, then starts web with hot reload on http://localhost:3000. It prints what to do next:

1. Open http://localhost:3000, choose **Sign up**, use `dev@example.com` (that account is the server's admin).
2. No mail is sent. In another terminal, `sh scripts/dev.sh link` prints the sign-in link; open it and press the sign-in button.
3. When you are done, `sh scripts/dev.sh down` stops everything and **deletes the dev database**. Every `down` is a fresh start; `sh scripts/dev.sh reset` does a `down` and brings brain back up empty.

The server starts empty: no team data, no connected accounts. You do not need a social network app for most work; Bluesky connects with an app password, so it is the easiest network to try for real. Port 3000 busy? `WEB_PORT=3100 sh scripts/dev.sh`. `sh scripts/dev.sh help` lists the rest (`backend` for brain and Postgres only, `logs`, `status`).

Prefer a container for the editor too? `.devcontainer/devcontainer.json` is a VS Code Dev Container (and GitHub Codespaces opened in VS Code) with Node 24 and Docker inside; run `sh scripts/dev.sh` in it. It has not been tried by many people yet: tell us what breaks.

### On Windows

The scripts are POSIX shell, so on Windows work inside WSL 2 (a Linux you run on Windows), not in PowerShell or Command Prompt.

1. In an administrator PowerShell run `wsl --install`, then restart. It installs WSL 2 with Ubuntu. Open **Ubuntu** from the Start menu and choose a user name and password.
2. Install Docker Desktop. In it, open **Settings**, **Resources**, **WSL Integration**, switch on your Ubuntu, and press **Apply**. In the Ubuntu terminal, `docker compose version` must now work.
3. Install Node 24 inside Ubuntu (for `dev.sh`; the install in the README needs no Node). `node -v` must print `v24...` there: the Node on the Windows side does not count.
4. Clone into the Linux home folder, not under `/mnt/c`: Microsoft's WSL guide says Linux tools are much slower on files kept on the Windows drive.

```sh
cd ~
git clone --recurse-submodules https://github.com/socialreins/socialreins && cd socialreins
sh scripts/dev.sh
```

The README's `sh scripts/init.sh` and `docker compose up -d` work the same way, in that folder. Open http://localhost:3000 in your browser.

**Line endings.** Git inside WSL leaves line endings alone, so the clone above is safe. Git for Windows converts files to CRLF when it checks them out (`core.autocrlf=true` is its default), and then `sh scripts/init.sh` stops with `set: Illegal option -`. This repo has a `.gitattributes` rule (`*.sh text eol=lf`) that keeps the scripts on LF, so a fresh clone from any Git works. A clone made before that rule, or one that still fails, is fixed the same way: delete the folder, run `git config --global core.autocrlf false`, and clone again.

These steps come from the Docker Desktop and Microsoft WSL documentation and from a test of the line endings on Linux, not from a Windows machine yet: tell us what breaks.

### Working on brain too

Brain is developed in [its own repo](https://github.com/socialreins/brain), with its own clone: see its CONTRIBUTING.md (Rust and Docker, `scripts/check.sh`). To try a brain change against this web app, run your brain on port 8080 (stop `dev.sh`'s brain first: `sh scripts/dev.sh down`) and start web with `BRAIN_URL=http://localhost:8080 npm run dev`.

## Run the checks

The one command, which runs what CI's `check` job runs (lint, typecheck, unit tests):

```sh
npm run check
```

CI also builds the app and runs the browser tests, and so does `npm run check:all` (add `npx playwright install chromium` once; it takes about 10 minutes):

```sh
npm run check:all      # check, then npm run build && npm run test:e2e
```

The browser tests need no running brain: each test mocks the API calls it needs.

One test while you work:

```sh
npx vitest run tests/unit/self-host-scripts.test.ts          # one file
npx vitest run tests/unit -t "writes a .env"                  # by name
npx playwright test tests/e2e/login.spec.ts --project=chromium    # one browser spec (after npm run build)
```

Tests live in `tests/unit` (Vitest) and `tests/e2e` (Playwright, Chromium for everything, plus WebKit and Firefox for the tests tagged `@cross-browser`). [docs/architecture.md](docs/architecture.md) says what each CI job runs.

## Code and style

- **No em dashes, anywhere.** An em dash is the long dash (U+2014). Do not use it in code, comments, copy, docs, commit messages or pull request text: use a comma, a colon, a full stop or two sentences. It is a house style that keeps the text plain, and brain's CI fails on one. An en dash in a number range is fine.
- Formatting follows [`.editorconfig`](.editorconfig) and ESLint (`npm run lint`).
- **No secrets** in code, tests, logs or screenshots. `.env` files are gitignored; `.env.example` holds names only. In web, anything named `NEXT_PUBLIC_*` reaches the browser, so never put a secret there.
- **No new dependency** without a reason in the pull request description.
- **Copy states facts.** No made-up prices, user counts, testimonials or dates.
- This is Next.js 16 (App Router). Its APIs differ from older versions: read the guide in `node_modules/next/dist/docs/` before you write code.
- [AGENTS.md](AGENTS.md) holds the full rules and a long map of the code. It is written for AI coding assistants: if you use one, point it there. [docs/architecture.md](docs/architecture.md) is the short map for people.

## Commits and pull requests

1. **Fork** the repo, add your fork as a remote and create a branch from `main` named after the change: `fix/calendar-timezone`, `docs/self-host-proxy`. Push with `git push -u fork <branch>`.
2. **Keep it to one change.** Two unrelated fixes are two pull requests; small ones are reviewed faster.
3. **Add tests** for new behaviour and for the bug you fixed (a test that fails without the fix).
4. **Run `npm run check`** before you push.
5. **Title it** `Area: what changed`, in plain words a user would follow: `Post editor: file size limits in the hints`. Pull requests are squash merged, so the title becomes the commit on `main`. Commits inside your branch can say anything; do not rewrite history once a review has started.
6. **Fill in the template**: what and why, how you tested it, and a screenshot for anything visible.

## Review

1. CI must pass. On your first pull request a maintainer has to approve the run before it starts, so do not worry if it waits.
2. A maintainer reviews, usually within a few days. Reply to each comment, push fixes as new commits and ask for another look.
3. A maintainer squash merges when it is green and approved. The branch is deleted on merge.
4. `main` deploys to socialreins.com after CI passes, so your change is live soon after.

A pull request with no reply for 30 days after a review may be closed. You can reopen it any time.

## brain and web: the submodule

brain is a git submodule of this repo, in `brain/`, pinned to one commit, so a clone of web at a release builds exactly the brain that release ships.

- **Clone with `--recurse-submodules`.** Cloned without? `git submodule update --init`.
- **Update both together** with `git pull && git submodule update --init`. That puts `brain/` on the pinned commit. Do **not** run `git submodule update --remote brain`: it jumps to brain's newest commit, a version this repo has not been tested with.
- **Work on brain in its own repo**, not in `brain/` here (a submodule checkout starts on a bare commit and is easy to lose work in).
- **You never move the pin by hand.** Dependabot opens a weekly pull request that moves it to brain's `main`, and releases are cut with `scripts/release.sh`, which checks the pin against brain's tag. A pull request here that edits the `brain` entry is sent back unless a maintainer asked for it.
- A change that needs both repos: open the brain pull request first and link it from the web one. Once brain's is merged, the pin follows through Dependabot (or a maintainer).

## Labels

Maintainers use these labels. Contributors can ask for one in a comment.

| Label | Meaning |
|---|---|
| `good first issue` | Small, well described, with acceptance criteria and file pointers. A good first pull request. |
| `help wanted` | We would like help with it; it may be bigger. |
| `bug`, `enhancement`, `documentation`, `accessibility`, `question` | What kind of issue it is. |

## Security

Do not report a vulnerability in an issue, pull request or discussion. Use [GitHub's private vulnerability reporting](https://github.com/socialreins/socialreins/security/advisories/new) (Security tab, Report a vulnerability); [SECURITY.md](SECURITY.md) has the details and the fallback address.

## License and conduct

SocialReins is licensed under [AGPL-3.0](LICENSE). By contributing you agree your contribution is licensed under the same terms. Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).
