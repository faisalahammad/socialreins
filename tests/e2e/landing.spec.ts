import { expect, test } from "@playwright/test";

test("landing page renders and the waitlist form joins", async ({ page }) => {
  await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
  // Turnstile is on for other forms, but the waitlist form never asks for it.
  await page.route("**/auth/providers", (route) => route.fulfill({ json: { google: false, turnstile_site_key: "0xSITE" } }));
  const count = 1;
  await page.route("**/v1/waitlist/count", (route) => route.fulfill({ json: { count: count } }));
  let sent: unknown;
  await page.route("**/v1/waitlist", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 200, json: { status: "ok", name_token: "t".repeat(64) } });
  });
  let named: unknown;
  await page.route("**/v1/waitlist/name", (route) => {
    named = route.request().postDataJSON();
    return route.fulfill({ status: 200, json: { status: "ok" } });
  });
  await page.goto("/");
  await expect(page.getByText("1 person on the waitlist")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // Self-hosting works today; Cloud is by invitation, and the page says so.
  await expect(page.getByRole("heading", { name: "Run it yourself today, or wait for Cloud" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Cloud by invitation");
  await expect(page.getByRole("main").getByRole("link", { name: "Read the install guide" })).toHaveAttribute("href", "/docs/self-hosted");
  await expect(page.getByRole("main").getByRole("link", { name: "pricing" })).toHaveAttribute("href", "/pricing");
  await expect(page.getByRole("link", { name: "SocialReins", exact: true })).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: /Star on GitHub/ })).toHaveAttribute(
    "href",
    "https://github.com/socialreins/socialreins",
  );
  // Directory badges: the footer carousel links each listing once for assistive tech, and the CSP lets the images load.
  const badges = page.getByRole("region", { name: "Featured on directory sites" });
  await expect(badges.getByRole("link")).toHaveCount(15);
  // They sit under the mark and tagline, in the left column, not across the whole footer.
  const product = await page.getByRole("list", { name: "Product" }).boundingBox();
  const strip = await badges.boundingBox();
  expect(strip!.x + strip!.width).toBeLessThanOrEqual(product!.x);
  await expect(badges.getByRole("link", { name: "Listed on Turbo0" })).toHaveAttribute("href", "https://turbo0.com/item/socialreins");
  await expect(badges.getByRole("link", { name: "Listed on ShipOrSleep" })).toHaveAttribute("href", "https://shiporsleep.com/");
  await expect(badges.getByRole("link", { name: "Listed on Needle Directory" })).toHaveAttribute(
    "href",
    "https://useneedle.net/directory/socialreins",
  );
  await expect(badges.getByRole("link", { name: "Featured on LaunchIgniter" })).toHaveAttribute(
    "href",
    "https://launchigniter.com/product/socialreins?ref=badge-socialreins",
  );
  // Huzzler's link is never followed (SEO link policy): rel carries nofollow, noopener and noreferrer.
  const huzzler = badges.getByRole("link", { name: "Huzzler Embed Badge" });
  await expect(huzzler).toHaveAttribute(
    "href",
    "https://huzzler.so/products/DXcOyDRZd4/socialreins-com?utm_source=huzzler_product_website&utm_medium=badge&utm_campaign=free_listing",
  );
  await expect(huzzler).toHaveAttribute("rel", "nofollow noopener noreferrer");
  // The CSP allows this badge too, so it shows rather than hiding on a blocked image.
  const osa = badges.getByRole("link", { name: "As seen on Open Source Alternatives" });
  await expect(osa).toHaveAttribute("href", "https://www.opensourcealternatives.to");
  await expect(osa).toHaveAttribute("rel", "nofollow noopener");
  await expect(badges.getByRole("link", { name: "Verified", exact: true })).toHaveAttribute("rel", "noopener nofollow");
  await page.getByLabel("Email for the hosted version waitlist").fill("someone@example.com");
  await page.getByRole("button", { name: "Join the waitlist" }).click();
  // Step two asks for a name, optional, and the email is already saved.
  await expect(page.getByLabel("What should we call you? (optional)")).toBeFocused();
  expect(sent).toEqual({ email: "someone@example.com", source: "landing" });
  await page.getByLabel("What should we call you? (optional)").fill("  Ann Lee ");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("status")).toHaveText(/Check your email to confirm your spot/);
  expect(named).toEqual({ token: "t".repeat(64), name: "Ann Lee" });
  // Only confirmed people are counted, so joining does not change the count by itself.
  await expect(page.getByText("1 person on the waitlist")).toBeVisible();
});

