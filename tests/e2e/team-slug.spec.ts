import { expect, test, type Page } from "@playwright/test";
import { openGroup } from "./nav";

// A team's own address: /t/<slug>/<page>. The code keeps working and is what every call carries.
type Team = { id: string; name: string; code: string; slug: string | null; role: string };
const teams = (): Team[] => [
  { id: "t1", name: "Acme", code: "acme22", slug: null, role: "owner" },
  { id: "t2", name: "Beta", code: "beta33", slug: "beta-co", role: "member" },
];

// brain as the web app sees it: X-Team names the team by code or slug, and PATCH /v1/team changes the slug.
// Returns the X-Team header of every call and the bodies of the PATCH calls.
async function brain(page: Page, all = teams()) {
  const sent: [string, string | null][] = [];
  const patches: unknown[] = [];
  const checks: string[] = [];
  // Whether the sign-in is from the last 10 minutes, as brain sees it.
  const session = { fresh: true };
  await page.addInitScript(() => localStorage.setItem("passkey-prompt-snoozed-at", String(Date.now())));
  await page.route("http://localhost:8080/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const named = req.headers()["x-team"] ?? null;
    sent.push([path, named]);
    const team = named === null ? all[0] : all.find((t) => t.code === named || t.slug === named);
    if (!team) return route.fulfill({ status: 404, json: { error: "not_found" } });
    if (path === "/auth/me") return route.fulfill({ json: { id: "u-me", email: "me@example.com", name: "Me", username: null, current_team: team } });
    if (path === "/v1/teams") return route.fulfill({ json: all });
    if (path === "/v1/slugs/check") {
      const slug = new URL(req.url()).searchParams.get("slug") ?? "";
      checks.push(slug);
      const reason = ["taken", "reserved", "blocked"].includes(slug) ? slug : all.some((t) => t.slug === slug) ? "taken" : null;
      return route.fulfill({ json: { slug, available: reason === null, reason } });
    }
    if (path === "/v1/team/slug" && req.method() === "PATCH") {
      const { slug } = req.postDataJSON();
      patches.push(req.postDataJSON());
      if (!session.fresh) return route.fulfill({ status: 403, json: { error: "reauth_required" } });
      if (slug === "busy") return route.fulfill({ status: 429, json: { error: "slug_changed_too_often" } });
      if (slug === "race") return route.fulfill({ status: 409, json: { error: "slug_taken" } });
      team.slug = slug;
      return route.fulfill({ json: team });
    }
    return route.fulfill({ json: [] });
  });
  return { sent, patches, checks, session };
}
const general = (page: Page) => page.getByRole("region", { name: "Name and address" });
const change = (page: Page) => page.getByRole("dialog", { name: "Change team address" });
const open = (page: Page) => general(page).getByRole("button", { name: "Change address" }).click();

