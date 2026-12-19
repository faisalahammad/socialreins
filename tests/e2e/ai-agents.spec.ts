import { expect, test } from "@playwright/test";
import { aiAgents } from "../../lib/ai-agents";

test("the AI Agents menu lists every agent with its icon and links to its page", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Site" });
  const summary = nav.locator("summary", { hasText: "AI Agents" });
  await expect(summary).toBeVisible();
  await summary.click();
  for (const agent of aiAgents) {
    await expect(nav.getByRole("link", { name: agent.name, exact: true })).toHaveAttribute("href", `/ai-agents/${agent.slug}`);
  }
  await expect(nav.getByRole("link", { name: "All AI agents and setup guides" })).toHaveAttribute("href", "/ai-agents");
  // Three columns at desktop width, inside the viewport.
  const panel = nav.locator("ul").filter({ has: page.getByRole("link", { name: "OpenAI dots" }) });
  const box = (await panel.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(1280);
  const columns = await panel.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
  expect(columns).toBe(3);
  await nav.getByRole("link", { name: "Cursor", exact: true }).click();
  await expect(page).toHaveURL(/\/ai-agents\/cursor$/);
  await expect(page.getByRole("heading", { name: "Schedule social media posts with Cursor", level: 1 })).toBeVisible();
});

test("the header organizes Features first, then Socials, then AI Agents", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Site" });
  await expect(nav.locator("summary").nth(0)).toHaveText(/Features/);
  await expect(nav.locator("summary").nth(1)).toHaveText(/Socials/);
  await expect(nav.locator("summary").nth(2)).toHaveText(/AI Agents/);
  await expect(nav.getByRole("link", { name: "Pricing", exact: true })).toBeVisible();
  // Narrower screens keep Features and Pricing, move Socials into Features below a laptop, then AI Agents below a wide screen.
  await page.setViewportSize({ width: 1100, height: 844 });
  await expect(nav.locator("summary", { hasText: "Socials" })).toBeVisible();
  await expect(nav.locator("summary", { hasText: "AI Agents" })).toBeHidden();
  await page.setViewportSize({ width: 800, height: 844 });
  await expect(nav.locator("summary", { hasText: "Socials" })).toBeHidden();
  await nav.getByText("Features", { exact: true }).click();
  await expect(nav.getByRole("link", { name: /^Socials/ })).toHaveAttribute("href", "/socials");
  await expect(nav.getByRole("link", { name: /^AI agents/ })).toHaveAttribute("href", "/ai-agents");
});

test("the header fits at every width with the AI Agents menu", async ({ page }) => {
  for (const width of [320, 390, 640, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `page fits at ${width}`).toBe(true);
    expect(await page.locator("header").first().evaluate((h) => h.scrollWidth <= h.clientWidth), `header fits at ${width}`).toBe(true);
  }
});

test("every agent page renders its guide and the MCP address", async ({ request }) => {
  for (const agent of aiAgents) {
    const res = await request.get(`/ai-agents/${agent.slug}`);
    expect(res.status(), agent.slug).toBe(200);
    const html = await res.text();
    expect(html, agent.slug).toContain(agent.headline);
    expect(html, agent.slug).toContain("https://brain.socialreins.com/mcp");
  }
  expect((await request.get("/ai-agents/not-an-agent")).status()).toBe(404);
});

test("the AI agents hub lists all 24 agents and fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ai-agents");
  await expect(page.getByRole("heading", { name: "AI agents for social media", level: 1 })).toBeVisible();
  for (const agent of aiAgents) {
    await expect(page.locator(`main a[href="/ai-agents/${agent.slug}"]:visible`).first()).toBeVisible();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("on a phone the menu lists AI agents and opens one", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("banner").getByLabel("Menu").click();
  const pages = page.getByRole("navigation", { name: "Pages" });
  await pages.getByText("AI agents", { exact: true }).click();
  await expect(pages.getByRole("link", { name: "OpenClaw", exact: true })).toHaveAttribute("href", "/ai-agents/openclaw");
  await pages.getByRole("link", { name: "All AI agents", exact: true }).click();
  await expect(page).toHaveURL(/\/ai-agents$/);
});
