import { expect, test } from "@playwright/test";

test("the Instagram page states the Motion Carousel and its 20-slide limit, and links both ways", async ({ page }) => {
  await page.goto("/instagram");
  await expect(page.getByRole("heading", { name: "What you can post to Instagram", level: 1 })).toBeVisible();
  const row = page.getByRole("row", { name: /Motion Carousel/ });
  await expect(row).toContainText("Yes, 2 to 20 slides. Any slide can be a video.");
  await expect(page.getByText("Up to 20 slides in one carousel.")).toBeVisible();
  await page.getByRole("link", { name: "What you can post where" }).click();
  await expect(page).toHaveURL(/\/post-types$/);
  await expect(page.getByRole("link", { name: "What you can post to Instagram" })).toHaveAttribute("href", "/instagram");
});

const pages = { bluesky: "Bluesky", threads: "Threads", linkedin: "LinkedIn", facebook: "Facebook", instagram: "Instagram", youtube: "YouTube", x: "X", tiktok: "TikTok", pinterest: "Pinterest" };

test("every network has its own page, linked from the post types page and from each other", async ({ page }) => {
  await page.goto("/post-types");
  for (const [slug, name] of Object.entries(pages)) {
    await expect(page.getByRole("link", { name: `What you can post to ${name}`, exact: true })).toHaveAttribute("href", `/${slug}`);
  }
  for (const [slug, name] of Object.entries(pages)) {
    await page.goto(`/${slug}`);
    await expect(page.getByRole("heading", { name: `What you can post to ${name}`, level: 1 })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: `On ${name}`, exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Other networks" }).getByRole("link")).toHaveCount(8);
  }
  await page.goto("/x");
  await expect(page.getByRole("row", { name: /Thread/ })).toContainText("up to 25 replies");
});

test("a one-segment path that is not a network is still a 404", async ({ page }) => {
  expect((await page.goto("/myspace"))?.status()).toBe(404);
});

test("the Instagram page fits a phone without sideways page scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/instagram");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("the Social media menu lists every network and links to its page", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Site" });
  await expect(nav.getByRole("link", { name: "TikTok" })).toBeHidden();
  await nav.locator("summary", { hasText: "Social media" }).click();
  for (const [slug, name] of Object.entries(pages)) {
    await expect(nav.getByRole("link", { name, exact: true })).toHaveAttribute("href", `/${slug}`);
  }
  await expect(nav.getByRole("link", { name: "Compare all networks" })).toHaveAttribute("href", "/post-types");
  // The strip of networks below links to the same pages.
  await expect(page.getByRole("region", { name: "Works with" }).getByRole("link", { name: "Bluesky" })).toHaveAttribute("href", "/bluesky");
  // Escape and a click elsewhere both close it.
  await page.keyboard.press("Escape");
  await expect(nav.getByRole("link", { name: "TikTok" })).toBeHidden();
  await nav.locator("summary", { hasText: "Social media" }).click();
  await page.getByRole("heading", { level: 1 }).click();
  await expect(nav.getByRole("link", { name: "TikTok" })).toBeHidden();
  await nav.locator("summary", { hasText: "Social media" }).click();
  await nav.getByRole("link", { name: "YouTube", exact: true }).click();
  await expect(page.getByRole("heading", { name: "What you can post to YouTube", level: 1 })).toBeVisible();
});