test("the waitlist note is behind an info icon after the count, and opens on hover or click and closes", async ({ page }) => {
  await page.route("**/v1/waitlist/count", (route) => route.fulfill({ json: { count: 0 } }));
  await page.goto("/");
  const info = page.getByRole("button", { name: "About the waitlist" });
  const note = page.getByRole("note").filter({ hasText: "open by invitation" });
  // Closed: no line under the form, but the field is still described by the note for a screen reader.
  await expect(page.getByText("Be the first on the waitlist")).toBeVisible();
  await expect(info).toHaveAttribute("aria-expanded", "false");
  const noteBox = await note.boundingBox();
  expect(noteBox!.width).toBeLessThanOrEqual(2);
  const x = async (l: import("@playwright/test").Locator) => (await l.boundingBox())!.x;
  expect(await x(info)).toBeGreaterThan(await x(page.getByText("Be the first on the waitlist")));
  await expect(page.getByLabel("Email for the hosted version waitlist")).toHaveAccessibleDescription(/open by invitation/);
  // Hovering shows it without a click.
  await info.hover();
  await expect(note).toBeVisible();
  await page.mouse.move(5, 5);
  await expect.poll(async () => (await note.boundingBox())!.width).toBeLessThanOrEqual(2);
  await info.click();
  await expect(info).toHaveAttribute("aria-expanded", "true");
  await expect(note).toBeVisible();
  await expect(note).toContainText("It is a paid subscription.");
  await page.keyboard.press("Escape");
  await expect(info).toHaveAttribute("aria-expanded", "false");
  await info.click();
  await page.mouse.click(5, 5);
  await expect(info).toHaveAttribute("aria-expanded", "false");
});

test("the waitlist name step can be skipped", async ({ page }) => {
  await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
  await page.route("**/v1/waitlist/count", (route) => route.fulfill({ json: { count: 3 } }));
  await page.route("**/v1/waitlist", (route) => route.fulfill({ json: { status: "ok", name_token: "t".repeat(64) } }));
  let asked = false;
  await page.route("**/v1/waitlist/name", (route) => ((asked = true), route.fulfill({ json: { status: "ok" } })));
  await page.goto("/");
  await page.getByLabel("Email for the hosted version waitlist").fill("someone@example.com");
  await page.getByRole("button", { name: "Join the waitlist" }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByRole("status")).toHaveText(/Check your email to confirm your spot/);
  expect(asked).toBe(false);
});

test("the waitlist count shows nothing when brain can't say", async ({ page }) => {
  await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
  await page.route("**/v1/waitlist/count", (route) => route.fulfill({ status: 500, json: { error: "internal" } }));
  await page.goto("/");
  await expect(page.getByLabel("Email for the hosted version waitlist")).toBeVisible();
  await expect(page.getByText(/on the waitlist$/)).toHaveCount(0);
});

for (const [count, text] of [
  [0, "Be the first on the waitlist"],
  [12, "12 people on the waitlist"],
] as const) {
  test(`the waitlist count reads "${text}" at ${count}`, async ({ page }) => {
    await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
    await page.route("**/v1/waitlist/count", (route) => route.fulfill({ json: { count } }));
    await page.goto("/");
    await expect(page.locator(".waitlist-count")).toHaveText(text);
    // Only the sentence: no decoration beside it.
    await expect(page.locator(".waitlist-count span")).toHaveCount(0);
  });
}

test("the waitlist verify page confirms only on a click, then moves focus to the result", async ({ page }) => {
  const sent: unknown[] = [];
  await page.route("**/v1/waitlist/verify", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: { status: "verified" } });
  });
  await page.goto("/waitlist/verify?token=ab12");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Confirm your spot on the SocialReins waitlist");
  await page.waitForLoadState("networkidle");
  expect(sent).toEqual([]);
  await page.getByRole("button", { name: "Confirm my email" }).click();
  const done = page.getByRole("heading", { level: 1, name: "Your spot is confirmed" });
  await expect(done).toBeFocused();
  await expect(page.getByRole("link", { name: "Back to the home page" })).toHaveAttribute("href", "/");
  expect(sent).toEqual([{ token: "ab12" }]);
});

