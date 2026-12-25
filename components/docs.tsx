import type { Metadata } from "next";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { CloudAppStatus, formatDay } from "@/components/app-status-list";
import { CopyPrompt } from "@/components/copy-prompt";
import { DocActions } from "@/components/doc-actions";
import { JsonLd } from "@/components/json-ld";
import { LOG_COMMAND } from "@/components/log-link-help";
import { HostedLink } from "@/components/hosted-link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader, sitePage } from "@/components/site-header";
import { isSelfHosted } from "@/lib/edition-server";
import { appStatus, stateCounts, summaryLine } from "@/lib/app-status";
import { RULES } from "@/lib/broadcasts";
import { agentPrompt } from "@/lib/doc-prompts";
import { CHECKED, addressOf, networkApps, noAppNetworks, type NetworkApp } from "@/lib/network-apps";
import { RELEASE } from "@/lib/release";
import { breadcrumbSchema, docGuides, docPath, docTitles, pageMetadata } from "@/lib/seo";
import type { Guide, Mode } from "@/lib/seo";

// The docs live in this app for now: one guide per page, written once for both ways of running SocialReins.
// Each guide is a function of the mode, so the self-hosted and cloud versions cannot drift apart.
export type { Guide, Mode };
export { docPath };

const repo = "https://github.com/socialreins/socialreins";
export const link = "font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep";

const modes: Record<Mode, { name: string; web: string; api: string }> = {
  "self-hosted": { name: "Self-hosted", web: "https://app.example.com", api: "https://api.example.com" },
  cloud: { name: "Cloud", web: "https://socialreins.com", api: "https://brain.socialreins.com" },
};

const short: Record<Guide, Record<Mode, string>> = {
  start: { "self-hosted": "Install", cloud: "Get started" },
  use: { "self-hosted": "Connect and publish", cloud: "Connect and publish" },
  comments: { "self-hosted": "Comments", cloud: "Comments" },
  inbox: { "self-hosted": "Inbox", cloud: "Inbox" },
  networks: { "self-hosted": "Which networks do what", cloud: "Which networks do what" },
  ai: { "self-hosted": "AI setup", cloud: "AI setup" },
  apps: { "self-hosted": "Network apps", cloud: "Network apps" },
  operate: { "self-hosted": "Back up and update", cloud: "Operate" },
};

export const guides: Guide[] = ["start", "use", "comments", "inbox", "networks", "ai", "apps", "operate"];
export const docModes: Mode[] = ["self-hosted", "cloud"];
export const docTitle = (mode: Mode, guide: Guide) => short[guide][mode];

export function docMetadata(mode: Mode, guide: Guide): Metadata {
  return pageMetadata(docPath(mode, guide));
}

export function Code({ children }: { children: string }) {
  // Long lines scroll on a narrow screen, so the block takes focus to be reachable by keyboard.
  return (
    <pre tabIndex={0} className="min-w-0 overflow-x-auto rounded-xl bg-ink p-4 font-mono text-sm leading-relaxed text-paper">
      <code>{children}</code>
    </pre>
  );
}

export const C = ({ children }: { children: ReactNode }) => <code className="rounded bg-ink/5 px-1 py-0.5 font-mono text-[0.9em] [overflow-wrap:anywhere]">{children}</code>;

export function CloudNotice({ own = false }: { own?: boolean }) {
  return (
    <p className="rounded-2xl border-2 border-signal-deep bg-paper p-4">
      <strong>SocialReins Cloud is open by invitation.</strong> You need an invite to sign up.{" "}
      <HostedLink own={own} href="/#waitlist" className={link}>
        Join the waitlist
      </HostedLink>{" "}
      and we email you yours. To use SocialReins now without one,{" "}
      <Link href="/docs/self-hosted" className={link}>
        install it on your own server
      </Link>
      .
    </p>
  );
}

function NextStep({ href, children }: { href: string; children: ReactNode }) {
  return (
    <p>
      <a
        href={href}
        className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border-2 border-ink/10 bg-paper px-4 py-2.5 font-bold hover:border-signal-deep hover:text-signal-deep"
      >
        <span className="text-xs font-extrabold tracking-wide text-ink-soft uppercase">Next step</span>{" "}
        <span className="underline decoration-signal decoration-2 underline-offset-4">{children}</span>
      </a>
    </p>
  );
}

