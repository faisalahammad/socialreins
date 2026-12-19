import Link from "next/link";
import { Menu } from "@/components/menu";
import { NetworkRows } from "@/components/socials-menu";
import { AI_AGENTS_PATH } from "@/lib/ai-agents";
import { features } from "@/lib/features";

export const featureItems = [{ href: "/features", name: "All features", short: "Everything SocialReins does today" },
  { href: "/tools", name: "Free tools", short: "Check a post's length, split a thread" }, { href: "/pricing", name: "Pricing", short: "Plans, what each includes and what it costs" },
  ...features.map((f) => ({ href: `/features/${f.slug}`, name: f.name, short: f.short }))];

// The header's "Features" menu. From a laptop up the networks have their own Social media menu beside it; below that there is no room for
// two menus, so the networks sit under the features here. It is taller than a phone screen, so the panel scrolls.
export function FeaturesMenu({ className }: { className: string }) {
  return (
    <Menu summary="Features" className={className} panel="max-h-[calc(100dvh-6rem)] overflow-y-auto sm:left-0 sm:right-auto sm:w-72">
      {featureItems.map((i) => (
        <li key={i.href}>
          <Link href={i.href} className="grid rounded-lg px-2.5 py-2 hover:bg-ink/5">
            <span className="font-bold">{i.name}</span>
            <span className="text-sm text-ink-soft">{i.short}</span>
          </Link>
        </li>
      ))}
      <li className="mt-1 border-t border-ink/10 pt-1 xl:hidden">
        <Link href={AI_AGENTS_PATH} className="grid rounded-lg px-2.5 py-2 hover:bg-ink/5">
          <span className="font-bold">AI agents</span>
          <span className="text-sm text-ink-soft">Connect ChatGPT, Claude, Cursor and more</span>
        </Link>
      </li>
      <li className="mt-1 border-t border-ink/10 pt-1 lg:hidden">
        <Link href="/socials" className="grid rounded-lg px-2.5 py-2 hover:bg-ink/5">
          <span className="font-bold">Social media</span>
          <span className="text-sm text-ink-soft">Every network you can post to</span>
        </Link>
        <ul className="grid gap-0.5">
          <NetworkRows />
          <li className="mt-1 border-t border-ink/10 pt-1">
            <Link href="/post-types" className="block rounded-lg px-2.5 py-1.5 text-sm text-ink-soft hover:bg-ink/5">
              Compare all networks
            </Link>
          </li>
        </ul>
      </li>
    </Menu>
  );
}
