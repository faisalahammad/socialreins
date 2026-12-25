import { expect, test } from "@playwright/test";
import { appStatus, appStatusIndexed, stateLabels, summaryLine, stateCounts } from "../../lib/app-status";

test.beforeEach(async ({ page }) => {
  await page.route("**/auth/me", (r) => r.fulfill({ status: 401, json: { error: "unauthorized" } }));
});

test("the app status page says what it is, sums up the networks and shows every one with its state and date", async ({ page }) => {
  await page.goto("/app-status");
  await expect(page.getByRole("heading", { name: "App status", level: 1 })).toBeVisible();
  await expect(page.getByText(/reviews an app before it lets that app read comments and messages/)).toBeVisible();
  await expect(page.getByTestId("app-status-summary")).toHaveText(`${appStatus.length} networks: ${summaryLine(stateCounts())}`);

  for (const e of appStatus) {
    const card = page.getByTestId(`app-status-${e.slug}`);
    await expect(card.getByRole("heading", { name: e.name, level: 2 })).toBeVisible();
    // The state is words, not only a colour.
    await expect(card.locator(".badge")).toContainText(stateLabels[e.state]);
    await expect(card).toContainText("What we are waiting for:");
    await expect(card.locator("time")).toHaveAttribute("datetime", e.checked);
    await expect(card).toContainText("Last checked");
  }
  // Every network with a page of its own is named on it, and the eleven the app connects are all here.
  for (const name of ["Facebook", "Instagram", "Threads", "LinkedIn", "Bluesky", "X", "TikTok", "YouTube", "Pinterest", "Mastodon", "Telegram"]) {
    await expect(page.getByRole("heading", { name, level: 2, exact: true })).toBeVisible();
  }
  // Telegram's Inbox was tried on real Telegram, so the card says it works.
  const telegram = page.getByTestId("app-status-telegram");
  await expect(telegram).toContainText("Read this chat's inbox");
  await expect(telegram).not.toContainText("not built yet");
  await expect(telegram).not.toContainText("not tried live");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("each row of the table jumps to its network's card", async ({ page }) => {
  await page.goto("/app-status");
  await page.getByRole("table").getByRole("link", { name: "TikTok" }).click();
  await expect(page).toHaveURL(/#tiktok$/);
  await expect(page.getByTestId("app-status-tiktok")).toBeInViewport();
});

test("the page tells self-hosters that their own install uses its own apps, and points at the docs", async ({ page }) => {
  await page.goto("/app-status");
  await expect(page.getByText(/self-hosted install creates its own apps on each network/)).toBeVisible();
  await expect(page.getByRole("link", { name: "which networks do what in your own SocialReins" })).toHaveAttribute("href", "/docs/self-hosted/networks");
});

test("the footer of a public page links to the app status page", async ({ page }) => {
  await page.goto("/contact");
  await page.locator("footer").getByRole("link", { name: "App status", exact: true }).click();
  await expect(page).toHaveURL(/\/app-status$/);
  await expect(page.getByRole("heading", { name: "App status", level: 1 })).toBeVisible();
});

test("the status page, a network page and the docs networks page link to it", async ({ page }) => {
  await page.goto("/status");
  await page.getByRole("link", { name: "See the app status" }).click();
  await expect(page).toHaveURL(/\/app-status$/);

  await page.goto("/bluesky");
  await page.getByRole("main").getByRole("link", { name: "app status", exact: true }).click();
  await expect(page).toHaveURL(/\/app-status$/);

  await page.goto("/docs/cloud/networks");
  await page.getByRole("article").getByRole("link", { name: "App status", exact: true }).click();
  await expect(page).toHaveURL(/\/app-status$/);
});

test("every network page links to the app status page", async ({ request }) => {
  for (const slug of ["bluesky", "threads", "linkedin", "facebook", "instagram", "youtube", "x", "tiktok", "pinterest"]) {
    const html = await (await request.get(`/${slug}`)).text();
    expect(html, slug).toContain('href="/app-status"');
  }
});

test("search engines see the page only when lib/app-status.ts offers it", async ({ page, request }) => {
  await page.goto("/app-status");
  const robots = page.locator('meta[name="robots"]');
  const sitemap = await (await request.get("/sitemap.xml")).text();
  if (appStatusIndexed) {
    await expect(robots).toHaveCount(0);
    expect(sitemap).toContain("<loc>https://socialreins.com/app-status</loc>");
    await expect(page).toHaveTitle(/App status/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://socialreins.com/app-status");
  } else {
    await expect(robots).toHaveAttribute("content", /noindex/);
    expect(sitemap).not.toContain("/app-status");
  }
});
