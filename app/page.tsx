import type { Metadata } from "next";
import Link from "next/link";
import { DemoClip } from "@/components/demo-clip";
import { GitHubLink } from "@/components/github-link";
import { PlatformIcon, hasPublicPage, landingPlatforms as platforms } from "@/components/platform-icons";
import { Reins } from "@/components/reins";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { WaitlistForm } from "@/components/waitlist-form";
import { groups } from "@/lib/features";
import { pageMetadata } from "@/lib/seo";

const headerLink = "whitespace-nowrap font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep";

// The seven feature groups of /features (lib/features.ts), one card each, then a card for the full list.
// `pill` replaces "Live now" where a group is not live on every network.
const features: { title: string; body: string; href: string; pill?: string }[] = [
  ...groups.map((g) => ({ title: g.name, body: g.summary, href: g.href ?? `/features#${g.id}`, pill: g.pill })),
  { title: "Every feature", body: "The full list, one line for each feature, with what is still in testing.", href: "/features", pill: "Full list" },
];

const compose = `git clone --recurse-submodules https://github.com/socialreins/socialreins
cd socialreins && sh scripts/init.sh   # writes .env: generated secrets, your email, the two addresses
docker compose up -d`;

export const metadata: Metadata = pageMetadata("/");

export default function Home() {
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <SiteHeader className="py-6" />

      <main>
        <section id="waitlist" className="grid items-center gap-12 pt-8 pb-14 md:grid-cols-[1.05fr_1fr] md:pt-16 md:pb-20">
          <div className="grid gap-6">
            <p className="flex flex-wrap gap-2 text-sm font-bold">
              <span className="rounded-full bg-ink px-3 py-1 text-paper">Open source</span>
              <span className="rounded-full border-2 border-ink px-3 py-0.5">Free to self-host</span>
              <span className="rounded-full border-2 border-signal-deep px-3 py-0.5 text-signal-deep">Cloud by invitation</span>
            </p>
            <h1 className="font-display text-[clamp(2.6rem,7vw,4.9rem)] leading-[0.95] font-extrabold tracking-[-0.03em]">
              Every social account, one set of reins.
            </h1>
            <p className="max-w-[34rem] text-lg text-ink-soft">
              SocialReins is an open-source social media manager. It publishes and schedules your posts to {platforms.length}{" "}
              platforms from one place, with a calendar, a queue and an approval step for your team, and pulls a post
              back from all of them when you need to. You can run it on your
              own server today, free. SocialReins Cloud, where we run it for you, is open by invitation: join the waitlist
              and we email you your invite.
            </p>
            <WaitlistForm />
            <p className="flex flex-wrap gap-x-6 gap-y-2">
              <Link href="/docs/self-hosted" className={headerLink}>
                Install it yourself
              </Link>
              <Link href="/docs" className={headerLink}>
                Read the docs
              </Link>
            </p>
          </div>
          <Reins />
        </section>

        <div className="pb-14 md:pb-20">
          <DemoClip heading="See Comments and Inbox in motion" />
        </div>

        <section aria-labelledby="platforms-title" className="border-y-2 border-ink/10 py-8">
          <h2 id="platforms-title" className="text-sm font-bold tracking-wide text-ink-soft uppercase">
            Works with
          </h2>
          <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 sm:flex sm:flex-wrap sm:justify-start sm:gap-x-10">
            {platforms.map((p) => {
              const tile = (
                <>
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-ink/10 bg-paper" style={{ color: p.color }}>
                    <PlatformIcon platform={p} className="size-5" />
                  </span>
                  <span className="underline decoration-transparent decoration-2 underline-offset-4 group-hover:decoration-signal">{p.name}</span>
                </>
              );
              return (
                <li key={p.id}>
                  {hasPublicPage(p.id) ? (
                    <Link href={`/${p.id}`} className="group flex items-center gap-2.5 font-display font-bold">
                      {tile}
                    </Link>
                  ) : (
                    <span className="flex items-center gap-2.5 font-display font-bold">{tile}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="features-title" className="py-14 md:py-20">
          <h2 id="features-title" className="font-display text-3xl font-extrabold tracking-tight md:text-4xl">
            What it does
          </h2>
          <dl className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f) => (
              <div key={f.title} className="rounded-3xl border border-ink/10 bg-paper p-6">
                <dt className="grid justify-items-start gap-3 font-display text-xl font-bold">
                  <span className="rounded-full bg-ink px-2.5 py-0.5 font-body text-xs font-bold text-paper">{f.pill ?? "Live now"}</span>
                  {f.title}
                </dt>
                <dd className="mt-2 text-ink-soft">{f.body}</dd>
                <dd className="mt-3">
                  <Link href={f.href} className={headerLink}>
                    Learn more<span className="sr-only"> about {f.title}</span>
                  </Link>
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section
          aria-labelledby="oss-title"
          className="on-ink -mx-5 grid gap-10 bg-ink px-5 py-14 text-paper sm:-mx-8 sm:px-8 md:grid-cols-2 md:items-center md:rounded-[2.5rem] md:px-14 md:py-16"
        >
          <div>
            <h2 id="oss-title" className="font-display text-3xl font-extrabold tracking-tight md:text-4xl">
              Run it yourself today, or wait for Cloud
            </h2>
            <p className="mt-4 max-w-[34rem] text-lg text-canvas">
              SocialReins is open source. A few commands start it on your own server with Postgres, free, with every
              feature, and every network is optional. SocialReins Cloud, where we run the servers for you, is open by
              invitation. Join the waitlist for an invite, and see <Link href="/pricing" className="font-bold underline decoration-signal decoration-2 underline-offset-4">pricing</Link>.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/docs/self-hosted" className="rounded-full bg-signal px-6 py-3 font-bold text-ink hover:bg-paper">
                Read the install guide
              </Link>
              <GitHubLink
                label="Star on GitHub"
                className="rounded-full border-2 border-paper px-6 py-3 font-bold hover:bg-paper hover:text-ink"
              />
              <a href="#waitlist" className="rounded-full border-2 border-paper px-6 py-3 font-bold hover:bg-paper hover:text-ink">
                Join the waitlist
              </a>
            </div>
          </div>
          <figure className="min-w-0">
            {/* A phone cannot show the commands whole, so the block scrolls: it takes focus to be reachable by keyboard. */}
            <pre
              tabIndex={0}
              role="region"
              aria-label="Install commands"
              className="overflow-x-auto rounded-2xl bg-paper/10 p-5 font-mono text-sm leading-relaxed"
            >
              <code>{compose}</code>
            </pre>
            <figcaption className="mt-3 text-sm text-canvas/80">
              Full steps in the{" "}
              <Link href="/docs/self-hosted" className="font-bold underline decoration-signal decoration-2 underline-offset-4">
                install guide
              </Link>
              .
            </figcaption>
          </figure>
        </section>
      </main>

      <SiteFooter className="py-10" badges />
    </div>
  );
}
