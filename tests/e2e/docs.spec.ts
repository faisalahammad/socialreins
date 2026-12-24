import { expect, test } from "@playwright/test";

test("the docs index lists every guide for both versions and says Cloud is by invitation", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Site" });
  await nav.locator("summary", { hasText: "More" }).click();
  await nav.getByRole("link", { name: /^Docs/ }).click();
  await expect(page.getByRole("heading", { name: "Docs", level: 1 })).toBeVisible();
  const self = page.getByRole("region", { name: "Self-hosted" });
  await expect(self).toContainText("Works today");
  await expect(self.getByRole("link", { name: "Install" })).toHaveAttribute("href", "/docs/self-hosted");
  await expect(self.getByRole("link", { name: "AI setup" })).toHaveAttribute("href", "/docs/self-hosted/ai");
  await expect(self.getByRole("link", { name: "Comments" })).toHaveAttribute("href", "/docs/self-hosted/comments");
  await expect(self.getByRole("link", { name: "Inbox" })).toHaveAttribute("href", "/docs/self-hosted/inbox");
  await expect(self.getByRole("link", { name: "Back up and update" })).toHaveAttribute("href", "/docs/self-hosted/operate");
  const cloud = page.getByRole("region", { name: "Cloud" });
  await expect(cloud).toContainText("By invitation");
  await expect(cloud.getByRole("link", { name: "AI setup" })).toHaveAttribute("href", "/docs/cloud/ai");
  await expect(cloud.getByRole("link", { name: "Comments" })).toHaveAttribute("href", "/docs/cloud/comments");
  await expect(cloud.getByRole("link", { name: "Inbox" })).toHaveAttribute("href", "/docs/cloud/inbox");
  // Operating a server is for people who run one: Cloud has no such page.
  await expect(cloud.getByRole("link", { name: "Back up and update" })).toHaveCount(0);
});

