import type { Role } from "@/lib/auth";
import { manages } from "@/lib/teams";
import type { Command } from "@/lib/palette";

// The team's menus: each is one entry in the sidebar and owns its own sub-menu (the tabs of components/team-tabs.tsx),
// which lists only its own pages. Every tab is its own address, so a link or a mail opens one directly.
// manage: owners and admins only. owner: owners only. billing: only on a server that charges for plans (off on most self-hosted ones). A page opened by address says so itself when the role cannot change it.
// keywords: other names people look for the tab by, for the search box.
export type TeamTab = { href: string; label: string; manage?: true; owner?: true; billing?: true; keywords?: string };
export type TeamMenuId = "team" | "publishing" | "developers";
export type TeamMenu = { id: TeamMenuId; label: string; keywords: string; tabs: TeamTab[] };

// Accounts is not here: it is a sidebar entry of its own (/connections), with no sub-menu.
export const teamMenus: Record<TeamMenuId, TeamMenu> = {
  team: {
    id: "team",
    label: "Team",
    keywords: "workspace",
    tabs: [
      { href: "/team", label: "General", keywords: "settings name address slug rename" },
      { href: "/team/members", label: "Members", keywords: "people invite roles admins" },
      { href: "/team/drive", label: "Google Drive", manage: true, keywords: "media videos files picker upload" },
      { href: "/billing", label: "Plans", billing: true, keywords: "billing upgrade subscription pricing" },
      { href: "/team/danger", label: "Danger zone", owner: true, keywords: "delete team remove" },
    ],
  },
  // Called "Publishing rules" in the sidebar, since "Publishing" next to the Publish heading read as the same thing.
  publishing: {
    id: "publishing",
    label: "Publishing rules",
    keywords: "publish",
    tabs: [
      { href: "/team/approvals", label: "Approvals", manage: true, keywords: "approval sign-off review" },
      { href: "/review", label: "Client review", keywords: "approval share link clients" },
      { href: "/team/link-tags", label: "Link tags", manage: true, keywords: "utm tracking links" },
      { href: "/team/labels", label: "Labels", manage: true, keywords: "tags colours organise posts" },
      { href: "/team/public-pages", label: "Public pages", manage: true, keywords: "newsletter subscribers wall sign-up" },
      { href: "/team/automations", label: "Pause automations", manage: true, keywords: "stop hold" },
      { href: "/ai", label: "AI", keywords: "assistant model writing" },
    ],
  },
  developers: {
    id: "developers",
    label: "Developers",
    keywords: "api developer",
    tabs: [
      { href: "/team/tokens", label: "API tokens", manage: true, keywords: "settings key" },
      { href: "/team/webhooks", label: "Webhooks", manage: true, keywords: "settings events" },
      { href: "/team/chat", label: "Chat alerts", manage: true, keywords: "slack discord telegram notifications channel alerts" },
    ],
  },
};
export const teamMenuList = Object.values(teamMenus);

// The tabs a role sees in a menu. A menu with none is not shown at all (a member sees no Developers). `charges` is false once
// brain says billing is off: there are no plans to look at then.
export const visibleTabs = (menu: TeamMenu, role: Role, charges = true): TeamTab[] =>
  menu.tabs.filter((t) => (!t.manage || manages(role)) && (!t.owner || role === "owner") && (!t.billing || charges));

const holds = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

// The tab an address belongs to, and its menu. The longest matching href wins, so /team does not hold /team/members.
export function tabAt(path: string): { menu: TeamMenu; tab: TeamTab } | undefined {
  return teamMenuList
    .flatMap((menu) => menu.tabs.map((tab) => ({ menu, tab })))
    .filter(({ tab }) => holds(path, tab.href))
    .sort((a, b) => b.tab.href.length - a.tab.href.length)[0];
}

// Every page of every menu a role can reach, for the search box ("Team > Members"). Typing a menu's name, a tab's, or an older name finds it.
export function menuCommands(role: Role, charges = true): Command[] {
  return teamMenuList.flatMap((menu) =>
    visibleTabs(menu, role, charges).map((t): Command => ({ id: `m-${t.href}`, group: "Pages", menu: menu.label, label: t.label, href: t.href, keywords: `${menu.keywords} ${t.keywords ?? ""}` })),
  );
}