test("an owner sets the team address: the address bar moves and pages keep working with the code in X-Team", async ({ page }) => {
  const { sent, patches, checks } = await brain(page);
  await page.goto("/t/acme22/team");
  const host = new URL(page.url()).host;
  // The page shows the address; changing it is a dialog, not a form on the page.
  await expect(general(page)).toContainText(`${host}/t/acme22`);
  await expect(page.getByLabel("New address")).toHaveCount(0);
  await open(page);
  const dialog = change(page);
  const field = dialog.getByLabel("New address");
  const save = dialog.getByRole("button", { name: "Change the address" });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("");
  await expect(field).toHaveAttribute("placeholder", "acme22");
  await expect(dialog).toContainText(`Current address ${host}/t/acme22`);
  await expect(dialog).toContainText("3 to 32 lowercase letters, digits or dashes. Short is best: it is in every link.");
  // What happens to the old links is said before anything is sent.
  await expect(dialog).toContainText("Every link to the team changes.");
  await expect(dialog).toContainText("The old address stops being the team's address the moment you change it: every link to it redirects here, for a year, so an outdated link still lands on this team.");
  await expect(dialog).toContainText("3 times in 30 days");
  await expect(save).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Use the default address" })).toHaveCount(0);
  // Escape and a click outside close it, and the focus goes back to the button.
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(general(page).getByRole("button", { name: "Change address" })).toBeFocused();
  await open(page);
  await page.mouse.click(5, 5);
  await expect(dialog).toHaveCount(0);
  await open(page);

  // Checked while typing, with brain's rules; nothing is sent while it is wrong.
  await field.fill("ac");
  await expect(dialog).toContainText("Use 3 to 32 characters.");
  await field.fill("ac_me");
  await expect(dialog).toContainText("Use only lowercase letters, digits and dashes.");
  await field.fill("ac--me");
  await expect(dialog).toContainText("Use one dash at a time");
  await field.fill("-acme");
  await expect(dialog).toContainText("Start and end with a letter or digit.");
  await expect(save).toBeDisabled();
  await field.press("Enter");
  expect(patches).toEqual([]);
  expect(checks).toEqual([]);

  // Brain says why an address is not free, as it is typed.
  for (const [typed, text] of [
    ["taken", "That address is taken, or another team gave it up lately."],
    ["reserved", "That address is reserved."],
    ["blocked", "That address is not allowed."],
    ["beta-co", "That address is taken"],
  ]) {
    await field.fill(typed);
    await expect(dialog).toContainText(text);
    await expect(save).toBeDisabled();
  }
  await field.fill("Acme");
  await expect(field).toHaveValue("acme");
  await expect(dialog).toContainText("That address is free.");
  await expect(save).toBeEnabled();
  sent.length = 0;
  expect(patches).toEqual([]);
  await save.click();
  await expect(page.getByText(`The team address is now ${host}/t/acme. Links to the old address redirect here for a year.`)).toBeFocused();
  expect(patches).toEqual([{ slug: "acme", team: "acme22" }]);
  // No reload: the dialog is gone, the address bar moved and the page and the sidebar show the new address.
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL("/t/acme/team");
  await expect(general(page)).toContainText(`${host}/t/acme`);
  await openGroup(page, "Publish");
  await expect(page.locator("aside").getByRole("link", { name: "Calendar" })).toHaveAttribute("href", "/t/acme/calendar");
  await page.locator("aside").getByRole("link", { name: "Posts" }).click();
  await expect(page).toHaveURL("/t/acme/posts");
  await expect(page.getByRole("heading", { name: "Posts", level: 1 })).toBeVisible();
  await expect.poll(() => sent.some(([path]) => path === "/v1/posts")).toBe(true);
  // Every call still names the team by its permanent code.
  expect(sent.filter(([, named]) => named !== "acme22")).toEqual([]);

  // Old links redirect and settle on the short address, with the path and the query.
  await page.goto("/t/acme22/posts?status=draft");
  await expect(page).toHaveURL("/t/acme/posts?status=draft");
  await expect(page.getByRole("heading", { name: "Posts", level: 1 })).toBeVisible();
  await page.goto("/inbox/i7?item=p1");
  await expect(page).toHaveURL("/t/acme/inbox/i7?item=p1");
  // The slug address itself: only the session check can name the slug, every other call carries the code.
  sent.length = 0;
  await page.goto("/t/acme/posts");
  await expect(page.getByRole("heading", { name: "Posts", level: 1 })).toBeVisible();
  await expect.poll(() => sent.some(([path]) => path === "/v1/posts")).toBe(true);
  expect(sent.filter(([path, named]) => named !== "acme22" && !(path === "/auth/me" && named === "acme"))).toEqual([]);
  await openGroup(page, "Publish");
  await page.locator("aside").getByRole("link", { name: "Accounts" }).click();
  await expect(page).toHaveURL("/t/acme/connections");
});