test("the Operate guide says which release it describes, has the backup commands and has no Cloud twin", async ({ page, request }) => {
  await page.goto("/docs/self-hosted");
  await page.getByRole("navigation", { name: "Docs" }).getByRole("link", { name: "Back up and update" }).click();
  await expect(page).toHaveURL(/\/docs\/self-hosted\/operate$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Back up, update and run your own SocialReins");
  const article = page.getByRole("article");
  await expect(article.getByRole("note")).toContainText("This page describes release v");
  await expect(article.getByRole("note")).toContainText("follow main");
  for (const heading of ["Back up", "Restore", "Update", "Logs and health", "Security", "What your install sends out", "Sizing"]) await expect(article.getByRole("heading", { name: heading, exact: true })).toBeVisible();
  await expect(article).toContainText("pg_dump -U socialreins -Fc --exclude-table-data=public.inbox_texts socialreins");
  // The key must never change; a lost one has a documented, one-start way out, and a copy belongs off the server.
  await expect(article.getByRole("heading", { level: 3, name: "ENCRYPTION_KEY must never change" })).toBeVisible();
  await expect(article).toContainText("brain refuses to start and changes nothing");
  await expect(article).toContainText("ACCEPT_NEW_ENCRYPTION_KEY=true");
  await expect(article).toContainText("Remove ACCEPT_NEW_ENCRYPTION_KEY after that one start");
  await expect(article).toContainText("Keep a copy of it somewhere safe other than the server, in a password manager");
  await expect(article.getByRole("link", { name: "ops/backup on GitHub" })).toHaveAttribute("href", "https://github.com/socialreins/brain/tree/main/ops/backup");
  // The switcher has no Cloud version of this guide to go to, so it lands on Cloud's first page.
  await expect(page.getByRole("navigation", { name: "Version" }).getByRole("link", { name: "Cloud" })).toHaveAttribute("href", "/docs/cloud");
  expect((await request.get("/docs/cloud/operate")).status()).toBe(404);
});

test("the version switcher keeps the same guide and swaps the addresses", async ({ page }) => {
  await page.goto("/docs/self-hosted/ai");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Connect an AI assistant to your own SocialReins");
  await expect(page.getByRole("article")).toContainText("https://api.example.com/mcp");
  await expect(page.getByRole("article")).not.toContainText("open by invitation");
  const versions = page.getByRole("navigation", { name: "Version" });
  await expect(versions.getByRole("link", { name: "Self-hosted" })).toHaveAttribute("aria-current", "page");
  await versions.getByRole("link", { name: "Cloud" }).click();
  await expect(page).toHaveURL(/\/docs\/cloud\/ai$/);
  await expect(page.getByRole("article")).toContainText("https://brain.socialreins.com/mcp");
  // Every cloud guide says plainly that Cloud needs an invite.
  await expect(page.getByRole("article")).toContainText("SocialReins Cloud is open by invitation.");
  await page.getByRole("navigation", { name: "Docs" }).getByRole("link", { name: "Get started" }).click();
  await expect(page).toHaveURL(/\/docs\/cloud$/);
});

test("the install guide has the commands, and a docs page fits a phone", async ({ page }) => {
  await page.goto("/docs/self-hosted");
  await expect(page.getByRole("article")).toContainText("docker compose up -d");
  await expect(page.getByRole("article")).toContainText("ENCRYPTION_KEY");
  // Every step has an id and a Next step link to the step that follows it, down to the next guide.
  for (const [heading, id, href, next] of [
    ["1. Get the files", "install", "#env", "2. Write .env"],
    ["2. Write .env", "env", "#start", "3. Start it"],
    ["3. Start it", "start", "#sign-up", "4. Sign up"],
    ["4. Sign up", "sign-up", "#domain", "5. Put it on a domain"],
    ["5. Put it on a domain", "domain", "#network-apps", "6. Create the network apps you need"],
    ["6. Create the network apps you need", "network-apps", "#connect", "7. Connect an account and publish"],
    ["7. Connect an account and publish", "connect", "#settings", "Other settings, in the Admin console"],
    ["Other settings, in the Admin console", "settings", "#update", "Update or remove"],
    ["Update or remove", "update", "/docs/self-hosted/operate", "Back up and update guide"],
  ]) {
    await expect(page.getByRole("article").getByRole("heading", { level: 2, name: heading, exact: true })).toHaveAttribute("id", id);
    await expect(page.getByRole("article").getByRole("link", { name: `Next step ${next}`, exact: true })).toHaveAttribute("href", href);
  }
  // Creating the network apps is a numbered, required step with the guide linked, between the domain and the first account.
  await expect(page.getByRole("heading", { level: 2, name: "6. Create the network apps you need" })).toHaveAttribute("id", "network-apps");
  await expect(page.getByRole("article")).toContainText("Without an app for a network, nobody can connect an account on it");
  await expect(page.getByRole("article").getByRole("link", { name: "Network apps guide", exact: true })).toHaveAttribute("href", "/docs/self-hosted/apps");
  // Closed registration sends people to the waitlist: the guide names the admin's action and what to do when its email fails.
  await expect(page.getByRole("article")).toContainText("choose Approve and send invite and they get an email that says how to start");
  await expect(page.getByRole("article")).toContainText("Resend invite sends it again");
  // A mail that got no answer may have been sent: the guide says to check before sending it twice.
  await expect(page.getByRole("article")).toContainText("may have been sent");
  await expect(page.getByRole("article")).toContainText("mail provider's log");
  await expect(page.getByRole("link", { name: "Deploy SocialReins on Railway" })).toHaveAttribute("href", "https://railway.com/new/template/socialreins");
  // A custom domain is a routing change, so the settings that build emailed links need saying.
  await expect(page.getByRole("article")).toContainText("do that before removing the default address");
  await expect(page.getByRole("article")).toContainText("a stale one keeps sending new links to the deleted host");
  // Long setting names wrap, so even the narrowest phone has no sideways scroll.
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `fits at ${width}`).toBe(true);
  }
  // The header still fits with the Docs link in it.
  await expect(page.locator("header").first().getByRole("link", { name: "Get started" })).toBeInViewport({ ratio: 1 });
});

