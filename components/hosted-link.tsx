import Link from "next/link";
import type { ReactNode } from "react";
import { SITE_URL } from "@/lib/seo";

// A link from a docs page to a page of the Cloud website (/app-status, /changelog, /pricing, the waitlist). On Cloud it is the ordinary link.
// A self-hosted install does not serve those pages (lib/edition.ts), so there the same link goes to the page on socialreins.com, in a new tab:
// the guide still reads whole, and nothing on the install points at a 404. `own` is true on a self-hosted install; the docs page passes it down
// (components/docs.tsx), since a docs body is also rendered without a request, by the tests.
export function HostedLink({ own, href, className, children }: { own: boolean; href: string; className?: string; children: ReactNode }) {
  if (!own) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href={`${SITE_URL}${href}`} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}
