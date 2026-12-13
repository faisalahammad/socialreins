import type { ReactNode } from "react";
import NextLink from "next/link";
import { SOCIAL_APPS_PATH } from "@/lib/admin";

// A link to the admin console's Social apps page. The admin console is not under a team, so this is a plain link, kept in its
// own file so that components/connections.tsx (whose links are all team links) imports no `next/link`.
export function SocialAppsLink({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <NextLink href={SOCIAL_APPS_PATH} className={className}>
      {children}
    </NextLink>
  );
}