test("on a phone the open Features menu stays inside the screen", async ({ page }) => {
  for (const width of [320, 390, 640, 768, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `header fits at ${width}`).toBe(true);
    // The menu bar itself must not spill out of the page column either.
    expect(await page.locator("header").first().evaluate((h) => h.scrollWidth <= h.clientWidth), `menu bar fits at ${width}`).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("banner").getByLabel("Menu").click();
  const nav = page.getByRole("navigation", { name: "Pages" });
  await nav.getByText("Features", { exact: true }).click();
  const box = await nav.getByRole("link", { name: /^Inboxes/ }).boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("a network page has the Social media menu with the networks, and choosing a network closes it", async ({ page }) => {
  await page.goto("/instagram");
  const nav = page.getByRole("navigation", { name: "Site" });
  await nav.locator("summary", { hasText: "Social media" }).click();
  await nav.getByRole("link", { name: "YouTube", exact: true }).click();
  await expect(page.getByRole("heading", { name: "What you can post to YouTube", level: 1 })).toBeVisible();
  await expect(nav.getByRole("link", { name: "TikTok" })).toBeHidden();
});

test("when the bar is too narrow, the networks move from their own menu into Features", async ({ page }) => {
  await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
  const nav = page.getByRole("navigation", { name: "Site" });
  const socials = nav.locator("summary", { hasText: "Social media" });
  // A laptop has all four on the bar.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  for (const name of ["Features", "Pricing", "More"]) await expect(nav.locator("summary, a", { hasText: new RegExp(`^${name}$`) })).toBeVisible();
  await expect(socials).toBeVisible();
  // A tablet has no room for it: the networks are under Features, and Pricing keeps its place.
  await page.setViewportSize({ width: 800, height: 800 });
  await expect(socials).toBeHidden();
  await expect(nav.getByRole("link", { name: "Pricing", exact: true })).toBeVisible();
  await nav.getByText("Features", { exact: true }).click();
  await expect(nav.getByRole("link", { name: "TikTok", exact: true })).toHaveAttribute("href", "/tiktok");
  await expect(nav.getByRole("link", { name: /^Social media/ })).toHaveAttribute("href", "/socials");
  // A phone has the menu button instead: its Social media group lists them.
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("banner").getByLabel("Menu").click();
  const phone = page.getByRole("navigation", { name: "Pages" });
  await phone.getByText("Social media", { exact: true }).click();
  await expect(phone.getByRole("link", { name: "TikTok", exact: true })).toBeVisible();
});

test("every public page has the same menu bar, in the same place", async ({ page }) => {
  await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
  // The bar sits in the same place at the same width on every page.
  let first: { x: number; width: number } | undefined;
  for (const path of ["/", "/x", "/post-types", "/pricing", "/compare", "/compare/buffer", "/privacy", "/contact"]) {
    await page.goto(path);
    const box = (await page.locator("header").first().boundingBox())!;
    first ??= { x: box.x, width: box.width };
    expect({ x: box.x, width: box.width }, path).toEqual(first);
    const nav = page.getByRole("navigation", { name: "Site" });
    await expect(nav.getByText("Features", { exact: true }), path).toBeVisible();
    await expect(nav.getByText("Socials", { exact: true }), path).toHaveCount(0);
    const header = page.locator("header").first();
    await expect(header.getByRole("link", { name: "Get started" }), path).toHaveAttribute("href", "/signup");
    await expect(header.getByRole("link", { name: /^GitHub/ }), path).toBeVisible();
  }
});

test("the Social media and Features menus link to the networks index, Automations and Inboxes, and each page says which networks work", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Site" });
  await nav.locator("summary", { hasText: "Social media" }).click();
  await expect(nav.getByRole("link", { name: /^All social media/ })).toHaveAttribute("href", "/socials");
  await nav.getByText("Features", { exact: true }).click();
  await expect(nav.getByRole("link", { name: /^Inboxes/ })).toHaveAttribute("href", "/features/inboxes");
  await nav.getByRole("link", { name: /^Automations/ }).click();
  await expect(page.getByRole("heading", { name: "Automations", level: 1 })).toBeVisible();
  await expect(page.getByRole("row", { name: /Bluesky/ })).toContainText("Yes");
  await expect(page.getByRole("row", { name: /Instagram/ })).toContainText("Yes");
  await expect(page.getByRole("row", { name: /Threads/ })).toContainText("In testing");
  await expect(page.getByRole("row", { name: /TikTok/ })).toContainText("Not yet");

  await page.goto("/features/inboxes");
  await expect(page.getByRole("heading", { name: "Inboxes", level: 1 })).toBeVisible();
  await expect(page.getByRole("rowgroup").last().getByRole("row")).toHaveCount(Object.keys(pages).length);

  await page.goto("/socials");
  for (const [slug, name] of Object.entries(pages)) {
    await expect(page.getByRole("main").getByRole("listitem").getByRole("link", { name: new RegExp(`^${name}`) })).toHaveAttribute("href", `/${slug}`);
  }
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ["/socials", "/features/automations"]) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${path} fits at ${width}`).toBe(true);
    }
  }
});
