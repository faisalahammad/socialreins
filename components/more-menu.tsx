import Link from "next/link";
import { Menu } from "@/components/menu";

const items = [
  { href: "/docs", name: "Docs", short: "Guides, self-hosting and the API" },
  { href: "/app-status", name: "App status", short: "What each network has approved" },
  { href: "/contact", name: "Contact", short: "Ask us anything" },
];

// The header's "More" menu: the pages that are not what you came to buy, so Docs and Contact do not crowd the bar.
export function MoreMenu({ className }: { className: string }) {
  return (
    <Menu summary="More" className={className}>
      {items.map((i) => (
        <li key={i.href}>
          <Link href={i.href} className="grid rounded-lg px-2.5 py-2 hover:bg-ink/5">
            <span className="font-bold">{i.name}</span>
            <span className="text-sm text-ink-soft">{i.short}</span>
          </Link>
        </li>
      ))}
    </Menu>
  );
}
