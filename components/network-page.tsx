import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader, sitePage } from "@/components/site-header";
import { feature } from "@/lib/features";
import { beyondPosting, network, networks } from "@/lib/networks";
import { breadcrumbSchema, pageMetadata } from "@/lib/seo";

// One public page per network: app/<slug>/page.tsx is two lines that call these with its slug.
export function networkMetadata(slug: string): Metadata {
  const n = network(slug)!;
  return pageMetadata(`/${n.slug}`);
}

const link = "font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep";

export function NetworkPage({ slug }: { slug: string }) {
  const n = network(slug)!;
  const more = beyondPosting(n.slug, n.name, (f) => {
    const state = feature(f)?.support[n.slug] ?? "Not yet";
    return state === "Yes" ? "Yes." : `${state}.`;
  });
  return (
    <main className={sitePage}>
      <SiteHeader />
      <JsonLd
        data={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Social media", path: "/socials" },
          { name: n.name, path: `/${n.slug}` },
        ])}
      />
      <div className="grid w-full gap-8">
      <div className="grid gap-2">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">What you can post to {n.name}</h1>
        <p className="text-ink-soft">
          What SocialReins publishes to {n.account} today, with the limits {n.name} sets.
        </p>
      </div>

      <div className="min-w-0 overflow-x-auto rounded-lg border border-ink/10 bg-paper">
        <table className="w-full border-collapse text-left text-[0.95rem] leading-snug">
          <thead>
            <tr>
              <th scope="col" className="px-3 py-3 font-display font-extrabold">
                Post type
              </th>
              <th scope="col" className="px-3 py-3 font-display font-extrabold">
                On {n.name}
              </th>
            </tr>
          </thead>
          <tbody>
            {n.rows.map(([type, value]) => (
              <tr key={type}>
                <th scope="row" className="w-2/5 border-t border-r border-ink/10 px-3 py-2.5 align-top font-bold">
                  {type}
                </th>
                <td className={`border-t border-ink/10 px-3 py-2.5 align-top ${value.startsWith("Yes") ? "font-semibold" : "text-ink-soft"}`}>
                  {value}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="min-w-0 overflow-x-auto rounded-lg border border-ink/10 bg-paper">
        <table className="w-full border-collapse text-left text-[0.95rem] leading-snug">
          <thead>
            <tr>
              <th scope="col" className="px-3 py-3 font-display font-extrabold">
                Beyond posting
              </th>
              <th scope="col" className="px-3 py-3 font-display font-extrabold">
                Supported
              </th>
            </tr>
          </thead>
          <tbody>
            {more.map(([what, value]) => (
              <tr key={what}>
                <th scope="row" className="w-2/5 border-t border-r border-ink/10 px-3 py-2.5 align-top font-bold">
                  {what}
                </th>
                <td className={`border-t border-ink/10 px-3 py-2.5 align-top ${value.startsWith("Yes") || value.startsWith("In testing") ? "font-semibold" : "text-ink-soft"}`}>
                  {value}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="legal grid max-w-3xl gap-4 leading-relaxed">
        {n.sections.map((s) => (
          <section key={s.heading} className="grid gap-4">
            <h2>{s.heading}</h2>
            {s.text && <p>{s.text}</p>}
            {s.bullets && (
              <ul>
                {s.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
        <p>
          See every network side by side on{" "}
          <Link href="/post-types" className={link}>
            What you can post where
          </Link>
          , check a post against this network&apos;s limit with the{" "}
          <Link href={`/tools/${n.slug}-character-counter`} className={link}>
            {n.name} character counter
          </Link>
          , and everything else SocialReins does on{" "}
          <Link href="/features" className={link}>
            Features
          </Link>
          .
        </p>
        <p>
          Has {n.name} approved SocialReins? See the{" "}
          <Link href="/app-status" className={link}>
            app status
          </Link>
          .
        </p>
        <nav aria-label="Other networks">
          <ul className="!flex !list-none flex-wrap !gap-x-4 !gap-y-1 !pl-0">
            {networks
              .filter((o) => o.slug !== n.slug)
              .map((o) => (
                <li key={o.slug}>
                  <Link href={`/${o.slug}`} className={link}>
                    {o.name}
                  </Link>
                </li>
              ))}
          </ul>
        </nav>
      </div>
      </div>
      <SiteFooter className="border-t border-ink/10 pt-6" />
    </main>
  );
}
