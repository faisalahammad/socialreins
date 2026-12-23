import { expect, test } from "@playwright/test";

const code = "k7q2mfx4ab";
const publicPost = {
  team: "Acme",
  body: "Hello from Acme",
  media: [],
  thread: [],
  details: "",
  newsletter: false,
  published_at: "2026-11-03T08:00:00Z",
  links: [],
};

test("a visitor reports a public page with a reason, a note and an email", async ({ page }) => {
  await page.route(`**/v1/public/pages/${code}`, (route) => route.fulfill({ json: publicPost }));
  await page.route("**/auth/providers", (route) => route.fulfill({ json: { google: false, turnstile_site_key: null } }));
  const sent: unknown[] = [];
  await page.route(`**/v1/public/pages/${code}/report`, (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status: 202, json: {} });
  });
  await page.goto(`/p/${code}`);
  await expect(page.getByText("Hello from Acme")).toBeVisible();
  await page.getByText("Report this page").click();
  await page.getByLabel("What is wrong with it?").selectOption("spam");
  await page.getByLabel("More detail (optional)").fill("Sells pills");
  await page.getByLabel("Email for an answer (optional)").fill("me@example.com");
  await page.getByRole("button", { name: "Send the report" }).click();
  await expect(page.getByText("Thank you. We read every report.")).toBeVisible();
  expect(sent).toEqual([{ reason: "spam", message: "Sells pills", email: "me@example.com" }]);
});

test("a report that brain refuses says why", async ({ page }) => {
  await page.route(`**/v1/public/pages/${code}`, (route) => route.fulfill({ json: publicPost }));
  await page.route("**/auth/providers", (route) => route.fulfill({ json: { google: false, turnstile_site_key: null } }));
  await page.route(`**/v1/public/pages/${code}/report`, (route) => route.fulfill({ status: 429, json: { error: "rate_limited" } }));
  await page.goto(`/p/${code}`);
  await page.getByText("Report this page").click();
  await page.getByRole("button", { name: "Send the report" }).click();
  await expect(page.getByText("Too many reports from this connection. Try again later.")).toBeVisible();
});

test("an admin sees the reports and takes a page, a wall and a link in bio page down", async ({ page }) => {
  await page.route("**/auth/me", (route) =>
    route.fulfill({ json: { id: "u-me", email: "me@example.com", name: "Me", username: null, is_admin: true, current_team: { id: "t1", name: "Acme", code: "acme22", role: "owner" } } }),
  );
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: [] }));
  const report = { id: "r1", kind: "page", target: code, team_id: "t9", team: "Shady Co", reason: "phishing", message: "Asks for a password", contact: null, created_at: "2026-11-26T08:00:00Z", reports: 2, taken_down: false };
  const wall = { id: "r2", kind: "wall", target: "acme", team_id: "t8", team: "Acme", reason: "spam", message: "A fake quote", contact: "me@example.com", created_at: "2026-11-27T08:00:00Z", reports: 1, taken_down: false };
  const bio = { id: "r3", kind: "bio", target: "acme-coffee", team_id: "t7", team: "Beans", reason: "phishing", message: "A fake shop", contact: null, created_at: "2026-11-25T08:00:00Z", reports: 1, taken_down: false };
  const calls: unknown[] = [];
  await page.route("**/v1/admin/bio/acme-coffee/takedown", (route) => {
    calls.push({ path: "bio", body: route.request().postDataJSON() });
    return route.fulfill({ status: 204 });
  });
  await page.route("**/v1/admin/page-reports", (route) => route.fulfill({ json: { reports: [wall, report, bio] } }));
  await page.route(`**/v1/admin/pages/${code}/takedown`, (route) => {
    calls.push({ path: "page", body: route.request().postDataJSON() });
    return route.fulfill({ status: 204 });
  });
  await page.route("**/v1/admin/walls/acme/takedown", (route) => {
    calls.push({ path: "wall", body: route.request().postDataJSON() });
    return route.fulfill({ status: 204 });
  });
  await page.goto("/admin/reports");
  await expect(page.getByText("Shady Co")).toBeVisible();
  await expect(page.getByText("Asks for a password")).toBeVisible();
  await expect(page.getByText("A fake quote")).toBeVisible();
  // The wall row says which wall, and links to it.
  await expect(page.getByRole("link", { name: "acme", exact: true })).toHaveAttribute("href", "/wall/acme");

  await page.getByRole("button", { name: `Take down the page ${code}` }).click();
  await expect(page.getByText(`The page ${code} is down.`)).toBeVisible();
  await expect(page.getByRole("button", { name: `Bring back the page ${code}` })).toBeVisible();

  await page.getByRole("button", { name: "Take down the wall acme" }).click();
  await expect(page.getByText("The wall acme is down.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Bring back the wall acme" })).toBeVisible();
  await page.getByRole("button", { name: "Bring back the wall acme" }).click();
  await expect(page.getByText("The wall acme is back.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Take down the wall acme" })).toBeVisible();

  await expect(page.getByRole("link", { name: "acme-coffee", exact: true })).toHaveAttribute("href", "/l/acme-coffee");
  await page.getByRole("button", { name: "Take down the link in bio page acme-coffee" }).click();
  await expect(page.getByText("The link in bio page acme-coffee is down.")).toBeVisible();

  expect(calls).toEqual([
    { path: "page", body: { taken_down: true } },
    { path: "wall", body: { hidden: true } },
    { path: "wall", body: { hidden: false } },
    { path: "bio", body: { taken_down: true } },
  ]);
});

