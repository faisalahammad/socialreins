import { expect, test, type Page } from "@playwright/test";

const user = { id: "u1", email: "me@example.com", name: "Mira", username: null, current_team: { id: "t1", name: "Acme", code: "acme22", role: "owner" } };
async function brain(page: Page) {
  await page.route("**/auth/me", (route) => route.fulfill({ json: user }));
  await page.route("**/auth/passkeys", (route) => route.fulfill({ json: [{ id: "k1", name: "Laptop", created_at: "2026-10-01T10:00:00Z" }] }));
  await page.route("**/v1/teams", (route) => route.fulfill({ json: [user.current_team] }));
  await page.route(/\/v1\/(?!teams)[^?]*(\?.*)?$/, (route) => route.fulfill({ json: [] }));
}
const palette = (page: Page) => page.getByRole("dialog", { name: "Search" });
const box = (page: Page) => palette(page).getByRole("combobox");
const tools = (page: Page) => page.getByRole("banner");
// The key the browser under test takes: Cmd+K where it says it is a Mac, Ctrl+K elsewhere (the same test the app makes).
const isMac = (page: Page) => page.evaluate(() => /Mac|iPhone|iPad/.test(navigator.platform));
// Pressed again until the box is there: the key does nothing before the top bar has mounted and started to listen
// (a press too early left the palette closed and the next step waiting), and nothing more once the palette is open.
const openKey = async (page: Page) => {
  const key = (await isMac(page)) ? "Meta+k" : "Control+k";
  await expect(async () => {
    await page.keyboard.press(key);
    await expect(box(page)).toBeVisible({ timeout: 1000 });
  }).toPass();
};

test("Cmd+K or Ctrl+K opens the palette: type to filter, arrows and Enter to go, Escape to close", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  await page.goto("/t/acme22/home");
  await expect(tools(page).getByRole("button", { name: "Search" })).toBeVisible();
  await expect(palette(page)).toBeHidden();
  // The hint names the key this browser takes, and the other one does nothing.
  await expect(tools(page).getByRole("button", { name: "Search" })).toContainText((await isMac(page)) ? "⌘K" : "Ctrl K");
  await page.keyboard.press((await isMac(page)) ? "Control+k" : "Meta+k");
  await expect(palette(page)).toBeHidden();
  await openKey(page);
  await expect(box(page)).toBeFocused();
  // Every page of the nav, the ones behind More and the account's, then the actions.
  for (const name of ["Posts", "Accounts", "Calendar", "Tasks", "Newsletters", "Team", "Publishing rules", "Developers", "Team > Members", "Developers > API tokens", "Developers > Webhooks", "Publishing rules > Client review", "Testimonials", "Profile", "New post", "Connect account", "Add member", "Switch team", "Switch set", "Toggle theme", "Keyboard shortcuts"]) {
    await expect(palette(page).getByRole("option", { name, exact: true })).toBeAttached();
  }
  await page.keyboard.press("Escape");
  await expect(palette(page)).toBeHidden();

  await openKey(page);
  await box(page).fill("cal");
  await expect(palette(page).getByRole("option")).toHaveText([/^Calendar/, /^Search posts for "cal"/, /^Search comments for "cal"/, /^Search the inbox for "cal"/, /^Search contacts for "cal"/]);
  await expect(palette(page).getByRole("option", { name: "Calendar" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowDown");
  await expect(palette(page).getByRole("option", { name: /Search posts/ })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/t/acme22/calendar");
  await expect(palette(page)).toBeHidden();

  // Searching posts hands the words to the Posts page's own filter.
  await openKey(page);
  await box(page).fill("launch day");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/t/acme22/posts?q=launch%20day");
});

test("the Search button and / open the palette; / is left alone while typing and on the Inbox", async ({ page }) => {
  await brain(page);
  await page.goto("/t/acme22/posts");
  await tools(page).getByRole("button", { name: "Search" }).click();
  await expect(box(page)).toBeFocused();
  // Typing / in the palette's own box is just a character.
  await page.keyboard.press("/");
  await expect(box(page)).toHaveValue("/");
  await box(page).fill("zzzz");
  await expect(palette(page).getByRole("option")).toHaveText([/^Search posts for "zzzz"/, /^Search comments for "zzzz"/, /^Search the inbox for "zzzz"/, /^Search contacts for "zzzz"/]);
  // A click outside closes it.
  await page.mouse.click(5, 5);
  await expect(palette(page)).toBeHidden();
  // Pressed again until the box is there, as in openKey: the press can land before the listener is back.
  await expect(async () => {
    if (!(await box(page).isVisible())) await page.locator("body").press("/");
    await expect(box(page)).toBeFocused({ timeout: 1000 });
  }).toPass();
  await page.keyboard.press("Escape");
  await page.goto("/t/acme22/inbox");
  await expect(page.getByRole("heading", { name: "Inbox", level: 1 })).toBeVisible();
  await page.locator("body").press("/");
  await expect(palette(page)).toBeHidden();
});

test("typing also finds the team's accounts, sets, lists and automations, and searches comments, inbox and contacts", async ({ page }) => {
  await brain(page);
  await page.route("**/v1/connections", (route) => route.fulfill({ json: [{ id: "c1", provider: "bluesky", external_id: "did:plc:a", handle: "alice.bsky.social", display_name: "Alice", avatar_url: null, token_expires_at: null, set_ids: [], dm_access: true, created_at: "" }] }));
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: [{ id: "d", name: "All sets", is_default: true, account_ids: ["c1"], account_count: 1, created_at: "", deleted_at: null }, { id: "s1", name: "Bangla", is_default: false, account_ids: ["c1"], account_count: 1, created_at: "", deleted_at: null }] }));
  await page.route("**/v1/lists", (route) => route.fulfill({ json: [{ id: "l1", number: 4, social_set_id: null, name: "Security series", created_at: "", updated_at: "" }] }));
  await page.route("**/v1/automations", (route) => route.fulfill({ json: [{ id: "a1", number: 7, name: "Price to DM" }] }));
  await page.goto("/t/acme22/home");
  await openKey(page);
  // Nothing typed: pages and actions only.
  await expect(palette(page).getByRole("option", { name: /alice/i })).toHaveCount(0);
  await box(page).fill("alice");
  await expect(palette(page).getByRole("option", { name: /Bluesky @alice\.bsky\.social/ })).toBeVisible();
  await box(page).fill("bangla");
  await expect(palette(page).getByRole("option", { name: "Switch to set Bangla" })).toBeVisible();
  await box(page).fill("security");
  await palette(page).getByRole("option", { name: "Security series" }).click();
  await expect(page).toHaveURL(/\/lists\/4$/);
  await openKey(page);
  await box(page).fill("price");
  await palette(page).getByRole("option", { name: "Price to DM" }).click();
  await expect(page).toHaveURL(/\/automations\/7$/);
  // Picking a set from the palette makes it the current one.
  await openKey(page);
  await box(page).fill("bangla");
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("current-set:t1"))).toBe("s1");
  // The searches carry the words to the page that holds them.
  await openKey(page);
  await box(page).fill("refund");
  await palette(page).getByRole("option", { name: 'Search comments for "refund"' }).click();
  await expect(page).toHaveURL(/\/comments\?q=refund$/);
});

