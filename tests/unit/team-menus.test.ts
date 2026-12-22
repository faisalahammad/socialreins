import { describe, expect, it } from "vitest";
import { matchCommands } from "@/lib/palette";
import { menuCommands, tabAt, teamMenuList, teamMenus, visibleTabs } from "@/lib/team-menus";

const labels = (menu: keyof typeof teamMenus, role: "owner" | "admin" | "member") => visibleTabs(teamMenus[menu], role).map((t) => t.label);

describe("the team's menus", () => {
  it("each holds only its own pages", () => {
    expect(labels("team", "owner")).toEqual(["General", "Members", "Google Drive", "Plans", "Danger zone"]);
    expect(labels("publishing", "owner")).toEqual(["Approvals", "Client review", "Link tags", "Labels", "Public pages", "Pause automations", "AI"]);
    expect(labels("developers", "owner")).toEqual(["API tokens", "Webhooks", "Chat alerts"]);
  });

  it("holds no page twice, and not Accounts, which is a sidebar page of its own", () => {
    const hrefs = teamMenuList.flatMap((m) => m.tabs.map((t) => t.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs).not.toContain("/connections");
    expect(teamMenuList.flatMap((m) => m.tabs.map((t) => t.label))).not.toContain("Accounts");
  });

  it("puts the danger zone in Team, for owners only", () => {
    expect(teamMenus.team.tabs.at(-1)).toMatchObject({ href: "/team/danger", label: "Danger zone", owner: true });
    expect(labels("team", "owner")).toContain("Danger zone");
    expect(labels("team", "admin")).not.toContain("Danger zone");
    expect(labels("team", "member")).not.toContain("Danger zone");
    for (const m of [teamMenus.publishing, teamMenus.developers]) expect(m.tabs.map((t) => t.href)).not.toContain("/team/danger");
  });

  it("offers an admin the managing pages and a member only what a member can open", () => {
    expect(labels("team", "admin")).toEqual(["General", "Members", "Google Drive", "Plans"]);
    expect(labels("publishing", "admin")).toEqual(labels("publishing", "owner"));
    expect(labels("developers", "admin")).toEqual(["API tokens", "Webhooks", "Chat alerts"]);
    expect(labels("team", "member")).toEqual(["General", "Members", "Plans"]);
    expect(labels("publishing", "member")).toEqual(["Client review", "AI"]);
    // Nothing in Developers is for a member, so the menu has no page for them and the sidebar leaves it out.
    expect(labels("developers", "member")).toEqual([]);
  });

  it("names each menu once, with Publishing rules apart from the Publish heading", () => {
    expect(teamMenuList.map((m) => m.label)).toEqual(["Team", "Publishing rules", "Developers"]);
  });
});

describe("tabAt", () => {
  it("finds the menu and tab an address belongs to, the longest address winning", () => {
    expect(tabAt("/team")?.menu.id).toBe("team");
    expect(tabAt("/team/members")?.tab.label).toBe("Members");
    expect(tabAt("/team/approvals")?.menu.id).toBe("publishing");
    expect(tabAt("/team/approvals/x")?.tab.label).toBe("Approvals");
    expect(tabAt("/billing")?.menu.id).toBe("team");
    expect(tabAt("/review")?.menu.id).toBe("publishing");
    expect(tabAt("/ai")?.menu.id).toBe("publishing");
    expect(tabAt("/team/tokens")?.menu.id).toBe("developers");
    expect(tabAt("/team/chat")?.tab.label).toBe("Chat alerts");
    expect(tabAt("/team/danger")?.menu.id).toBe("team");
  });
  it("holds no page of another part of the app", () => {
    for (const p of ["/connections", "/sets", "/posts", "/home", "/teamwork", "/aim", ""]) expect(tabAt(p), p).toBeUndefined();
  });
});

describe("menuCommands, the pages the search lists", () => {
  const pages = (role: "owner" | "admin" | "member") => menuCommands(role).map((c) => `${c.menu} > ${c.label}`);
  it("lists every page of every menu for an owner, each with its menu", () => {
    expect(pages("owner")).toEqual([
      "Team > General", "Team > Members", "Team > Google Drive", "Team > Plans", "Team > Danger zone",
      "Publishing rules > Approvals", "Publishing rules > Client review", "Publishing rules > Link tags", "Publishing rules > Labels", "Publishing rules > Public pages", "Publishing rules > Pause automations", "Publishing rules > AI",
      "Developers > API tokens", "Developers > Webhooks", "Developers > Chat alerts",
    ]);
    expect(menuCommands("owner").every((c) => c.group === "Pages" && c.href?.startsWith("/"))).toBe(true);
    expect(new Set(menuCommands("owner").map((c) => c.id)).size).toBe(15);
  });
  it("leaves out what a role cannot open", () => {
    expect(pages("admin")).not.toContain("Team > Danger zone");
    expect(pages("admin")).toContain("Developers > API tokens");
    expect(pages("member")).toEqual(["Team > General", "Team > Members", "Team > Plans", "Publishing rules > Client review", "Publishing rules > AI"]);
  });
  it("leaves out Plans on a server that does not charge", () => {
    expect(menuCommands("owner", false).map((c) => c.label)).not.toContain("Plans");
    expect(menuCommands("owner", false)).toHaveLength(14);
    expect(visibleTabs(teamMenus.team, "owner", false).map((t) => t.label)).toEqual(["General", "Members", "Google Drive", "Danger zone"]);
  });
  it("is found by a menu's name, a page's name and the names it had before", () => {
    const all = menuCommands("owner");
    const find = (q: string) => matchCommands(all, q).map((c) => `${c.menu} > ${c.label}`);
    expect(find("developers")).toEqual(["Developers > API tokens", "Developers > Webhooks", "Developers > Chat alerts"]);
    expect(find("publishing rules")).toHaveLength(7);
    expect(find("publishing")).toHaveLength(7);
    expect(find("team members")).toEqual(["Team > Members"]);
    expect(find("members")).toEqual(["Team > Members"]);
    expect(find("api")).toEqual(["Developers > API tokens", "Developers > Webhooks", "Developers > Chat alerts"]);
    expect(find("settings")).toEqual(["Team > General", "Developers > API tokens", "Developers > Webhooks"]);
    expect(find("billing")).toEqual(["Team > Plans"]);
    expect(find("delete team")).toEqual(["Team > Danger zone"]);
    expect(find("slack")).toEqual(["Developers > Chat alerts"]);
    expect(find("approval")).toEqual(["Publishing rules > Approvals", "Publishing rules > Client review"]);
    expect(find("utm")).toEqual(["Publishing rules > Link tags"]);
  });
});
