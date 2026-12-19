import { expect, test } from "@playwright/test";

test("the pricing page shows the two cloud plans with yearly prices first, and self-hosted as free", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Pricing", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Pricing", level: 1 })).toBeVisible();

  const yearlyLabel = page.getByText("Yearly (2 months free)", { exact: true });
  const monthlyLabel = page.getByText("Monthly", { exact: true });
  const yearly = page.getByRole("radio", { name: "Yearly (2 months free)" });
  const monthly = page.getByRole("radio", { name: "Monthly" });
  await expect(yearly).toBeChecked();
  await expect(monthly).not.toBeChecked();
  const monthlyBox = await monthlyLabel.boundingBox();
  const yearlyBox = await yearlyLabel.boundingBox();
  expect(monthlyBox!.x).toBeLessThan(yearlyBox!.x);

  // Cloud is the standard choice, so its plans come first; self-hosting is the free one.
  await expect(page.getByRole("region").first()).toHaveAccessibleName("Scheduler");
  const scheduler = page.getByRole("region", { name: "Scheduler", exact: true });
  await expect(scheduler).toContainText("$190 a year");
  await expect(scheduler).toContainText("Or $19 a month. A team's first plan starts with a 7-day free trial.");
  await expect(scheduler).toContainText("10 connected accounts.");
  await expect(scheduler).toContainText("3 team members.");
  await expect(scheduler).toContainText("Cloud, by invitation");
  const automation = page.getByRole("region", { name: "Scheduler and Automation" });
  await expect(automation).toContainText("$490 a year");
  await expect(automation).toContainText("Or $49 a month.");
  await expect(automation).toContainText("30 connected accounts.");
  await expect(automation).toContainText("Unlimited team members.");
  const agency = page.getByRole("region", { name: "Agency", exact: true });
  await expect(agency).toContainText("$990 a year");
  await expect(agency).toContainText("Or $99 a month.");
  await expect(agency).toContainText("100 connected accounts");
  await expect(agency).toContainText("25,000 contacts");

  // Monthly switches every Cloud card to its monthly price and back.
  await page.getByText("Monthly", { exact: true }).click();
  await expect(monthly).toBeChecked();
  await expect(scheduler).toContainText("$19 a month");
  await expect(scheduler).toContainText("Or $190 a year, 2 months free.");
  await expect(automation).toContainText("$49 a month");
  await expect(automation).toContainText("Or $490 a year, 2 months free.");
  await expect(agency).toContainText("$99 a month");
  await expect(agency).toContainText("Or $990 a year, 2 months free.");
  await page.getByText("Yearly (2 months free)", { exact: true }).click();
  await expect(yearly).toBeChecked();
  await expect(scheduler).toContainText("$190 a year");
  await expect(scheduler).not.toContainText("Or $190 a year, 2 months free.");

  const self = page.getByRole("region", { name: "Self-hosted" });
  await expect(self).toContainText("Works today");
  await expect(self).toContainText("Free");
  await expect(self).toContainText("Every feature. There is no paid tier in the code.");
  // Self-hosted gets the full row, not one Cloud plan column.
  const selfBox = (await self.boundingBox())!;
  const schedulerBox = (await scheduler.boundingBox())!;
  expect(selfBox.width).toBeGreaterThan(schedulerBox.width * 2.5);
  await expect(self.getByRole("link", { name: "Read the install guide" })).toHaveAttribute("href", "/docs/self-hosted");

  // X credits and the refund rule are answered on the page.
  await expect(page.getByText("100 posts for $5 or 500 for $20")).toBeVisible();
  await expect(page.getByText("A period already started and credit packs are not refunded, except for a duplicate charge or our mistake", { exact: false })).toBeVisible();

  // Cloud is invitation-only until sign-up opens: the button is still the waitlist.
  await scheduler.getByRole("link", { name: "Join the waitlist" }).click();
  await expect(page).toHaveURL(/\/#waitlist$/);
});

test("the pricing page fits a phone without sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/pricing");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
