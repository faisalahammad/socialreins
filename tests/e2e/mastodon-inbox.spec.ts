import { expect, test, type Page } from "@playwright/test";
import { queueReplies } from "./reply-queue";

const me = { id: "u-me", email: "me@example.com", name: "Me", username: null, current_team: { id: "t1", name: "Acme", code: "acme22", role: "owner" } };
const account = (extra = {}) => ({
  id: "m1",
  provider: "mastodon",
  external_id: "109@mastodon.social",
  handle: "@us@mastodon.social",
  display_name: "Our Team",
  avatar_url: null,
  token_expires_at: null,
  set_ids: ["d"],
  dm_access: false,
  created_at: "2026-12-20T10:00:00Z",
  ...extra,
});
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const comment = (extra = {}) => ({
  id: "c1",
  social_account_id: "m1",
  platform: "mastodon",
  kind: "comment",
  remote_id: "402",
  remote_url: "https://far.example/@bob/402",
  parent_remote_id: "400",
  root_remote_id: "400",
  convo_id: null,
  post_id: null,
  author: { id: "7@mastodon.social", handle: "bob@far.example", name: null, avatar_url: null },
  text: "Is this open source?",
  received_at: ago(5),
  state: "open",
  replied_at: null as string | null,
  replies: [] as unknown[],
  attachments: [],
  ...extra,
});

async function brain(page: Page, extra = {}, over = {}) {
  const state = { item: comment(over), sent: [] as unknown[] };
  await page.route("**/auth/me", (route) => route.fulfill({ json: me }));
  await page.route("**/v1/connections", (route) => route.fulfill({ json: [account(extra)] }));
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: [{ id: "d", name: "All sets", is_default: true, account_ids: ["m1"], account_count: 1, created_at: "", deleted_at: null }] }));
  await page.route("**/v1/inboxes", (route) =>
    route.fulfill({ json: [{ id: "all", name: "All", is_all: true, account_ids: [], filters: { kinds: [], keywords: [], unanswered: false }, created_at: "2026-12-20T10:00:00Z", updated_at: "2026-12-20T10:00:00Z", open_count: 1 }] }),
  );
  await page.route(/\/v1\/inboxes\/[^/]+\/items/, (route) => route.fulfill({ json: { items: state.item.state === "open" ? [{ ...state.item, conversation: null }] : [], next_cursor: null } }));
  await page.route(/\/v1\/inbox-items\/c1\/replies$/, (route) => route.fulfill({ json: { items: [] } }));
  await page.route(/\/v1\/inbox-items\/c1\/conversation/, (route) => route.fulfill({ json: { items: [state.item], has_more: false } }));
  await page.route(/\/v1\/inbox-items\/c1$/, (route) => route.fulfill({ json: state.item }));
  await page.route(/\/v1\/inbox-items\/c1\/thread$/, (route) =>
    route.fulfill({
      json: {
        posts: [{ uri: "400", url: "https://mastodon.social/@us/400", author: { id: "109@mastodon.social", handle: "us@mastodon.social", name: null, avatar_url: null }, text: "We just launched", created_at: ago(60), attachments: [] }],
        truncated: false,
      },
    }),
  );
  await queueReplies(page, /\/v1\/inbox-items\/c1\/reply-jobs$/, (route) => {
    const body = route.request().postDataJSON();
    state.sent.push(body);
    state.item = comment({ ...over, replied_at: new Date().toISOString(), replies: [{ id: "r1", kind: state.item.kind === "dm" ? "dm" : "public", text: body.text, remote_id: "410", remote_url: null, sent_by: "u-me", automation_id: null, created_at: new Date().toISOString() }] });
    return route.fulfill({ status: 201, json: state.item });
  });
  return state;
}

test("a Mastodon reply shows the post above it, counts a link as 23 and is answered in public", async ({ page }) => {
  const state = await brain(page);
  await page.goto("/comments?item=c1");
  const detail = page.getByRole("region", { name: "Item" });
  await expect(detail.getByRole("heading", { name: "@bob@far.example" })).toBeVisible();
  await expect(detail.getByText("We just launched")).toBeVisible();
  const box = detail.getByLabel("Reply publicly");
  await expect(box).toHaveAttribute("placeholder", "Reply to @bob@far.example on Mastodon");
  await box.fill("https://example.com/a-long-address-that-counts-as-one-link");
  await expect(detail.getByText("23 of 500 characters")).toBeVisible();
  await box.fill("a".repeat(501));
  await expect(detail.getByRole("button", { name: "Reply", exact: true })).toBeDisabled();
  await box.fill("Yes, it is.");
  await detail.getByRole("button", { name: "Reply", exact: true }).click();
  await expect.poll(() => state.sent).toEqual([{ text: "Yes, it is." }]);
});

test("a private Mastodon message is answered in Inbox, and naming someone else says they can read it", async ({ page }) => {
  const state = await brain(page, {}, { kind: "dm", parent_remote_id: null, root_remote_id: null, convo_id: "7@mastodon.social" });
  await page.goto("/inbox?item=c1");
  const detail = page.getByRole("region", { name: "Item" });
  const box = detail.getByLabel("Send DM");
  await box.fill("Ask @ann@other.example");
  await expect(detail.getByText("@ann@other.example can read this message too.")).toBeVisible();
  await box.fill("Yes, it is.");
  await expect(detail.getByText("can read this message too.")).toHaveCount(0);
  await expect(detail.getByText("11 of 500 characters")).toBeVisible();
  await box.press("ControlOrMeta+Enter");
  await expect.poll(() => state.sent).toMatchObject([{ text: "Yes, it is." }]);
});

test("a Mastodon account from before the inbox is asked to reconnect on its own server", async ({ page }) => {
  await brain(page, { replies_denied: true });
  await page.goto("/comments");
  await expect(page.getByRole("status").filter({ hasText: /^Mastodon .*: Reconnect to reply/ })).toHaveCount(1);
  await page.goto("/connections");
  await expect(page.getByText("Reconnect to enable replies").first()).toBeVisible();
  await page.getByRole("button", { name: "Settings for Our Team" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("This account was connected before SocialReins could read Mastodon replies.")).toBeVisible();
  await expect(dialog.getByRole("link", { name: /Reconnect/ })).toHaveAttribute("href", /connections\/mastodon\/redirect\?host=mastodon\.social/);
});