test("the use guide has a how-to for each part of the app, in both versions", async ({ page }) => {
  const parts = { queue: "Set up the queue", csv: "Upload posts from a CSV file", recurring: "Repeat a post", feeds: "Post from an RSS or Atom feed", approvals: "Approve posts before they go out", library: "Keep media and text in the library", inbox: "Answer DMs in the inbox and comments on the Comments page", automations: "Build an automation or a flow", broadcasts: "Send a broadcast", newsletters: "Send a newsletter", analytics: "Read your analytics", "team-address": "Give your team its own address", "install-app": "Install the app" };
  for (const mode of ["self-hosted", "cloud"]) {
    await page.goto(`/docs/${mode}/use`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const article = page.getByRole("article");
    for (const [id, name] of Object.entries(parts)) {
      await expect(article.getByRole("heading", { level: 2, name })).toHaveAttribute("id", id);
      await expect(article.getByRole("navigation", { name: "How to" }).locator(`a[href="#${id}"]`)).toBeVisible();
    }
  }
  const article = page.getByRole("article");
  // The words are the app's own: the button, the columns, the rules and the networks.
  await expect(article).toContainText("Add to queue");
  await expect(article).toContainText("text,networks,media,time,first_comment");
  await expect(article).toContainText('Anyone who replies "stop" is opted out');
  await expect(article).toContainText("Send a test to your own email");
  await expect(article).toContainText("shares on Bluesky, Facebook, Mastodon, Pinterest (saves) and Threads, and views on Pinterest, YouTube and Threads");
  await expect(article).toContainText("The inbox is live on Bluesky, Facebook Pages and Instagram");
  await expect(article).toContainText("Threads is in testing");
  await expect(article.getByRole("link", { name: "app status page" })).toHaveAttribute("href", "/app-status");
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("the Network apps guide lists every network with its redirect address and keys", async ({ page }) => {
  await page.goto("/docs/self-hosted/apps");
  const article = page.getByRole("article");
  for (const [name, redirect, key] of [
    ["Facebook and Instagram", "/connect/meta/callback", "META_APP_SECRET"],
    ["Threads", "/connect/threads/callback", "THREADS_APP_ID"],
    ["LinkedIn", "/connect/linkedin/callback", "LINKEDIN_CLIENT_ID"],
    ["LinkedIn Pages", "/connect/linkedin-pages/callback", "LINKEDIN_PAGES_CLIENT_ID"],
    ["X", "/connect/x/callback", "X_CLIENT_SECRET"],
    ["TikTok", "/connect/tiktok/callback", "TIKTOK_CLIENT_KEY"],
    ["YouTube", "/connect/youtube/callback", "GOOGLE_CLIENT_ID"],
    ["Pinterest", "/connect/pinterest/callback", "PINTEREST_APP_SECRET"],
  ]) {
    const section = article.locator("section").filter({ has: page.getByRole("heading", { name, level: 2, exact: true }) });
    await expect(section).toContainText(redirect);
    await expect(section).toContainText(key);
  }
  // What the network's own console must be set to, and what the first-time reader would otherwise get wrong.
  const x = article.locator("section").filter({ has: page.getByRole("heading", { name: "X", level: 2, exact: true }) });
  await expect(x).toContainText("Choose OAuth 2.0");
  await expect(x).toContainText("New OAuth 2.0 apps have no permission menu");
  await expect(x).toContainText("media");
  const meta = article.locator("section").filter({ has: page.getByRole("heading", { name: "Facebook and Instagram", level: 2, exact: true }) });
  await expect(meta).toContainText("press Generate beside Webhook verify token");
  await expect(meta).toContainText("Skipping the webhook. Publishing works, but comments and messages never reach the Inbox");
  await expect(meta).toContainText("Agencies: the person who owns a client's Page");
  await expect(meta).toContainText("has no role on your Meta app");
  // Each network has the parts a first-time reader needs, and the first one says the apps are required.
  for (const part of ["Before you start", "Steps", "Addresses to register", "Time and cost", "Test mode and review", "Common mistakes"]) await expect(meta.getByRole("heading", { level: 3, name: part })).toBeVisible();
  await expect(article).toContainText("Without an app for a network, nobody can connect an account on it");
  // The three levels of Pinterest access are explained where the app is created.
  await page.goto("/docs/self-hosted/apps");
  const pinterest = page.getByRole("article").locator("section").filter({ has: page.getByRole("heading", { name: "Pinterest", level: 2, exact: true }) });
  await expect(pinterest).toContainText("Sandbox is a separate test address");
  await expect(pinterest).toContainText("Trial access");
  await expect(pinterest).toContainText("Standard access makes pins public");
  await page.goto("/docs/cloud/apps");
  await expect(page.getByRole("article")).toContainText("You do not create any app or key");
  // The Cloud page reads the app status data: every network is in its table, and it links to the status page.
  const table = page.getByRole("table", { name: "Approval status of every network" });
  await expect(table.getByRole("row")).not.toHaveCount(1);
  await expect(table.getByRole("link", { name: "Facebook" })).toHaveAttribute("href", "/app-status#facebook");
  await expect(page.getByRole("article").getByRole("link", { name: "app status page" })).toHaveAttribute("href", "/app-status");
});

test("the Comments guide says what each network sends and keeps the AI reply a draft", async ({ page }) => {
  const titles = {
    "self-hosted": "Comments: answer comments and mentions, self-hosted",
    cloud: "Comments on SocialReins Cloud: comments and mentions",
  };
  for (const mode of ["self-hosted", "cloud"] as const) {
    await page.goto(`/docs/${mode}/comments`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(titles[mode]);
    const nav = page.getByRole("navigation", { name: "Docs" });
    await expect(nav.getByRole("link", { name: "Comments" })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "Inbox" })).toHaveAttribute("href", `/docs/${mode}/inbox`);
    const article = page.getByRole("article");
    for (const id of ["arrives", "default", "filters", "views", "actions", "moderation", "ai-draft"]) {
      await expect(article.getByRole("navigation", { name: "In this guide" }).locator(`a[href="#${id}"]`)).toBeVisible();
    }
    // What each network refuses, said plainly, and the parts a person uses.
    await expect(article).toContainText("Only posts that mention the account");
    await expect(article).toContainText("Threads has no DMs");
    await expect(article).toContainText("Liking needs a Meta permission that is not approved yet");
    await expect(article).toContainText("Add as testimonial");
    await expect(article).toContainText("Create task");
    await expect(article).toContainText("AI draft, not sent");
    await expect(article).toContainText("never sends by itself");
  }
  // The two tables scroll on a phone rather than the page.
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("the Inbox guide covers DMs, Meta windows, the X cap and the reconnects", async ({ page }) => {
  const titles = {
    "self-hosted": "Inbox: DMs and conversations, self-hosted",
    cloud: "Inbox on SocialReins Cloud: DMs and conversations",
  };
  for (const mode of ["self-hosted", "cloud"] as const) {
    await page.goto(`/docs/${mode}/inbox`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(titles[mode]);
    const nav = page.getByRole("navigation", { name: "Docs" });
    await expect(nav.getByRole("link", { name: "Inbox" })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "Comments" })).toHaveAttribute("href", `/docs/${mode}/comments`);
    const article = page.getByRole("article");
    for (const id of ["what", "custom", "windows", "x", "reconnect", "difference"]) {
      await expect(article.getByRole("navigation", { name: "In this guide" }).locator(`a[href="#${id}"]`)).toBeVisible();
    }
    await expect(article).toContainText("The Inbox holds DMs only");
    await expect(article).toContainText("24 hours after the person's last message");
    await expect(article).toContainText("Human Agent permission");
    await expect(article).toContainText("from $0.10 to $100, $2 by default");
    await expect(article).toContainText("Reconnect to enable replies");
    await expect(article).toContainText("Opens Comments");
    // The one table that tells the two surfaces apart.
    const compared = page.getByRole("region", { name: "Comments and the Inbox compared" });
    await expect(compared).toContainText("One conversation: one person and one account");
    await expect(compared).toContainText("Public, under the comment");
  }
});

test("the Inboxes and Automations pages link to the new guides, and the sitemap lists them", async ({ page, request }) => {
  await page.goto("/features/inboxes");
  await expect(page.getByRole("link", { name: "Comments" })).toHaveAttribute("href", "/docs/self-hosted/comments");
  await expect(page.getByRole("link", { name: "Inbox" })).toHaveAttribute("href", "/docs/self-hosted/inbox");
  await page.goto("/features/automations");
  await expect(page.getByRole("link", { name: "Comments and AI reply drafts" })).toHaveAttribute("href", "/docs/self-hosted/comments");
  const body = await (await request.get("/sitemap.xml")).text();
  for (const path of ["/docs/self-hosted/comments", "/docs/self-hosted/inbox", "/docs/cloud/comments", "/docs/cloud/inbox"]) {
    expect(body).toContain(`<loc>https://socialreins.com${path}</loc>`);
  }
});

test("the which-networks guide says what each network can do, for both versions", async ({ page }) => {
  // A phone first, so the table is measured where it overflows.
  await page.setViewportSize({ width: 320, height: 844 });
  for (const mode of ["self-hosted", "cloud"]) {
    await page.goto(`/docs/${mode}/networks`);
    const article = page.getByRole("article");
    await expect(article.getByRole("heading", { level: 1 })).toHaveText(
      mode === "self-hosted" ? "Which networks do what in your own SocialReins" : "Which networks do what on SocialReins Cloud",
    );
    // The table is a named region a keyboard can scroll on a phone.
    const region = article.getByRole("region", { name: "What works on each network" });
    await expect(region).toHaveAttribute("tabindex", "0");
    const table = region.getByRole("table");
    await expect(table.getByRole("columnheader")).toHaveText(["Network", "Publish", "DMs in the Inbox", "Comments and mentions", "Automations"]);
    await expect(table.getByRole("rowheader")).toHaveText(["Bluesky", "Facebook Pages", "Instagram", "Threads", "X", "YouTube", "LinkedIn", "TikTok", "Pinterest"]);
    // A cell holds its own network's answer, in its own column.
    const rowFor = (name: string) => table.locator("tbody tr").filter({ has: page.getByRole("rowheader", { name, exact: true }) });
    await expect(rowFor("YouTube").locator("td").nth(2)).toHaveText("In testing: comments on your videos and Shorts, and replies under them.");
    // Meta approved Facebook Pages (2026-12-10) and Instagram's comments and messages, so those cells are Yes; Threads, X and YouTube stay in testing.
    for (const name of ["Facebook Pages", "Instagram"]) {
      for (const column of [1, 2]) await expect(rowFor(name).locator("td").nth(column)).toHaveText("Yes.");
    }
    await expect(rowFor("Facebook Pages").locator("td").nth(3)).toHaveText("Yes.");
    await expect(rowFor("Instagram").locator("td").nth(3)).toHaveText("Yes. A story reply or story mention trigger is in testing.");
    await expect(rowFor("Threads").locator("td").nth(2)).toHaveText("In testing: replies and mentions.");
    await expect(rowFor("X").locator("td").nth(1)).toContainText("In testing");
    await expect(rowFor("Threads").locator("td").nth(1)).toHaveText("No. Threads gives apps no messages.");
    await expect(rowFor("TikTok").locator("td").nth(0)).toHaveText("Yes, private until TikTok approves the app.");
    await expect(rowFor("Pinterest").locator("td").nth(0)).toHaveText("Yes, visible only to you until Pinterest approves the app.");
    await expect(rowFor("LinkedIn").locator("td").nth(2)).toContainText("after LinkedIn approves the app");
    // The two sections under it say why, per network.
    const testing = article.getByRole("heading", { level: 2, name: 'What "in testing" means' });
    await expect(testing).toBeVisible();
    await expect(article).toContainText("X bills for every post, user and message");
    await expect(article).toContainText("YouTube counts every read and write against Google");
    await expect(article.getByRole("heading", { level: 2, name: "Why some of these are missing" })).toBeVisible();
    if (mode === "self-hosted") {
      await expect(article.getByRole("link", { name: "Network apps" })).toHaveAttribute("href", "/docs/self-hosted/apps");
    } else {
      await expect(article).toContainText("we register and maintain the developer apps with each network and handle their reviews, so nobody needs to create an app or a key");
    }
    // The page still fits a phone; the table scrolls inside its own region.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `fits at 320 on ${mode}`).toBe(true);
    expect(await region.evaluate((el) => el.scrollWidth > el.clientWidth), `the table overflows its region on ${mode}`).toBe(true);
  }
});
