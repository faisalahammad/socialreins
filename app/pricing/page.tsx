import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader, sitePage } from "@/components/site-header";
import { PricingPlans } from "@/components/pricing-plans";
import { questions } from "@/lib/pricing";
import { faqSchema, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata("/pricing");

const link = "font-bold underline decoration-signal decoration-2 underline-offset-4 hover:text-signal-deep";

export default function Pricing() {
  return (
    <main className={sitePage}>
      <SiteHeader />
      <JsonLd data={faqSchema(questions)} />
      <div className="grid w-full gap-10">
      <div className="grid max-w-2xl gap-2">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Pricing</h1>
        <p className="text-ink-soft">SocialReins Cloud, where we run everything for you, opens by invitation for now. Prices are in US dollars, and yearly is two months free. Or run SocialReins on your own server today, free.</p>
      </div>

      <PricingPlans />

      <div className="legal grid max-w-2xl gap-4 leading-relaxed">
        <h2>Questions</h2>
        <dl className="grid gap-4">
          {questions.map(([q, a]) => (
            <div key={q} className="grid gap-1">
              <dt className="font-bold">{q}</dt>
              <dd>{a}</dd>
            </div>
          ))}
        </dl>
        <p>
          See <Link href="/post-types" className={link}>what you can post where</Link> and{" "}
          <Link href="/compare" className={link}>how SocialReins compares</Link> with other tools.
        </p>
      </div>
      </div>
      <SiteFooter className="border-t border-ink/10 pt-6" />
    </main>
  );
}
