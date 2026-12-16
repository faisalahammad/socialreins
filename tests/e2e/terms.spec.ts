import { expect, test, type Page } from "@playwright/test";

const team = { id: "t1", name: "Acme", code: "acme22", role: "owner" };
const current = "2026-11-29";
const user = (terms: { accepted: boolean; version: string | null }) => ({
  id: "u1",
  email: "me@example.com",
  name: "Mira",
  username: null,
  current_team: team,
  terms: { ...terms, current },
});

// What an app page loads around the shell; the terms gate runs before any of it.
async function shell(page: Page) {
  await page.route("**/auth/passkeys", (route) => route.fulfill({ json: [] }));
  await page.route("**/v1/teams", (route) => route.fulfill({ json: [team] }));
  await page.route(/\/v1\/posts(\?.*)?$/, (route) => route.fulfill({ json: [] }));
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: [] }));
  await page.route(/\/v1\/lists$/, (route) => route.fulfill({ json: [] }));
  await page.route("**/v1/connections", (route) => route.fulfill({ json: [] }));
}

// The terms page itself, plus the record brain answers with once accepted.
async function brain(page: Page, first: { accepted: boolean; version: string | null }) {
  const accepted = { value: first.accepted };
  const body = () => ({ accepted: accepted.value, version: accepted.value ? current : first.version, current });
  await page.route("**/auth/me", (route) => route.fulfill({ json: { ...user(body()), terms: body() } }));
  const posted: unknown[] = [];
  await page.route("**/auth/terms", (route) => {
    posted.push(route.request().postDataJSON());
    accepted.value = true;
    return route.fulfill({ json: body() });
  });
  return posted;
}

const termsHeading = (page: Page) => page.getByRole("heading", { name: "Agree to our Terms and Privacy Policy" });
const agree = (page: Page) => page.getByRole("button", { name: "I agree to the Terms and Privacy Policy" });

test("a new account is sent to the terms page, accepts, and lands where it was going", async ({ page }) => {
  await shell(page);
  const posted = await brain(page, { accepted: false, version: null });
  await page.goto("/posts");

  // Instead of the app, the two documents, one button and a way out.
  await expect(page).toHaveURL(`/welcome/terms?next=${encodeURIComponent("/t/_/posts")}`);
  await expect(termsHeading(page)).toBeVisible();
  await expect(page.getByRole("link", { name: "Terms of Service" })).toHaveAttribute("href", "/terms");
  await expect(page.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
  await expect(page.getByText(/download a copy of your data or delete your account at any time/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  // Nothing else leads into the app from here.
  await expect(page.getByRole("link", { name: /skip|continue|not now/i })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "App" })).toHaveCount(0);

  await agree(page).click();
  await expect(page).toHaveURL("/t/acme22/posts");
  await expect(termsHeading(page)).toBeHidden();
  await expect(page.getByRole("navigation", { name: "App" })).toBeVisible();
  expect(posted).toEqual([{ version: current }]);
});

test("an account that already accepted never sees the terms page", async ({ page }) => {
  await shell(page);
  const posted = await brain(page, { accepted: true, version: current });
  await page.goto("/posts");
  await expect(page).toHaveURL("/t/acme22/posts");
  await expect(termsHeading(page)).toHaveCount(0);
  expect(posted).toEqual([]);
});

test("every app page leads back to the terms page, public pages never do", async ({ page }) => {
  await shell(page);
  await brain(page, { accepted: false, version: null });
  await page.goto("/t/acme22/team");
  await expect(page).toHaveURL(`/welcome/terms?next=${encodeURIComponent("/t/acme22/team")}`);
  // A page about the person, still inside the app shell.
  await page.goto("/profile");
  await expect(page).toHaveURL(`/welcome/terms?next=${encodeURIComponent("/profile")}`);

  // The policies, the marketing pages and a public post page are outside the app shell.
  await page.goto("/terms");
  await expect(page).toHaveURL("/terms");
  await expect(page.getByRole("heading", { name: "Terms of Service" })).toBeVisible();
});

test("a terms version that is no longer current is refused, and says so", async ({ page }) => {
  await shell(page);
  await page.route("**/auth/me", (route) =>
    route.fulfill({ json: { ...user({ accepted: false, version: null }), terms: { accepted: false, version: null, current } } }),
  );
  await page.route("**/auth/terms", (route) => route.fulfill({ status: 422, json: { error: "stale_terms" } }));
  await page.goto("/posts");
  await agree(page).click();
  await expect(page.locator("p.waitlist-error")).toContainText("The Terms changed while you were reading");
  await expect(page).toHaveURL(/\/welcome\/terms\?/);
});

test("signing out from the terms page leaves the app for the landing page", async ({ page }) => {
  await shell(page);
  await brain(page, { accepted: false, version: null });
  await page.route("**/auth/logout", (route) => route.fulfill({ status: 204 }));
  await page.goto("/posts");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/");
});

test("a server with its own Terms and Privacy Policy sends people to those, on the accept screen, the sign-up page and the footer", async ({ page }) => {
  await shell(page);
  await brain(page, { accepted: false, version: null });
  const own = { terms: "https://example.com/our-terms", privacy: "https://example.com/our-privacy" };
  await page.route("**/auth/providers", (route) => route.fulfill({ json: { google: false, mail: true, terms_url: own.terms, privacy_url: own.privacy } }));
  await page.goto("/welcome/terms");
  await expect(termsHeading(page)).toBeVisible();
  await expect(page.getByRole("link", { name: "Terms of Service" })).toHaveAttribute("href", own.terms);
  await expect(page.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", own.privacy);
  // The hosted service's own sentence and descriptions are not said for somebody else's texts.
  await expect(page.getByText(/Binary Labs/)).toHaveCount(0);
  await expect(page.getByText(/what the service does and does not promise/)).toHaveCount(0);

  await page.goto("/signup");
  await expect(page.getByRole("link", { name: "Terms", exact: true })).toHaveAttribute("href", own.terms);
  await expect(page.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", own.privacy);

  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "Terms", exact: true })).toHaveAttribute("href", own.terms);
  await expect(footer.getByRole("link", { name: "Privacy", exact: true })).toHaveAttribute("href", own.privacy);
});

test("a server with no addresses of its own keeps the hosted pages in the footer and on the sign-up page", async ({ page }) => {
  await page.route("**/auth/providers", (route) => route.fulfill({ json: { google: false, mail: true, terms_url: null, privacy_url: null } }));
  await page.goto("/signup");
  await expect(page.getByRole("link", { name: "Terms", exact: true })).toHaveAttribute("href", "/terms");
  await expect(page.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "Terms", exact: true })).toHaveAttribute("href", "/terms");
  await expect(footer.getByRole("link", { name: "Privacy", exact: true })).toHaveAttribute("href", "/privacy");
});
