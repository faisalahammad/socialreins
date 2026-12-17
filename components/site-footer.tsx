import Link from "next/link";
import { CookieSettings } from "@/components/cookie-settings";
import { FeaturedBadges } from "@/components/featured-badges";
import { LegalLink } from "@/components/legal-links";
import { LogoMark } from "@/components/logo";
import { isSelfHosted } from "@/lib/edition-server";

// The year the service first went public; a fixed year, as a page cannot read the clock while it is built.
const YEAR = 2026;
const repo = "https://github.com/socialreins/socialreins";

const footerText = "inline-flex items-center font-medium text-ink underline-offset-4 hover:text-signal-deep hover:underline";
const footerLink = `${footerText} min-h-8`;
// A button is a control a thumb aims at, so it keeps the full 44 px.
const footerButton = `${footerText} min-h-11`;

type Item = { href: string; name: string; external?: boolean };

// Three columns, so the footer reads as groups and not as one long row of links.
const columns: { title: string; items: Item[] }[] = [
  {
    title: "Product",
    items: [
      { href: "/features", name: "Features" },
      { href: "/pricing", name: "Pricing" },
      { href: "/post-types", name: "Post types" },
      { href: "/tools", name: "Tools" },
      { href: "/compare", name: "Compare" },
      { href: "/changelog", name: "Changelog" },
    ],
  },
  {
    title: "Resources",
    items: [
      { href: "/docs", name: "Docs" },
      { href: "/guides", name: "Guides" },
      { href: "/status", name: "Status" },
      { href: "/app-status", name: "App status" },
      { href: "/contact", name: "Contact" },
      { href: repo, name: "SocialReins on GitHub", external: true },
      { href: "https://github.com/sponsors/HarunRRayhan", name: "Sponsor", external: true },
    ],
  },
];

// What a self-hosted install links to: the docs, its own status and contact form, and the source. No marketing page, no Sponsor.
const selfHostedColumns: { title: string; items: Item[] }[] = [
  {
    title: "Resources",
    items: [
      { href: "/docs", name: "Docs" },
      { href: "/status", name: "Status" },
      { href: "/contact", name: "Contact" },
      { href: repo, name: "SocialReins on GitHub", external: true },
    ],
  },
];

// The one footer for every public page: the mark, three groups of links, then the copyright line.
// `badges` adds the directory badges, which only the home page carries.
export async function SiteFooter({ className = "", badges = false }: { className?: string; badges?: boolean }) {
  // A self-hosted install links to the pages it serves only, and is not run by Binary Labs (lib/edition.ts).
  const own = await isSelfHosted();
  return (
    <footer className={`grid min-w-0 gap-8 text-ink-soft ${className}`}>
      <div className={`grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 ${own ? "lg:grid-cols-[1.6fr_1fr_1fr]" : "lg:grid-cols-[1.6fr_1fr_1fr_1fr]"}`}>
        <div className="col-span-full grid content-start gap-3 lg:col-span-1">
          <span className="flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-ink">
            <LogoMark className="size-8" />
            SocialReins
          </span>
          <p className="max-w-[18rem]">Every social account, one set of reins.</p>
          {badges && !own && (
            <div className="min-w-0 pt-2">
              <FeaturedBadges />
            </div>
          )}
        </div>
        {(own ? selfHostedColumns : columns).map((c) => (
          <FooterColumn key={c.title} title={c.title}>
            {c.items.map((i) => (
              <li key={i.href}>
                {i.external ? (
                  <a href={i.href} target="_blank" rel="noopener noreferrer" className={footerLink}>
                    {i.name}
                  </a>
                ) : (
                  <Link href={i.href} className={footerLink}>
                    {i.name}
                  </Link>
                )}
              </li>
            ))}
          </FooterColumn>
        ))}
        <FooterColumn title="Legal">
          <li>
            <LegalLink kind="privacy" className={footerLink}>
              Privacy
            </LegalLink>
          </li>
          <li>
            <LegalLink kind="terms" className={footerLink}>
              Terms
            </LegalLink>
          </li>
          <li>
            <CookieSettings className={footerButton} />
          </li>
        </FooterColumn>
      </div>
      <p className="border-t border-ink/10 pt-5 text-sm">
        {own
          ? `© ${YEAR} Binary Labs LLC. SocialReins is open-source software from Binary Labs LLC, built with Bytech. This server is run by its own operator.`
          : `© ${YEAR} Binary Labs LLC. SocialReins is run by Binary Labs LLC and built with Bytech.`}
      </p>
    </footer>
  );
}

// A titled list. The title labels the list for a screen reader; it is not a heading, so it adds nothing to a page's outline.
function FooterColumn({ title, children }: { title: string; children: React.ReactNode }) {
  const id = `footer-${title.toLowerCase()}`;
  return (
    <div className="grid content-start gap-2">
      <p id={id} className="text-sm font-bold tracking-wide text-ink-soft uppercase">
        {title}
      </p>
      <ul aria-labelledby={id} className="grid">
        {children}
      </ul>
    </div>
  );
}