test("the waitlist verify page explains a bad link, a missing token and other failures", async ({ page }) => {
  let answer = { status: 422, json: { error: "invalid_link" } };
  await page.route("**/v1/waitlist/verify", (route) => route.fulfill(answer));
  await page.goto("/waitlist/verify?token=bad");
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("That link didn't work");
  await expect(page.getByRole("alert").filter({ hasText: "Join again from the home page." })).toBeVisible();
  await expect(page.getByRole("link", { name: "home page" })).toHaveAttribute("href", "/");

  let asked = false;
  await page.unroute("**/v1/waitlist/verify");
  await page.route("**/v1/waitlist/verify", (route) => ((asked = true), route.fulfill(answer)));
  await page.goto("/waitlist/verify");
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("That link didn't work");
  expect(asked).toBe(false);

  answer = { status: 429, json: { error: "rate_limited" } };
  await page.goto("/waitlist/verify?token=ab12");
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Wait a minute, then try again/ })).toBeVisible();
  answer = { status: 500, json: { error: "internal" } };
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByRole("status").filter({ hasText: /couldn't be confirmed. Try again/ })).toBeVisible();
});

test("the header GitHub link is the mark and the star total, with no menu, just right of the logo", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
  await page.goto("/");
  const header = page.getByRole("banner");
  const github = header.getByRole("link", { name: /^GitHub/ });
  await expect(github).toHaveAttribute("href", "https://github.com/socialreins/socialreins");
  // Every GitHub link opens a new tab, so the landing page stays open.
  await expect(github).toHaveAttribute("target", "_blank");
  await expect(github.locator("svg").first()).toBeVisible();
  // The mark and the number show; the name is only for screen readers. No menu: one link, no summary.
  await expect(github.getByText("GitHub", { exact: true })).toHaveClass(/sr-only/);
  await expect(header.locator("summary", { hasText: "GitHub" })).toHaveCount(0);
  // Left to right: the logo, the GitHub star, the menus; then Sign in and Get started on the right.
  const nav = page.getByRole("navigation", { name: "Site" });
  const mark = (await header.getByRole("link", { name: "SocialReins" }).boundingBox())!;
  const star = (await github.boundingBox())!;
  const menus = (await nav.boundingBox())!;
  expect(star.x).toBeGreaterThan(mark.x + mark.width);
  expect(star.x + star.width).toBeLessThan(menus.x);
  const x = async (name: string | RegExp) => (await header.getByRole("link", { name }).first().boundingBox())!.x;
  expect(menus.x + menus.width).toBeLessThan(await x("Sign in"));
  expect(await x("Sign in")).toBeLessThan(await x("Get started"));
  await expect(page.getByRole("main").getByRole("link", { name: /Star on GitHub/ })).toHaveAttribute("target", "_blank");
});

test("the header centres the menus, with the logo and star on the left and Sign in and Get started on the right", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
  await page.goto("/");
  const header = page.getByRole("banner");
  const nav = page.getByRole("navigation", { name: "Site" });
  await expect(header.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  await expect(header.getByRole("link", { name: "Get started" })).toHaveAttribute("href", "/signup");
  // The menus are in the middle of the bar; the account is flush right.
  const box = (await nav.boundingBox())!;
  const bar = (await header.boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - (bar.x + bar.width / 2))).toBeLessThan(40);
  const started = (await header.getByRole("link", { name: "Get started" }).boundingBox())!;
  expect(bar.x + bar.width - (started.x + started.width)).toBeLessThan(8);
  // Docs and Contact are no longer on the bar: they are in More.
  await expect(nav.getByRole("link", { name: /^Docs/ })).toBeHidden();
});

