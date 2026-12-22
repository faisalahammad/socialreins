import { expect, test, type Page } from "@playwright/test";

const me = {
  id: "u-me",
  email: "me@example.com",
  name: "Me",
  username: null,
  current_team: { id: "t1", name: "Acme", code: "acme22", role: "owner" },
};
const mastodon = {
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
};

async function brain(page: Page) {
  const saved: { conditions: unknown; actions: unknown }[] = [];
  await page.route("**/auth/me", (route) => route.fulfill({ json: me }));
  await page.route("**/v1/team/members", (route) => route.fulfill({ json: [{ id: "u-me", email: "me@example.com", name: "Me", role: "owner", joined_at: "2026-10-01T10:00:00Z" }] }));
  await page.route("**/v1/connections", (route) => route.fulfill({ json: [mastodon] }));
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: [{ id: "d", name: "All sets", is_default: true, account_ids: ["m1"], account_count: 1, created_at: "", deleted_at: null }] }));
  await page.route(/\/v1\/posts(\?|$)/, (route) => route.fulfill({ json: [] }));
  await page.route("**/v1/automations", (route) => {
    if (route.request().method() === "POST") {
      saved.push(route.request().postDataJSON());
      return route.fulfill({ status: 201, json: { id: "a1", ...route.request().postDataJSON() } });
    }
    return route.fulfill({ json: [] });
  });
  return saved;
}

test("a Mastodon account's automation takes a post link and a public reply, and says a DM cannot go", async ({ page }) => {
  const saved = await brain(page);
  await page.goto("/automations/new?template=comment-to-dm");
  await page.getByLabel("Pick accounts").check();
  await page.getByLabel("Our Team, Mastodon").check();
  await page.getByLabel("Specific posts").check();
  await page.getByLabel("Post links").fill("https://mastodon.social/@us/113650000000000001");
  await page.getByLabel("DM text").fill("Hi {name}");
  await page.getByRole("button", { name: /problems?$/ }).click();
  await expect(page.getByText("Automations send no private messages on Mastodon").first()).toBeVisible();
  expect(saved).toEqual([]);

  await page.getByLabel("DM text").fill("");
  await page.getByLabel("Public reply").fill("Thank you {name}");
  await page.getByRole("button", { name: "Create automation" }).click();
  await expect.poll(() => saved.length).toBe(1);
  expect(saved[0]).toMatchObject({
    conditions: { account_ids: ["m1"], post_remote_ids: ["113650000000000001"] },
    actions: [{ type: "reply_publicly", text: "Thank you {name}" }],
  });
});
