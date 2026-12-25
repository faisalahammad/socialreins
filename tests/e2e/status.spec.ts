import { expect, test } from "@playwright/test";

test("the status page says whether the site and the API answer, who is responsible and how fast we reply", async ({ page }) => {
  await page.route("**/auth/me", (r) => r.fulfill({ status: 401, json: { error: "unauthorized" } }));
  await page.goto("/status");
  await expect(page.getByRole("heading", { name: "Status", level: 1 })).toBeVisible();
  await expect(page.getByTestId("status-web")).toContainText("Answering");
  // The test server has no brain behind it, so the API check says so instead of guessing.
  await expect(page.getByTestId("status-api")).toContainText("Not answering");
  await expect(page.getByTestId("status-summary")).toContainText("The API is not answering right now.");
  await expect(page.getByText(/Checked \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC/)).toBeVisible();
  await expect(page.getByRole("link", { name: "info@socialreins.com" })).toHaveAttribute("href", "mailto:info@socialreins.com");
  await expect(page.getByText("Harun R Rayhan is responsible for outages, and we reply within one business day.")).toBeVisible();
  // A live page is not for search results.
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("the footer of a public page links to the status page", async ({ page }) => {
  await page.route("**/auth/me", (r) => r.fulfill({ status: 401, json: { error: "unauthorized" } }));
  await page.goto("/contact");
  await page.locator("footer").getByRole("link", { name: "Status", exact: true }).click();
  await expect(page).toHaveURL(/\/status$/);
});

test("the sitemap does not list the status page", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).not.toContain("/status");
});