test("the header has Pricing as a link, and Docs, App status and Contact inside the More menu", async ({ page }) => {
  await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Site" });
  await expect(nav.getByRole("link", { name: "Pricing" })).toHaveAttribute("href", "/pricing");
  await nav.locator("summary", { hasText: "More" }).click();
  await expect(nav.getByRole("link", { name: /^Docs/ })).toHaveAttribute("href", "/docs");
  await expect(nav.getByRole("link", { name: /^App status/ })).toHaveAttribute("href", "/app-status");
  await expect(nav.getByRole("link", { name: /^Contact/ })).toHaveAttribute("href", "/contact");
  // A choice closes the menu.
  await nav.getByRole("link", { name: /^Contact/ }).click();
  await expect(page).toHaveURL(/\/contact$/);
  await expect(page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: /^Docs/ })).toBeHidden();
  await page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "Pricing" }).click();
  await expect(page).toHaveURL(/\/pricing$/);
});

test("the header GitHub link and the Star button show the same org-wide star total", async ({ page }) => {
  await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
  await page.goto("/");
  // The count comes from GitHub at build time, so it may be absent (rate limit), but never differs.
  const header = await page.getByRole("banner").getByRole("link", { name: /^GitHub/ }).locator(".sr-only", { hasNotText: /^GitHub$/ }).allTextContents();
  const hero = page.getByRole("main").getByRole("link", { name: /Star on GitHub/ });
  expect(await hero.locator(".sr-only").allTextContents()).toEqual(header);
});

test("the web app manifest lists the home-screen icons", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.icons.map((i: { src: string }) => i.src)).toContain("/icon-512.png");
  for (const src of ["/icon-192.png", "/icon-512.png"]) {
    const res = await request.get(src);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
  }
});

test("on a phone the header fits and the page never scrolls sideways", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Signed out, the header shows the Get started link, its widest form.
  await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
  await page.goto("/");
  const header = page.locator("header").first();
  await expect(header.getByRole("link", { name: "SocialReins" })).toBeVisible();
  const open = header.getByRole("link", { name: "Get started" });
  await expect(open).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("on a phone the header is the mark, GitHub, Get started and a menu button that holds the rest", async ({ page }) => {
  await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const header = page.getByRole("banner");
    // No menu of the wide bar is on the phone's bar.
    await expect(page.getByRole("navigation", { name: "Site" })).toBeHidden();
    await expect(header.getByRole("link", { name: /^GitHub/ })).toBeInViewport({ ratio: 1 });
    await expect(header.getByRole("link", { name: "Get started" })).toBeInViewport({ ratio: 1 });
    await header.getByLabel("Menu").click();
    const pages = page.getByRole("navigation", { name: "Pages" });
    await expect(pages).toBeVisible();
    for (const [name, href] of [["Pricing", "/pricing"], ["Docs", "/docs"], ["App status", "/app-status"], ["Contact", "/contact"], ["Sign in", "/login"]]) {
      await expect(pages.getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
    }
    // Features and Socials open in place.
    await pages.getByText("Features", { exact: true }).click();
    await expect(pages.getByRole("link", { name: "All features" })).toBeVisible();
    await pages.getByText("Socials", { exact: true }).click();
    await expect(pages.getByRole("link", { name: "Bluesky" })).toHaveAttribute("href", "/bluesky");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `fits at ${width}`).toBe(true);
    // A choice closes the menu; so does Escape.
    await pages.getByRole("link", { name: "Pricing", exact: true }).click();
    await expect(page).toHaveURL(/\/pricing$/);
    await expect(pages).toBeHidden();
    await page.goto("/");
    await page.getByRole("banner").getByLabel("Menu").click();
    await expect(pages).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(pages).toBeHidden();
  }
});

test("on a phone a signed-in visitor sees Open Dashboard, and no Sign in in the menu", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/auth/me", (route) => route.fulfill({ json: { id: "u1", email: "a@b.co", name: "A", username: null, current_team: { id: "t1", name: "T", slug: "t" } } }));
  await page.goto("/");
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: /Open Dashboard/ })).toBeInViewport({ ratio: 1 });
  await header.getByLabel("Menu").click();
  await expect(page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name: "Sign in" })).toHaveCount(0);
});