test("an admin looks a short link up and switches it, and all links of its team, off and on", async ({ page }) => {
  await page.route("**/auth/me", (route) =>
    route.fulfill({ json: { id: "u-me", email: "me@example.com", name: "Me", username: null, is_admin: true, current_team: { id: "t1", name: "Acme", code: "acme22", role: "owner" } } }),
  );
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: [] }));
  await page.route("**/v1/admin/page-reports", (route) => route.fulfill({ json: { reports: [] } }));
  const link = { code: "Ab3dEf9", url: "https://login.example.net/verify", disabled: false, team: "shady", team_id: "t9", team_disabled: false, platform: "x", clicks: 1204 };
  const calls: unknown[] = [];
  await page.route("**/v1/admin/short-links/*", (route) => {
    if (!route.request().url().endsWith("/Ab3dEf9")) return route.fulfill({ status: 404, json: { error: "not_found" } });
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON();
      calls.push({ link: body });
      link.disabled = body.disabled;
    }
    return route.fulfill({ json: link });
  });
  await page.route("**/v1/admin/teams/t9/short-links", (route) => {
    calls.push({ team: route.request().postDataJSON() });
    return route.fulfill({ status: 204 });
  });
  await page.goto("/admin/reports");
  const field = page.getByLabel("Reported short link");
  const lookUp = page.getByRole("button", { name: "Look up" });
  await field.fill("https://example.com/page");
  await lookUp.click();
  await expect(page.getByText("Paste a short link, or its 7 characters.")).toBeVisible();
  await field.fill("ZZZZZZZ");
  await lookUp.click();
  await expect(page.getByText("No short link has that code.")).toBeVisible();

  await field.fill("https://socialreins.com/l/Ab3dEf9");
  await lookUp.click();
  // Shown as text: an admin does not open a phishing page by a slip.
  await expect(page.getByText("https://login.example.net/verify")).toBeVisible();
  await expect(page.getByRole("link", { name: /login\.example/ })).toHaveCount(0);
  await expect(page.getByText("1,204")).toBeVisible();
  await page.getByRole("button", { name: "Switch this link off" }).click();
  await expect(page.getByText("The link is off.")).toBeVisible();
  await page.getByRole("button", { name: "Switch this link on" }).click();
  await expect(page.getByText("The link works again.")).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Switch off all links of the team" }).click();
  await expect(page.getByText("All short links of shady are off.")).toBeVisible();
  await expect(page.getByText("Off with all links of its team")).toBeVisible();
  await page.getByRole("button", { name: "Switch the team's links on" }).click();
  await expect(page.getByText("The short links of shady work again.")).toBeVisible();
  expect(calls).toEqual([{ link: { disabled: true } }, { link: { disabled: false } }, { team: { disabled: true } }, { team: { disabled: false } }]);
});
