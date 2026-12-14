import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader, sitePage } from "@/components/site-header";
import { changes } from "@/lib/changelog";
import { longDate } from "@/lib/guides";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata("/changelog");

const link = "font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep";

export default function Changelog() {
  return (
    <main className={sitePage}>
      <SiteHeader />
      <div className="grid w-full gap-8">
        <div className="grid max-w-2xl gap-2">
          <h1 className="font-display text-4xl font-extrabold tracking-tight">Changelog</h1>
          <p className="text-ink-soft">
            What changed in SocialReins, newest first. The current release is on{" "}
            <a href="https://github.com/socialreins/socialreins/releases" className={link} rel="noopener">
              GitHub
            </a>
            . Features on Threads, X and YouTube, and an Instagram story reply or story mention, are in testing where the entry says so, as the{" "}
            <Link href="/features" className={link}>
              features page
            </Link>{" "}
            does. The{" "}
            <Link href="/app-status" className={link}>
              app status page
            </Link>{" "}
            says what each network has approved.
          </p>
        </div>
        <ol className="grid max-w-2xl gap-8">
          {changes.map((c) => (
            <li key={c.date + c.title} className="grid gap-1.5 border-t border-ink/10 pt-5">
              <time dateTime={c.date} className="text-sm font-bold text-ink-soft">
                {longDate(c.date)}
              </time>
              <h2 className="font-display text-xl font-extrabold tracking-tight">{c.title}</h2>
              <p className="leading-relaxed">{c.body}</p>
              {c.link && (
                <p>
                  <Link href={c.link.href} className={link}>
                    {c.link.label}
                  </Link>
                </p>
              )}
            </li>
          ))}
        </ol>
      </div>
      <SiteFooter className="border-t border-ink/10 pt-6" />
    </main>
  );
}