function Start({ mode, own = false }: { mode: Mode; own?: boolean }) {
  if (mode === "cloud")
    return (
      <>
        <p>
          On SocialReins Cloud we run the servers, and we register and maintain the apps with each network and handle their reviews, so nobody needs to create an app or a key and there is nothing to install: you sign in and connect your accounts. Which networks have approved our apps is on the{" "}
          <HostedLink own={own} href="/app-status" className={link}>
            app status page
          </HostedLink>
          : {appStatus.length} networks, {summaryLine(stateCounts())}
        </p>
        <h2>With your invite</h2>
        <ol>
          <li>You get an email from the waitlist with a link to create your account.</li>
          <li>You sign in with a link sent to your email. There is no password, and you can add a passkey afterwards.</li>
          <li>
            You connect your social accounts and publish. See <Link href="/docs/cloud/use" className={link}>Connect and publish</Link>.
          </li>
        </ol>
        <h2>What it will cost</h2>
        <p>
          Three paid plans, from $19 a month, with a 7-day free trial on a first plan. See the <HostedLink own={own} href="/pricing" className={link}>pricing page</HostedLink>.
        </p>
      </>
    );
  return (
    <>
      <CopyPrompt
        title="Let your AI agent install it"
        prompt={agentPrompt("/docs/self-hosted")}
        hint="Paste this into Claude Code, Codex, Cursor or any agent that can run commands on your machine. It reads this guide and does the steps, and asks before anything costs money or needs a secret."
      />
      <p>
        SocialReins runs as three containers: Postgres, brain (the API) and web. You need a machine with Docker and Docker Compose. The images are built for <C>linux/amd64</C> and <C>linux/arm64</C>.
      </p>
      <nav aria-label="The steps">
        <p>
          <strong>The path, in order:</strong>
        </p>
        <ol>
          <li>
            <a href="#install" className={link}>
              Install it
            </a>
            : get the files, write <C>.env</C> and start it (steps 1 to 3).
          </li>
          <li>Sign up and sign in as the admin (step 4), and put it on a domain (step 5).</li>
          <li>
            <a href="#network-apps" className={link}>
              Create the network apps you need
            </a>{" "}
            (step 6). This is required: without an app for a network, nobody can connect an account on it.
          </li>
          <li>Connect an account and publish (step 7).</li>
        </ol>
      </nav>
      <h2>On Railway instead</h2>
      <p>
        No server of your own? <a href="https://railway.com/new/template/socialreins" className={link} rel="noopener">Deploy SocialReins on Railway</a> starts Postgres, brain and web from the release images and asks for one value, your email. Web is the only public address and passes brain&apos;s paths on over Railway&apos;s private network (<C>BRAIN_PROXY_URL</C>), so sign-in works on the default Railway address with nothing else to set up. A custom domain is optional: add it to web and set <C>BRAIN_URL</C> on web, and <C>BRAIN_URL</C> and <C>WEB_URL</C> on brain, to it. Railway domains are routing changes and do not update service variables, so do that before removing the default address: brain puts <C>BRAIN_URL</C> in emailed sign-in links, and a stale one keeps sending new links to the deleted host. A Railway install needs the network apps too: carry on at step 6 below. The rest of this guide covers Docker Compose.
      </p>
      <h2 id="install">1. Get the files</h2>
      <Code>{`git clone --recurse-submodules ${repo}\ncd socialreins`}</Code>
      <p>
        On Windows, run every command in this guide inside WSL 2 (<C>wsl --install</C> in an administrator PowerShell sets up Ubuntu), with Docker Desktop&apos;s WSL integration switched on for it (Settings, Resources, WSL Integration), and clone into the Ubuntu home folder, not under <C>/mnt/c</C>, where Linux tools are much slower. If <C>sh scripts/init.sh</C> stops with <C>set: Illegal option -</C>, Git for Windows turned the script&apos;s line endings into CRLF: delete the folder, run <C>git config --global core.autocrlf false</C> and clone again.
      </p>
      <NextStep href="#env">2. Write .env</NextStep>
      <h2 id="env">2. Write .env</h2>
      <Code>sh scripts/init.sh</Code>
      <p>
        It makes <C>.env</C> from <C>.env.example</C> with a generated database password and encryption key, asks for your email and the two addresses, never prints a secret and never overwrites an existing <C>.env</C>. Doing it by hand (<C>cp .env.example .env</C>), set:
      </p>
      <ul>
        <li>
          <C>POSTGRES_PASSWORD</C>: a long random value, for example from <C>openssl rand -hex 24</C>. Docker Compose refuses to start while it is empty.
        </li>
        <li>
          <C>ENCRYPTION_KEY</C>: from <C>openssl rand -base64 32</C>. It encrypts the tokens of your connected accounts, so back it up together with the database, keep a copy somewhere safe other than the server, and never change it: brain refuses to start on a different one.
        </li>
        <li>
          <C>OWNER_EMAIL</C>: your email. That account is the server&apos;s admin, and Docker Compose refuses to start without it.
        </li>
        <li>
          <C>WEB_URL</C> and <C>BRAIN_URL</C>: where people will reach the app and the API. The defaults, <C>http://localhost:3000</C> and <C>http://localhost:8080</C>, work on your own machine.
        </li>
        <li>
          For a personal install, also set <C>REGISTRATION_DISABLED=true</C>, so only you and the people you invite can sign up. You can name more admins in the Admin console (Admins). Anyone else who tries joins the waitlist: in the Admin console, Waitlist, choose Approve and send invite and they get an email that says how to start. It needs email set up (Settings, Email), and if an invite email did not go out the row says so and Resend invite sends it again. When the mail service gave no answer in time the email may have been sent: check the person&apos;s inbox or the mail provider&apos;s log before you send it again, so they do not get two. An invite sent in a batch that fails keeps its approval too, so the same row and the same Resend invite apply.
        </li>
      </ul>
      <NextStep href="#start">3. Start it</NextStep>
      <h2 id="start">3. Start it</h2>
      <Code>docker compose up -d</Code>
      <p>brain creates its database and brings it up to date each time it starts.</p>
      <NextStep href="#sign-up">4. Sign up</NextStep>
      <h2 id="sign-up">4. Sign up</h2>
      <p>
        Open your <C>WEB_URL</C>. Your install has no marketing website: the address shows the sign-in page (or goes straight into the app when you are already signed in), and the pricing, comparison, guide and changelog pages of socialreins.com are not part of it. Choose Sign up and enter your name and email: a new install has no account yet, so Sign in would only log a notice that there is none. A new <C>.env</C> has <C>MAIL_LOG=true</C>, so the sign-in link is written to the log and not sent:
      </p>
      <Code>{LOG_COMMAND}</Code>
      <p>
        Open that link, press the sign-in button and you land in the app with your own team (<C>.env</C> sets <C>TERMS_REQUIRED=false</C>, because the Terms and Privacy Policy the hosted service asks people to accept are not yours. To ask people to accept your own, open the Admin console, then Server, switch the question on and paste the addresses of your Terms and Privacy Policy; what you save there beats <C>.env</C>). To send real email, open the Admin console, then Email, paste a Resend API key (or your mail server&apos;s address) and the address mail comes from, and press Save: it works straight away and you can send yourself a test email there. You can also set <C>RESEND_API_KEY</C> or <C>SMTP_URL</C>, plus <C>MAIL_FROM</C>, in <C>.env</C> and run <C>docker compose up -d</C> again.
      </p>
      <NextStep href="#domain">5. Put it on a domain</NextStep>
      <h2 id="domain">5. Put it on a domain</h2>
      <p>
        The ports listen on <C>127.0.0.1</C> only. For a public install, put a reverse proxy with TLS in front (Caddy, nginx or Traefik) and give the app and the API one hostname each. You need this before step 6: the networks send people back to your API address, call it with webhooks and download your photos and videos from it, and several of them accept only https addresses. A trial that uses only Bluesky, Mastodon or Telegram can stay on your own machine.
      </p>
      <Code>{`app.example.com {\n\treverse_proxy 127.0.0.1:3000\n}\napi.example.com {\n\treverse_proxy 127.0.0.1:8080\n}`}</Code>
      <p>
        Then set <C>WEB_URL=https://app.example.com</C> and <C>BRAIN_URL=https://api.example.com</C>. Both hostnames must be on the same domain (<C>example.com</C> here), or the browser will not keep you signed in. Set <C>TRUST_PROXY=true</C> when brain is reachable only through the proxy. On a home network you can use an IP address instead of a name, but passkeys need a domain name, so sign in with the email link there.
      </p>
      <p>
        <strong>One address instead.</strong> If you cannot give both services names on one domain, give web the only public address and tell it where brain is: set <C>BRAIN_PROXY_URL=http://brain:8080</C> on web (brain&apos;s private address), and set <C>BRAIN_URL</C> and <C>WEB_URL</C> on brain, and <C>BRAIN_URL</C> on web, to web&apos;s public address. Web then passes brain&apos;s paths (<C>/v1</C>, <C>/auth</C>, <C>/mcp</C>, <C>/connect</C>, <C>/webhooks</C>, <C>/media</C> and a few more) on to brain, so sign-in works with one hostname. Register your network apps&apos; redirect and webhook addresses with that same address.
      </p>
      <NextStep href="#network-apps">6. Create the network apps you need</NextStep>
      <section className="grid gap-4">
        <h2 id="network-apps">6. Create the network apps you need</h2>
        <p>
          <strong>This step is required.</strong> Without an app for a network, nobody can connect an account on it, and the network shows as not configured. You make each app yourself, at that network&apos;s developer site, and paste its keys into your install. Each network needs its own app; Facebook and Instagram share one. Bluesky, Mastodon and Telegram need no app. Bluesky takes a handle and an app password, Mastodon takes your server, and Telegram takes a bot of your own.
        </p>
        <ol>
          <li>
            Sign in (with your <C>OWNER_EMAIL</C>, or an email in <C>ADMIN_EMAILS</C>, or, on a new server with neither, the first account to sign up is the admin), open the account menu and choose Admin console, then Settings, Social apps. Each card shows the exact redirect address to register, a Copy button and the permissions to ask for. The Set up your server list on the Overview page shows what is left.
          </li>
          <li>
            For each network you want, follow its part of the{" "}
            <Link href="/docs/self-hosted/apps" className={link}>
              Network apps guide
            </Link>
            : the accounts to have first, the steps, the addresses to register, what works before the network approves your app and what to prepare for its review. Start with one network.
          </li>
          <li>Copy the app&apos;s id and secret, paste them on the card and press Save. It works straight away, with nothing to restart.</li>
        </ol>
        <p>
          Your own accounts work as soon as the app exists. A network reviews an app before people outside the team that made it can use it, and that is where the waiting is: the guide says, network by network, what works before then.
        </p>
        <p>
          Prefer a file? Put the same values in <C>.env</C> instead and run <C>docker compose up -d</C>. Values saved in the admin console take the place of these. Register the redirect address with <C>BRAIN_URL</C> in front:
        </p>
        {/* A phone cannot show the table whole, so it scrolls: it takes focus to be reachable by keyboard. */}
        <div
          tabIndex={0}
          role="region"
          aria-label="Redirect addresses by network"
          className="min-w-0 overflow-x-auto rounded-lg border border-ink/10 bg-paper"
        >
          <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
            <thead>
              <tr>
                <th scope="col" className="border-b border-ink/10 p-3">Network</th>
                <th scope="col" className="border-b border-ink/10 p-3">Boxes on the card, or the .env fallback</th>
                <th scope="col" className="border-b border-ink/10 p-3">Redirect address</th>
              </tr>
            </thead>
            <tbody>
              {networkApps.map((n) => (
                <tr key={n.key}>
                  <th scope="row" className="border-b border-ink/10 p-3 align-top">
                    <Link href={`/docs/self-hosted/apps#${n.id}`} className={link}>
                      {n.name}
                    </Link>
                  </th>
                  <td className="border-b border-ink/10 p-3 align-top font-mono text-xs">{n.env.join(", ")}</td>
                  <td className="border-b border-ink/10 p-3 align-top font-mono text-xs">{n.redirect[0].path}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Meta also needs the webhook address <C>/webhooks/meta</C> and its verify token (the Inbox and automations depend on it). Saved in the admin console, everything works at once. Changed in <C>.env</C> instead, run <C>docker compose up -d</C>.
        </p>
      </section>
      <NextStep href="#connect">7. Connect an account and publish</NextStep>
      <h2 id="connect">7. Connect an account and publish</h2>
      <p>
        Open Accounts, choose Add account and pick a network. Bluesky, Mastodon and Telegram have their own short forms. The others send you to the network to sign in and approve the permissions. Then write your first post: the{" "}
        <Link href="/docs/self-hosted/use" className={link}>
          Connect and publish guide
        </Link>{" "}
        has the rest. A network that is greyed out in Add account has no app set up yet: go back to step 6.
      </p>
      <NextStep href="#settings">Other settings, in the Admin console</NextStep>
      <h2 id="settings">Other settings, in the Admin console</h2>
      <p>
        You never have to edit <C>.env</C> for these. Open the Admin console, and each page below says what to paste and where to find it. Values saved there take the place of the matching <C>.env</C> value, and the Set up your server list on the Overview page shows what is left.
      </p>
      <ul>
        <li>
          <strong>Email</strong> (<C>RESEND_API_KEY</C> or <C>SMTP_URL</C>, <C>MAIL_FROM</C>): so sign-in links are emailed. It works straight away, and the page can send you a test email. Until it is set up, sign-in links are only written to brain&apos;s log.
        </li>
        <li>
          <strong>Media storage</strong> (<C>S3_BUCKET</C>, <C>S3_ENDPOINT</C>, <C>S3_ACCESS_KEY_ID</C>, <C>S3_SECRET_ACCESS_KEY</C>, <C>S3_REGION</C>): a bucket on Cloudflare R2, Amazon S3 or another S3-compatible service, instead of the server&apos;s disk. A Test storage button checks the keys. It takes effect after the server restarts.
        </li>
        <li>
          <strong>AI</strong> (<C>ANTHROPIC_API_KEY</C>, <C>AI_DAILY_CAP</C>): the server&apos;s own key for reply suggestions, and how many calls a team may use each day. Teams can also bring their own key. It works straight away.
        </li>
        <li>
          <strong>Billing</strong> (<C>BILLING_ENABLED</C> and the <C>STRIPE_*</C> keys and prices): off by default, so a self-hosted server is free with no plan limits or charges. If you want to charge teams on your own server, connect your own Stripe account in the admin console&apos;s Billing page, paste the keys and price IDs, and tick Charge for plans. It works at once, asks you first, and can be turned off again on the same page (version 0.6.0 and older need a restart after saving). While it is off, every feature is unlimited, nobody is charged and teams see no Plans page.
        </li>
        <li>
          <strong>Spam protection</strong> (<C>TURNSTILE_SITE_KEY</C>, <C>TURNSTILE_SECRET_KEY</C>, <C>CONTACT_TO</C>): a Cloudflare Turnstile check on sign-up and the contact form, and where contact messages are emailed. It takes effect after the server restarts.
        </li>
        <li>
          <strong>Server</strong> (<C>TERMS_REQUIRED</C>, <C>TERMS_URL</C>, <C>PRIVACY_URL</C>, <C>INBOX_RETENTION_DAYS</C>, <C>TEAM_STORAGE_BYTES</C>, <C>MEDIA_MAX_BYTES</C>): whether people must accept Terms and a Privacy Policy when they sign up, and the addresses of your own (SocialReins does not write these texts for you; without your addresses the hosted SocialReins ones are shown, and the page warns you). Also how many days inbox items are kept (0 keeps everything), how much upload storage a team gets by default, and the largest video a post may carry (up to 1 GB). What you save here beats the matching <C>.env</C> value, and the page shows which one is in force. Terms, retention and the storage default apply at once; the video size applies after the server restarts. The video size cannot pass what a proxy or CDN in front of the server lets through (nginx allows 1 MB unless told otherwise, Cloudflare&apos;s free plan 100 MB); SocialReins&apos;s own web app passes uploads on with no limit of its own.
        </li>
        <li>
          <strong>Error tracking</strong>: optional, off by default, and set only on this page, not in <C>.env</C>. Nothing is sent anywhere unless you paste a Sentry DSN (from sentry.io or a Sentry-compatible server of your own) here. Then the API server, the website and your visitors&apos; browsers report errors to your Sentry project: the error message, where in the code it happened and the version, never your posts, comments or messages, and no request details, cookies or account details. A Send a test error button checks it. The website and browsers use a saved DSN within a minute, with no rebuild; the API server uses it after it restarts. The first-run list on the Overview page offers it as an optional step you can skip.
        </li>
      </ul>
      <p>
        These stay in <C>.env</C> because brain needs them before it can read the database: <C>DATABASE_URL</C>, <C>ENCRYPTION_KEY</C>, <C>BRAIN_URL</C>, <C>WEB_URL</C>, <C>PORT</C>, <C>TRUST_PROXY</C> and the database limits.
      </p>
      <NextStep href="#update">Update or remove</NextStep>
      <h2 id="update">Update or remove</h2>
      <Code>git pull && docker compose pull && docker compose up -d</Code>
      <p>
        Back up the database, the <C>media</C> volume and <C>.env</C> first: the{" "}
        <Link href="/docs/self-hosted/operate" className={link}>
          Operate guide
        </Link>{" "}
        has the commands, a restore drill, logs and health, security and what your install sends out. <C>git pull</C> moves the image tag (<C>SOCIALREINS_VERSION</C>, the newest release your checkout knows unless you set it in <C>.env</C>) and the compose file along with it. Updates only move the database forward and are safe to run again, but going back to an older release means restoring the backup. Uploaded media is kept in the <C>media</C> volume: keep it, or use a bucket (Admin console, Storage). brain waits up to two minutes for posts in flight when it stops. To remove everything, your data included, run <C>docker compose down -v</C>. The{" "}
        <a href={`${repo}#self-host`} target="_blank" rel="noopener noreferrer" className={link}>
          README
        </a>{" "}
        has every setting.
      </p>
      <NextStep href="/docs/self-hosted/operate">Back up and update guide</NextStep>
    </>
  );
}

// The how-to parts of the Use guide, by the id of their heading. Labels follow the app: components/queue.tsx,
// bulk-upload.tsx, repeat.tsx, feeds.tsx, team.tsx, library.tsx, inbox.tsx, automation-form.tsx, broadcasts.tsx,
// newsletters.tsx, post-analytics.tsx and short-links.tsx. Change a label there and here together.
const howTos: [string, string][] = [
  ["telegram", "Telegram"],
  ["mastodon", "Mastodon"],
  ["queue", "Queue"],
  ["csv", "CSV upload"],
  ["recurring", "Recurring posts"],
  ["feeds", "Feeds"],
  ["approvals", "Approvals"],
  ["library", "Library"],
  ["inbox", "Inbox"],
  ["automations", "Automations"],
  ["broadcasts", "Broadcasts"],
  ["newsletters", "Newsletters"],
  ["analytics", "Analytics"],
  ["short-links", "Short links"],
  ["team-address", "Team address"],
  ["install-app", "Install the app"],
];

// The default keys, as `shortcutActions` in lib/shortcuts.ts.
const shortcuts: [string, string][] = [
  ["J", "next item"],
  ["K", "previous item"],
  ["E", "mark done and open the next one"],
  ["Z or Ctrl or Cmd + Z", "undo the last Mark done"],
  ["R", "write a reply"],
  ["A", "assign to me"],
  ["/", "search this inbox"],
  ["?", "show the shortcuts"],
  ["Ctrl or Cmd + Enter", "send the reply"],
  ["1 to 9 (Comments)", "apply the saved view with that number"],
  ["0 or Esc (Comments)", "clear every filter"],
];

function Use({ mode, own = false }: { mode: Mode; own?: boolean }) {
  const { web } = modes[mode];
  return (
    <>
      <p>
        These steps are the same on both versions. Open the app at <C>{web}</C>
        {mode === "self-hosted" ? ", or wherever your WEB_URL points" : ""}.
      </p>
      <h2>1. Connect your accounts</h2>
      <p>
        Open Accounts and choose Add account, then pick a network. Bluesky asks for your handle and an app password, Telegram for your bot&apos;s token and the channel (see <a href="#telegram" className={link}>Telegram</a>), and Mastodon for your server (see <a href="#mastodon" className={link}>Mastodon</a>). The others send you to the network to sign in and approve. Facebook and Instagram connect together: you sign in with Facebook, then pick your Pages and the Instagram accounts linked to them.
      </p>
      {mode === "self-hosted" && (
        <p>
          A network that is greyed out has no app set up yet. See <Link href="/docs/self-hosted#network-apps" className={link}>Create the network apps you need</Link>.
        </p>
      )}
      <h2>2. Group accounts into sets</h2>
      <p>A set is a group of accounts you post to together, such as one brand or one client. Every team starts with one set that holds every account, named All sets until you rename it. Open Sets to add more and choose which accounts belong to each.</p>
      <h2>3. Write a post</h2>
      <p>
        Open Posts and write a post. Under Post to, pick the networks. Add your text, photos or a video, and a first comment or a thread where the network allows one. With two or more networks ticked, each has its own tab where you can give it a different text and different media. Then publish now or pick a time to schedule it. The <HostedLink own={own} href="/post-types" className={link}>post types page</HostedLink> lists what each network accepts.
      </p>
      <h2>4. Check and take down</h2>
      <p>Calendar shows what is scheduled, and you can drag a scheduled post to another day or use its Move to button. Duplicate on a saved post copies it into a new one. A published post shows a result for each account, with the reason when a network refused it. Taking a published post down removes it from its network, and a post sent to several networks has Take down all (TikTok has no delete option for other apps, so delete that one in the TikTok app). It stays in SocialReins, marked as taken down.</p>
      <h2>5. Invite your team</h2>
      <p>Open Team to invite people by email as an admin or a member. Lists group posts into an ordered series.</p>

      <h2 id="how-to">How to</h2>
      <p>Each part below is one page of the app, named as it is in the sidebar.</p>
      <nav aria-label="How to">
        <ul className="!flex !list-none flex-wrap !gap-x-4 !gap-y-1 !pl-0">
          {howTos.map(([id, name]) => (
            <li key={id}>
              <a href={`#${id}`} className={link}>
                {name}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <h2 id="telegram">Connect a Telegram channel or group</h2>
      <p>Telegram has no sign-in page. Posts go out through a bot of your own, to a channel or a group.</p>
      <ol>
        <li>In Telegram, make a bot with @BotFather and copy its token.</li>
        <li>Add the bot to your channel as an administrator that can post messages. In a group, make it an administrator, or let members send messages, photos and videos.</li>
        <li>Open Accounts, choose Add account and pick Telegram. Paste the token and the channel&apos;s @username, its t.me link or its numeric id. A private channel or group has only a numeric id.</li>
      </ol>
      <p>
        A Telegram post takes 4,096 characters, where an emoji counts as 2, and up to 10 photos or videos: JPEG, PNG or WebP images and MP4 videos, a video of at most 50 MB. With photos or videos, a text over 1,024 characters goes out as its own message, a reply under them. Telegram takes no thread, first comment, cover image or alt text, and it has no automations or analytics here.
      </p>
      <p>
        A post to a private chat has no public link. Telegram lets a bot delete a message only for 48 hours, so a take down after that is refused with Telegram&apos;s reason. To change the bot&apos;s token, open the account&apos;s settings on Accounts and choose Reconnect.
      </p>
      <p>
        The inbox is off for a new chat. In the account&apos;s settings, turn on Read this chat&apos;s inbox: Telegram then sends what people write to the bot, and the comments in the channel&apos;s discussion group, to SocialReins as they happen. It reads no
        history, so only what arrives after the switch appears. This needs SocialReins to be reachable from the internet at an https address, so a private self-hosted install keeps publishing but says it needs a public address.
      </p>

      <h2 id="mastodon">Connect a Mastodon account</h2>
      <p>Mastodon is run by many servers, so you sign in on the one your account is on. SocialReins never sees your password.</p>
      <ol>
        <li>Open Accounts, choose Add account and pick Mastodon.</li>
        <li>Type your server, like mastodon.social. A profile link or @name@mastodon.social works too.</li>
        <li>Sign in on your server and allow SocialReins to post for you. You come back to Accounts with the account connected.</li>
      </ol>
      <p>
        A Mastodon post is a public status of up to 500 characters, where a link counts as 23 and a mention of someone on another server counts as just their name, with up to 4 JPEG, PNG, WebP or GIF images, or one MP4 or MOV video or GIF, a video of at most 99 MB. Each image takes its alt text. Mastodon has no thread, first comment or cover here. A server can allow less or more than that: SocialReins reads each server&apos;s limits when you connect and again every day, and holds a post to them before anything is uploaded.
      </p>
      <p>
        Mastodon sign-ins do not end by themselves. If a server stops accepting one, the account asks to be reconnected on Accounts, with Reconnect. Delete takes the post down from your server. Replies to your posts and mentions of your account reach Comments within about 5 minutes. A reply from there starts with the person&apos;s name and is as visible as the post it answers. A private mention reaches Inbox as a message, also from people you do not follow, and your answer goes only to that person and anyone you name with @. An automation can answer a reply or a mention in public, never a private message. An account connected before replies were added asks to be reconnected once.
      </p>

      <h2 id="queue">Set up the queue</h2>
      <p>A queue is a set&apos;s weekly posting times. A queued post takes the next free one, so you never pick a time by hand.</p>
      <ol>
        <li>Open Calendar and its Time slots tab. It shows the queue of the set picked in the top bar.</li>
        <li>Pick the time zone.</li>
        <li>Under Add time, choose a time and tick its days. Weekdays and Every day tick them for you. Two a day starts an empty queue with a primary time at 09:00 and a secondary one at 17:00.</li>
        <li>Pick a Type for each time, Primary or Secondary. The grid shows them in two colours.</li>
        <li>Choose Save queue. Next free slots then lists the times the coming posts will take.</li>
        <li>On a new post, choose Add to queue in place of a time. The button shows the next slot, and the post takes it. With both kinds, the button takes the next primary slot and its menu switches it to the next secondary one.</li>
      </ol>

      <h2 id="csv">Upload posts from a CSV file</h2>
      <p>Open Posts and choose Upload CSV. A file holds up to 200 posts and 1 MB. Its first line names the columns, in any order:</p>
      <ul>
        <li>
          <C>text</C>: required. The post. On YouTube the first line is the title.
        </li>
        <li>
          <C>networks</C>: optional. Network names separated by spaces or commas, such as <C>bluesky linkedin</C>. Empty means every network the set has, leaving out Instagram and YouTube on a row without media.
        </li>
        <li>
          <C>media</C>: optional. Public https links to images or a video, separated by spaces.
        </li>
        <li>
          <C>time</C>: optional. A time in your own time zone written as <C>YYYY-MM-DD HH:MM</C>, or <C>queue</C> for the set&apos;s next free queue time. Empty saves a draft.
        </li>
        <li>
          <C>first_comment</C>: optional. Posted right after the post on Facebook, Instagram, LinkedIn and YouTube.
        </li>
      </ul>
      <Code>{`text,networks,media,time,first_comment\n"Our new guide is out",bluesky linkedin,https://example.com/cover.jpg,queue,"The link is in this comment"`}</Code>
      <p>
        Every row is checked before anything is created, and a row with a problem says what is wrong. The Schedule button then creates the rows that are ready, and the rows with problems download as a CSV with an <C>error</C> column. TikTok is not taken from a file, because every TikTok post needs its own privacy and disclosure choices: post to TikTok from the composer.
      </p>

      <h2 id="recurring">Repeat a post</h2>
      <p>
        When you schedule a post or add it to the queue, the Repeat control beside the time offers Does not repeat, Every day, Every week, Every month and Custom. Choose whether it ends never, after a number of posts or on a date. Each time the post goes out, the next copy is scheduled. A repeating post shows a Repeats badge in Posts. TikTok posts cannot repeat, because TikTok needs a person to confirm each post.
      </p>

      <h2 id="feeds">Post from an RSS or Atom feed</h2>
      <ol>
        <li>Open Library and its Feeds tab, and choose Add feed.</li>
        <li>Paste the feed&apos;s link, and pick the set and its networks. TikTok, YouTube and Pinterest are not offered, and an item needs an image to go to Instagram.</li>
        <li>Choose what a new item becomes: Save a draft, Add to the queue or Post right away.</li>
        <li>
          Write the post text. <C>{"{title}"}</C>, <C>{"{link}"}</C> and <C>{"{summary}"}</C> are filled in from each item.
        </li>
      </ol>
      <p>Each feed has an On and Off switch and Check now, and shows when it was last checked and how many posts it made.</p>

      <h2 id="approvals">Approve posts before they go out</h2>
      <p>
        An owner or admin opens Team and, under Approvals, ticks &quot;Members&apos; posts need an owner or admin to approve them before they go out&quot;. From then on a member&apos;s scheduled post shows as Needs approval in Posts and is held. An owner or admin chooses Approve, or Request changes with a note for the author. Posts by owners and admins go out as before.
      </p>

      <h2 id="library">Keep media and text in the library</h2>
      <p>
        Open Library. The Media tab keeps links to images and videos, each with a name. The Snippets tab keeps Captions, Hashtag groups and Saved replies. In the composer, Add from library fills the media of a post and Insert snippet puts a caption or a hashtag group at the cursor.
      </p>

      <h2 id="google-drive">Pick videos from Google Drive</h2>
      <p>
        A large video does not have to be uploaded. If your server offers Google Drive for media, an owner or admin opens Team, then Google Drive, turns it on, ticks that they understand the whole team can use the account&apos;s files, and connects one Google account. From then on, anyone in the team who writes a post sees Google Drive next to Upload and Add image. Choosing it opens Google&apos;s own file picker on that account, and the chosen MP4 or MOV video is added to the post. The video stays in Google Drive: SocialReins reads it when the post goes out and keeps no copy.
      </p>
      <p>
        Everyone in the team can use any file of the connected account, so connect an account that holds only files your team may use. SocialReins asks Google only for the files that are picked, never for the rest of the Drive. If the account is disconnected, or Google ends its access, the posts that use one of its videos show a warning in the list and in the editor, and cannot be sent until the video is picked again. Disconnecting a YouTube channel of the same Google account also ends the Drive&apos;s access, so connect the Drive again after that. Disconnecting the Drive does not remove SocialReins from the Google account&apos;s own list of third party access: remove it there too if you want it gone. The usual size limit of a video still applies. Two other ways always work: upload the file, or add a link to it (a direct link, or a Drive file shared with anyone who has the link).
      </p>

      <h2 id="inbox">Answer DMs in the inbox and comments on the Comments page</h2>
      <p>
        Open Inbox. DMs arrive there, and DMs with one person are grouped into one conversation that opens as a chat. Comments and mentions arrive on the Comments page, the next item in the sidebar. Search either list by text or author and switch between Open and Done; the inbox filters with the Assigned menu, and a custom inbox you make also has a Kind menu and can hold comments, mentions and DMs. In the reader you reply, choose Mark done, assign the item to a teammate and insert a saved reply. The inbox is live on Bluesky, Facebook Pages and Instagram. Threads is in testing: replies to your posts and posts that mention you arrive, you can reply and hide a reply, and Threads has no DMs (an account connected before replies were added needs to be connected again once). X is in testing too: under Accounts, open an X account&apos;s settings and turn on X inbox, choose how often it is read and the most it may spend a month (X charges for every post and message it returns), and reconnect the account once so X grants the DM permissions. The{" "}
        <HostedLink own={own} href="/app-status" className={link}>
          app status page
        </HostedLink>{" "}
        says what each network has approved.
      </p>
      <p>
        Comments and the Inbox show the set picked at the top of the page, like Posts. On Comments the filters are a bar across the top: Saved filters, then one custom inbox (only what that inbox holds), network, account, answered or not, assignee, dates, hidden comments, and the keyword and one post; each filter is in the address, so a link shares it. Comments are grouped by post: each group shows the post&apos;s text, picture, network, date and link, how many comments it has and how many are unanswered, with replies under the comment they answer; groups with the newest unanswered comment come first, a group folds, and Group by post turns it off (remembered for you). Save filter, in the Saved filters menu, names the filters on screen: choosing one applies it at once, the keys 1 to 9 apply the first nine, 0 or Esc clears every filter, and one can open by default (Clear never deletes one); the menu also renames and deletes them. Save as inbox makes a custom inbox of the same accounts, and Automate comments like this opens a rule builder with the same accounts (or set) and keyword filled in. The rule writes an AI reply to each matching new comment and holds it as a draft: nothing is sent until a person reads it on Comments and sends it, edits it or throws it away. The Rules list under the filters shows each rule with its switch and what it did last. An old link to a comment in the inbox moves to Comments.
      </p>
      <p>
        Keyboard shortcuts, which wait while you type in a box (your profile has Keyboard shortcuts to change the single-key ones or
        turn one off, saved in your browser):
      </p>
      <ul>
        {shortcuts.map(([key, what]) => (
          <li key={key}>
            <C>{key}</C>: {what}
          </li>
        ))}
      </ul>
      <p>Contacts lists everyone who wrote to your accounts. Open a contact to give it tags and notes.</p>

      <h2 id="automations">Build an automation or a flow</h2>
      <ol>
        <li>Open Automations and choose New automation, then pick a template, such as Comment to DM or Welcome message, or start from scratch.</li>
        <li>Under When, pick the trigger: a comment keyword, a DM keyword, a first message, a new follower, a like of your post, a repost of your post (those three on Bluesky), a mention, a story reply or a button tap.</li>
        <li>Under Only if, narrow it to keywords, accounts or posts.</li>
        <li>Under Do this, choose One reply (a DM, a public reply, or both) or A flow of steps. A flow has up to 10 steps: a DM with up to 3 buttons (each a quick reply that sends a payload back, or a link that opens https), a public reply, a wait, or Tag the contact.</li>
        <li>Save it and switch it on. Its page lists every run with what was sent and, when something was skipped or refused, the reason, and under it the recent items it did not run on and why. The same reasons show under an item in the inbox.</li>
      </ol>
      <p>On Bluesky a like or repost of your post can also start an automation. It has nobody to message or tag, so it can follow the person back, mail your team, assign the item or stop newer automations. Reposting and following back are done on Bluesky accounts only, and liking on Bluesky and Facebook.</p>
      <p>Automations are live on Bluesky, Facebook Pages and Instagram; a story reply or story mention trigger on Instagram is still in testing. X is in testing (comments, mentions and DMs; X has no private reply, so keep a fallback public reply). Threads is in testing too: its replies and mentions can start an automation that answers with a public reply, hides the reply or tags the person. Threads has no DMs, no private reply and no like, so a DM or a like is refused when only Threads accounts are picked, and with other networks beside them the Threads items are skipped and the run log says why. Mastodon is in testing as well: a reply or a mention can start an automation that answers in public, tags the person, assigns it or mails your team. It sends no private message there, likes and hides nothing, and never answers a bot account.</p>

      <h2 id="broadcasts">Send a broadcast</h2>
      <ol>
        <li>Tag the contacts you want to reach, on Contacts (under More in the sidebar) or with an automation.</li>
        <li>
          Open More, then Broadcasts, and choose New broadcast. Give it a name, pick the tag and, if you want, one network, and write the message. <C>{"{name}"}</C> becomes each person&apos;s name.
        </li>
        <li>Choose Save draft. Nothing is sent: the review shows how many people will get it, who will not and why.</li>
        <li>Choose Send, then confirm the number once more. Only owners and admins write, review and send a broadcast and see who got it. Members can see the list of broadcasts.</li>
      </ol>
      <p>The rules of every broadcast:</p>
      <ul>
        {RULES.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>

      <h2 id="newsletters">Send a newsletter</h2>
      <p>A newsletter is one email to the people who signed up on your public post pages. Owners and admins write and send it.</p>
      <ol>
        <li>Open Team and, under Sharing, switch on Public pages and tick &quot;Public pages offer a newsletter sign-up&quot;. People who sign up confirm their email through a link.</li>
        <li>Open More, then Newsletters, and fill in Sender details: the sender&apos;s name and postal address, which end every email, and if you like a link to your logo, shown at the top instead of the name.</li>
        <li>Choose New newsletter, write the subject and the body, and choose Save draft. The preview shows the email as it will arrive.</li>
        <li>Send a test to your own email. A newsletter cannot be sent before a test of the saved text.</li>
        <li>Review who it goes to, choose Send, then confirm the number once more.</li>
      </ol>
      <p>Every email ends with an Unsubscribe link. Someone who unsubscribes gets no more newsletters.</p>

      <h2 id="analytics">Read your analytics</h2>
      <p>
        Open Analytics and pick the last 7, 30 or 90 days. It shows the totals, engagement by day, a table by network and your top posts, for the set picked in the top bar. It reads likes and comments on Bluesky, Facebook, Instagram, Mastodon, Pinterest, Threads and YouTube, shares on Bluesky, Facebook, Mastodon, Pinterest (saves) and Threads, and views on Pinterest, YouTube and Threads. LinkedIn, TikTok and X need a switch from the server&apos;s admin (Admin, Social apps), because they need the network&apos;s approval or, on X, cost about $0.005 for each post read; until then they say Not available yet. X and LinkedIn are read once a day for a week. Threads post analytics is built and waits for Meta&apos;s approval of its insights permission, shown on the app status page. A published post&apos;s own page shows the numbers of each account, with Refresh stats. There are no reach, audience or follower reports yet.
      </p>

      <h2 id="short-links">Shorten links and count clicks</h2>
      <p>
        An owner or admin opens Publishing rules, Link tags and, under Short links, ticks &quot;Shorten the links in posts and count clicks&quot;. It is off by default. From then on, when a new post publishes, each web link in its text, thread and first comment goes out as a short link that leads to the same place, after any link tags are added. A post can turn it on or off for itself in the composer with &quot;Shorten links and count clicks&quot;, and a post already made or scheduled keeps the setting it was made with. The composer&apos;s preview shows where the short links go, and the character count is of the text as it goes out. A published post&apos;s page lists its short links with their clicks, and Analytics shows Clicks in the totals, by network and on the top posts. Clicks are counted per link and day, without identifying anyone: crawlers and link previews are not counted.
      </p>

      <h2 id="install-app">Install the app</h2>
      <p>
        SocialReins installs like an app. Choose Install app above your name at the foot of the sidebar, or on your Profile page: it finds your device and browser and shows their steps, and you can pick any other system and browser to read its steps, with Install now when Chrome or Edge can install it in one click. The button is gone once the app is installed. The app opens in its own window. It does not work offline: without a connection you see a short notice.
      </p>

      <h2 id="team-address">Give your team its own address</h2>
      <p>
        Every page of a team lives under <C>/t/</C> and a short code. An owner or admin opens Team and, under General, types a Team address of 3 to 30 lower-case letters, digits and hyphens. The old address stops being the team&apos;s own and redirects to the new one for a year, so an outdated link still lands on the team, and Use the default address goes back to the code.
      </p>
    </>
  );
}

const commentsSections: [string, string][] = [
  ["arrives", "What reaches Comments"],
  ["default", "The default view"],
  ["filters", "Filters"],
  ["views", "Saved views"],
  ["actions", "Testimonials and tasks"],
  ["moderation", "Moderation"],
  ["ai-draft", "AI drafts"],
];

// The Comments guide: what reaches the page, how it is filtered, and what a person can do to an item.
function Comments({ mode }: { mode: Mode }) {
  return (
    <>
      <p>
        Comments is the page for everything public: the comments and mentions of your connected accounts in one list, newest first. DMs are in the{" "}
        <Link href={docPath(mode, "inbox")} className={link}>
          Inbox
        </Link>
        . Both pages use the same reader, reply box, assignment and saved replies, so what you learn on one works on the other.
      </p>
      <nav aria-label="In this guide">
        <ul className="!flex !list-none flex-wrap !gap-x-4 !gap-y-1 !pl-0">
          {commentsSections.map(([id, name]) => (
            <li key={id}>
              <a href={`#${id}`} className={link}>
                {name}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <h2 id="arrives">What reaches Comments</h2>
      <p>
        Every comment and mention from the accounts of the networks that send them, with the person, the network, the account and the post it is on. A mention is listed with the comments, because it is one kind of thing to answer. A comment on a post made
        elsewhere is grouped by the thread&apos;s first post, or by its network when that is unknown.
      </p>
      <p>Each network decides what its API returns. This is what SocialReins can read today:</p>
      <div tabIndex={0} role="region" aria-label="What each network sends to Comments" className="min-w-0 overflow-x-auto rounded-lg border border-ink/10 bg-paper">
        <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
          <thead>
            <tr>
              <th scope="col" className="border-b border-ink/10 p-3">Network</th>
              <th scope="col" className="border-b border-ink/10 p-3">What arrives</th>
            </tr>
          </thead>
          <tbody>
            {[
              ["Bluesky", "Replies to your posts, including replies under your own replies, and mentions. DMs are in the Inbox."],
              ["Facebook Pages", "Comments and their replies on your Page's posts."],
              ["Instagram", "Comments and their replies on your posts. A story that mentions your account is a message, not a comment, so it is not here."],
              [
                "Threads",
                "Replies directly under your posts or under your replies, and posts that mention you. Threads has no DMs.",
              ],
              [
                "X",
                "Only posts that mention the account. A reply that does not mention it is never returned, so most replies to your posts are not here. The account's X inbox must be on, because X charges for every post it returns.",
              ],
              [
                "YouTube",
                "Comments on your videos and Shorts, and replies under them. No DMs, and SocialReins keeps a comment for 30 days, as YouTube requires.",
              ],
              [
                "LinkedIn",
                "A Page's comments only, and only after LinkedIn approves the app. A personal profile's comments are never read, and LinkedIn has no messages.",
              ],
              ["TikTok and Pinterest", "Nothing. TikTok's posting API has no comment calls, and we found no comments or messages API at Pinterest."],
            ].map(([name, what]) => (
              <tr key={name}>
                <th scope="row" className="w-2/5 border-t border-r border-ink/10 p-3 align-top font-bold">
                  {name}
                </th>
                <td className="border-t border-ink/10 p-3 align-top">{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>Follows, likes and reposts are not comments. Choose the Activity filter to see them.</p>

      <h2 id="default">The default view</h2>
      <p>
        Comments opens on Open items, newest first, with comments and mentions together. The Open and Done switch shows what you have marked done. A row shows the text, the person, the network, the account and a link to the post. With Group by post on, the post
        itself is the anchor of each group: drawn in its network&apos;s own shape, with its author, its account and the time, its first line and how many comments and unanswered it holds. A click anywhere on it opens the first unanswered comment, or the first one
        when all are answered; a click on a comment opens that comment. The comments sit under the post as one thread.
      </p>
      <p>
        The open item is one reader with three tabs. Reply is the thread and the box that answers it. Details holds who the item is assigned to, its tags and contact, keeping it as a testimonial and making a task from it. Automations holds the rules that had a
        say in the item, what ran and what did not, and why, with a link to the rule builder. The tablist takes the arrow keys, Home and End, and the tab you picked last is the one that opens next time. The Actions menu beside the author keeps the network&apos;s own
        actions: hide, like, report, block.
      </p>
      <p>Mark done and Reopen sit under every tab, next to the answered line. An old link to a comment in the Inbox opens here instead.</p>
      <p>
        Tick the rows, or Select all, to change several at once: Mark done, Reopen and Assign go in one request, and Hide or Show hides or shows every ticked Facebook and Instagram comment. Hold and Publish do the same for
        YouTube comments, and Delete, for owners and admins, deletes Facebook and Instagram ones for good. Each asks first, naming the networks it cannot touch, then reports what changed, what was already as asked, what was skipped and why anything failed; a
        comment that hits the 60 a minute limit, or a channel that has used its 40 YouTube write calls for the day, is reported rather than dropped, and running it again with the rest ticked finishes the job.
      </p>

      <h2 id="filters">Filters</h2>
      <ul>
        <li>Sets, networks and accounts: one or several of each. A pick must match all three, and a pick that reaches no account lists nothing.</li>
        <li>Open or Done.</li>
        <li>Unanswered or answered.</li>
        <li>A keyword, and one post.</li>
        <li>Dates: from and to, in your own time zone, with the whole end day included.</li>
        <li>Hidden or held comments, for the networks that report them.</li>
        <li>Activity, which shows follows, likes and reposts instead of comments.</li>
        <li>Group by post (on by default): one group per post with its comments, replies nested, and how many comments the post holds and how many of those are unanswered, counted over the whole post under the filters on screen rather than only the rows on this page.</li>
      </ul>
      <p>Every filter is in the address, so a link shares exactly what you see.</p>

      <h2 id="views">Saved views and keys</h2>
      <p>
        Save the filters as a view with a name of 1 to 60 characters. A chip above the list applies one, and the keys 1 to 9 apply the first nine. 0 or Esc clears every filter, and never deletes a view. One view can be the default: it applies when Comments
        opens with no filters at all, and a link that opens one item keeps the list as it is.
      </p>
      <p>Delete asks first. Views are yours, for this team and this page: at most 20, and a Comments view never appears in the Inbox.</p>

      <h2 id="actions">Add as testimonial, Create task</h2>
      <p>Both sit in the reader&apos;s Details tab, since neither is part of replying.</p>
      <p>
        Add as testimonial copies the words, the author, the network and the link into Testimonials, where the quote stays even if the item is later deleted. It carries a permission of Not asked, Granted or Declined. Copy quote, Copy for newsletter and Post it are
        for a Granted quote only, and the page repeats that line. Editing, exporting and the public wall are on Testimonials.
      </p>
      <p>Create task opens a task with the item&apos;s summary as the title and a link back to it, and says Task created when it is saved.</p>

      <h2 id="moderation">Moderation actions</h2>
      <p>The Actions menu beside the author offers what the network allows on that item:</p>
      <ul>
        <li>Facebook: hide and show again, like, and delete for owners and admins.</li>
        <li>Instagram: hide and show again, like and unlike, and delete for owners and admins. Liking needs a Meta permission that is not approved yet, so for now only people with a role on our Meta app can use it.</li>
        <li>YouTube: hold for review, publish again, reject, and reject and ban the author for owners and admins. A rejected comment cannot be published again, and YouTube has no like.</li>
        <li>X: like, repost, hide a reply and show it again.</li>
        <li>Threads: hide or show a reply directly under your post. A reply nested under another reply cannot be hidden alone, and the page says so.</li>
        <li>Bluesky: no moderation buttons here. Hide on Bluesky itself.</li>
        <li>LinkedIn: like a comment on your Page&apos;s post and take the like back, once LinkedIn approves the app.</li>
      </ul>
      <p>A refusal says what to do. When the account&apos;s sign-in is the problem, the message links to Accounts so you can reconnect it.</p>

      <h2 id="ai-draft">The AI reply stays a draft</h2>
      <p>
        Automate comments like this opens the comment rule builder with the accounts the filters reach (or the single set) and the keyword filled in. The template writes a reply with AI for each new matching comment and keeps it on the item as AI draft, not
        sent. Read it, then choose Use this draft to put it in the reply box, or Throw it away. Nothing is sent until a person sends it, and a draft does not count as one of the day&apos;s sends.
      </p>
      <p>
        The Rules list under the filters shows each rule with its switch and what it did last. A rule saved from this template never sends by itself. An automation that sends an AI reply without a person is a different step you add yourself, and a deliberate
        choice.
      </p>
      <p>
        What AI replies must follow is yours to write: Reply instructions on the AI page holds the team&apos;s instructions and a list of short rules, and each set can add its own or switch a team rule off under Sets. A rule the app can check, such as
        &quot;No emoji&quot; or &quot;Max 2 sentences&quot;, shows Checked and is checked on every reply. Show the full prompt shows exactly what is sent.
      </p>
      <p>
        Learned, under Reply instructions, lists what a learning run picked up from the replies your team sent, as short plain lines. Edit, pin or delete a line, mark it right or wrong, or make it a rule. Pick how often the run goes (Off, Weekly or
        Daily) or press Update now. A set with its own instructions gets its own lines under Sets.
      </p>
    </>
  );
}

const inboxSections: [string, string][] = [
  ["what", "What the Inbox holds"],
  ["custom", "What a custom inbox listens to"],
  ["windows", "Reply windows on Meta"],
  ["x", "X: what it costs"],
  ["reconnect", "When to reconnect"],
  ["difference", "Comments and the Inbox"],
];

// The Inbox guide: DMs as conversations, the custom inboxes, Meta's windows, X's price and the reconnects.
function Inbox({ mode }: { mode: Mode }) {
  return (
    <>
      <p>
        The Inbox holds DMs only. Comments and mentions are on the{" "}
        <Link href={docPath(mode, "comments")} className={link}>
          Comments
        </Link>{" "}
        page. Every item here is a message between one person and one account.
      </p>
      <nav aria-label="In this guide">
        <ul className="!flex !list-none flex-wrap !gap-x-4 !gap-y-1 !pl-0">
          {inboxSections.map(([id, name]) => (
            <li key={id}>
              <a href={`#${id}`} className={link}>
                {name}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <h2 id="what">What the Inbox holds</h2>
      <p>
        All inboxes lists the DMs of every account, one row per conversation: one person and one account, with the latest message, how many messages it holds, and an Unread dot while any are open. A conversation opens as a chat, oldest first, with a day row
        before each new day and Load earlier for what came before. The reply box answers the latest message, and reply, Mark done, Reopen and Assign cover the whole conversation in one step.
      </p>
      <p>Follows, likes and reposts are not here. They are the Activity filter on Comments.</p>
      <ul>
        <li>Bluesky: DMs, read only when the account&apos;s app password allows them.</li>
        <li>Facebook Pages and Instagram: DMs, under Meta&apos;s reply windows below.</li>
        <li>Threads: no DMs. Threads has none, so only its comments and mentions arrive, on Comments.</li>
        <li>X: DMs, once the account&apos;s X inbox is on and it was connected with the DM permission.</li>
        <li>YouTube: no DMs. YouTube has none.</li>
        <li>
          Telegram: a private message to the bot is a DM here, and a comment in the channel&apos;s discussion group (or a reply to the bot, or a message naming it, in a group) arrives on Comments. Replies go out as the bot, as plain text of up to 4,096
          characters, and you can react with an emoji where Telegram allows it, which needs the bot to be an administrator of the group. The inbox is off until you turn it on in the account&apos;s settings.
        </li>
        <li>LinkedIn: no messages. LinkedIn has no messaging API for apps.</li>
        <li>TikTok and Pinterest: no messages we can read.</li>
      </ul>

      <h2 id="custom">What a custom inbox listens to</h2>
      <p>
        An inbox is a saved set of accounts plus what to listen to: comments, mentions, DMs, a keyword, or only what nobody has answered. It belongs to the team, so everyone sees the same inboxes, and an account can be in more than one. A custom inbox can also tick Show new followers to list followers under Done; they have no reply to send, so otherwise they appear only under Activity.
      </p>
      <p>
        Under its name, an inbox says what it listens to in one line, such as Comments and mentions from 2 accounts on Instagram, or DMs from 3 accounts. With no kind ticked it reads Everything, and a new inbox needs at least one account.
      </p>
      <p>
        A comments-only inbox (a kind ticked, no DM, and not All inboxes) opens Comments with its accounts, its first keyword and unanswered-only. Its link in the switcher says Opens Comments, and its own inbox address says so and moves there after a couple of
        seconds. An inbox that holds DMs, or every kind, stays here. On Comments, Save as inbox makes one from the accounts, keyword and answer state you filtered to.
      </p>
      <p>Use [ and ] to move between inboxes, or the switcher under All inboxes.</p>

      <h2 id="windows">Reply windows on Meta</h2>
      <p>On Facebook and Instagram, the reply box says how long Meta still takes a message:</p>
      <ul>
        <li>A reply goes out for 24 hours after the person&apos;s last message, and the box counts the time down.</li>
        <li>After that Meta refuses it. Answering later, up to 7 days, needs Meta&apos;s Human Agent permission, which SocialReins has not been granted, so the box says no reply goes out.</li>
        <li>A private reply to a comment goes within 7 days of the comment and only once. That is what a comment automation uses; on Comments your reply is public.</li>
        <li>Instagram takes a DM of at most 1000 bytes, and a Facebook message of 2000 characters. The box counts characters, so the network has the last word.</li>
      </ul>
      <p>
        A send is never retried on its own. When the answer is unclear, the item says it may have been sent and offers Send again behind a confirm, or Discard. A refusal with a known reason shows Not sent and a plain Retry.
      </p>

      <h2 id="x">X: what it costs, and its monthly cap</h2>
      <p>
        X bills for every post, user and DM event it returns, so an X inbox is off until an owner or admin turns it on for that account. Every member can read the settings and act on items. Choose how often it reads, from every 15 minutes to once a day (60
        minutes by default), and the most it may spend in a calendar month (UTC), from $0.10 to $100, $2 by default.
      </p>
      <p>
        Reading stops when the month&apos;s budget is used up, until the month turns or someone raises it. It also stops when X says the app is out of credits or its usage cap is reached, and waits for a person to resume it. With billing on, the team&apos;s X
        credits pay as well: 1 for each reply, DM or action, and 1 for every 3 items read.
      </p>
      <p>
        An account with nothing new costs nothing for mentions, because the read asks only for what came after the last one. DMs have no such cursor, so it asks for one event first, and more only when that one is new. Five failed reads in a row pause the
        account, which tries once more by itself after 2 hours.
      </p>

      <h2 id="reconnect">When to reconnect</h2>
      <p>A permission added after an account was connected is not retroactive. The account says so until it is connected again:</p>
      <ul>
        <li>Threads: Reconnect to enable replies, on Accounts and in the inbox, for an account connected before replies were added. Until then Threads does not read that account.</li>
        <li>X: an account connected before the inbox was added has no DM permission, so it reads mentions but offers no DMs. Reconnect to grant it.</li>
        <li>YouTube: a channel without youtube.force-ssl says Reconnect to enable comments.</li>
        <li>Meta: when Meta refuses the sign-in, reconnect the account under Accounts. The reader links there. Reconnect once to see read receipts on DMs: a Page connected before SocialReins asked for them never sends one, and the reader shows no Read line until it is connected again.</li>
      </ul>
      <p>A reconnect clears the flag. A read that fails is not retried in a loop: it waits for the next interval.</p>

      <h2 id="difference">Comments and the Inbox</h2>
      <p>Both pages share the reader, the reply box, Mark done, assignment, tags, saved replies, contacts and the keys. What differs is what they hold and how they show it.</p>
      <div tabIndex={0} role="region" aria-label="Comments and the Inbox compared" className="min-w-0 overflow-x-auto rounded-lg border border-ink/10 bg-paper">
        <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
          <caption className="sr-only">Comments and the Inbox compared</caption>
          <thead>
            <tr>
              <th scope="col" className="border-b border-ink/10 p-3"></th>
              <th scope="col" className="border-b border-ink/10 p-3">Comments</th>
              <th scope="col" className="border-b border-ink/10 p-3">Inbox</th>
            </tr>
          </thead>
          <tbody>
            {[
              ["What it holds", "Comments and mentions", "DMs"],
              ["A row is", "One comment or mention", "One conversation: one person and one account"],
              ["A reply is", "Public, under the comment", "A DM to that person"],
              [
                "Filters",
                "Set, network, account, state, answered, keyword, post, dates, hidden, activity, by post",
                "Kind, Done, keyword, assignee, tag, account, network",
              ],
              ["Saved views", "Kept for Comments", "Kept for the Inbox"],
              ["What is left out", "Follows, likes and reposts, under Activity", "Everything that is not a DM"],
            ].map(([what, comments, inbox]) => (
              <tr key={what}>
                <th scope="row" className="border-t border-r border-ink/10 p-3 align-top font-bold">
                  {what}
                </th>
                <td className="border-t border-ink/10 p-3 align-top">{comments}</td>
                <td className="border-t border-ink/10 p-3 align-top">{inbox}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        The{" "}
        <Link href={docPath(mode, "comments")} className={link}>
          Comments guide
        </Link>{" "}
        covers what each network sends, the filters and the AI draft.
      </p>
    </>
  );
}

function Ai({ mode }: { mode: Mode }) {
  const { web, api } = modes[mode];
  return (
    <>
      <p>
        SocialReins has a built-in MCP server, so an AI assistant such as Claude can read your accounts and posts and create, schedule and delete posts for you. MCP is the open standard assistants use to call tools.
        {mode === "self-hosted" ? " On your own install it is part of brain, with nothing more to run." : ""}
      </p>
      <CopyPrompt
        title="Let your AI agent connect itself"
        prompt={agentPrompt("/docs/mcp")}
        hint="Paste this into your agent. It reads the MCP guide and sets itself up."
      />
      <h2>Connect an AI assistant</h2>
      <p>
        In the app, open Developers, then API tokens, and press <strong>Connect an AI assistant</strong>. It shows the MCP address with no key in it, the line to paste into Claude Code, the settings entry for Cursor, VS Code and Windsurf, and a prompt your agent can follow by itself. No token is created: the assistant signs in through your browser, where you pick the team and choose Full access or Read only.
      </p>
      <Code>{`${api}/mcp`}</Code>
      <h2>Sign in from the assistant</h2>
      <p>
        Assistants that support MCP sign-in, such as Claude, ChatGPT and Cursor, need only the server address <C>{api}/mcp</C>. When you add it, the assistant opens
        SocialReins in your browser: pick the team, choose Full access or Read only, and allow. You need to be an owner or admin of the team. The assistant gets an
        API token named after it, listed under Developers, API tokens, where you can revoke it. It ends after 90 days without use, and the assistant then asks you to sign in again. Never put a token in the address: it goes in the authorization header if a client cannot sign in.
      </p>
      <p>
        Claude Code users can install the official plugin instead: add this repo as a marketplace and install <C>socialreins@socialreins</C>. It connects to SocialReins Cloud at <C>https://brain.socialreins.com/mcp</C>; for a self-hosted server, change the server URL in the plugin&apos;s MCP config to your <C>BRAIN_URL</C> plus <C>/mcp</C>. Claude Code then signs in through the browser.
      </p>
      <p>
        Ready-made plugins and extensions for Claude Code, ChatGPT, Codex, Grok Build and Gemini CLI are on the{" "}
        <Link href="/docs/plugins" className={link}>
          Plugins page
        </Link>
        . Each one uses the plain MCP address with browser sign-in and adds workflows for posting, checking, approvals and analytics.
      </p>
      <h2>If your assistant cannot sign in: use a token header</h2>
      <p>
        In the app at <C>{web}</C>, open Developers, API tokens, and create a token. Choose the whole team or a single set, and tick Read only if the assistant should only look. The token is shown once, so copy it then. Creating a token needs a sign-in from the last 10 minutes. Send the token only as a bearer authorization header; never in the address. In Claude Code:
      </p>
      <Code>{`claude mcp add --transport http socialreins ${api}/mcp \\\n  --header "Authorization: Bearer YOUR_TOKEN"`}</Code>
      <p>In an assistant that reads a JSON settings file:</p>
      <Code>{`{\n  "mcpServers": {\n    "socialreins": {\n      "type": "http",\n      "url": "${api}/mcp",\n      "headers": { "Authorization": "Bearer YOUR_TOKEN" }\n    }\n  }\n}`}</Code>
      <p>
        The server address is <C>{api}/mcp</C>
        {mode === "self-hosted" ? ", with your own BRAIN_URL in place of api.example.com" : ""}. It speaks streamable HTTP, and a token in the address is refused.
      </p>
      <h2>Ask it to do something</h2>
      <p>
        Try &quot;list my connected accounts&quot; or &quot;schedule this post to my English set for tomorrow at 9&quot;. The assistant can read accounts, sets, posts, lists, the queue and analytics, and create, change, approve and delete posts. The full tool list is on the{" "}
        <Link href="/docs/mcp" className={link}>
          MCP server page
        </Link>
        .
      </p>
      <p>
        A read-only token can call the list and get tools only. It may also send <C>validate_only</C> with a create tool, which checks a post against the rules of each network without creating it.
      </p>
      <h2>Use the API directly</h2>
      <p>The same token works with the REST API, for scripts and other tools:</p>
      <Code>{`curl -H "Authorization: Bearer YOUR_TOKEN" ${api}/v1/posts`}</Code>
      <p>
        Every route is on the{" "}
        <Link href="/docs/api" className={link}>
          REST API page
        </Link>
        .
      </p>
    </>
  );
}

const googleDrive = (
  <section className="grid gap-3">
    <h2 id="google-drive">Google Drive for media (optional)</h2>
    <p>
      Lets a team pick videos from a Google Drive account in the composer, without uploading them. It uses the same Google client as YouTube above, so set that up first. Then, in the{" "}
      <a href="https://console.cloud.google.com/apis/library" target="_blank" rel="noopener noreferrer" className={link}>
        Google Cloud console
      </a>
      , with the same project:
    </p>
    <ol className="list-decimal pl-6">
      <li>Under APIs &amp; Services, Library, enable the Google Drive API and the Google Picker API.</li>
      <li>Under APIs &amp; Services, OAuth consent screen (Google Auth platform, Data access), add the scope <C>https://www.googleapis.com/auth/drive.file</C>. It only reaches the files a person picks.</li>
      <li>Under APIs &amp; Services, Credentials, open your OAuth client and add the redirect address <C>{addressOf(modes["self-hosted"].api, "/connect/drive/callback")}</C> next to the YouTube one.</li>
      <li>Under APIs &amp; Services, Credentials, create an API key. Restrict it to Websites (HTTP referrers) with your web address, and to the Google Picker API.</li>
      <li>Copy the project number (Dashboard, Project info, or IAM &amp; Admin, Settings).</li>
      <li>In the admin console (Social apps, Google, Google Drive for media) paste the API key and the project number and press Save, or set <C>GOOGLE_PICKER_API_KEY</C> and <C>GOOGLE_APP_ID</C> in <C>.env</C>. Set both or neither.</li>
    </ol>
    <p>
      Until both are set, no team is offered Google Drive and nothing of Google&apos;s is loaded in the browser. When they are, each team still turns it on itself (Team, Google Drive) and connects its own Google account, with a warning that the whole team can use that account&apos;s files. Only an owner or admin can do either.
    </p>
    <p>
      Google does not need to verify the app for this permission, because <C>drive.file</C> is not a sensitive or restricted scope, but check that in the consent screen of your project before you rely on it. While the consent screen is in Testing, only your listed test users can connect.
    </p>
  </section>
);

// What every network's part has, in the order a first-time reader needs it. Text comes from lib/network-apps.ts.
function NetworkSection({ n, api }: { n: NetworkApp; api: string }) {
  return (
    <section className="grid gap-3">
      <h2 id={n.id}>{n.name}</h2>
      <p>
        {n.intro} Create the app in{" "}
        <a href={n.url} target="_blank" rel="noopener noreferrer" className={link}>
          {n.where}
        </a>
        .
      </p>
      <h3>Before you start</h3>
      <ul>
        {n.needs.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <h3>Steps</h3>
      <ol>
        {n.steps.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ol>
      <h3>Addresses to register</h3>
      <p>These start with your BRAIN_URL. The examples use {api}.</p>
      <ul>
        {n.redirect.map((r) => (
          <li key={r.path}>
            Redirect address <C>{addressOf(api, r.path)}</C>: {r.use}.
          </li>
        ))}
        {n.webhooks.map((w) => (
          <li key={w.path}>
            Webhook address <C>{addressOf(api, w.path)}</C>: {w.use}.
          </li>
        ))}
      </ul>
      <h3>Permissions SocialReins asks for</h3>
      <p>
        <C>{n.scopes.join(", ")}</C>
      </p>
      <h3>Time and cost</h3>
      <p>
        <strong>Cost:</strong> {n.glance.cost} <strong>Time:</strong> {n.time}
      </p>
      <h3>Test mode and review</h3>
      <ul>
        {n.modes.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      {n.prepare.length > 0 && (
        <>
          <h3>What to prepare for review</h3>
          <ul>
            {n.prepare.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </>
      )}
      <h3>Common mistakes</h3>
      <ul>
        {n.mistakes.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <h3>The keys, as a fallback in .env</h3>
      <p>
        The admin console takes the place of these when both are set. A network stays off, shown as not configured, until its values are set.
      </p>
      <Code>{n.env.map((e) => `${e}=`).join("\n")}</Code>
      <p>
        The network&apos;s own pages this part rests on:{" "}
        {n.official.map((o, i) => (
          <span key={o.url}>
            {i > 0 && ", "}
            <a href={o.url} target="_blank" rel="noopener noreferrer" className={link}>
              {o.label}
            </a>
          </span>
        ))}
        .
      </p>
    </section>
  );
}

function Apps({ mode, own = false }: { mode: Mode; own?: boolean }) {
  if (mode === "cloud")
    return (
      <>
        <p>
          On SocialReins Cloud we register and maintain the developer apps with each network, and we handle their reviews. You do not create any app or key. You connect an account from the Accounts page and approve the permissions the network asks for.
        </p>
        <h2 id="approval-status">Where each network stands</h2>
        <p>
          Most networks review an app before it may read comments and messages, or post in public, for people outside the team that made it. This table is read from the same data as the{" "}
          <HostedLink own={own} href="/app-status" className={link}>
            app status page
          </HostedLink>
          , which says for each network what works today and what we are waiting for. It reads: {summaryLine(stateCounts())}
        </p>
        <CloudAppStatus own={own} />
        <p>
          Running your own install? The{" "}
          <Link href="/docs/self-hosted/apps" className={link}>
            self-hosted version of this guide
          </Link>{" "}
          shows how to create each app.
        </p>
      </>
    );
  const api = modes["self-hosted"].api;
  return (
    <>
      <p>
        Without an app for a network, nobody can connect an account on it. You make each app yourself, at the network&apos;s own developer site, paste its keys into your install, and then people connect their accounts through it. Facebook and Instagram share one app. Every other network has its own.
      </p>
      <p>
        {noAppNetworks.map((n) => n.name).join(", ").replace(/, ([^,]*)$/, " and $1")} need no app. {noAppNetworks.map((n) => `With ${n.name}, ${n.how}.`).join(" ")} Connect them from Accounts.
      </p>
      <h2 id="order">The order</h2>
      <ol>
        <li>Read Before you start and the table below, and pick the networks you want. Start with one.</li>
        <li>In that network&apos;s part, create the app and register the addresses it lists.</li>
        <li>Paste the app&apos;s keys in the admin console (Settings, Social apps) and press Save. It works at once.</li>
        <li>Connect an account from Accounts.</li>
        <li>If people outside your team will connect, read Test mode and review for the network. That is where the waiting is.</li>
      </ol>
      <h2 id="before-you-start">Before you start</h2>
      <ul>
        <li>
          A public https address for your API (<C>BRAIN_URL</C>), set up as in{" "}
          <Link href="/docs/self-hosted#domain" className={link}>
            Put it on a domain
          </Link>
          . The networks send people back to it, call its webhooks and download your photos and videos from it, and several of them accept only https addresses.
        </li>
        <li>An admin sign-in to your install. Each card in Settings, Social apps shows the exact addresses for your domain in full, with a Copy button.</li>
        <li>A public privacy policy address, and a page that says how people ask you to delete their data. Meta, TikTok, Google and Pinterest ask for them. SocialReins does not write these texts for you.</li>
        <li>A mailbox you read and a phone. Meta, for one, sends codes to both when you register as a developer.</li>
        <li>
          Patience for reviews, which take days to weeks and sit with the network. Your own accounts work before them, so start with the network you need first.
        </li>
      </ul>
      <h2 id="at-a-glance">At a glance</h2>
      <div tabIndex={0} role="region" aria-label="At a glance" className="min-w-0 overflow-x-auto rounded-lg border border-ink/10 bg-paper">
        <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
          <caption className="sr-only">At a glance: what each network asks for</caption>
          <thead>
            <tr>
              <th scope="col" className="border-b border-ink/10 p-3">Network</th>
              <th scope="col" className="border-b border-ink/10 p-3">What you set up</th>
              <th scope="col" className="border-b border-ink/10 p-3">Review</th>
              <th scope="col" className="border-b border-ink/10 p-3">Cost</th>
            </tr>
          </thead>
          <tbody>
            {networkApps.map((n) => (
              <tr key={n.key}>
                <th scope="row" className="border-b border-ink/10 p-3 align-top">
                  <a href={`#${n.id}`} className={link}>
                    {n.name}
                  </a>
                </th>
                <td className="border-b border-ink/10 p-3 align-top">{n.glance.setup}</td>
                <td className="border-b border-ink/10 p-3 align-top">{n.glance.review}</td>
                <td className="border-b border-ink/10 p-3 align-top">{n.glance.cost}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Every address below starts with your <C>BRAIN_URL</C>, for example <C>{api}</C>. A network compares it letter by letter, so change it everywhere when you change the domain. A value saved on a card in the admin console takes the place of the same value in <C>.env</C>. For YouTube, set both values or neither: with only one, brain refuses to start.
      </p>
      <p>
        We read each network&apos;s own pages on {formatDay(CHECKED)} and checked the permissions and addresses against SocialReins&apos; code. Developer consoles rename their screens often, so each part links the network&apos;s pages it rests on. Where a page did not say, we say we could not confirm it.
      </p>
      {networkApps.map((n) => (
        <Fragment key={n.key}>
          <NetworkSection n={n} api={api} />
          {n.key === "google" && googleDrive}
        </Fragment>
      ))}
    </>
  );
}

function Networks({ mode, own = false }: { mode: Mode; own?: boolean }) {
  const rows: [string, string, string, string, string][] = [
    ["Bluesky", "Yes.", "Yes, live.", "Yes, replies to your posts and mentions.", "Yes, live."],
    ["Facebook Pages", "Yes.", "Yes.", "Yes.", "Yes."],
    ["Instagram", "Yes.", "Yes.", "Yes.", "Yes. A story reply or story mention trigger is in testing."],
    [
      "Threads",
      "Yes.",
      "No. Threads gives apps no messages.",
      "In testing: replies and mentions.",
      "In testing: a public reply, hiding a reply or tagging the person.",
    ],
    [
      "X",
      "Yes.",
      "In testing, and off until an owner turns the account's X inbox on.",
      "Mentions only, with the account's X inbox on.",
      "In testing. X has no private reply, so keep a public one as the fallback.",
    ],
    [
      "YouTube",
      "Yes.",
      "No. YouTube has no messages.",
      "In testing: comments on your videos and Shorts, and replies under them.",
      "In testing: a comment can start one and it can answer with a public reply. No DM.",
    ],
    [
      "LinkedIn",
      "Yes.",
      "No. LinkedIn gives apps no messages.",
      "A Page's comments, after LinkedIn approves the app. Never a personal profile's.",
      "Off until that approval.",
    ],
    ["TikTok", "Yes, private until TikTok approves the app.", "No.", "No. TikTok's posting API has no comment calls.", "No."],
    ["Pinterest", "Yes, visible only to you until Pinterest approves the app.", "No.", "No. We found no comments or messages API at Pinterest.", "No."],
  ];

  return (
    <>
      <p>
        The four things you can do with an account are not available on every network. Publishing is the widest, with the limits the table names. DMs, comments and
        automations follow what each network lets an app read and write.
      </p>
      <div
        className="min-w-0 overflow-x-auto"
        role="region"
        aria-label="What works on each network"
        tabIndex={0}
      >
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">What works on each network</caption>
          <thead>
            <tr>
              {["Network", "Publish", "DMs in the Inbox", "Comments and mentions", "Automations"].map((h) => (
                <th key={h} scope="col" className="border-b border-ink/15 p-3 text-left align-bottom font-bold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, publish, dms, comments, automations]) => (
              <tr key={name}>
                <th scope="row" className="border-t border-r border-ink/10 p-3 align-top text-left font-bold">
                  {name}
                </th>
                <td className="border-t border-ink/10 p-3 align-top">{publish}</td>
                <td className="border-t border-ink/10 p-3 align-top">{dms}</td>
                <td className="border-t border-ink/10 p-3 align-top">{comments}</td>
                <td className="border-t border-ink/10 p-3 align-top">{automations}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 id="in-testing">What &quot;in testing&quot; means</h2>
      <p>Three networks have the code built but gated, each for its own reason:</p>
      <ul className="list-disc pl-6">
        <li>
          Threads reviews an app before anyone outside it may read replies and mentions. Until Meta approves the reply and mention permissions, only people with a
          role on the app (admin, developer or tester) can use those parts.
        </li>
        <li>X bills for every post, user and message it returns, so an owner turns the X inbox on for the account and sets the most it may spend a month.</li>
        <li>YouTube counts every read and write against Google&apos;s daily quota, so its inbox stays off until it is turned on for a channel.</li>
      </ul>
      <p>
        Bluesky reviews nothing and charges nothing, so its inbox and automations are live. Meta has approved the permissions the Facebook Pages and Instagram inbox and
        comments need, so those are live too. On Instagram, a story reply or a story mention that starts an automation is still in testing.
      </p>
      <p>
        <HostedLink own={own} href="/app-status" className={link}>
          App status
        </HostedLink>{" "}
        shows which networks have approved the SocialReins Cloud apps, and what we are still waiting for.
      </p>
      {mode === "self-hosted" ? (
        <p>
          On your own server a network also needs your own developer app and its keys before it appears at all, which the{" "}
          <Link href={docPath("self-hosted", "apps")} className={link}>
            Network apps
          </Link>{" "}
          guide walks through. Meta reviews your own app too, so until it approves the permissions, only people with a role on your app can use the Facebook Pages,
          Instagram and Threads inbox and comments.
        </p>
      ) : (
        <p>
          On SocialReins Cloud we register and maintain the developer apps with each network and handle their reviews, so nobody needs to create an app or a key: you only pick an account to connect. The{" "}
          <Link href={docPath("cloud", "apps")} className={link}>
            Network apps
          </Link>{" "}
          page lists where each network stands.
        </p>
      )}

      <h2 id="why">Why some of these are missing</h2>
      <p>Each gap is the network&apos;s own limit, not a page we have not built yet:</p>
      <ul className="list-disc pl-6">
        <li>TikTok&apos;s posting API has no calls for comments, so there is no TikTok inbox and no TikTok comment automation.</li>
        <li>Pinterest has no comments or messages API for tools, so there is no Pinterest inbox.</li>
        <li>Threads gives apps no messages, so it has no DMs, no private reply, no like, repost or follow.</li>
        <li>Meta has approved hiding and deleting an Instagram comment, but liking one needs one more permission that is still waiting for approval, so for now a like works only for people with a role on our Meta app.</li>
        <li>X has no private reply, and its mention read is paid, which is why its inbox needs the account&apos;s X inbox switched on.</li>
        <li>LinkedIn reads and answers a Page&apos;s comments only after it approves the app for its Community Management API, and gives apps no messages.</li>
      </ul>
      <p>
        A custom inbox can still hold several kinds at once. A network that cannot do one of them simply never sends that kind, and a comment automation planned on
        such an account is refused with the reason when you save it or test it.
      </p>
    </>
  );
}

const brainOps = "https://github.com/socialreins/brain/tree/main/ops/backup";
const releases = "https://github.com/socialreins/socialreins/releases";

// The self-hosted guide for running an install after it is up: backups, upgrades, logs, security, what it sends out. Self-hosted only.
// The commands use the names in docker-compose.yml (services postgres, brain and web, database and user socialreins, volumes
// postgres and media); tests/unit/operate-docs.test.tsx checks them against that file.
function Operate({ own = false }: { own?: boolean }) {
  return (
    <>
      <p role="note" className="rounded-2xl border-2 border-signal-deep bg-paper p-4">
        <strong>This page describes release {RELEASE}</strong>, the newest today. The docs on this site follow <C>main</C>, the unreleased work, so a few settings pages may be newer than the released images you run. The{" "}
        <HostedLink own={own} href="/changelog" className={link}>
          changelog
        </HostedLink>{" "}
        says what each release changed.
      </p>
      <p>
        Plain steps for the day-to-day of your own install, written for Docker Compose. Railway differences are noted where they matter. Nothing here needs more than a terminal on the server and the folder you cloned.
      </p>

      <h2 id="backups">Back up</h2>
      <p>Three things make a complete backup. Take them together, and keep a copy somewhere other than the server:</p>
      <ol className="list-decimal pl-6">
        <li>
          <strong>The Postgres database.</strong> Your teams, posts, schedules, inbox and settings.
        </li>
        <li>
          <strong>The media volume</strong> (or your bucket), <C>/var/lib/brain/media</C> in the brain container. Pictures and videos that drafts, scheduled posts and queued posts still need. With a bucket (Admin console, Storage) the bucket&apos;s own backups and versioning cover it and the volume is empty.
        </li>
        <li>
          <strong>
            <C>ENCRYPTION_KEY</C>
          </strong>{" "}
          from your <C>.env</C>. It encrypts the tokens of your connected accounts and the secrets you save in the Admin console. Without it they cannot be read, so every account would have to be connected again, even with a perfect database dump. Keep a copy of it somewhere safe other than the server, in a password manager: the server&apos;s own <C>.env</C> is lost with the server, and a dump with the key beside it is readable by whoever finds both.
        </li>
      </ol>
      <p>The database, from the folder you cloned (the file is a compressed Postgres dump, safe to take while the server runs):</p>
      <Code>{`docker compose exec -T postgres pg_dump -U socialreins -Fc --exclude-table-data=public.inbox_texts socialreins > socialreins-$(date +%F).dump`}</Code>
      <p>
        The dump leaves out one small table, <C>inbox_texts</C>: the text of LinkedIn comments, which LinkedIn lets you keep for two days only.
      </p>
      <p>
        The media volume. Compose names it after your folder, so <C>docker volume ls</C> shows <C>socialreins_media</C> for a clone called <C>socialreins</C>; use whatever yours is called:
      </p>
      <Code>{`docker volume inspect socialreins_media > /dev/null && docker run --rm -v socialreins_media:/media:ro -v "$PWD":/backup alpine \\\n  tar czf /backup/media-$(date +%F).tgz -C /media .`}</Code>
      <p>
        The first part stops the command with an error when the volume does not exist. Without it, Docker would make an empty volume owned by root, write an archive with nothing in it and report success, and brain could not save uploads into that volume afterwards. A volume is missing on an install made from a release before v0.5.0, which kept uploads inside the brain container: see the first note under Update.
      </p>
      <p>
        Then copy the <C>.dump</C> and <C>.tgz</C> files off the server (another machine, or a bucket), together with a copy of <C>.env</C> stored as above. Do it on a schedule that matches how much you can afford to lose: a cron line that runs the two commands each night is enough for a small team.
      </p>

      <h3 id="backup-job">The optional backup job</h3>
      <p>
        brain&apos;s repository ships a small job that does the database part for you: every 6 hours it dumps the database, encrypts it with a public key you choose, uploads it to an S3-compatible bucket, keeps a sensible history, and can ping a monitor when it succeeds. The private key never sits on the server. It has a script that proves the newest backup can be read. It is optional and it is not part of the compose file; read{" "}
        <a href={brainOps} className={link} target="_blank" rel="noopener noreferrer">
          ops/backup on GitHub
        </a>{" "}
        for the variables, how to run it on Railway or on any machine with Docker, and its own restore commands. It backs up the database only, so the media volume and <C>ENCRYPTION_KEY</C> stay your job.
      </p>

      <h3 id="encryption-key">
        <C>ENCRYPTION_KEY</C> must never change
      </h3>
      <p>
        brain checks the key every time it starts. If it is not the key that sealed the database, brain refuses to start and changes nothing, and its log says <C>ENCRYPTION_KEY does not match the key that sealed this database: nothing was changed. Use the original key.</C> Put the original key back in <C>.env</C> and start again.
      </p>
      <p>
        If the key is lost, the saved social logins and the secrets saved in the Admin console cannot be read, and every account has to be connected again. To start brain on a new key after you have accepted that, put the new key in <C>ENCRYPTION_KEY</C> (<C>openssl rand -base64 32</C>), add <C>ACCEPT_NEW_ENCRYPTION_KEY=true</C> to <C>.env</C> and start once. brain records the new key and logs what it costs: connect each account again and save the settings again. Remove <C>ACCEPT_NEW_ENCRYPTION_KEY</C> after that one start, or a wrong key would be accepted later too.
      </p>

      <h2 id="restore">Restore</h2>
      <p>
        A restore is the only way back from an upgrade that went wrong, because migrations only move forward. On the same machine, with the backup files in the folder:
      </p>
      <Code>{`docker compose stop brain web\ndocker compose exec -T postgres pg_restore -U socialreins -d socialreins --clean --if-exists --no-owner < socialreins-2026-12-15.dump\ndocker run --rm -v socialreins_media:/media -v "$PWD":/backup alpine \\\n  sh -c "tar xzf /backup/media-2026-12-15.tgz -C /media && chown -R 10001:999 /media"\ndocker compose start brain web`}</Code>
      <p>
        The <C>chown</C> gives the files back to brain&apos;s user (10001) and group (999), which cannot read them otherwise. On a new machine: clone the repository, put your saved <C>.env</C> back (the same <C>ENCRYPTION_KEY</C> and <C>POSTGRES_PASSWORD</C>), run <C>docker compose up -d postgres</C>, restore the database and media as above, then run <C>docker compose up -d</C>. Pin the image tag of the release the backup was taken on first (see Update below), and update afterwards. Restore with the same Postgres major version as the dump, or newer: to move to a newer one, follow{" "}
        <a href="#postgres-major" className={link}>
          Postgres versions and major upgrades
        </a>
        .
      </p>

      <h3 id="drill">A restore drill</h3>
      <p>A backup you have never restored is a guess. Do this once after the first backup, and again after you change anything about how you back up:</p>
      <ol className="list-decimal pl-6">
        <li>
          The latest dump and media archive exist off the server, are not empty, and are from the day you expect.
        </li>
        <li>
          Restore the dump into a scratch database, not the live one: <C>docker compose exec -T postgres createdb -U socialreins restore_check</C>, then <C>docker compose exec -T postgres pg_restore -U socialreins -d restore_check --no-owner &lt; socialreins-2026-12-15.dump</C>. It finishes without an error.
        </li>
        <li>
          The scratch database has its tables: <C>docker compose exec postgres psql -U socialreins -d restore_check -c &quot;\dt&quot;</C> lists them. Then remove it: <C>docker compose exec -T postgres dropdb -U socialreins restore_check</C>.
        </li>
        <li>
          Your <C>ENCRYPTION_KEY</C> is in the password manager, and it is the same value as in the <C>.env</C> that is running.
        </li>
        <li>
          For the full drill, restore onto a spare machine as in Restore, sign in, and open a connected account&apos;s Inbox or Comments: it should load, not ask you to connect again. Stop the live server first, or restore a dump with nothing scheduled: a restored copy runs its own scheduler and would publish due posts to the real networks a second time.
        </li>
        <li>Write down how long it took. That is your real recovery time.</li>
      </ol>

      <h2 id="update">Update</h2>
      <p className="rounded-2xl border-2 border-signal-deep bg-paper p-4">
        <strong>Updating an install made from v0.4.1 or an older release?</strong> Do these two things first.
      </p>
      <ol className="list-decimal pl-6">
        <li>
          <strong>Copy your uploaded pictures and videos out of the brain container.</strong> Those releases kept them inside the container, with no volume, and replacing the container deletes them: a scheduled or queued post that names one would then fail to publish. This release adds the <C>media</C> volume. Skip this if you keep media in a bucket (Admin console, Storage). Before you pull anything, while the old release is still running, run this once from the folder you cloned (use a folder name that does not exist yet, or the files land in a <C>media</C> folder inside it):
        </li>
      </ol>
      <Code>docker compose cp brain:/var/lib/brain/media ./media-backup</Code>
      <ol className="list-decimal pl-6" start={2}>
        <li>
          <strong>Set <C>OWNER_EMAIL</C> in <C>.env</C></strong> to your email. Compose now stops with a message when it is missing, so that whoever signs up first does not own the install.
        </li>
      </ol>
      <p>
        Then update as below. When brain is running again, put the pictures into the new volume. Use the volume name from <C>docker volume ls</C> (a clone called <C>socialreins</C> has <C>socialreins_media</C>), and copy after the update has created it:
      </p>
      <Code>{`docker run --rm -v socialreins_media:/m -v "$PWD/media-backup":/b alpine \\\n  sh -c "cp -a /b/. /m/ && chown -R 10001:999 /m"`}</Code>
      <p>
        <strong>Everyone,</strong> from any release:
      </p>
      <ol className="list-decimal pl-6">
        <li>
          <strong>Take a backup</strong> (above). Going back to an older release means restoring it.
        </li>
        <li>
          <strong>Read the changelog.</strong> The{" "}
          <HostedLink own={own} href="/changelog" className={link}>
            changelog
          </HostedLink>{" "}
          and the{" "}
          <a href={releases} className={link} target="_blank" rel="noopener noreferrer">
            release notes
          </a>{" "}
          list new settings and anything you must change in <C>.env</C>.
        </li>
        <li>
          <strong>Pull and restart.</strong> In your clone, run:
        </li>
      </ol>
      <Code>git pull && docker compose pull && docker compose up -d</Code>
      <ol className="list-decimal pl-6" start={4}>
        <li>
          <strong>Check the versions.</strong> <C>docker compose images</C> shows the image tags that are running. brain&apos;s own address answers <C>/version</C> with the commit it was built from (<C>curl http://127.0.0.1:8080/version</C>, or your API address). Compare it with the commit on the release&apos;s page. web answers <C>/version</C> too (<C>curl http://127.0.0.1:3000/version</C>, or your <C>WEB_URL</C>): its <C>commit</C> field is the commit the image was built from, and its <C>release</C> field names the release (for example <C>v0.5.0</C>) when the image was built from a release tag, and <C>null</C> for a build from <C>main</C>. Leave its <C>version</C> field aside: that one is Railway&apos;s deploy commit and reads <C>dev</C> everywhere else.
        </li>
        <li>
          <strong>Look at the log</strong> for a failed start (<C>docker compose logs --tail 100 brain</C>) and open the app.
        </li>
      </ol>
      <p>
        brain applies new database migrations by itself each time it starts. Migrations only move forward and are safe to run again, so if a start is cut short, run <C>docker compose up -d</C> again. There is no downgrade: an older release cannot be trusted with a database that has moved forward, so the way back is the restore above, onto the old image tag.
      </p>
      <p>
        <strong>Pin a release.</strong> The images default to the newest release your checkout knows about (<C>SOCIALREINS_VERSION</C> in <C>docker-compose.yml</C>), and <C>git pull</C> moves that default with each release. To stay on one, set it in <C>.env</C> and run <C>docker compose up -d</C>:
      </p>
      <Code>{`SOCIALREINS_VERSION=${RELEASE}`}</Code>
      <p>
        <C>latest</C> follows the newest release and <C>main</C> is unreleased work, which can change under you: use a release number for a server you depend on. SocialReins never checks for new releases for you, so watch the{" "}
        <a href={releases} className={link} target="_blank" rel="noopener noreferrer">
          releases page
        </a>{" "}
        (GitHub can email you when one is published).
      </p>
      <p>
        <strong>On Railway,</strong> back up first (the backup job above has a Railway recipe), read the changelog, then change the image tag of the brain and web services to the new release, the same tag on both (for example <C>ghcr.io/socialreins/brain:{RELEASE}</C>), and Redeploy each. brain migrates when it starts. Railway keeps your settings, so nothing else changes.
      </p>

      <h3 id="postgres-major">Postgres versions and major upgrades</h3>
      <p>
        <strong>Docker Compose runs PostgreSQL 17.</strong> <C>docker-compose.yml</C> pins <C>postgres:17</C> by digest (17.12 today). <strong>The Railway template runs 18:</strong> its Postgres service is Railway&apos;s <C>postgres-ssl:18</C> image. Both are current, and which one you run changes nothing about how you use SocialReins. Neither moves by itself, but a release can change the pinned line in <C>docker-compose.yml</C>, so read the changelog before a <C>git pull</C> that touches it.
      </p>
      <p>
        A <strong>minor</strong> update (17.11 to 17.12) is only a new image over the same data. A <strong>major</strong> one (17 to 18) is not: the data files of one major cannot be opened by the next. Never point a newer Postgres at an old data directory, and never change <C>postgres:17</C> to <C>postgres:18</C> in place. The server refuses (<C>database files are incompatible with server</C>, and the 18 Docker image refuses to start on a folder that holds 17 data), so nothing is damaged, but it does not start either. A major bump is a dump and a restore into a new, empty volume. The steps below were run for real, from 17.12 to 18.7, on a database with a signed-in user:
      </p>
      <ol className="list-decimal pl-6">
        <li>
          <strong>Take a full backup</strong> (above), then stop brain and web so nothing writes after the dump, and dump from the old Postgres:
        </li>
      </ol>
      <Code>{`docker compose stop brain web\ndocker compose exec -T postgres pg_dump -U socialreins -Fc socialreins > socialreins-before-18.dump\ndocker compose stop postgres`}</Code>
      <ol className="list-decimal pl-6" start={2}>
        <li>
          <strong>Switch to the new major with a file of your own,</strong> so <C>git pull</C> still has nothing to merge. Create <C>docker-compose.override.yml</C> next to <C>docker-compose.yml</C> (Compose reads it by itself; use a Docker Compose new enough for <C>!override</C>, 2.24 or later). The new volume leaves the old one untouched, and it is mounted one folder higher because the 18 image keeps its data in a version-named folder:
        </li>
      </ol>
      <Code>{`services:\n  postgres:\n    image: postgres:18\n    volumes: !override\n      - postgres18:/var/lib/postgresql\nvolumes:\n  postgres18:`}</Code>
      <p>
        If you start Compose with <C>-f</C> (for example the single-address file), add <C>-f docker-compose.override.yml</C> last, because a <C>-f</C> list replaces the automatic reading of this file.
      </p>
      <ol className="list-decimal pl-6" start={3}>
        <li>
          <strong>Start the new, empty Postgres, wait for it, and restore.</strong> The restore takes the name <C>socialreins</C> that the new Postgres has already made, so it needs no <C>--clean</C>:
        </li>
      </ol>
      <Code>{`docker compose up -d --wait postgres\ndocker compose exec -T postgres pg_restore -U socialreins -d socialreins --no-owner < socialreins-before-18.dump\ndocker compose up -d`}</Code>
      <ol className="list-decimal pl-6" start={4}>
        <li>
          <strong>Check it.</strong> <C>docker compose ps</C> shows <C>postgres:18</C> healthy, brain starts (it checks <C>ENCRYPTION_KEY</C> against the restored database and migrates), and you are still signed in, because sessions live in the database. Open Check my setup in the Admin console.
        </li>
        <li>
          <strong>Keep the old volume for a while.</strong> It is your way back: delete <C>docker-compose.override.yml</C> and run <C>docker compose up -d</C>, and Postgres 17 starts on the old data (without anything written since the switch). When you are sure, remove it: <C>docker volume ls</C> shows its name (a clone called <C>socialreins</C> has <C>socialreins_postgres</C>), and <C>docker volume rm socialreins_postgres</C> deletes it for good.
        </li>
      </ol>
      <p>
        A dump only travels forward: restore into the same major or a newer one, and do not rely on loading a newer dump into an older server. On Railway the rule is the same and the route is the same shape (a dump, a new Postgres service of the newer major, a restore into it, then brain pointed at the new service); the{" "}
        <a href={brainOps} className={link} target="_blank" rel="noopener noreferrer">
          ops/backup
        </a>{" "}
        job has the dump (with a Railway recipe) and its restore commands. The Railway steps were not run for this page.
      </p>

      <h2 id="check-my-setup">Check my setup</h2>
      <p>
        When something does not work, start here. In the Admin console open <strong>Check my setup</strong> (on your install, <C>/admin/settings/diagnostics</C>) and press <strong>Run checks</strong>. The server tests itself from the inside, in parallel, and answers one line for each: fine, look at this, broken, or not checked, with what it found and what to do, and a link to the page that fixes it.
      </p>
      <ul>
        <li>
          <strong>Database</strong> and <strong>background jobs</strong>: Postgres answers, and every loop of the scheduler (publishing, replies, mail, clean-up) ran on time. A loop that went quiet is named, with when it last ran.
        </li>
        <li>
          <strong>Email</strong>: whether mail goes out, with a <strong>Send test email</strong> button that mails you. <strong>Media storage</strong>: writes, reads and deletes one small test file in your disk or bucket.
        </li>
        <li>
          <strong>Public addresses</strong>: <C>WEB_URL</C> and <C>BRAIN_URL</C> against the address your browser used, and against <C>CORS_ORIGINS</C>. <strong>Webhooks from the internet</strong>: the server makes one signed call to its own public <C>BRAIN_URL</C> (and to nothing else), so a wrong address, a proxy that sends the path to another service or a blocked POST shows up. A call from the server itself cannot rule out a firewall that only blocks other networks, so for that open your API address with <C>/health</C> added from another computer.
        </li>
        <li>
          <strong>Clock</strong>: this server&apos;s time against the database and the public address (sign-in links and signed webhooks fail when clocks differ by minutes). <strong>Version</strong>, and whether the update check found a newer release. <strong>Saved settings in use</strong>: settings you saved that wait for a restart. <strong>Database backup</strong>: the age of the newest backup, when the backup job above reports one.
        </li>
      </ul>
      <p>
        It changes nothing except that one test file, and it never shows a password, key or environment value. Only site admins can run it. It needs release <C>v0.6.0</C> or newer; on an older one the page is missing.
      </p>

      <h2 id="logs">Logs and health</h2>
      <ul>
        <li>
          Logs: <C>docker compose logs -f --tail 100 brain</C> (and <C>web</C>, <C>postgres</C>). <C>docker compose ps</C> shows what is running. On Railway, open the service and read its deployment log. Set <C>RUST_LOG=debug</C> in <C>.env</C> and run <C>docker compose up -d</C> for more detail, and back to <C>info</C> afterwards.
        </li>
        <li>
          Health: <C>curl http://127.0.0.1:8080/health</C> (or your API address) answers <C>{`{"status":"ok"}`}</C> when brain can reach its database. Point an uptime monitor at it. Both brain and web have a health check in compose, shown by <C>docker compose ps</C>; brain&apos;s is <C>brain-laravel --health</C>, which asks its own <C>/health</C> and exits 0 or 1 (the image has no curl), and web starts only once brain is healthy.
        </li>
        <li>
          No email set up yet (<C>MAIL_LOG=true</C>, the default of a new <C>.env</C>)? Sign-in links are written to brain&apos;s log, not sent: <C>{LOG_COMMAND}</C>. On Railway they are in the brain service&apos;s deployment log. Set up email in the Admin console (Email) to stop needing this, and remove <C>MAIL_LOG</C> from <C>.env</C> once it is saved. Since v0.5.0, brain starts with no mail set up anywhere: it logs one warning and sends no sign-in links (only <C>MAIL_LOG=true</C> puts them in the log). v0.4.1 and older releases refuse to start when <C>.env</C> has none of <C>RESEND_API_KEY</C>, <C>SMTP_URL</C> and <C>MAIL_LOG</C>, even if email is saved in the Admin console, so on those keep <C>MAIL_LOG=true</C>.
        </li>
      </ul>

      <h2 id="security">Security</h2>
      <ul>
        <li>
          <strong>Do not publish Postgres.</strong> The compose file does not map its port, and the other ports listen on <C>127.0.0.1</C> only. Keep it that way, and let your firewall allow only the ports of your reverse proxy (80 and 443).
        </li>
        <li>
          <strong>Keep <C>.env</C> private.</strong> It holds the database password and the encryption key. Never commit it, and run <C>chmod 600 .env</C>. The backup files hold your users&apos; data, so treat them the same way.
        </li>
        <li>
          <strong>One registrable domain, or one address.</strong> Give the app and the API hostnames on the same domain (<C>app.example.com</C> and <C>api.example.com</C>), or use single-address mode (<C>BRAIN_PROXY_URL</C>, see Install), or sign-in will not keep working.
        </li>
        <li>
          <strong>TLS through your proxy.</strong> Put Caddy, nginx or Traefik with a certificate in front, use <C>https</C> addresses for <C>WEB_URL</C> and <C>BRAIN_URL</C>, and set <C>TRUST_PROXY=true</C> only when brain can be reached through the proxy alone.
        </li>
        <li>
          <strong>Decide who can sign up.</strong> Set <C>OWNER_EMAIL</C> (compose requires it) and, for a private install, <C>REGISTRATION_DISABLED=true</C>. The Admin console, Settings, has the sign-up rules.
        </li>
        <li>
          <strong>Keep <C>ENCRYPTION_KEY</C></strong> and never change it: brain refuses to start on a different one, and a lost key makes every saved credential unreadable (see{" "}
          <a href="#encryption-key" className={link}>
            ENCRYPTION_KEY must never change
          </a>
          ).
        </li>
        <li>
          Update when releases say they fix a security issue, and report one you find as <C>SECURITY.md</C> in the{" "}
          <a href={repo} className={link} target="_blank" rel="noopener noreferrer">
            repository
          </a>{" "}
          describes.
        </li>
      </ul>

      <h2 id="front-door">What visitors see</h2>
      <p>
        Your install is not a copy of the SocialReins website. Open its address and <C>/</C> goes to the sign-in page, or into the app for someone who is already signed in. These stay: sign in and sign up, the app, the Admin console, these docs, <C>/status</C> (your own install&apos;s health), <C>/version</C>, and the Terms of Service, Privacy Policy and data deletion pages (the Terms and Privacy Policy are the hosted service&apos;s until you add your own addresses in the Admin console, under Server). The pages that sell or describe SocialReins Cloud answer 404: pricing, comparisons, guides, tools, the changelog, app status, the list of networks and each network&apos;s page. Your <C>robots.txt</C>, <C>sitemap.xml</C> and <C>llms.txt</C> list only what your install serves, at your own address, and its pages carry no socialreins.com canonical address or structured data.
      </p>
      <p>
        Nothing to set: any address that is not socialreins.com is a self-hosted install, including <C>localhost</C>, so this is how a new install looks from the first start. If the server cannot reach brain, nothing changes, because the choice is made from the address alone. <C>SOCIALREINS_EDITION</C> overrides it, and only for odd cases: <C>self-hosted</C> forces this on a name that ends in socialreins.com, and <C>cloud</C> shows the website&apos;s pages on a machine you use to work on the website itself. Railway&apos;s health check asks for <C>/</C> and still gets a 200.
      </p>

      <h2 id="telemetry">What your install sends out</h2>
      <p>
        Nothing is sent to SocialReins. There is no usage ping and no analytics of ours. Three optional things are off until you turn them on: Sentry error tracking, when you save a DSN in the Admin console (Settings, Error tracking and updates); the look for a new release, a switch on that same page, which makes one request a day from your API server to GitHub (<C>https://api.github.com/repos/socialreins/socialreins/releases/latest</C>) to read the newest release tag, and nothing else: only this one request, nothing about your install is sent, and nothing is requested while the switch is off; and Google Analytics, when you set <C>GA_MEASUREMENT_ID</C> in <C>.env</C> (it runs on the public marketing pages only, never in the signed-in app). The only outside calls are to the networks and providers you configure: the social networks you connect, your email provider (Resend or your SMTP server), your storage bucket, the AI provider, Stripe if you charge for plans, and Cloudflare Turnstile if you turn it on.
      </p>

      <h2 id="sizing">Sizing</h2>
      <p>
        What a small install uses, measured and not guessed. The numbers are from release <strong>v0.5.0</strong> (brain and web from <C>ghcr.io/socialreins/</C>, and the PostgreSQL 17.12 of the compose file), on a new <C>sh scripts/init.sh</C> and <C>docker compose up -d</C> on one machine: Docker in a VM with 5 GB of memory, arm64 images. They were read with <C>docker stats --no-stream</C> (every few seconds, so a spike between two readings is missed; it counts memory the processes hold, not the file cache) and <C>docker compose ps</C>. Memory is in MiB.
      </p>
      <div tabIndex={0} role="region" aria-label="Memory and CPU of the three containers" className="min-w-0 overflow-x-auto rounded-lg border border-ink/10 bg-paper">
        <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
          <thead>
            <tr>
              <th scope="col" className="border-b border-ink/10 p-3">Container</th>
              <th scope="col" className="border-b border-ink/10 p-3">First 3 minutes</th>
              <th scope="col" className="border-b border-ink/10 p-3">Idle, minutes 5 to 9</th>
              <th scope="col" className="border-b border-ink/10 p-3">After sign-up</th>
              <th scope="col" className="border-b border-ink/10 p-3">Peak in the burst</th>
              <th scope="col" className="border-b border-ink/10 p-3">Peak CPU in the burst</th>
            </tr>
          </thead>
          <tbody>
            {[
              ["postgres", "58 to 71", "76 to 81", "78", "81", "4% of one core"],
              ["brain", "11", "38", "38", "39", "7% of one core"],
              ["web", "75 to 96", "80 to 82", "80", "395", "136% of one core"],
              ["All three", "about 150 to 165", "about 195", "about 195", "about 515 (the three peaks added)", ""],
            ].map(([name, start, idle, signup, peak, cpu]) => (
              <tr key={name}>
                <th scope="row" className="border-b border-ink/10 p-3 align-top">{name}</th>
                <td className="border-b border-ink/10 p-3 align-top">{start}</td>
                <td className="border-b border-ink/10 p-3 align-top">{idle}</td>
                <td className="border-b border-ink/10 p-3 align-top">{signup}</td>
                <td className="border-b border-ink/10 p-3 align-top">{peak}</td>
                <td className="border-b border-ink/10 p-3 align-top">{cpu}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul>
        <li>
          <strong>Idle.</strong> Each container read between 0 and 4% of one core once it had started, and mostly 0. brain began at 11 MiB and had grown to 38 MiB by the fifth minute, where it stayed.
        </li>
        <li>
          <strong>After sign-up.</strong> Signing up the first user (the sign-in link taken from brain&apos;s log) moved no reading by more than 1 MiB.
        </li>
        <li>
          <strong>The burst.</strong> 200 calls to <C>/health</C> took about a second and all answered 200. Then 2,000 requests, ten at a time, mixing the signed-in pages, the docs and the API (all answered 200), took 7 seconds, about 285 a second. web did the work: it peaked at 395 MiB and about 1.4 cores, then fell back to 87 MiB. brain and Postgres hardly moved.
        </li>
        <li>
          <strong>Disk.</strong> The images take 279 MB (brain), 342 MB (web) and 696 MB (Postgres), 1.3 GB together. The Postgres volume was 54 MB after the first start and 69 to 71 MB after the sign-up and the burst: the database itself is 13 MB with its 110 tables, and the rest is Postgres&apos;s own files, which include its write-ahead log. The media volume was empty.
        </li>
      </ul>
      <p>
        <strong>Read these as idle and light-load numbers,</strong> from one machine and about ten minutes of running. They do not cover connected accounts and real publishing, uploads and video, a database with real content, AI calls, many people at once for long, or amd64 hardware, and memory over days. Railway&apos;s own service metrics show the same figures for the Railway install, which was not measured here.
      </p>
      <p>
        <strong>A place to start.</strong> For a small team, 1 vCPU and 1 GB of memory is a reasonable first size. The idle total is about 195 MiB, and the three peaks of a burst far busier than a few people clicking around add up to about 515 MiB, which leaves room for the system itself. The tests did not run on a machine that small, and web used about 1.4 cores in the burst, so on one vCPU a burst like that is slower, not out of memory. Give it disk for about 1.4 GB of images and a new database, plus your media, your backups, and the old release images that stay after each update (<C>docker image prune -a</C> removes every image no container uses). Beyond that, size from your own use: put the server on a plan you can resize, watch <C>docker stats</C> for a week and add memory when the readings tell you to.
      </p>
    </>
  );
}

const bodies: Record<Guide, (props: { mode: Mode; own?: boolean }) => ReactNode> = {
  start: Start,
  use: Use,
  comments: Comments,
  inbox: Inbox,
  networks: Networks,
  ai: Ai,
  apps: Apps,
  operate: Operate,
};

// The self-hosted / cloud switcher: the same guide in the other version.
function Switcher({ mode, guide }: { mode: Mode; guide: Guide }) {
  return (
    <nav aria-label="Version" className="inline-flex justify-self-start rounded-full border-2 border-ink bg-paper p-1 text-sm font-bold">
      {docModes.map((m) => (
        <Link
          key={m}
          href={m === "cloud" && guide === "operate" ? docPath("cloud", "start") : docPath(m, guide)}
          aria-current={m === mode ? "page" : undefined}
          className={`rounded-full px-4 py-1.5 ${m === mode ? "bg-ink text-paper" : "hover:text-signal-deep"}`}
        >
          {modes[m].name}
        </Link>
      ))}
    </nav>
  );
}

/** The text of one guide without the page around it (the header and footer are server components). */
export function DocBody({ mode, guide, own = false }: { mode: Mode; guide: Guide; own?: boolean }) {
  const Body = bodies[guide];
  return <Body mode={mode} own={own} />;
}

export async function DocPage({ mode, guide }: { mode: Mode; guide: Guide }) {
  // On a self-hosted install the links to Cloud's website pages leave the site (components/hosted-link.tsx).
  const own = await isSelfHosted();
  return (
    <main className={sitePage}>
      <SiteHeader />
      <JsonLd
        data={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Docs", path: "/docs" },
          { name: modes[mode].name, path: `/docs/${mode}` },
          ...(guide === "start" ? [] : [{ name: docTitles[guide][mode], path: docPath(mode, guide) }]),
        ])}
      />
      <div className="grid gap-8 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-12">
        <aside className="grid content-start gap-5">
          <Switcher mode={mode} guide={guide} />
          <nav aria-label="Docs">
            <ul className="grid gap-1">
              {docGuides(mode).map((g) => (
                <li key={g}>
                  <Link
                    href={docPath(mode, g)}
                    aria-current={g === guide ? "page" : undefined}
                    className={`block rounded-lg px-3 py-1.5 ${g === guide ? "bg-ink/5 font-bold" : "text-ink-soft hover:text-ink"}`}
                  >
                    {short[g][mode]}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
        <article className="grid min-w-0 max-w-3xl content-start gap-6">
          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-bold tracking-wide text-ink-soft uppercase">
                <Link href="/docs" className="hover:text-signal-deep">
                  Docs
                </Link>{" "}
                / {modes[mode].name}
              </p>
              <DocActions path={docPath(mode, guide)} prompt={agentPrompt(docPath(mode, guide))} />
            </div>
            <h1 className="font-display text-4xl font-extrabold tracking-tight">{docTitles[guide][mode]}</h1>
          </div>
          {mode === "cloud" && <CloudNotice own={own} />}
          <div className="legal grid min-w-0 gap-4 leading-relaxed">
            <DocBody mode={mode} guide={guide} own={own} />
          </div>
        </article>
      </div>
      <SiteFooter className="border-t border-ink/10 pt-6" />
    </main>
  );
}
