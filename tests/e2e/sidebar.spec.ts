import { expect, test, type Page } from "@playwright/test";
import { openGroup } from "./nav";

const user = { id: "u1", email: "me@example.com", name: "Mira", username: null, current_team: { id: "t1", name: "Acme", code: "acme22", role: "owner" } };
const key = { id: "k1", name: "Phone", created_at: "2026-10-01T10:00:00Z", last_used_at: null };

// passkeys: the list brain returns, or null to fail it.
async function brain(page: Page, passkeys: unknown[] | null = [key]) {
  await page.route("**/auth/me", (route) => route.fulfill({ json: user }));
  await page.route("**/auth/passkeys", (route) => (passkeys ? route.fulfill({ json: passkeys }) : route.fulfill({ status: 500 })));
  await page.route("**/v1/teams", (route) => route.fulfill({ json: [user.current_team] }));
  await page.route(/\/v1\/posts(\?.*)?$/, (route) => route.fulfill({ json: [] }));
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: [] }));
  await page.route(/\/v1\/lists$/, (route) => route.fulfill({ json: [] }));
  await page.route("**/v1/connections", (route) => route.fulfill({ json: [] }));
  // The plan under the team's name: a team with none, so the menu still ends with Upgrade.
  await page.route(/\/v1\/team\/billing$/, (route) => route.fulfill({ json: { enabled: true, plan: null, limits: {}, usage: { accounts: 0, members: 1 } } }));
}

const nav = (page: Page) => page.getByRole("navigation", { name: "App" });
const group = (page: Page, name: string) => nav(page).getByRole("button", { name, exact: true });
const accountButton = (page: Page) => page.locator("aside button[data-account]:visible");
const accountMenu = (page: Page) => page.locator(".account-menu");
const dialog = (page: Page) => page.getByRole("dialog", { name: "Add a passkey" });

test("sidebar groups start closed unless they hold the page, and a choice is remembered", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  await page.goto("/posts");
  for (const name of ["Publish", "Engage", "Workspace", "More"]) await expect(group(page, name)).toBeVisible();
  // The visible-by-default set: Home and the one group holding the page.
  expect(await items(page)).toEqual(["Home", "Posts", "Accounts", "Calendar", "Lists", "Library", "Analytics"]);
  await expect(group(page, "Publish")).toHaveAttribute("aria-expanded", "true");
  for (const name of ["Engage", "Workspace", "More"]) await expect(group(page, name)).toHaveAttribute("aria-expanded", "false");
  // A group opens on demand and remembers it.
  const engage = group(page, "Engage");
  await engage.click();
  await expect(engage).toHaveAttribute("aria-expanded", "true");
  await expect(nav(page).getByRole("link", { name: "Inbox" })).toBeVisible();
  await page.reload();
  await expect(group(page, "Engage")).toHaveAttribute("aria-expanded", "true");
  await expect(nav(page).getByRole("link", { name: "Inbox" })).toBeVisible();
  await group(page, "Engage").click();
  await expect(group(page, "Engage")).toHaveAttribute("aria-expanded", "false");
  await expect(nav(page).getByRole("link", { name: "Inbox" })).toBeHidden();
  await expect(page.locator(`#${await group(page, "Engage").getAttribute("aria-controls")}`)).toBeHidden();
  await page.reload();
  await expect(group(page, "Engage")).toHaveAttribute("aria-expanded", "false");
});

test("the group holding the current page stays open", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  await page.goto("/posts");
  await expect(group(page, "Workspace")).toHaveAttribute("aria-expanded", "false");
  await group(page, "Workspace").click();
  await expect(group(page, "Workspace")).toHaveAttribute("aria-expanded", "true");
  // The team's own address, not the old /team: the proxy's redirect chain can still be finishing as the next
  // navigation starts, and WebKit cancels the later one when it is (the group is what this test is about).
  await page.goto("/t/acme22/team");
  await expect(group(page, "Workspace")).toHaveAttribute("aria-expanded", "true");
  const team = nav(page).getByRole("link", { name: "Team", exact: true });
  await expect(team).toHaveAttribute("aria-current", "page");
  await expect(group(page, "Workspace")).toHaveAttribute("aria-disabled", "true");
  await group(page, "Workspace").click({ force: true });
  await expect(team).toBeVisible();
});

