import Link from "next/link";
import { Menu } from "@/components/menu";
import { PlatformIcon, publicPlatforms as platforms } from "@/components/platform-icons";

// One row for every network that has its own page, with its icon. The Socials menu and the phone's Features menu both list them.
export function NetworkRows() {
  return platforms.map((p) => (
    <li key={p.id}>
      <Link href={`/${p.id}`} className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 font-bold hover:bg-ink/5">
        <span className="grid size-6 shrink-0 place-items-center" style={{ color: p.color }}>
          <PlatformIcon platform={p} className="size-4" />
        </span>
        {p.name}
      </Link>
    </li>
  ));
}

// The header's "Socials" menu: every network, in two columns. Below a laptop there is no room for it on the bar, so the Features menu carries the same list.
export function SocialsMenu({ className }: { className: string }) {
  return (
    <Menu summary="Socials" className={className} panel="max-h-[calc(100dvh-6rem)] overflow-y-auto sm:left-0 sm:right-auto sm:w-[26rem] sm:grid-cols-2">
      <li className="sm:col-span-2">
        <Link href="/socials" className="grid rounded-lg px-2.5 py-2 hover:bg-ink/5">
          <span className="font-bold">All social media</span>
          <span className="text-sm text-ink-soft">Every network you can post to</span>
        </Link>
      </li>
      <NetworkRows />
      <li className="mt-1 border-t border-ink/10 pt-1 sm:col-span-2">
        <Link href="/post-types" className="block rounded-lg px-2.5 py-1.5 text-sm text-ink-soft hover:bg-ink/5">
          Compare all networks
        </Link>
      </li>
    </Menu>
  );
}