test("typing keyboard or shortcuts offers the keyboard help, and picking it opens the popup", async ({ page }) => {
  await brain(page);
  await page.goto("/t/acme22/home");
  for (const word of ["keyboard", "shortcuts", "hotkeys"]) {
    await openKey(page);
    await box(page).fill(word);
    await expect(palette(page).getByRole("option", { name: "Keyboard shortcuts" })).toBeVisible();
    await palette(page).getByRole("option", { name: "Keyboard shortcuts" }).click();
    await expect(palette(page)).toBeHidden();
    await expect(page.getByRole("dialog", { name: /keyboard shortcuts/i })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: /keyboard shortcuts/i })).toBeHidden();
  }
});

test("actions: Toggle theme flips the theme, Switch team opens the team menu", async ({ page }) => {
  await brain(page);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/t/acme22/posts");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await openKey(page);
  await box(page).fill("theme");
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await openKey(page);
  await box(page).fill("switch team");
  await page.keyboard.press("Enter");
  await expect(page.locator("#team-menu").getByRole("button", { name: "New team" })).toBeVisible();
});

test("Docs and Help are in the top bar with names, System status only when configured; on a phone they move to the account menu", async ({ page }) => {
  await brain(page);
  await page.goto("/t/acme22/posts");
  await expect(tools(page).getByRole("link", { name: "Docs" })).toHaveAttribute("href", "/docs");
  await expect(tools(page).getByRole("link", { name: "Docs" })).toHaveAttribute("title", "Docs");
  await expect(tools(page).getByRole("link", { name: "Help" })).toHaveAttribute("href", "/contact");
  // No STATUS_URL in the test server: no link, and no invented address.
  await expect(page.getByRole("link", { name: "System status" })).toHaveCount(0);
  // With one, the link shows.
  await page.addInitScript(() => Object.defineProperty(window, "__STATUS_URL", { value: "https://status.example.com/", writable: false }));
  await page.reload();
  await expect(tools(page).getByRole("link", { name: "System status" })).toHaveAttribute("href", "https://status.example.com/");

  await page.setViewportSize({ width: 360, height: 740 });
  await expect(tools(page).getByRole("button", { name: "Search" })).toBeVisible();
  await expect(tools(page).getByRole("link", { name: "Docs" })).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Menu" }).click();
  await page.locator("aside button[data-account]:visible").click();
  for (const name of ["Docs", "Help", "System status"]) await expect(page.locator(".account-menu").getByRole("link", { name, exact: true })).toBeVisible();
});

