import { expect, test } from "@playwright/test";

test("privacy policy covers Google user data and is dated", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: "Privacy Policy", level: 1 })).toBeVisible();
  await expect(page.getByText("Last updated 25 December 2026")).toBeVisible();
  await expect(page.getByText(/Where you came from: if you followed a link we posted/)).toBeVisible();
  // AI: off until a team turns it on, and what suggestions send.
  await expect(page.getByText(/AI is off for a team until an owner or admin turns it on/)).toBeVisible();
  await expect(page.getByText(/Reply suggestions, when a member asks for them/)).toBeVisible();
  // Learning: per team only, never to train a model, gone with the comment.
  await expect(page.getByText(/used only for that team.s suggestions, never for another team and\s+never to train any model/)).toBeVisible();
  await expect(page.getByText(/whether it was typed by hand, an AI suggestion sent as it was/)).toBeVisible();
  await expect(page.getByText(/With learning off, none of this is kept/)).toBeVisible();
  await expect(page.getByText(/openid, email and profile/)).toBeVisible();
  // YouTube's developer policies: name the API Services, link Google's policy and where access ends.
  await expect(page.getByText(/SocialReins uses YouTube API Services/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Google Privacy Policy" })).toHaveAttribute("href", "http://www.google.com/policies/privacy");
  await expect(page.getByRole("link", { name: "Google's security settings page" })).toHaveAttribute(
    "href",
    "https://security.google.com/settings/security/permissions",
  );
  await expect(page.getByText(/including the Limited Use requirements/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Google API Services User Data Policy" })).toHaveAttribute(
    "href",
    "https://developers.google.com/terms/api-services-user-data-policy",
  );
  await expect(page.getByRole("link", { name: "contact us" }).first()).toHaveAttribute("href", "/contact");
  await expect(page.getByRole("link", { name: "Data Deletion" })).toHaveAttribute("href", "/data-deletion");
});

test("terms are dated and link the privacy policy", async ({ page }) => {
  await page.goto("/terms");
  await expect(page.getByRole("heading", { name: "Terms of Service", level: 1 })).toBeVisible();
  await expect(page.getByText("Last updated 25 December 2026")).toBeVisible();
  // The hosted service is paid and invitation-only; the terms name Stripe and the refund rule.
  await expect(page.getByRole("main")).toContainText("open by invitation for now");
  await expect(page.getByRole("main")).toContainText("Payments are handled by Stripe");
  await expect(page.getByRole("main")).toContainText("We do not refund payments for a period already started");
  await expect(page.getByRole("main")).toContainText("Stripe tries the card again for up to 7 days");
  await expect(page.getByRole("main")).not.toContainText("free for now");
  await expect(page.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
  await expect(page.getByRole("link", { name: "YouTube Terms of Service" })).toHaveAttribute("href", "https://www.youtube.com/t/terms");
});

test("landing footer links both pages", async ({ page }) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
  await expect(footer.getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/terms");
  const sponsor = footer.getByRole("link", { name: "Sponsor" });
  await expect(sponsor).toHaveAttribute("href", "https://github.com/sponsors/HarunRRayhan");
  await expect(sponsor).toHaveAttribute("rel", "noopener noreferrer");
});

test("the footer groups its links into Product, Resources and Legal, over a copyright line", async ({ page }) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  const lists: Record<string, string[]> = {
    Product: ["Features", "Pricing", "Post types", "Tools", "Compare", "Changelog"],
    Resources: ["Docs", "Guides", "Status", "Contact", "SocialReins on GitHub", "Sponsor"],
    Legal: ["Privacy", "Terms"],
  };
  for (const [title, names] of Object.entries(lists)) {
    const list = footer.getByRole("list", { name: title });
    for (const name of names) await expect(list.getByRole("link", { name, exact: true })).toBeVisible();
  }
  // The title is a label, not a heading, so the page keeps one outline.
  await expect(footer.getByRole("heading")).toHaveCount(0);
  await expect(footer).toContainText("\u00a9 2026 Binary Labs LLC. SocialReins is built and run by Binary Labs LLC.");
});

test("on a phone the footer fits and its groups stack in two columns", async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `fits at ${width}`).toBe(true);
    const footer = page.getByRole("contentinfo");
    const product = (await footer.getByRole("list", { name: "Product" }).boundingBox())!;
    const resources = (await footer.getByRole("list", { name: "Resources" }).boundingBox())!;
    expect(resources.x, `two columns at ${width}`).toBeGreaterThan(product.x + 40);
  }
});

test("data deletion page explains how to delete data", async ({ page }) => {
  await page.goto("/data-deletion");
  await expect(page.getByRole("heading", { name: "Data Deletion", level: 1 })).toBeVisible();
  await expect(page.getByText(/token or app password is deleted at once/)).toBeVisible();
  await expect(page.getByRole("link", { name: "contact us" }).first()).toHaveAttribute("href", "/contact");
  await expect(page.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
});