test("the home page lists the seven feature groups and links each to its page", async ({ page }) => {
  await page.goto("/");
  const section = page.getByRole("region", { name: "What it does" });
  for (const name of ["Publish", "Plan and schedule", "Engage", "Automate", "Team", "Measure", "Build on it"]) {
    await expect(section.getByRole("term").filter({ hasText: name })).toBeVisible();
  }
  await expect(section.getByRole("link", { name: "Learn more about Engage" })).toHaveAttribute("href", "/features/inboxes");
  await expect(section.getByRole("link", { name: "Learn more about Automate" })).toHaveAttribute("href", "/features/automations");
  await expect(section.getByRole("link", { name: "Learn more about Publish" })).toHaveAttribute("href", "/socials");
  await expect(section.getByRole("link", { name: "Learn more about Plan and schedule" })).toHaveAttribute("href", "/features#plan");
  await expect(section.getByRole("link", { name: "Learn more about Every feature" })).toHaveAttribute("href", "/features");
  // The inbox and automations are not live on every network, so neither card may say "Live now".
  await expect(section.getByText("Live on Bluesky")).toHaveCount(2);
  // The old undersold claims are gone: approvals and analytics exist, and nothing is promised beyond them.
  await expect(section).toContainText("approval step");
  await expect(section).toContainText("shares on Bluesky, Facebook and Mastodon, and views on YouTube");
  await expect(page.getByRole("main")).not.toContainText(/AI writer|WhatsApp|mobile app/i);
});

test("the features page groups every feature and marks what is in testing", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Features", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Features", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByRole("main").getByRole("link", { name: "app status page" })).toHaveAttribute("href", "/app-status");
  for (const name of ["Publish", "Plan and schedule", "Engage", "Automate", "Team", "Measure", "Build on it"]) {
    await expect(page.getByRole("region", { name, exact: true }).getByRole("term").first()).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Feature groups" }).getByRole("link", { name, exact: true })).toBeVisible();
  }
  for (const name of ["Engage", "Automate"]) {
    await expect(page.getByRole("region", { name, exact: true })).toContainText("Live on Bluesky, Facebook Pages and Instagram. X is in testing");
  }
  const measure = page.getByRole("region", { name: "Measure", exact: true });
  await expect(measure).toContainText("Bluesky, Facebook, Instagram, Mastodon and YouTube");
  await expect(measure).toContainText("no reach, audience or follower reports yet");
  await expect(page.getByRole("region", { name: "Plan and schedule" })).toContainText("Not for TikTok, YouTube or Pinterest");
  await expect(page.getByRole("region", { name: "Publish" })).toContainText("Writing help");
  await expect(page.getByRole("region", { name: "Build on it" })).toContainText("MCP server");
  // No price and no em dash anywhere on the page.
  await expect(page.getByRole("main")).not.toContainText(/[$€£]\s?\d|\u2014/);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("the landing page shows Mastodon and Telegram with the other networks, as names and not links", async ({ page }) => {
  await page.goto("/");
  const row = page.getByRole("region", { name: "Works with" });
  await expect(row.getByRole("listitem")).toHaveCount(11);
  for (const name of ["Mastodon", "Telegram"]) {
    await expect(row.getByRole("listitem").filter({ hasText: name })).toBeVisible();
    // They have no page of their own yet, so there is nothing to open.
    await expect(row.getByRole("link", { name })).toHaveCount(0);
  }
  await expect(row.getByRole("link", { name: "Pinterest" })).toHaveAttribute("href", "/pinterest");
  // The picture beside the headline holds a rein to each of them, and the copy counts them.
  await expect(page.getByRole("img", { name: /Bluesky, X, TikTok, YouTube, Pinterest, Mastodon, Telegram$/ })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("to 11 platforms");
  // Every network of the picture is inside it: the viewBox is tall enough for the last row, so no tile is cut off.
  const box = await page.getByRole("img", { name: /Telegram$/ }).getAttribute("viewBox");
  expect(Number(box!.split(" ")[3])).toBeGreaterThanOrEqual(34 + 10 * 58 + 22);
});

test("at a small laptop width the header still fits on one row with the star by the logo", async ({ page }) => {
  await page.route("**/auth/me", (route) => route.fulfill({ status: 401, json: { error: "unauthorized" } }));
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/");
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: /^GitHub/ })).toBeVisible();
  const h = (await header.boundingBox())!;
  expect(h.height).toBeLessThan(110);
  expect(await page.evaluate(() => document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth)).toBe(0);
});