test("Add member opens the dialog on Team, Members, and a member is offered neither it nor the managers' tabs", async ({ page }) => {
  await brain(page);
  await page.goto("/t/acme22/home");
  await expect(tools(page).getByRole("button", { name: "Search" })).toBeVisible();
  await openKey(page);
  await box(page).fill("add member");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/t/acme22/team/members?add=1");
  await expect(page.getByRole("dialog", { name: "Add member" }).getByLabel("Email")).toBeFocused();
  // Closing it takes the mark out of the address, so a reload does not open it again.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Add member" })).toHaveCount(0);
  await expect(page).toHaveURL("/t/acme22/team/members");
  // "settings" still finds what the Settings page held, each at its own tab, and the team's own settings.
  await openKey(page);
  await box(page).fill("settings");
  await expect(palette(page).getByRole("option")).toHaveText([/^Team > General/, /^Developers > API tokens/, /^Developers > Webhooks/, /^Search posts/, /^Search comments/, /^Search the inbox/, /^Search contacts/]);
  await palette(page).getByRole("option", { name: "Developers > API tokens", exact: true }).click();
  await expect(page).toHaveURL("/t/acme22/team/tokens");

  await page.route("**/auth/me", (route) => route.fulfill({ json: { ...user, current_team: { ...user.current_team, role: "member" } } }));
  await page.goto("/t/acme22/home");
  await expect(tools(page).getByRole("button", { name: "Search" })).toBeVisible();
  await openKey(page);
  await expect(box(page)).toBeFocused();
  await expect(palette(page).getByRole("option", { name: "Team", exact: true })).toBeAttached();
  // A member is offered the pages a member can open, in each menu, and no menu that holds none of them (Developers).
  for (const name of ["Team > General", "Team > Members", "Team > Plans", "Publishing rules > Client review", "Publishing rules > AI"]) {
    await expect(palette(page).getByRole("option", { name, exact: true })).toBeAttached();
  }
  for (const name of ["Add member", "Developers", "Developers > API tokens", "Developers > Webhooks", "Team > Danger zone", "Publishing rules > Approvals"]) {
    await expect(palette(page).getByRole("option", { name, exact: true })).toHaveCount(0);
  }
});

test("the search lists every page of the Team, Publishing rules and Developers menus with its menu, by role", async ({ page }) => {
  const as = (role: string) => page.route("**/auth/me", (route) => route.fulfill({ json: { ...user, current_team: { ...user.current_team, role } } }));
  const ownerPages = [
    "Team > General", "Team > Members", "Team > Google Drive", "Team > Plans", "Team > Danger zone",
    "Publishing rules > Approvals", "Publishing rules > Client review", "Publishing rules > Link tags", "Publishing rules > Labels", "Publishing rules > Public pages", "Publishing rules > Pause automations", "Publishing rules > AI",
    "Developers > API tokens", "Developers > Webhooks", "Developers > Chat alerts",
  ];
  await brain(page);
  await as("owner");
  await page.goto("/t/acme22/home");
  await openKey(page);
  await expect(palette(page).getByRole("option", { name: /^(Team|Publishing rules|Developers) > / })).toHaveText(ownerPages.map((name) => new RegExp(`^${name}`)));
  // Accounts is a page of its own, not one of a menu's.
  await expect(palette(page).getByRole("option", { name: "Accounts", exact: true })).toBeAttached();
  await expect(palette(page).getByRole("option", { name: /> Accounts/ })).toHaveCount(0);
  // A menu's name, a page's name and an older name each find it.
  for (const [typed, found] of [
    ["publishing", "Publishing rules > Approvals"],
    ["developers", "Developers > Webhooks"],
    ["team members", "Team > Members"],
    ["billing", "Team > Plans"],
    ["delete team", "Team > Danger zone"],
    ["connections", "Accounts"],
    ["utm", "Publishing rules > Link tags"],
  ]) {
    await box(page).fill(typed);
    await expect(palette(page).getByRole("option", { name: found, exact: true }), typed).toBeAttached();
  }
  await box(page).fill("pause");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/t/acme22/team/automations");
  await expect(page.getByRole("navigation", { name: "Publishing rules" }).getByRole("link", { name: "Pause automations" })).toHaveAttribute("aria-current", "page");

  // An admin is offered the managing pages, and Danger zone only an owner.
  await as("admin");
  await page.goto("/t/acme22/home");
  await openKey(page);
  await expect(palette(page).getByRole("option", { name: /^(Team|Publishing rules|Developers) > / })).toHaveText(ownerPages.filter((n) => n !== "Team > Danger zone").map((name) => new RegExp(`^${name}`)));
});