test("the sidebar collapses to an icon rail and back, across reloads", async ({ page }) => {
  await brain(page);
  await page.goto("/posts");
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  const expand = page.getByRole("button", { name: "Expand sidebar" });
  await expect(expand).toHaveAttribute("aria-expanded", "false");
  await expect(group(page, "Publish")).toBeHidden();
  const posts = nav(page).getByRole("link", { name: "Posts", exact: true });
  await expect(posts).toBeVisible();
  // The rail names an icon beside it as soon as the pointer is over it.
  await posts.hover();
  expect(await posts.evaluate((el) => getComputedStyle(el, "::after").content)).toContain("Posts");
  await expect(posts).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Account: Mira" })).toBeVisible();
  await page.getByRole("button", { name: "Account: Mira" }).click();
  await expect(accountMenu(page).getByRole("link", { name: "Sign-in and security" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(accountMenu(page)).toBeHidden();
  expect((await page.locator("aside").boundingBox())!.width).toBeLessThan(100);

  await page.reload();
  await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible();
  await page.getByRole("button", { name: "Expand sidebar" }).click();
  await expect(page.getByRole("button", { name: "Collapse sidebar" })).toHaveAttribute("aria-expanded", "true");
  await expect(group(page, "Publish")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Collapse sidebar" })).toBeVisible();
});

test("the mobile menu shows the groups", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await brain(page);
  await page.goto("/posts");
  await expect(page.getByRole("button", { name: "Collapse sidebar" })).toBeHidden();
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(group(page, "Publish")).toBeVisible();
  // Escape with focus on the account button closes only its menu.
  await accountButton(page).click();
  await expect(accountMenu(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(accountMenu(page)).toBeHidden();
  await expect(group(page, "Publish")).toBeVisible();
  await accountButton(page).click();
  await accountMenu(page).getByRole("link", { name: "Profile", exact: true }).click();
  await expect(page).toHaveURL("/profile");
  await expect(group(page, "Publish")).toBeHidden();
  await expect(accountMenu(page)).toBeHidden();
});

test("the account menu opens on a click or a key, never on hover, and holds the profile pages and sign out", async ({ page }) => {
  await brain(page);
  await page.goto("/posts");
  await expect(accountButton(page)).toContainText("Mira");
  await expect(accountMenu(page)).toBeHidden();
  // Hover opens nothing: not this menu, the team switcher or the set picker.
  for (const button of [accountButton(page), page.locator("header button[popovertarget=team-menu]"), page.locator("header button[popovertarget=set-menu]")]) {
    await button.hover();
    await page.waitForTimeout(300);
    await expect(page.locator(":popover-open")).toHaveCount(0);
  }
  await accountButton(page).click();
  await expect(accountMenu(page)).toBeVisible();
  for (const name of ["Profile", "Sign-in and security", "Passkeys", "Keyboard shortcuts", "Sign out"]) await expect(accountMenu(page).getByRole(name === "Sign out" || name === "Keyboard shortcuts" ? "button" : "link", { name, exact: true })).toBeVisible();
  await expect(accountMenu(page)).toContainText("me@example.com");
  // It stays open when the pointer leaves; a click outside closes it.
  await expect(accountButton(page)).toHaveAttribute("aria-expanded", "true");
  await page.mouse.move(800, 400);
  await expect(accountMenu(page)).toBeVisible();
  await page.mouse.click(800, 400);
  await expect(accountMenu(page)).toBeHidden();
  // A second click on the button closes it too.
  await accountButton(page).click();
  await accountButton(page).click();
  await expect(accountMenu(page)).toBeHidden();
  // Enter and an arrow key open it; the arrow lands on the first item. Escape closes it and returns focus.
  await accountButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(accountMenu(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(accountMenu(page)).toBeHidden();
  await page.keyboard.press("ArrowUp");
  await expect(accountMenu(page).getByRole("link", { name: "Profile", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(accountMenu(page)).toBeHidden();
  await accountButton(page).click();
  await accountMenu(page).getByRole("link", { name: "Profile", exact: true }).focus();
  await page.keyboard.press("Escape");
  await expect(accountMenu(page)).toBeHidden();
  await expect(accountButton(page)).toBeFocused();
});

test("the profile page shows the user, with links to security", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  await page.goto("/profile");
  const main = page.getByRole("main");
  // The top bar holds the page's one title; the page does not repeat it.
  await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("heading", { name: "Profile", level: 1 })).toBeVisible();
  await expect(main.getByRole("heading", { level: 1 })).toHaveCount(0);
  await expect(main.getByText("Mira", { exact: true })).toBeVisible();
  await expect(main.getByText("me@example.com")).toBeVisible();
  await expect(main.getByLabel("Name", { exact: true })).toHaveValue("Mira");
  await expect(main.getByRole("link", { name: /Passkeys/ })).toHaveAttribute("href", "/security#passkeys");
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Profile");
  await expect(nav(page).getByRole("link", { name: "Profile" })).toHaveCount(0);
});

test("no passkey dialog for a user who has one, or when the list fails", async ({ page }) => {
  await brain(page);
  await page.goto("/posts");
  await expect(nav(page).getByRole("link", { name: "Posts", exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(dialog(page)).toHaveCount(0);

  await page.unrouteAll();
  await brain(page, null);
  await page.goto("/posts");
  await expect(nav(page).getByRole("link", { name: "Posts", exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(dialog(page)).toHaveCount(0);
});

test("the passkey dialog sends a user with none to add one", async ({ page }) => {
  await brain(page, []);
  await page.goto("/posts");
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page)).toContainText("fingerprint, face or screen lock");
  await expect(dialog(page).getByRole("button", { name: "Add a passkey" })).toBeFocused();
  await dialog(page).getByRole("button", { name: "Add a passkey" }).click();
  await expect(page).toHaveURL("/security#passkeys");
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Passkeys" })).toBeInViewport();
});

test("Not now hides the passkey dialog after a reload", async ({ page }) => {
  await brain(page, []);
  await page.goto("/posts");
  await dialog(page).getByRole("button", { name: "Not now" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator("#main")).toBeFocused();
  await page.reload();
  await expect(nav(page).getByRole("link", { name: "Posts", exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(dialog(page)).toHaveCount(0);
});

test("Escape closes the passkey dialog and hides it too", async ({ page }) => {
  await brain(page, []);
  await page.goto("/posts");
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  // The close event, which saves the snooze, runs a moment after the dialog hides.
  await expect(page.locator("#main")).toBeFocused();
  await page.reload();
  await page.waitForTimeout(500);
  await expect(dialog(page)).toHaveCount(0);
});

test("no passkey dialog on the security page, or after skipping it on /welcome", async ({ page }) => {
  await brain(page, []);
  await page.goto("/security");
  await expect(page.getByText("You have no passkeys yet.")).toBeVisible();
  await page.waitForTimeout(500);
  await expect(dialog(page)).toHaveCount(0);

  await page.goto("/welcome");
  await page.getByRole("link", { name: "Skip for now" }).click();
  await expect(page).toHaveURL("/t/acme22/home");
  await page.waitForTimeout(500);
  await expect(dialog(page)).toHaveCount(0);
});

test("the profile name is saved and shows in the sidebar", async ({ page }) => {
  await brain(page);
  const sent: unknown[] = [];
  await page.route("**/auth/me", (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    const body = route.request().postDataJSON();
    sent.push(body);
    if (body.name === "Bad") return route.fulfill({ status: 422, json: { error: "invalid_name" } });
    return route.fulfill({ json: { ...user, name: body.name } });
  });
  await page.goto("/profile");
  const main = page.getByRole("main");
  const account = accountButton(page);
  await expect(account).toContainText("Mira");

  // Empty or too long: checked here, no request.
  await main.getByLabel("Name", { exact: true }).fill("   ");
  await main.getByRole("button", { name: "Save" }).click();
  await expect(main.getByRole("alert")).toHaveText("Use 1 to 80 characters.");
  await expect(main.getByLabel("Name", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await main.getByLabel("Name", { exact: true }).fill("a".repeat(81));
  await main.getByRole("button", { name: "Save" }).click();
  await expect(main.getByRole("alert")).toHaveText("Use 1 to 80 characters.");
  expect(sent).toEqual([]);

  // brain's invalid_name gets the same message.
  await main.getByLabel("Name", { exact: true }).fill("Bad");
  await main.getByRole("button", { name: "Save" }).click();
  await expect(main.getByRole("alert")).toHaveText("Use 1 to 80 characters.");

  await main.getByLabel("Name", { exact: true }).fill("  Mira Stone ");
  await main.getByRole("button", { name: "Save" }).click();
  await expect(main.getByRole("status")).toHaveText("Your name is saved.");
  await expect(main.getByRole("status")).toBeFocused();
  expect(sent).toEqual([{ name: "Bad" }, { name: "Mira Stone" }]);
  await expect(main.getByLabel("Name", { exact: true })).toHaveValue("Mira Stone");
  await expect(main.getByText("Mira Stone", { exact: true })).toBeVisible();
  await expect(account).toContainText("Mira Stone");
});

test("Calendar in the Publish group opens the month grid; Posts stays its own page", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  await page.goto("/home");
  await openGroup(page, "Publish");
  // /home lands on /t/_/home and the shell swaps in the team's own address once /auth/me answers. Clicking before
  // that followed the placeholder and stayed on /t/_/calendar, so wait for the link to carry the team first.
  await expect(nav(page).getByRole("link", { name: "Calendar", exact: true })).toHaveAttribute("href", "/t/acme22/calendar");
  await nav(page).getByRole("link", { name: "Calendar", exact: true }).click();
  await expect(page).toHaveURL("/t/acme22/calendar");
  await expect(nav(page).getByRole("link", { name: "Calendar", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(nav(page).getByRole("link", { name: "Posts", exact: true })).not.toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Calendar");
  await expect(page.getByRole("table", { name: /^Posts in / })).toBeVisible();
});

test("the theme is chosen in the account menu, sets data-theme and survives a reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await brain(page);
  await page.goto("/posts");
  const html = page.locator("html");
  // Not in the sidebar itself any more: only in the account menu.
  await expect(page.locator("aside").getByRole("group", { name: "Theme" })).toBeHidden();
  await accountButton(page).click();
  const theme = page.locator(".account-menu").getByRole("group", { name: "Theme" });
  await expect(theme.getByRole("button", { name: "System" })).toHaveAttribute("aria-pressed", "true");
  await expect(html).toHaveAttribute("data-theme", "light");
  // System follows the OS, live, with the menu shut too.
  await page.keyboard.press("Escape");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await accountButton(page).click();
  await theme.getByRole("button", { name: "Dark" }).click();
  // Picking one keeps the menu open, so the change can be seen and undone.
  await expect(theme.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");

  // On the icon rail the account menu holds it too.
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await accountButton(page).click();
  await theme.getByRole("button", { name: "Light" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("light");
});

test("on a phone the theme is in the account menu inside the menu", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await brain(page);
  await page.goto("/posts");
  await page.getByRole("button", { name: "Menu" }).click();
  await accountButton(page).click();
  const theme = page.locator(".account-menu").getByRole("group", { name: "Theme" });
  await expect(theme).toBeInViewport();
  await theme.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("the account shows the role in the current team under the name", async ({ page }) => {
  await brain(page);
  await page.goto("/posts");
  await expect(accountButton(page)).toContainText("Mira");
  await expect(accountButton(page)).toContainText("Team owner");
});

test("the top bar starts with the team switcher, its menu ends with Upgrade, which opens /billing", async ({ page }) => {
  await brain(page);
  await page.goto("/posts");
  const logo = page.locator("aside").getByRole("link", { name: "SocialReins" });
  const acme = page.locator("header button[popovertarget=team-menu]");
  // In the top bar, left of the set and the page title. The sidebar has no team.
  await expect(acme).toContainText("Acme");
  // The plan line joins the name once billing has loaded, so the name may or may not end with it.
  await expect(acme).toHaveAccessibleName(/^Team: Acme( \S.* plan)?$/);
  expect((await acme.boundingBox())!.x).toBeLessThan((await page.getByRole("navigation", { name: "Breadcrumb" }).boundingBox())!.x);
  await expect(page.locator("aside")).not.toContainText("Acme");
  await expect(page.locator("aside").getByRole("link", { name: "Upgrade" })).toBeHidden();
  await expect(logo.getByText("SocialReins")).toBeInViewport();
  await acme.click();
  const menu = page.locator("#team-menu");
  await expect(menu.locator("> :last-child")).toHaveText("No plan·Upgrade");
  await menu.getByRole("link", { name: "Upgrade" }).click();
  await expect(page).toHaveURL("/t/acme22/billing");
  await expect(menu).toBeHidden();
  await expect(page.getByRole("heading", { name: "Plans", level: 1 })).toBeVisible();
  // Plans is a tab of Team; the page's own line links to AI, which is a page of Publishing rules.
  await expect(page.getByRole("navigation", { name: "Team" }).getByRole("link", { name: "Plans" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "AI", exact: true }).last()).toHaveAttribute("href", "/t/acme22/ai");
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Plans");

  // The icon rail keeps only the logo mark (the name stays for screen readers); the team menu opens from the keyboard.
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(logo).toBeVisible();
  expect((await logo.boundingBox())!.width).toBeLessThan(64);
  await acme.focus();
  await page.keyboard.press("Enter");
  await expect(menu.getByRole("link", { name: "Manage team" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Upgrade" })).toHaveAttribute("href", "/t/acme22/billing");
});

// Two tests, not one: nineteen page loads in a row ran past the 30 second limit on a busy runner.
async function twoSets(page: Page) {
  await brain(page);
  const sets = [
    { id: "d", name: "Everything", is_default: true },
    { id: "s1", name: "Clients", is_default: false },
  ].map((s) => ({ ...s, account_ids: [], account_count: 0, created_at: "2026-10-01T10:00:00Z", deleted_at: null }));
  await page.route(/\/v1\/social-sets(\?.*)?$/, (route) => route.fulfill({ json: sets }));
  return page.getByRole("navigation", { name: "Breadcrumb" });
}

test("the set switcher shows on the pages the set filters, with no visible label", async ({ page }) => {
  const crumbs = await twoSets(page);
  const picker = crumbs.getByRole("button", { name: "Set: Everything", exact: true });
  for (const path of ["/home", "/posts", "/posts/new", "/calendar", "/lists", "/connections", "/inbox", "/inbox/all", "/comments", "/automations", "/contacts"]) {
    await page.goto(path);
    await expect(picker, path).toBeVisible();
  }
  // The button shows the set's own name and nothing else.
  await expect(picker).toHaveText("Everything");
});

test("the set switcher stays off the pages the set does not filter", async ({ page }) => {
  const crumbs = await twoSets(page);
  for (const path of ["/library", "/tasks", "/sets", "/team", "/api-tokens", "/profile", "/security", "/billing"]) {
    await page.goto(path);
    await expect(crumbs.getByRole("heading", { level: 1 }), path).toBeVisible();
    await expect(crumbs.getByRole("button"), path).toHaveCount(0);
  }
});

test("the top bar fits a phone, team switcher included", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await brain(page);
  // A long set name is cut short on a phone, so the page title keeps room next to it.
  const set = { id: "d", name: "Every single account we have ever connected", is_default: true, account_ids: [], account_count: 0, created_at: "2026-10-01T10:00:00Z", deleted_at: null };
  await page.route(/\/v1\/social-sets(\?.*)?$/, (route) => route.fulfill({ json: [set] }));
  await page.goto("/calendar");
  const title = page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("heading", { name: "Calendar", level: 1 });
  await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("button", { name: `Set: ${set.name}` })).toBeVisible();
  expect(await title.evaluate((el) => el.scrollWidth <= el.clientWidth), "the title is not cut").toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  for (const path of ["/posts", "/team", "/security"]) {
    await page.goto(path);
    await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("heading", { level: 1 })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true);
  }
  // The team switcher is in the top bar on a phone too, not in the phone menu.
  await expect(page.locator("aside button[popovertarget=team-menu]")).toHaveCount(0);
  await page.locator("header button[popovertarget=team-menu]").click();
  await expect(page.locator("#team-menu").getByRole("link", { name: "Upgrade" })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  // Escape closes the team menu.
  await page.locator("#team-menu").getByRole("button", { name: "New team" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator("#team-menu")).toBeHidden();
});

test("a page one level down shows its parent as a crumb, and as a link on the page on a phone", async ({ page }) => {
  await brain(page);
  await page.goto("/posts/new");
  const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
  const main = page.getByRole("main");
  await expect(crumbs.getByRole("heading", { name: "New post", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(main.getByRole("link", { name: "Posts", exact: true })).toBeHidden();
  await crumbs.getByRole("link", { name: "Posts", exact: true }).click();
  await expect(page).toHaveURL("/t/acme22/posts");
  await expect(crumbs.getByRole("heading", { name: "Posts", level: 1 })).toBeVisible();
  await expect(crumbs.getByRole("link", { name: "Posts", exact: true })).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/posts/new");
  await expect(crumbs.getByRole("heading", { name: "New post", level: 1 })).toBeInViewport();
  await expect(crumbs.getByRole("link", { name: "Posts", exact: true })).toBeHidden();
  await expect(main.getByRole("link", { name: "Posts", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("dark theme stays in the app: after signing out the landing page is light", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await brain(page);
  await page.route("**/auth/logout", (route) => route.fulfill({ json: {} }));
  await page.goto("/posts");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(html).toHaveAttribute("data-app", "");
  await accountButton(page).click();
  await accountMenu(page).getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/");
  await expect(html).not.toHaveAttribute("data-app");
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe("rgb(250, 248, 246)");
  expect(await page.evaluate(() => getComputedStyle(document.body).color)).toBe("rgb(18, 18, 18)");
});

test("the account menu holds only personal pages: the team's Plans is under Team, also on the icon rail", async ({ page }) => {
  await brain(page);
  await page.goto("/posts");
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await page.getByRole("button", { name: "Account: Mira" }).click();
  await expect(accountMenu(page).getByRole("link", { name: "Profile" })).toBeVisible();
  await expect(accountMenu(page).getByRole("link", { name: "Plans" })).toHaveCount(0);
  await page.goto("/team");
  await page.getByRole("navigation", { name: "Team" }).getByRole("link", { name: "Plans" }).click();
  await expect(page).toHaveURL("/t/acme22/billing");
});

test("the open mobile menu fits the screen with the account row visible", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await brain(page);
  await page.goto("/posts");
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(accountButton(page)).toBeInViewport({ ratio: 1 });
  const aside = (await page.locator("aside").boundingBox())!;
  expect(aside.y + aside.height).toBeLessThanOrEqual(844);
  await page.screenshot({ path: test.info().outputPath("mobile-menu.png") });
});

const items = async (page: Page) => (await nav(page).locator(":is(a, button).app-nav-link:visible").allInnerTexts()).map((t) => t.trim());
const moreItems = ["Tasks", "Contacts", "Broadcasts", "Newsletters"];

test("the sidebar is lean, with the pages used less often under a More heading at the bottom", { tag: "@cross-browser" }, async ({ page }) => {
  await brain(page);
  await page.goto("/t/acme22/posts");
  // Settings folded into Team's tabs.
  await expect(nav(page).getByRole("link", { name: "Settings" })).toHaveCount(0);
  await openGroup(page, "More");
  // The managers-only Newsletters arrives with the session, one tick after the rest; wait for it before counting.
  await expect(nav(page).getByRole("link", { name: "Newsletters", exact: true })).toBeVisible();
  // The four sit at the end, in their own group, and are links rather than a menu.
  await expect(nav(page).getByRole("button", { name: "More", exact: true })).toBeVisible();
  const last = nav(page).getByRole("link").last();
  await expect(last).toHaveText("Newsletters");
  for (const name of moreItems) await expect(nav(page).getByRole("link", { name, exact: true })).toBeVisible();
  await nav(page).getByRole("link", { name: "Tasks", exact: true }).click();
  await expect(page).toHaveURL("/t/acme22/tasks");
  await expect(nav(page).getByRole("link", { name: "Tasks", exact: true })).toHaveAttribute("aria-current", "page");
  // Still at the end on the icon rail, where the headings are hidden.
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(nav(page).locator("a.app-nav-link:visible").last()).toHaveText("Newsletters");
});

test("a member's More has no Newsletters", async ({ page }) => {
  await brain(page);
  // Added last, so it answers before brain's.
  await page.route("**/auth/me", (route) => route.fulfill({ json: { ...user, current_team: { ...user.current_team, role: "member" } } }));
  await page.goto("/t/acme22/posts");
  await openGroup(page, "More");
  for (const name of ["Tasks", "Contacts", "Broadcasts"]) await expect(nav(page).getByRole("link", { name, exact: true })).toBeVisible();
  await expect(nav(page).getByRole("link", { name: "Newsletters", exact: true })).toHaveCount(0);
});

test("a folded page keeps its sidebar item current and names itself in a tab", async ({ page }) => {
  await brain(page);
  await page.route(/\/v1\/feeds(\?.*)?$/, (route) => route.fulfill({ json: [] }));
  await page.route(/\/v1\/api-tokens$/, (route) => route.fulfill({ json: [] }));
  for (const [url, item, tabs, current] of [
    ["/queue", "Calendar", "Calendar", "Time slots"],
    ["/feeds", "Library", "Library", "Feeds"],
  ]) {
    await page.goto(url);
    const tab = page.getByRole("navigation", { name: tabs }).getByRole("link", { name: current, exact: true });
    await expect(tab, url).toHaveAttribute("aria-current", "page");
    await expect(nav(page).getByRole("link", { name: item, exact: true }), url).toHaveAttribute("aria-current", "page");
  }
  // Testimonials is a tab of Comments, and Client review a tab of Publishing rules (next to Approvals); neither has a sidebar item.
  await expect(nav(page).getByRole("link", { name: "Testimonials", exact: true })).toHaveCount(0);
  await expect(nav(page).getByRole("link", { name: "Client review", exact: true })).toHaveCount(0);
  await page.route(/\/v1\/testimonials(\?.*)?$/, (route) => route.fulfill({ json: { items: [], next_cursor: null } }));
  await page.route(/\/v1\/review-links$/, (route) => route.fulfill({ json: [] }));
  await page.goto("/testimonials");
  await expect(page.getByRole("navigation", { name: "Comments" }).getByRole("link", { name: "Testimonials", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(nav(page).getByRole("link", { name: "Comments", exact: true })).toHaveAttribute("aria-current", "page");
  await page.goto("/review");
  await expect(nav(page).getByRole("link", { name: "Publishing rules", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(nav(page).getByRole("link", { name: "Team", exact: true })).not.toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("navigation", { name: "Publishing rules" }).getByRole("link", { name: "Client review" })).toHaveAttribute("aria-current", "page");
  await page.goto("/api-tokens");
  await expect(page).toHaveURL("/t/acme22/team/tokens");
  await expect(nav(page).getByRole("link", { name: "Developers", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(nav(page).getByRole("link", { name: "Team", exact: true })).not.toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("navigation", { name: "Developers" }).getByRole("link", { name: "API tokens" })).toHaveAttribute("aria-current", "page");
});

test("the lean sidebar and More fit a phone at 390 wide", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await brain(page);
  await page.goto("/t/acme22/calendar/slots");
  await page.getByRole("button", { name: "Menu" }).click();
  await openGroup(page, "More");
  const contacts = nav(page).getByRole("link", { name: "Contacts", exact: true });
  await expect(contacts).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await contacts.click();
  await expect(page).toHaveURL("/t/acme22/contacts");
  // Following a link closes the phone menu too.
  await expect(group(page, "Publish")).toBeHidden();
});
