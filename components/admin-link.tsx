import type { ReactNode } from "react";
import NextLink from "next/link";

// A link to a page of the admin console. The admin console is not under a team, so this is a plain link, kept in its own file so
// that components which link to team pages (and so import no `next/link`) can still point an admin to a settings page.
export function AdminLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <NextLink href={href} className={className}>
      {children}
    </NextLink>
  );
}
