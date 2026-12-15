import { expect, test, type Page } from "@playwright/test";
import { openGroup } from "./nav";

const user = { id: "u1", email: "me@example.com", name: "Mira", username: null, current_team: { id: "t1", name: "Acme", code: "acme22", role: "owner" } };
async function brain(page: Page, role = "owner") {
  await page.route("**/auth/me", (route) => route.fulfill({ json: { ...user, current_team: { ...user.current_team, role } } }));
  await page.route("**/auth/passkeys", (route) => route.fulfill({ json: [{ id: "k1", name: "Laptop", created_at: "2026-10-01T10:00:00Z" }] }));
  await page.route("**/v1/teams", (route) => route.fulfill({ json: [user.current_team] }));
  await page.route(/\/v1\/(?!teams)[^?]*(\?.*)?$/, (route) => route.fulfill({ json: [] }));
  // The AI page reads an object, not a list.
  const ai = { source: "off", tone: null, features: { comment_replies: { mode: "off", skip_handled: true } }, ours_available: true, metered: false, usage: null, key: null, auto_automation: null, learn: true, voice: null, examples: 0 };
  await page.route(/\/v1\/team\/ai$/, (route) => route.fulfill({ json: ai }));
}

const nav = (page: Page) => page.getByRole("navigation", { name: "App" });
const menus = ["Team", "Publishing rules", "Developers"];
// How many of the three menus' tab rows the page draws, and which.
const drawn = async (page: Page) => {
  const found: string[] = [];
  for (const name of menus) if (await page.getByRole("navigation", { name, exact: true }).count()) found.push(name);
  return found;
};
const tabs = (page: Page, menu: string) => page.getByRole("navigation", { name: menu, exact: true }).getByRole("link");

test("Accounts is a page of its own right after Posts, with no sub-menu and no place in the Team menu", async ({ page }) => {
  await brain(page);
  await page.goto("/t/acme22/connections");
  await expect(page.getByRole("heading", { name: "Accounts", level: 1 })).toBeVisible();
  // Only accounts: none of the menus' tab rows is on the page.
  expect(await drawn(page)).toEqual([]);
  const accounts = nav(page).getByRole("link", { name: "Accounts", exact: true });
  await expect(accounts).toHaveAttribute("aria-current", "page");
  // Posts, Accounts, Calendar in the Publish group, and Accounts is not under Workspace.
  await expect(nav(page).getByRole("link")).toHaveText(["Home", "Posts", "Accounts", "Calendar", "Lists", "Library", "Analytics"]);
  await page.goto("/t/acme22/team");
  await expect(tabs(page, "Team")).toHaveText(["General", "Members", "Google Drive", "Plans", "Danger zone"]);
  await expect(page.getByRole("navigation", { name: "Team", exact: true }).getByRole("link", { name: "Accounts" })).toHaveCount(0);
});

test("Team, Publishing rules and Developers are each a sidebar entry in Workspace, after Sets", async ({ page }) => {
  await brain(page);
  await page.goto("/t/acme22/team");
  await expect(nav(page).getByRole("link", { name: /^(Sets|Team|Publishing rules|Developers)$/ })).toHaveText(["Sets", "Team", "Publishing rules", "Developers"]);
});

// Each page: its own entry is current, no other is, and only its own menu's tabs are drawn.
const teamTabs = ["General", "Members", "Google Drive", "Plans", "Danger zone"];
const ruleTabs = ["Approvals", "Client review", "Link tags", "Labels", "Public pages", "Pause automations", "AI"];
const developerTabs = ["API tokens", "Webhooks", "Chat alerts"];
for (const [url, entry, tabNames, current] of [
  ["/team", "Team", teamTabs, "General"],
  ["/team/members", "Team", teamTabs, "Members"],
  ["/billing", "Team", teamTabs, "Plans"],
  ["/team/danger", "Team", teamTabs, "Danger zone"],
  ["/team/approvals", "Publishing rules", ruleTabs, "Approvals"],
  ["/review", "Publishing rules", ruleTabs, "Client review"],
  ["/ai", "Publishing rules", ruleTabs, "AI"],
  ["/team/tokens", "Developers", developerTabs, "API tokens"],
  ["/team/chat", "Developers", developerTabs, "Chat alerts"],
] as [string, string, string[], string][]) {
  test(`${url} is a page of ${entry}: its entry is current and only its tabs are drawn`, async ({ page }) => {
    await brain(page);
    await page.goto(`/t/acme22${url}`);
    await expect(tabs(page, entry)).toHaveText(tabNames);
    expect(await drawn(page)).toEqual([entry]);
    await expect(page.getByRole("navigation", { name: entry, exact: true }).locator("[aria-current]")).toHaveCount(1);
    await expect(page.getByRole("navigation", { name: entry, exact: true }).getByRole("link", { name: current, exact: true })).toHaveAttribute("aria-current", "page");
    for (const name of menus) {
      const link = nav(page).getByRole("link", { name, exact: true });
      if (name === entry) await expect(link).toHaveAttribute("aria-current", "page");
      else await expect(link).not.toHaveAttribute("aria-current", "page");
    }
  });
}

test("a menu offers a role only what it can open: an admin has no Danger zone, a member has no Developers", async ({ page }) => {
  await brain(page, "admin");
  await page.goto("/t/acme22/team");
  await expect(tabs(page, "Team")).toHaveText(["General", "Members", "Google Drive", "Plans"]);
  await expect(nav(page).getByRole("link", { name: "Publishing rules", exact: true })).toHaveAttribute("href", "/t/acme22/team/approvals");
  await expect(nav(page).getByRole("link", { name: "Developers", exact: true })).toHaveAttribute("href", "/t/acme22/team/tokens");

  await brain(page, "member");
  await page.goto("/t/acme22/team");
  await expect(tabs(page, "Team")).toHaveText(["General", "Members", "Plans"]);
  // The first page a member can open: Approvals is for managers, so the entry leads to Client review.
  await expect(nav(page).getByRole("link", { name: "Publishing rules", exact: true })).toHaveAttribute("href", "/t/acme22/review");
  await expect(nav(page).getByRole("link", { name: "Developers", exact: true })).toHaveCount(0);
  await page.goto("/t/acme22/team/approvals");
  await expect(tabs(page, "Publishing rules")).toHaveText(["Client review", "AI"]);
  // A page of a menu a member has none of, opened by address, still says who can manage it and draws no tab row.
  await page.goto("/t/acme22/team/tokens");
  await expect(page.getByText("Only team owners and admins can manage API tokens.")).toBeVisible();
  expect(await drawn(page)).toEqual([]);
});

test("the phone menu lists Accounts after Posts, and the three team menus", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await brain(page);
  await page.goto("/t/acme22/posts");
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(nav(page).getByRole("link", { name: /^(Posts|Accounts|Calendar)$/ })).toHaveText(["Posts", "Accounts", "Calendar"]);
  await openGroup(page, "Workspace");
  for (const name of menus) await expect(nav(page).getByRole("link", { name, exact: true })).toBeVisible();
  await nav(page).getByRole("link", { name: "Developers", exact: true }).click();
  await expect(page).toHaveURL("/t/acme22/team/tokens");
  await expect(tabs(page, "Developers")).toHaveText(["API tokens", "Webhooks", "Chat alerts"]);
});
