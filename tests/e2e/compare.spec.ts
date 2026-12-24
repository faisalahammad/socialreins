import { expect, test } from "@playwright/test";

const rivals = { postsyncer: "PostSyncer", manychat: "Manychat", buffer: "Buffer", hootsuite: "Hootsuite", later: "Later", postiz: "Postiz", publer: "Publer", socialbee: "SocialBee", metricool: "Metricool", "sprout-social": "Sprout Social", "post-bridge": "Post Bridge", mixpost: "Mixpost", ayrshare: "Ayrshare", socialpilot: "SocialPilot", agorapulse: "Agorapulse", planable: "Planable", typefully: "Typefully", chatfuel: "Chatfuel", "upload-post": "Upload-Post", openquok: "OpenQuok" };
// Manychat's column was not read again on the 19th, and the last eight tools were read on the 21st (lib/compare.ts).
const readOn21st = ["post-bridge", "mixpost", "ayrshare", "socialpilot", "agorapulse", "planable", "typefully", "chatfuel"];
const readOn1st = ["upload-post", "openquok"];
// Postiz, Buffer and Manychat were read again in full on 9 December.
const checked = (slug: string) =>
  ["manychat", "postiz", "buffer"].includes(slug) ? "9 December 2026" : readOn1st.includes(slug) ? "1 December 2026" : readOn21st.includes(slug) ? "21 November 2026" : "19 November 2026";

test("the compare page lists every tool", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Compare", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Compare SocialReins", level: 1 })).toBeVisible();
  for (const [slug, name] of Object.entries(rivals)) {
    await expect(page.getByRole("link", { name: new RegExp(`^SocialReins vs ${name}`) })).toHaveAttribute("href", `/compare/${slug}`);
  }
});

// One test a page: all twenty in one test ran out of its 30 seconds on a slow CI machine.
for (const [slug, name] of Object.entries(rivals)) {
  test(`the ${name} comparison has a table, sources and a date`, async ({ page }) => {
    await page.goto(`/compare/${slug}`);
    await expect(page.getByRole("heading", { name: `SocialReins vs ${name}`, level: 1 })).toBeVisible();
    const table = page.getByRole("table");
    await expect(table.getByRole("columnheader", { name: "SocialReins", exact: true })).toBeVisible();
    await expect(table.getByRole("columnheader", { name, exact: true })).toBeVisible();
    await expect(page.getByText(`comes from its own website, checked on ${checked(slug)}`)).toBeVisible();
    await expect(page.getByRole("heading", { name: `Pick ${name} if` })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sources" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Other comparisons" }).getByRole("link")).toHaveCount(19);
  });
}

test("outside links on a compare page open in a new tab and pass no ranking", async ({ page }) => {
  await page.goto("/compare/sprout-social");
  const source = page.locator('a[href="https://sproutsocial.com/pricing/"]');
  await expect(source).toHaveAttribute("rel", /nofollow/);
  await expect(source).toHaveAttribute("target", "_blank");
});

test("a compare page fits a phone: the table scrolls, the page does not", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/compare/buffer");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto("/compare");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
