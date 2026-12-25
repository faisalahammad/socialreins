import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Client review links: the client's page at /r/<token> (read in the browser from brain, so page.route reaches it) and the team's page.
const token = "ab12".repeat(16);
const item = "11111111-1111-4111-8111-111111111111";
const version = "0123456789abcdef0123456789abcdef";
const post = (over = {}) => ({
  id: item,
  open: true,
  platform: "bluesky",
  body: "Spring sale starts <b>Friday</b>. https://shop.example.com/sale",
  media: [],
  media_alt: [],
  thread: [],
  first_comment: null,
  scheduled_at: "2026-12-10T09:00:00Z",
  version,
  decision: null,
  comment: null,
  decided_at: null,
  changed: false,
  ...over,
});
const review = (posts = [post()]) => ({ name: "December posts", expires_at: "2026-12-20T09:00:00Z", posts });

test("the client reads the post as plain text, asks for changes with a comment and sees the answer", async ({ page }) => {
  let current = review();
  const sent: unknown[] = [];
  await page.route(`**/v1/public/review/${token}`, (r) => r.fulfill({ json: current, headers: { "cache-control": "no-store" } }));
  await page.route(`**/v1/public/review/${token}/posts/${item}/decision`, (r) => {
    sent.push(r.request().postDataJSON());
    current = review([post({ decision: "changes", comment: "Friday is wrong", decided_at: "2026-12-05T10:00:00Z" })]);
    return r.fulfill({ json: { decision: "changes", comment: "Friday is wrong", decided_at: "2026-12-05T10:00:00Z" } });
  });
  const res = await page.goto(`/r/${token}`);
  expect(res?.headers()["cache-control"]).toBe("no-store");
  expect(res?.headers()["x-robots-tag"]).toContain("noindex");
  expect(res?.headers()["referrer-policy"]).toBe("no-referrer");
  await expect(page.getByRole("heading", { name: "December posts", level: 1 })).toBeVisible();
  // The team's words are text: markup is shown, never run, and no link in them is made clickable.
  await expect(page.getByText("Spring sale starts <b>Friday</b>.")).toBeVisible();
  await expect(page.getByRole("link", { name: /shop.example.com/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Ask for changes" }).click();
  await expect(page.getByText("Say what to change.")).toBeVisible();
  expect(sent).toEqual([]);
  await page.getByLabel(/Comment/).fill("Friday is wrong");
  await page.getByRole("button", { name: "Ask for changes" }).click();
  await expect(page.getByText("You asked for changes")).toBeVisible();
  await expect(page.getByText("Friday is wrong").first()).toBeVisible();
  expect(sent).toEqual([{ decision: "changes", version, comment: "Friday is wrong" }]);
});

test("the client comments without deciding and reads the reply", async ({ page }) => {
  const talk: unknown[] = [];
  const sent: unknown[] = [];
  await page.route(`**/v1/public/review/${token}`, (r) => r.fulfill({ json: review([{ ...post(), messages: talk } as ReturnType<typeof post>]) }));
  await page.route(`**/v1/public/review/${token}/posts/${item}/messages`, (r) => {
    sent.push(r.request().postDataJSON());
    const said = { from: "client", decision: null, text: "Why Friday?", at: "2026-12-05T10:00:00Z" };
    talk.push(said, { from: "team", decision: null, text: "The shop opens then", at: "2026-12-05T11:00:00Z" });
    return r.fulfill({ status: 201, json: said });
  });
  await page.goto(`/r/${token}`);
  await page.getByRole("button", { name: "Just comment" }).click();
  await expect(page.getByText("Write a comment first.")).toBeVisible();
  await page.getByLabel(/^Comment/).fill("Why Friday?");
  await page.getByRole("button", { name: "Just comment" }).click();
  const comments = page.getByRole("list", { name: "Comments" });
  await expect(comments.getByRole("listitem")).toHaveCount(2);
  await expect(comments.getByRole("listitem").first()).toContainText("You");
  await expect(comments.getByText("The shop opens then")).toBeVisible();
  await expect(page.locator("textarea")).toHaveValue("");
  expect(sent).toEqual([{ text: "Why Friday?" }]);
});

test("an answer to a post edited meanwhile reloads it and says so", async ({ page }) => {
  let current = review();
  await page.route(`**/v1/public/review/${token}`, (r) => r.fulfill({ json: current }));
  await page.route(`**/v1/public/review/${token}/posts/${item}/decision`, (r) => {
    current = review([post({ body: "Spring sale starts Saturday", version: "f".repeat(32) })]);
    return r.fulfill({ status: 409, json: { error: "changed" } });
  });
  await page.goto(`/r/${token}`);
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("This post was edited while you were looking.").first()).toBeVisible();
  await expect(page.getByText("Spring sale starts Saturday")).toBeVisible();
});

test("a revoked, expired or made-up link shows one plain message", async ({ page }) => {
  await page.route(`**/v1/public/review/${token}`, (r) => r.fulfill({ status: 404, json: { error: "not_found" } }));
  await page.goto(`/r/${token}`);
  await expect(page.getByText("This link is not available.")).toBeVisible();
  // A token of the wrong shape is never sent to brain.
  let asked = false;
  await page.route("**/v1/public/review/**", (r) => ((asked = true), r.fulfill({ status: 404, json: {} })));
  await page.goto("/r/not-a-token");
  await expect(page.getByText("This link is not available.")).toBeVisible();
  expect(asked).toBe(false);
});

const me = { id: "u-me", email: "me@example.com", name: "Me", username: null, current_team: { id: "t1", name: "Acme", code: "acme22", role: "member" } };
const sets = [{ id: "d", name: "All sets", is_default: true, account_ids: [], account_count: 0, created_at: "2026-10-01T10:00:00Z", deleted_at: null }];
const draft = {
  id: "p1",
  number: 1,
  social_set_id: "d",
  platform: "bluesky",
  body: "Spring teaser",
  media: [],
  thread: [],
  status: "draft",
  scheduled_at: null,
  published_at: null,
  error: null,
  created_by: "u-me",
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
  targets: [],
  lists: [],
  group_id: null,
};

async function team(page: Page) {
  await page.addInitScript(() => localStorage.setItem("passkey-prompt-snoozed-at", String(Date.now())));
  await page.route("http://localhost:8080/**", (r) => r.fulfill({ status: 404, json: { error: "not_found" } }));
  await page.route("**/auth/me", (r) => r.fulfill({ json: me }));
  await page.route(/\/v1\/social-sets$/, (r) => r.fulfill({ json: sets }));
  await page.route("**/v1/connections", (r) => r.fulfill({ json: [] }));
  await page.route(/\/v1\/posts(\?.*)?$/, (r) => r.fulfill({ json: new URL(r.request().url()).searchParams.get("status") === "draft" ? [draft] : [] }));
}

test("a member makes a link, copies it once, sees the answers and revokes it", async ({ page }) => {
  await team(page);
  let links: unknown[] = [];
  const link = { id: "l1", name: "December posts", created_at: "2026-12-04T10:00:00Z", expires_at: "2026-12-18T10:00:00Z", revoked_at: null, status: "open", posts: 1, approved: 0, changes: 1, password_protected: true };
  const made: unknown[] = [];
  await page.route(/\/v1\/review-links$/, (r) => {
    if (r.request().method() === "POST") {
      made.push(r.request().postDataJSON());
      links = [link];
      return r.fulfill({ status: 201, json: { link, token } });
    }
    return r.fulfill({ json: links });
  });
  await page.route(/\/v1\/review-links\/l1$/, (r) => {
    if (r.request().method() === "DELETE") {
      links = [{ ...link, status: "revoked", revoked_at: "2026-12-04T11:00:00Z" }];
      return r.fulfill({ status: 204 });
    }
    return r.fulfill({
      json: { ...link, items: [{ post_id: "p1", number: 1, platform: "bluesky", body: "Spring teaser", status: "draft", scheduled_at: null, decision: "changes", comment: "Use the new photo", decided_at: "2026-12-04T10:30:00Z", stale: false }] },
    });
  });
  await page.goto("/t/acme22/review");
  await expect(page.getByText("No review link yet.")).toBeVisible();
  await expect(page.getByText(/A member's open links stop working when they are removed from the team or leave it\./)).toBeVisible();
  await page.getByRole("button", { name: "New review link" }).click();
  await page.getByLabel("What the client sees as the title").fill("December posts");
  await page.getByLabel("Password (optional)").fill("secret-pass");
  await page.getByRole("checkbox", { name: /Spring teaser/ }).check();
  await page.getByRole("button", { name: "Make the link" }).click();
  await expect(page.getByLabel(/Send this to the client/)).toHaveValue(new RegExp(`/r/${token}$`));
  await expect(page.getByText("It won't be shown again.")).toBeVisible();
  await expect(page.getByText("We email the link maker and team owners and admins when a client answers.")).toBeVisible();
  await expect(page.getByText("This link is password protected: give the client the password separately.")).toBeVisible();
  expect(made).toEqual([{ name: "December posts", post_ids: ["p1"], expires_in_days: 14, password: "secret-pass" }]);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("1 post: 1 asked for changes")).toBeVisible();
  await expect(page.getByText("Password", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Answers for December posts" }).click();
  await expect(page.getByText("Use the new photo")).toBeVisible();
  await page.getByRole("button", { name: "Revoke December posts" }).click();
  await page.getByRole("button", { name: "Yes, revoke" }).click();
  await expect(page.getByText("Revoked", { exact: true })).toBeVisible();
});

test("the alert's address opens the link's comments, and a member replies there", async ({ page }) => {
  await team(page);
  const link = { id: "l1", name: "December posts", created_at: "2026-12-04T10:00:00Z", expires_at: "2026-12-18T10:00:00Z", revoked_at: null, status: "open", posts: 1, approved: 0, changes: 0, password_protected: false };
  const asked = { from: "client", decision: null, text: "Why Friday?", at: "2026-12-04T10:30:00Z" };
  await page.route(/\/v1\/review-links$/, (r) => r.fulfill({ json: [link] }));
  await page.route(/\/v1\/review-links\/l1$/, (r) =>
    r.fulfill({ json: { ...link, items: [{ post_id: "p1", number: 1, platform: "bluesky", body: "Spring teaser", status: "draft", scheduled_at: null, decision: null, comment: null, decided_at: null, stale: false, messages: [asked] }] } }),
  );
  const sent: unknown[] = [];
  await page.route(/\/v1\/review-links\/l1\/posts\/p1\/messages$/, (r) => {
    sent.push(r.request().postDataJSON());
    return r.fulfill({ status: 201, json: { from: "team", name: "Me", decision: null, text: "The shop opens then", at: "2026-12-04T11:00:00Z" } });
  });
  await page.goto("/t/acme22/review?link=l1");
  const comments = page.getByRole("list", { name: "Comments" });
  await expect(comments.getByText("Why Friday?")).toBeVisible();
  await page.getByRole("button", { name: "Reply to the client on #1" }).click();
  await page.getByLabel("Reply to the client").fill("The shop opens then");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(comments.getByRole("listitem")).toHaveCount(2);
  await expect(comments.getByRole("listitem").last()).toContainText("Me");
  expect(sent).toEqual([{ text: "The shop opens then" }]);
});

test("the client's page has no serious accessibility violation and fits a phone", async ({ page }) => {
  await page.route(`**/v1/public/review/${token}`, (r) => r.fulfill({ json: review([post({ decision: "approved", comment: "Looks good", decided_at: "2026-12-05T10:00:00Z" }), post({ id: "22222222-2222-4222-8222-222222222222", open: false, body: null, version: null })]) }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/r/${token}`);
  await expect(page.getByText("You approved this")).toBeVisible();
  await expect(page.getByText("This post is no longer waiting for review.")).toBeVisible();
  const serious = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => v.id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("a password-protected review link asks for the password once and keeps the unlock for answers", async ({ page }) => {
  let reads = 0;
  let approved = false;
  await page.route(`**/v1/public/review/${token}`, (r) => {
    reads += 1;
    if (r.request().headers()["x-review-unlock"] !== "unlock-abc") return r.fulfill({ status: 401, json: { error: "password_required" } });
    return r.fulfill({ json: review(approved ? [post({ decision: "approved", comment: null, decided_at: "2026-12-05T10:00:00Z" })] : [post()]) });
  });
  await page.route(`**/v1/public/review/${token}/unlock`, (r) =>
    r.request().postDataJSON().password === "secret-pass"
      ? r.fulfill({ json: { unlock: "unlock-abc" } })
      : r.fulfill({ status: 401, json: { error: "wrong_password" } }),
  );
  let answerHeaders: Record<string, string> | undefined;
  await page.route(`**/v1/public/review/${token}/posts/${item}/decision`, (r) => {
    answerHeaders = r.request().headers();
    approved = true;
    return r.fulfill({ json: { decision: "approved", comment: null, decided_at: "2026-12-05T10:00:00Z" } });
  });
  await page.goto(`/r/${token}`);
  await expect(page.getByRole("heading", { name: "Password protected" })).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill("wrong");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.locator('p[role="alert"]')).toContainText("That password is not right");
  await page.getByLabel("Password", { exact: true }).fill("secret-pass");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("heading", { name: "December posts" })).toBeVisible();
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("You approved this")).toBeVisible();
  expect(answerHeaders?.["x-review-unlock"]).toBe("unlock-abc");
  expect(reads).toBeGreaterThanOrEqual(2);
});

test("a link takes every post of the next days, or of a label, in one press", async ({ page }) => {
  await team(page);
  await page.clock.setFixedTime(new Date("2026-12-04T10:00:00Z"));
  const label = { id: "lb1", name: "Acme", color: "red" };
  const planned = [
    { ...draft, id: "p2", number: 2, body: "This week", status: "scheduled", scheduled_at: "2026-12-07T09:00:00Z", labels: [label], group_id: "g1" },
    { ...draft, id: "p3", number: 3, body: "Its Threads version", platform: "threads", status: "scheduled", scheduled_at: "2026-12-20T09:00:00Z", labels: [], group_id: "g1" },
    { ...draft, id: "p4", number: 4, body: "Next month", status: "scheduled", scheduled_at: "2027-01-10T09:00:00Z", labels: [label] },
  ];
  await page.route(/\/v1\/posts(\?.*)?$/, (r) => r.fulfill({ json: new URL(r.request().url()).searchParams.get("status") === "draft" ? [draft] : planned }));
  await page.route(/\/v1\/review-links$/, (r) => r.fulfill({ json: [] }));
  await page.goto("/t/acme22/review");
  await page.getByRole("button", { name: "New review link" }).click();
  const dialog = page.getByRole("dialog", { name: "New review link" });
  await expect(dialog.getByRole("checkbox")).toHaveCount(4);
  await dialog.getByLabel("Which posts").selectOption("7");
  await expect(dialog.getByRole("checkbox")).toHaveCount(1);
  await dialog.getByRole("button", { name: "Pick all 1" }).click();
  // The other version of the same post comes with it.
  await expect(dialog.getByText("Posts to share (2 picked, up to 50)")).toBeVisible();
  await dialog.getByLabel("Which posts").selectOption("all");
  await dialog.getByLabel("Which label").selectOption({ label: "Acme" });
  await expect(dialog.getByRole("checkbox")).toHaveCount(2);
  await dialog.getByRole("button", { name: "Pick all 2" }).click();
  await expect(dialog.getByText("Posts to share (3 picked, up to 50)")).toBeVisible();
  await dialog.getByRole("button", { name: "Pick none" }).click();
  await expect(dialog.getByText("Posts to share (0 picked, up to 50)")).toBeVisible();
});