test("a refused change is said plainly, and the default address clears it", async ({ page }) => {
  const all = teams();
  all[0].slug = "acme";
  const { patches } = await brain(page, all);
  await page.goto("/t/acme/team");
  await open(page);
  const dialog = change(page);
  const field = dialog.getByLabel("New address");
  await expect(field).toHaveValue("acme");
  for (const [slug, text] of [
    ["race", "That address is taken, or another team gave it up lately. Pick a different one."],
    ["busy", "The address was changed 3 times in the last 30 days, the most allowed. Try again later."],
  ]) {
    await field.fill(slug);
    await expect(dialog).toContainText("That address is free.");
    await dialog.getByRole("button", { name: "Change the address" }).click();
    // Said in the dialog, which stays open with what was typed.
    await expect(dialog.getByRole("alert")).toContainText(text);
    await expect(page).toHaveURL("/t/acme/team");
    await expect(field).toHaveValue(slug);
  }
  await dialog.getByRole("button", { name: "Use the default address" }).click();
  await expect(page.getByText(`The team is back on its default address, ${new URL(page.url()).host}/t/acme22.`)).toBeFocused();
  expect(patches.at(-1)).toEqual({ slug: null, team: "acme22" });
  await expect(page).toHaveURL("/t/acme22/team");
  await open(page);
  await expect(field).toHaveValue("");
  await expect(dialog.getByRole("button", { name: "Use the default address" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await openGroup(page, "Publish");
  await expect(page.locator("aside").getByRole("link", { name: "Posts" })).toHaveAttribute("href", "/t/acme22/posts");
});

// The bug this guards: brain refused the change until the sign-in was fresh, the passkey check passed, and nothing sent
// the change again, so the address stayed as it was while the page said "Confirmed".
test("an address change that needs a fresh sign-in carries on by itself once it is confirmed", { tag: "@cross-browser" }, async ({ page }) => {
  const { patches, session } = await brain(page);
  session.fresh = false;
  let mailed = 0;
  await page.route("**/auth/link/me", (route) => {
    mailed += 1;
    return route.fulfill({ status: 202, json: { status: "sent" } });
  });
  await page.goto("/t/acme22/team");
  const host = new URL(page.url()).host;
  await open(page);
  await change(page).getByLabel("New address").fill("acme");
  await expect(change(page)).toContainText("That address is free.");
  await change(page).getByRole("button", { name: "Change the address" }).click();

  // One flow: Confirm it's you takes the place of the address dialog, with the reason, and nothing is said on the page under it.
  const reauth = page.getByRole("dialog", { name: "Confirm it's you" });
  await expect(reauth).toContainText("Confirm it's you to change the team address.");
  await expect(reauth.getByRole("button", { name: "Use passkey" })).toBeFocused();
  await expect(change(page)).toBeHidden();
  await expect(general(page).getByRole("alert")).toHaveCount(0);
  expect(patches).toEqual([{ slug: "acme", team: "acme22" }]);

  // The emailed link: a waiting state, a resend, and a plain word when this browser is not confirmed yet.
  await reauth.getByRole("button", { name: "Email me a link" }).click();
  await expect(reauth.getByRole("status")).toContainText("We emailed you a sign-in link. Open it in this browser, then come back to this tab.");
  await reauth.getByRole("button", { name: "Send again" }).click();
  await expect(reauth.getByRole("status")).toContainText("We emailed you another link.");
  expect(mailed).toBe(2);
  await reauth.getByRole("button", { name: "I opened the link" }).click();
  await expect(reauth.getByRole("alert")).toContainText("Not confirmed in this browser yet.");
  expect(patches).toEqual([{ slug: "acme", team: "acme22" }, { slug: "acme", team: "acme22" }]);
  await expect(page).toHaveURL("/t/acme22/team");

  // Confirmed: the same change is sent again, without the form being filled in twice, and the app lands on the new address.
  session.fresh = true;
  await reauth.getByRole("button", { name: "I opened the link" }).click();
  await expect(page.getByText(`The team address is now ${host}/t/acme. Links to the old address redirect here for a year.`)).toBeFocused();
  expect(patches).toEqual([{ slug: "acme", team: "acme22" }, { slug: "acme", team: "acme22" }, { slug: "acme", team: "acme22" }]);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL("/t/acme/team");
  await expect(general(page)).toContainText(`${host}/t/acme`);
  await openGroup(page, "Publish");
  await expect(page.locator("aside").getByRole("link", { name: "Posts" })).toHaveAttribute("href", "/t/acme/posts");
  // The old address still leads here.
  await page.goto("/t/acme22/team");
  await expect(page).toHaveURL("/t/acme/team");
});

test("closing Confirm it's you changes nothing and says so in the dialog it came from", async ({ page }) => {
  const { patches, session } = await brain(page);
  session.fresh = false;
  await page.goto("/t/acme22/team");
  await open(page);
  await change(page).getByLabel("New address").fill("acme");
  await expect(change(page)).toContainText("That address is free.");
  await change(page).getByRole("button", { name: "Change the address" }).click();
  const reauth = page.getByRole("dialog", { name: "Confirm it's you" });
  await expect(reauth).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(reauth).toHaveCount(0);
  // Back in the address dialog, with what was typed.
  await expect(change(page).getByRole("alert")).toContainText("You did not confirm it is you, so nothing changed.");
  await expect(change(page).getByLabel("New address")).toHaveValue("acme");
  expect(patches).toEqual([{ slug: "acme", team: "acme22" }]);
  await expect(page).toHaveURL("/t/acme22/team");
});

// A change waiting on Confirm it's you belongs to the page it was asked on: Back closes the dialog and drops it, so it
// can never be sent from another page, or for another team the tab has moved to.
test("leaving the page drops a change that waits on Confirm it's you", { tag: "@cross-browser" }, async ({ page }) => {
  const { patches, session } = await brain(page);
  session.fresh = false;
  await page.goto("/t/acme22/home");
  await openGroup(page, "Workspace");
  await page.locator("aside").getByRole("link", { name: "Team", exact: true }).click();
  await expect(page).toHaveURL("/t/acme22/team");
  await open(page);
  await change(page).getByLabel("New address").fill("acme");
  await expect(change(page)).toContainText("That address is free.");
  await change(page).getByRole("button", { name: "Change the address" }).click();
  const reauth = page.getByRole("dialog", { name: "Confirm it's you" });
  await expect(reauth).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL("/t/acme22/home");
  await expect(reauth).toHaveCount(0);
  // The sign-in turning fresh now sends nothing.
  session.fresh = true;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.waitForTimeout(500);
  expect(patches).toEqual([{ slug: "acme", team: "acme22" }]);
});

test("a member reads the team address and cannot change it", async ({ page }) => {
  await brain(page);
  await page.goto("/t/beta33/team");
  await expect(page).toHaveURL("/t/beta-co/team");
  await expect(page.getByText("You are a member of Beta.")).toBeVisible();
  await expect(general(page)).toContainText(`${new URL(page.url()).host}/t/beta-co`);
  await expect(general(page).getByRole("textbox")).toHaveCount(0);
  await expect(general(page).getByRole("button")).toHaveCount(0);
});

test("two tabs on two teams each act in their own, by slug or code", async ({ context }) => {
  const all = teams();
  all[0].slug = "acme";
  const one = await context.newPage();
  const two = await context.newPage();
  const a = await brain(one, all);
  const b = await brain(two, all);
  await one.goto("/t/acme/posts");
  await two.goto("/t/beta33/posts");
  await expect(two).toHaveURL("/t/beta-co/posts");
  await expect(one.locator("header button[popovertarget=team-menu]")).toContainText("Acme");
  await expect(two.locator("header button[popovertarget=team-menu]")).toContainText("Beta");
  await one.locator("aside").getByRole("link", { name: "Calendar" }).click();
  await two.locator("aside").getByRole("link", { name: "Calendar" }).click();
  await expect(one).toHaveURL("/t/acme/calendar");
  await expect(two).toHaveURL("/t/beta-co/calendar");
  await expect.poll(() => a.sent.filter(([path]) => path === "/v1/posts").length).toBeGreaterThan(1);
  await expect.poll(() => b.sent.filter(([path]) => path === "/v1/posts").length).toBeGreaterThan(1);
  expect(a.sent.slice(1).filter(([, named]) => named !== "acme22")).toEqual([]);
  expect(b.sent.filter(([, named]) => named !== "beta33")).toEqual([]);
});

test("an admin reads the team address and only an owner changes it", async ({ page }) => {
  const all = teams();
  all[0].role = "admin";
  await brain(page, all);
  await page.goto("/t/acme22/team");
  await expect(page.getByRole("heading", { name: "Name and address" })).toBeVisible();
  await expect(general(page)).toContainText(`${new URL(page.url()).host}/t/acme22`);
  await expect(general(page)).toContainText("Only an owner changes the address.");
  await expect(general(page).getByLabel("Name")).toBeVisible();
  await expect(general(page).getByRole("button", { name: "Change address" })).toHaveCount(0);
});

test("a new team can be made with an address, checked as it is typed, or without one", async ({ page }) => {
  const all = teams();
  const created: unknown[] = [];
  await brain(page, all);
  // Registered after brain(), so it answers first.
  await page.route("http://localhost:8080/v1/teams", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const body = route.request().postDataJSON();
    created.push(body);
    const team = { id: "t9", name: body.name, code: "new999", slug: body.slug ?? null, role: "owner" };
    all.push(team);
    return route.fulfill({ status: 201, json: team });
  });
  await page.goto("/t/acme22/home");
  await page.locator("header button[popovertarget=team-menu]").click();
  // Each team shows its address in the switcher.
  await expect(page.getByRole("button", { name: /Beta/ })).toContainText("/t/beta-co");
  await page.getByRole("button", { name: "New team" }).click();
  await page.getByLabel("New team name").fill("Moon Shot Labs");
  // Suggested from the name; empty means the automatic address.
  const slug = page.getByLabel("Address (optional)");
  await expect(slug).toHaveValue("");
  await expect(slug).toHaveAttribute("placeholder", "automatic");
  await page.getByRole("button", { name: "Use moon-shot-labs" }).click();
  await expect(slug).toHaveValue("moon-shot-labs");
  await expect(page.getByText("That address is free.")).toBeVisible();
  await slug.fill("taken");
  await expect(page.getByText("That address is taken, or another team gave it up lately.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create team" })).toBeDisabled();
  await slug.fill("moon-shot");
  await expect(page.getByText("That address is free.")).toBeVisible();
  await page.getByRole("button", { name: "Create team" }).click();
  await expect(page).toHaveURL("/t/moon-shot/home");
  expect(created).toEqual([{ name: "Moon Shot Labs", slug: "moon-shot" }]);

  // Left empty, no address is sent and the team starts at its code.
  await page.getByRole("button", { name: "New team" }).click();
  await page.getByLabel("New team name").fill("Plain");
  await page.getByRole("button", { name: "Create team" }).click();
  expect(created.at(-1)).toEqual({ name: "Plain" });
});
