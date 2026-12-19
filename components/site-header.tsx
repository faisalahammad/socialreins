import Link from "next/link";
import { AiAgentsMenu } from "@/components/ai-agents-menu";
import { FeaturesMenu, featureItems } from "@/components/features-menu";
import { aiAgents, AI_AGENTS_PATH } from "@/lib/ai-agents";
import { GitHubStars } from "@/components/github-link";
import { LogoMark } from "@/components/logo";
import { MoreMenu } from "@/components/more-menu";
import { PhoneGroup, PhoneLink } from "@/components/phone-menu";
import { isSelfHosted } from "@/lib/edition-server";
import { SessionActions } from "@/components/session-link";
import { NetworkRows, SocialsMenu } from "@/components/socials-menu";

const button = "inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full bg-ink px-3.5 py-1.5 text-sm font-bold text-paper hover:bg-signal-deep sm:px-4 sm:text-base";
const navLink = "whitespace-nowrap font-bold underline-offset-4 hover:text-signal-deep hover:underline";

// Every public page sits in this one column, so the menu bar and the left edge never move between pages.
export const sitePage = "mx-auto grid w-full max-w-6xl gap-8 px-5 pt-6 pb-12 sm:px-8";

// What a phone's menu button opens: the bar's menus as two groups that open in place, then the plain pages.
function PhoneItems() {
  return (
    <>
      <PhoneGroup name="Features">
        {featureItems
          .filter((i) => i.href !== "/pricing")
          .map((i) => (
          <PhoneLink key={i.href} href={i.href}>
            {i.name}
          </PhoneLink>
        ))}
      </PhoneGroup>
      <PhoneGroup name="Socials">
        <PhoneLink href="/socials">All social media</PhoneLink>
        <NetworkRows />
        <PhoneLink href="/post-types">Compare all networks</PhoneLink>
      </PhoneGroup>
      <PhoneGroup name="AI agents">
        <PhoneLink href={AI_AGENTS_PATH}>All AI agents</PhoneLink>
        {aiAgents.map((a) => (
          <PhoneLink key={a.slug} href={`${AI_AGENTS_PATH}/${a.slug}`}>
            {a.name}
          </PhoneLink>
        ))}
      </PhoneGroup>
      <PhoneLink href="/pricing">Pricing</PhoneLink>
      <PhoneLink href="/docs">Docs</PhoneLink>
      <PhoneLink href="/app-status">App status</PhoneLink>
      <PhoneLink href="/contact">Contact</PhoneLink>
    </>
  );
}

// The one menu bar for every public page: the mark on the left with the GitHub star beside it, the menus (Features, Socials, AI Agents,
// Pricing, More) centred, and the account on the right. From a tablet up it is three columns so the menus sit in the middle;
// on a phone it is one row: the mark, the GitHub star, the Get started button and a menu button that holds everything else. `relative` because an open menu panel spans it on a phone.
export async function SiteHeader({ className = "" }: { className?: string }) {
  if (await isSelfHosted()) return <SelfHostedHeader className={className} />;
  return (
    <header className={`relative flex items-center gap-x-5 max-[359px]:gap-x-2 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:gap-x-8 ${className}`}>
      <div className="flex items-center gap-4 justify-self-start">
        <Link href="/" className="flex items-center gap-2.5 font-display text-xl font-extrabold tracking-tight">
          <LogoMark className="size-9 max-[359px]:size-8" />
          {/* On a phone the mark alone leaves room for the star, Get started and the menu button. */}
          <span className="max-sm:sr-only">SocialReins</span>
        </Link>
        <div className="max-lg:hidden">
          <GitHubStars className="rounded-full border-2 border-ink px-3 py-1.5 hover:bg-ink hover:text-paper" />
        </div>
      </div>
      <nav aria-label="Site" className="flex items-center max-sm:hidden gap-5 max-[359px]:gap-2 max-[359px]:text-sm sm:gap-6">
        <FeaturesMenu className={navLink} />
        {/* No room below a laptop: the Features menu lists the networks there instead. */}
        <div className="max-lg:hidden">
          <SocialsMenu className={navLink} />
        </div>
        {/* No room below a wide screen: the Features menu lists the AI agents there instead. */}
        <div className="max-xl:hidden">
          <AiAgentsMenu className={navLink} />
        </div>
        {/* No room below a tablet: the Features menu lists Pricing there too. */}
        <Link href="/pricing" className={`${navLink} max-md:hidden`}>
          Pricing
        </Link>
        {/* No room below 400px: the footer links to Docs and Contact. */}
        <div className="max-[399px]:hidden">
          <MoreMenu className={navLink} />
        </div>
      </nav>
      <div className="ml-auto flex items-center justify-end gap-2 sm:ml-0 sm:justify-self-end sm:gap-5">
        <div className="sm:hidden">
          {/* The star total goes first on the narrowest phones: 320px has no room for it beside Get started and the menu button. */}
          <GitHubStars countClass="max-[359px]:hidden" className="min-h-10 rounded-full border-2 border-ink px-2.5 hover:bg-ink hover:text-paper" />
        </div>
        <SessionActions linkClass={navLink} buttonClass={button} menu={<PhoneItems />} />
      </div>
    </header>
  );
}

// A self-hosted install has no marketing pages to link to (lib/edition.ts): the mark, the docs and the account.
function SelfHostedHeader({ className }: { className: string }) {
  return (
    <header className={`relative flex items-center gap-x-5 sm:gap-x-8 ${className}`}>
      <Link href="/" className="flex items-center gap-2.5 font-display text-xl font-extrabold tracking-tight">
        <LogoMark className="size-9 max-[359px]:size-8" />
        <span className="max-sm:sr-only">SocialReins</span>
      </Link>
      <nav aria-label="Site" className="flex items-center gap-5 max-sm:hidden">
        <Link href="/docs" className={navLink}>
          Docs
        </Link>
        <Link href="/contact" className={navLink}>
          Contact
        </Link>
      </nav>
      <div className="ml-auto flex items-center justify-end gap-2 sm:gap-5">
        <SessionActions
          linkClass={navLink}
          buttonClass={button}
          menu={
            <>
              <PhoneLink href="/docs">Docs</PhoneLink>
              <PhoneLink href="/contact">Contact</PhoneLink>
            </>
          }
        />
      </div>
    </header>
  );
}
