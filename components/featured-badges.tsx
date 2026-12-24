import { type Badge, FeaturedBadgeLink } from "@/components/featured-badge-link";

// Directory badges the listings ask for, hotlinked so each site can verify them. Keep the img src and href as the directory gave them.
// A badge whose image the directory refuses to serve to other sites hides itself (featured-badge-link.tsx).
export const badges: Badge[] = [
  { href: "https://twelve.tools", src: "https://twelve.tools/badge0-white.svg", alt: "Featured on Twelve Tools", w: 148, h: 40 },
  {
    href: "https://startupfa.me/s/socialreins?utm_source=socialreins.com",
    src: "https://startupfa.me/badges/featured-badge-small.webp",
    alt: "SocialReins - Featured on Startup Fame",
    w: 224,
    h: 36,
  },
  { href: "https://turbo0.com/item/socialreins", src: "https://img.turbo0.com/badge-listed-light.svg", alt: "Listed on Turbo0", w: 0, h: 54 },
  { href: "https://shiporsleep.com/", src: "https://shiporsleep.com/badges/listed-on-shiporsleep.svg", alt: "Listed on ShipOrSleep", w: 190, h: 56 },
  { href: "https://launchstag.com", src: "https://launchstag.com/badge-light.svg", alt: "Featured on Launchstag", w: 198, h: 62 },
  { href: "https://nicklaunches.com/products/socialreins/", src: "https://nicklaunches.com/badges/featured.png", alt: "SocialReins on Nick Launches", w: 244, h: 56 },
  {
    href: "https://auraplusplus.com/projects/socialreins",
    src: "https://auraplusplus.com/images/badges/featured-on-light.svg",
    alt: "Featured on Aura++",
    w: 150,
    h: 44,
  },
  {
    href: "https://useneedle.net/directory/socialreins",
    src: "https://api.useneedle.net/api/directory/badges/socialreins.svg",
    alt: "Listed on Needle Directory",
    w: 0,
    h: 44,
  },
  {
    href: "https://submitforbacklinks.com/badge/tC3H7RbduB04yWhWNv-2y9Rs?ref=badge",
    src: "https://submitforbacklinks.com/api/badge/tC3H7RbduB04yWhWNv-2y9Rs.svg?variant=verified&theme=dark",
    alt: "SocialReins, Verified on SubmitForBacklinks",
    w: 220,
    h: 48,
    token: "tC3H7RbduB04yWhWNv-2y9Rs",
  },
  {
    href: "https://found.joinvalley.co/p/socialreins",
    src: "https://found.joinvalley.co/badge/socialreins.svg?style=featured&theme=light",
    alt: "Featured on Found by Valley",
    w: 220,
    h: 54,
    title: "Found by Valley",
  },
  { href: "https://peerpush.com/p/socialreins-zvvd", src: "https://peerpush.com/p/socialreins-zvvd/badge.png", alt: "SocialReins on PeerPush", w: 230, h: 65 },
  {
    href: "https://launchigniter.com/product/socialreins?ref=badge-socialreins",
    src: "https://launchigniter.com/api/badge/socialreins?theme=light",
    alt: "Featured on LaunchIgniter",
    w: 212,
    h: 55,
  },
  {
    href: "https://huzzler.so/products/DXcOyDRZd4/socialreins-com?utm_source=huzzler_product_website&utm_medium=badge&utm_campaign=free_listing",
    src: "https://huzzler.so/assets/images/embeddable-badges/featured-light.png",
    alt: "Huzzler Embed Badge",
    w: 159,
    h: 55,
    // The SEO link policy (2026-12-09): this link is never followed.
    rel: "nofollow noopener noreferrer",
  },
  {
    href: "https://www.opensourcealternatives.to",
    src: "https://www.opensourcealternatives.to/badge-osa.svg",
    alt: "As seen on Open Source Alternatives",
    w: 378,
    h: 28,
    // The SEO link policy (2026-12-09): this link is never followed.
    rel: "nofollow noopener",
  },
];

// Hype Star asks for its own markup, classes and size included, so it is not one of the entries above. Only the copy leaves the tab order.
function HypeStarBadge({ copy }: { copy?: boolean }) {
  return (
    <a className="hypestar-badge hypestar-badge--auto" data-hypestar-theme="auto" href="https://hypestar.org/?utm_source=supporter_badge&utm_medium=referral&utm_campaign=hype_star_badge" target="_blank" rel="noopener nofollow" tabIndex={copy ? -1 : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="hypestar-badge__image" src="https://hypestar.org/badges/support-hype-star-auto-v2.svg" alt="Verified" width="140" height="24" loading="lazy" decoding="async" />
    </a>
  );
}

// The second group is a copy for a seamless loop: hidden from assistive tech and the tab order. See .featured-slider in globals.css.
function Group({ copy }: { copy?: boolean }) {
  return (
    <div className="featured-group" aria-hidden={copy || undefined}>
      {badges.map((b) => (
        <FeaturedBadgeLink key={b.href} badge={b} copy={copy} />
      ))}
      <HypeStarBadge copy={copy} />
    </div>
  );
}

export function FeaturedBadges() {
  return (
    <section className="featured-slider" aria-label="Featured on directory sites">
      <div className="featured-track">
        <Group />
        <Group copy />
      </div>
    </section>
  );
}
