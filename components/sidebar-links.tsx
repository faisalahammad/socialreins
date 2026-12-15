"use client";

import Link from "next/link";
import { TeamLink } from "@/components/team-link";
import { Icon, type IconName } from "@/components/ui";

// Two links under Install app and above the account, in the sidebar and in the phone menu (it is the same element):
// the admin console (for a site admin; inside it, the way back to the app) and the public landing page.
// Neither is a page of the nav, so neither is ever marked as the current page.
// Same height, shape and icon size as Install app; on a phone a 44px target. On the icon rail the name is the
// tooltip (data-tip) and stays as text for assistive technology.
export function SidebarLinks({ collapsed, admin, isAdmin }: { collapsed: boolean; admin: boolean; isAdmin: boolean }) {
  const cls = `app-nav-link flex h-8 items-center gap-2.5 rounded-md px-2.5 font-medium text-[var(--nav)] hover:bg-ink/[0.05] hover:text-ink max-md:min-h-11 ${collapsed ? "md:justify-center" : ""}`;
  const body = (label: string, icon: IconName) => (
    <>
      <Icon name={icon} className="size-4 text-[var(--faint)]" />
      <span className={collapsed ? "md:sr-only" : ""}>{label}</span>
    </>
  );
  return (
    <ul className="grid gap-0.5">
      {isAdmin && (
        <li>
          {/* Both go through TeamLink: /admin stays as it is, and /home is the team on screen's home, like the admin bar's link. */}
          <TeamLink href={admin ? "/home" : "/admin"} data-tip={collapsed ? (admin ? "Back to the app" : "Admin console") : undefined} className={cls}>
            {admin ? body("Back to the app", "left") : body("Admin console", "admin")}
          </TeamLink>
        </li>
      )}
      <li>
        <Link href="/" data-tip={collapsed ? "Home page" : undefined} className={cls}>
          {body("Home page", "globe")}
        </Link>
      </li>
    </ul>
  );
}
