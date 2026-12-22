import { expect, test, type Page } from "@playwright/test";

type Role = "owner" | "admin" | "member";
const me = (role: Role) => ({
  id: "u-me",
  email: "me@example.com",
  name: "Me",
  username: null,
  current_team: { id: "t1", name: "Acme", code: "acme22", role },
});
const limits = { accounts: 5, members: null, automation: true, contacts: null };
const trial = {
  id: "p1",
  name: "Growth",
  status: "trialing",
  trial_ends_at: "2026-12-05T00:00:00Z",
  current_period_end: null,
  cancel_at_period_end: false,
};

// A small brain for billing and credits.
async function brain(page: Page, role: Role, billing: object) {
  await page.route("**/auth/me", (route) => route.fulfill({ json: me(role) }));
  await page.route(/\/v1\/social-sets$/, (route) => route.fulfill({ json: [] }));
  await page.route(/\/v1\/team\/billing$/, (route) => route.fulfill({ json: billing }));
  await page.route(/\/v1\/team\/credits$/, (route) => route.fulfill({ json: { x: 40, ai: 120 } }));
}

test("a self-hosted install says nothing is capped and offers no plan or upgrade", async ({ page }) => {
  await brain(page, "owner", { enabled: false, plan: null, limits: {}, usage: { accounts: 1, members: 1 } });
  await page.goto("/billing");
  await expect(page.getByText("Billing is off: nothing is capped.")).toBeVisible();
  // The AI source lives on its own page.
  await expect(page.getByRole("link", { name: "AI", exact: true }).last()).toHaveAttribute("href", "/t/acme22/ai");
  await expect(page.getByRole("button", { name: /Choose|Manage billing/ })).toHaveCount(0);
  await expect(page.getByText("No plan")).toHaveCount(0);
  // Nothing leads to a page about plans there are none of.
  await expect(page.getByRole("navigation", { name: "Team" }).getByRole("link", { name: "General" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Team" }).getByRole("link", { name: "Plans" })).toHaveCount(0);
});

const noPlan = { enabled: true, plan: null, limits: { accounts: 0, members: 0, automation: false, contacts: 0 }, usage: { accounts: 0, members: 1 } };
const stripe = "https://checkout.stripe.com/c/pay_123";
const portal = "https://billing.stripe.com/p/session/abc";

// Brain's checkout and portal answers: `status` and `json` for the next call, every body kept.
async function stripeRoutes(page: Page, answer: { status: number; json: object } = { status: 200, json: { url: stripe } }) {
  const state = { checkout: [] as unknown[], credits: [] as unknown[], portal: 0, answer };
  await page.route(/\/v1\/team\/billing\/checkout$/, (route) => {
    state.checkout.push(route.request().postDataJSON());
    return route.fulfill(state.answer);
  });
  await page.route(/\/v1\/team\/billing\/credits$/, (route) => {
    state.credits.push(route.request().postDataJSON());
    return route.fulfill(state.answer);
  });
  await page.route(/\/v1\/team\/billing\/portal$/, (route) => {
    state.portal++;
    return route.fulfill(state.answer);
  });
  for (const url of [stripe, portal]) await page.route(url, (route) => route.fulfill({ contentType: "text/html", body: "<title>Stripe</title>" }));
  return state;
}

test("a person who had a trial elsewhere is told the plan is charged at once, and a team at its contact limit is told what that means", async ({ page }) => {
  await brain(page, "owner", { enabled: true, plan: null, limits: { ...limits, contacts: 2 }, usage: { accounts: 1, members: 1, contacts: 2 }, trial_available: false });
  await page.goto("/billing");
  await expect(page.getByText("Your free trial has been used, so a plan is charged at once.", { exact: true })).toBeVisible();
  await expect(page.getByText("2 of 2")).toBeVisible();
  await expect(page.getByText(/at the contact limit of your plan/)).toBeVisible();
});

test("a team with no plan sees two plan cards with no price, and owners choose one", async ({ page }) => {
  await brain(page, "owner", noPlan);
  const state = await stripeRoutes(page);
  await page.goto("/billing");
  await expect(page.getByRole("main").getByText("No plan", { exact: true })).toBeVisible();
  const cards = page.getByRole("region", { name: "Choose a plan" });
  await expect(cards.getByText("10 connected accounts")).toBeVisible();
  await expect(cards.getByText("30 connected accounts")).toBeVisible();
  await expect(cards.getByText("2,500 contacts")).toBeVisible();
  await expect(page.getByText("A team's first plan starts with a 7-day free trial.", { exact: true })).toBeVisible();
  // Yearly, two months free, is the default; monthly is one click away.
  await expect(page.getByRole("radio", { name: "Yearly, 2 months free" })).toBeChecked();
  await expect(cards).toContainText("$190 a year");
  await expect(cards).toContainText("$490 a year");
  await expect(page.getByRole("button", { name: "Manage billing" })).toHaveCount(0);
  await page.getByRole("button", { name: "Choose Scheduler and Automation" }).click();
  await expect(page).toHaveURL(stripe);
  expect(state.checkout).toEqual([{ plan: "automation", interval: "year" }]);
  await page.goBack();
  await page.getByRole("radio", { name: "Monthly" }).check();
  await expect(cards).toContainText("$19 a month");
  await page.getByRole("button", { name: "Choose Scheduler", exact: true }).click();
  await expect(page).toHaveURL(stripe);
  expect(state.checkout).toEqual([
    { plan: "automation", interval: "year" },
    { plan: "scheduler", interval: "month" },
  ]);
});

test("Agency is a card only once brain says it can be bought, and its checkout names it", async ({ page }) => {
  await brain(page, "owner", noPlan);
  await page.goto("/billing");
  const cards = page.getByRole("region", { name: "Choose a plan" });
  await expect(cards.getByText("30 connected accounts")).toBeVisible();
  await expect(cards.getByRole("heading", { name: "Agency" })).toHaveCount(0);

  const state = await stripeRoutes(page, { status: 200, json: { url: stripe } });
  await brain(page, "owner", { ...noPlan, offers: ["scheduler", "automation", "agency"] });
  await page.goto("/billing");
  await expect(cards.getByRole("heading", { name: "Agency" })).toBeVisible();
  await expect(cards.getByText("100 connected accounts")).toBeVisible();
  await expect(cards.getByText("25,000 contacts")).toBeVisible();
  await expect(cards).toContainText("$990 a year");
  await page.getByRole("radio", { name: "Monthly" }).check();
  await expect(cards).toContainText("$99 a month");
  await page.getByRole("button", { name: "Choose Agency" }).click();
  await expect(page).toHaveURL(stripe);
  expect(state.checkout).toEqual([{ plan: "agency", interval: "month" }]);
});

test("a self-hosted server with its own Stripe prices shows those amounts, not Cloud's fixed numbers", async ({ page }) => {
  const prices = {
    scheduler: { month: { amount: 2500, currency: "eur" }, year: { amount: 25000, currency: "eur" } },
    automation: null,
    agency: null,
    x100: { amount: 700, currency: "usd" },
    x500: null,
  };
  await brain(page, "owner", { ...noPlan, offers: ["scheduler"], prices });
  await page.goto("/billing");
  const cards = page.getByRole("region", { name: "Choose a plan" });
  await expect(cards).toContainText("€250 a year");
  await expect(cards).toContainText("(€20.83 a month)");
  await expect(cards).not.toContainText("$190");
  await page.getByRole("radio", { name: "Monthly" }).check();
  await expect(cards).toContainText("€25 a month");
  await expect(page.getByRole("button", { name: "Buy 100 X posts, $7" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Buy 500 X posts", exact: true })).toBeVisible();
});

test("checkout says to sign in again, or to use Manage billing, in plain words", async ({ page }) => {
  await brain(page, "owner", noPlan);
  const state = await stripeRoutes(page, { status: 403, json: { error: "reauth_required" } });
  await page.goto("/billing");
  await page.getByRole("button", { name: "Choose Scheduler", exact: true }).click();
  // brain wants a fresh sign-in: the Confirm it's you dialog asks, and closing it changes nothing.
  const confirmYou = page.getByRole("dialog", { name: "Confirm it's you" });
  await expect(confirmYou.getByRole("button", { name: "Use passkey" })).toBeVisible();
  await expect(confirmYou.getByRole("button", { name: "Email me a link" })).toBeVisible();
  await confirmYou.getByRole("button", { name: "Cancel" }).click();
  await expect(confirmYou).toHaveCount(0);
  await expect(page.locator("p.waitlist-error")).toContainText("You did not confirm it is you");
  state.answer = { status: 409, json: { error: "already_subscribed" } };
  await page.getByRole("button", { name: "Choose Scheduler", exact: true }).click();
  await expect(page.locator("p.waitlist-error")).toContainText("Use Manage billing");
  state.answer = { status: 502, json: { error: "stripe_failed" } };
  await page.getByRole("button", { name: "Choose Scheduler", exact: true }).click();
  await expect(page.locator("p.waitlist-error")).toHaveText("Payment page could not be opened. Try again.");
});

test("an admin or member sees no plan cards, only who can change the plan", async ({ page }) => {
  for (const role of ["admin", "member"] as const) {
    await brain(page, role, noPlan);
    await page.goto("/billing");
    await expect(page.getByText("Only the team owner can change the plan.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Choose/ })).toHaveCount(0);
    await page.unrouteAll();
  }
});

test("Manage billing opens the portal for an owner with a live plan, and a failure says so", async ({ page }) => {
  await brain(page, "owner", { enabled: true, plan: { ...trial, status: "active" }, limits, usage: { accounts: 1, members: 1 } });
  const state = await stripeRoutes(page, { status: 409, json: { error: "no_customer" } });
  await page.goto("/billing");
  await expect(page.getByRole("button", { name: /Choose/ })).toHaveCount(0);
  // How a change of plan is charged, before the owner opens the portal.
  await expect(page.getByText("Moving to a bigger plan, or to yearly, starts at once and you pay only the difference")).toBeVisible();
  await expect(page.getByText("Moving to a smaller plan, or to monthly, starts when this period ends")).toBeVisible();
  await page.getByRole("button", { name: "Manage billing" }).click();
  await expect(page.locator("p.waitlist-error")).toContainText("no billing account yet");
  state.answer = { status: 200, json: { url: portal } };
  await page.getByRole("button", { name: "Manage billing" }).click();
  await expect(page).toHaveURL(portal);
  expect(state.portal).toBe(2);
});

test("coming back from checkout shows a banner and looks again until the plan appears", async ({ page }) => {
  await brain(page, "owner", noPlan);
  let calls = 0;
  await page.route(/\/v1\/team\/billing$/, (route) => {
    calls++;
    return route.fulfill({ json: calls < 3 ? noPlan : { enabled: true, plan: trial, limits, usage: { accounts: 0, members: 1 } } });
  });
  await page.goto("/billing?checkout=success");
  await expect(page.getByText("Thanks. Your plan will show here in a moment.")).toBeVisible();
  await expect(page.getByText("Growth", { exact: true })).toBeVisible({ timeout: 10_000 });
  expect(calls).toBe(3);
  await expect(page.getByRole("button", { name: "Manage billing" })).toBeVisible();
  await expect(page).not.toHaveURL(/checkout=/);
});

test("while a payment is being confirmed there are no plan cards, and giving up says so", async ({ page }) => {
  test.setTimeout(30_000);
  await brain(page, "owner", noPlan);
  await page.goto("/billing?checkout=success");
  await expect(page.getByText("Confirming your payment...")).toBeVisible();
  await expect(page.getByRole("button", { name: /Choose/ })).toHaveCount(0);
  await expect(page.getByText("Still confirming. Refresh in a minute.")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: /Choose/ })).toHaveCount(0);
});

test("a url that is not a Stripe page is not followed", async ({ page }) => {
  await brain(page, "owner", noPlan);
  const bad = ["https://evil.example/pay", "http://checkout.stripe.com/c/1", "https://checkout.stripe.com.evil.example/c/1", "javascript:alert(1)"];
  const state = await stripeRoutes(page);
  for (const url of [...bad, undefined]) {
    state.answer = { status: 200, json: url ? { url } : {} };
    await page.goto("/billing");
    await page.getByRole("button", { name: "Choose Scheduler", exact: true }).click();
    await expect(page.locator("p.waitlist-error")).toHaveText("Payment page could not be opened. Try again.");
    await expect(page).toHaveURL(/\/billing$/);
  }
});

test("a double click on Choose starts one checkout", async ({ page }) => {
  await brain(page, "owner", noPlan);
  const state = await stripeRoutes(page);
  await page.unroute(stripe);
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route(stripe, async (route) => {
    await held;
    await route.fulfill({ contentType: "text/html", body: "<title>Stripe</title>" });
  });
  await page.goto("/billing");
  const choose = page.getByRole("button", { name: "Choose Scheduler", exact: true });
  await choose.dblclick();
  await expect.poll(() => state.checkout.length).toBe(1);
  release();
  await expect(page).toHaveURL(stripe);
  expect(state.checkout).toEqual([{ plan: "scheduler", interval: "year" }]);
});

test("coming back from a canceled checkout says so and offers the plans again", async ({ page }) => {
  await brain(page, "owner", noPlan);
  await page.goto("/billing?checkout=canceled");
  await expect(page.getByText("Checkout was canceled.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose Scheduler", exact: true })).toBeVisible();
});

test("a trialing plan shows its end date, usage against limits and credits, with no price", async ({ page }) => {
  await brain(page, "member", { enabled: true, plan: trial, limits: { ...limits, inboxes: 10, ai_monthly: 200 }, usage: { accounts: 3, members: 2, inboxes: 4, ai_replies: 12, learning_runs: 3, learning_run_calls: 2 } });
  await page.goto("/billing");
  await expect(page.getByText("Growth", { exact: true })).toBeVisible();
  await expect(page.getByText("Trial ends")).toBeVisible();
  await expect(page.getByText("Accounts").locator("xpath=following-sibling::dd[1]")).toHaveText("3 of 5");
  await expect(page.getByText("Team members").locator("xpath=following-sibling::dd[1]")).toHaveText("2, unlimited");
  await expect(page.getByText("Inboxes", { exact: true }).locator("xpath=following-sibling::dd[1]")).toHaveText("4 of 10");
  await expect(page.getByText("AI replies this month").locator("xpath=following-sibling::dd[1]")).toHaveText("12 of 200");
  // The month's learning runs for AI replies, from a brain that counts them.
  await expect(page.getByText("Learning this month").locator("xpath=following-sibling::dd[1]")).toHaveText("3 runs, 2 AI calls");
  await expect(page.getByText("X posts").locator("xpath=following-sibling::dd[1]")).toHaveText("40");
  await expect(page.getByText("AI", { exact: true }).locator("xpath=following-sibling::dd[1]")).toHaveText("120");
  await expect(page.getByText("Only the team owner can change the plan.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Choose|Manage billing/ })).toHaveCount(0);
  await expect(page.getByRole("main")).not.toContainText(/[$€£]\s?\d/);
});

test("a canceled or past due plan does not say it renews", async ({ page }) => {
  const plan = { ...trial, trial_ends_at: null, current_period_end: "2026-12-20T00:00:00Z" };
  await brain(page, "owner", { enabled: true, plan: { ...plan, status: "canceled" }, limits, usage: { accounts: 1, members: 1 } });
  await page.goto("/billing");
  await expect(page.getByText(/^Ended /)).toBeVisible();
  await expect(page.getByText("Renews")).toHaveCount(0);
  await page.unroute(/\/v1\/team\/billing$/);
  await page.route(/\/v1\/team\/billing$/, (route) => route.fulfill({ json: { enabled: true, plan: { ...plan, status: "past_due" }, limits, usage: { accounts: 1, members: 1 } } }));
  await page.reload();
  await expect(page.getByText("Payment failed, update your card in Manage billing.")).toBeVisible();
  await expect(page.getByText("Renews")).toHaveCount(0);
});

test("a plan that ends at the period end says so", async ({ page }) => {
  const ending = { ...trial, status: "active", trial_ends_at: null, current_period_end: "2026-12-20T00:00:00Z", cancel_at_period_end: true };
  await brain(page, "owner", { enabled: true, plan: ending, limits, usage: { accounts: 1, members: 1 } });
  await page.goto("/billing");
  await expect(page.getByText("at the end of the paid period")).toBeVisible();
});

test("a plan limit answer shows its message with an Upgrade link to /billing", async ({ page }) => {
  await brain(page, "owner", { enabled: true, plan: trial, limits, usage: { accounts: 1, members: 1 } });
  await page.route("**/v1/team/members", (route) => route.fulfill({ json: [] }));
  await page.route("**/v1/team/invitations", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 402, json: { error: "plan_limit", limit: "members" } })
      : route.fulfill({ json: [] }),
  );
  await page.goto("/team/members");
  await page.getByRole("button", { name: "Add member" }).click();
  await page.getByLabel("Email").fill("new@example.com");
  await page.getByRole("button", { name: "Send invitation" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "team member limit is reached" });
  await expect(alert).toBeVisible();
  await expect(alert.getByRole("link", { name: "Upgrade" })).toHaveAttribute("href", "/t/acme22/billing");
});

test("a connect callback that hit the account limit shows the message with Upgrade", async ({ page }) => {
  await brain(page, "owner", { enabled: true, plan: trial, limits, usage: { accounts: 5, members: 1 } });
  await page.route(/\/v1\/connections$/, (route) => route.fulfill({ json: [] }));
  await page.route(/\/v1\/connections\/providers$/, (route) => route.fulfill({ json: [] }));
  await page.goto("/connections?connect_error=plan_limit&provider=threads");
  const alert = page.getByRole("alert").filter({ hasText: "account limit is reached" });
  await expect(alert).toBeVisible();
  await expect(alert.getByRole("link", { name: "Upgrade" })).toHaveAttribute("href", "/t/acme22/billing");
});

test("an owner buys an X credit pack on Stripe and comes back to a thank you", async ({ page }) => {
  await brain(page, "owner", { ...noPlan, plan: trial, limits });
  const state = await stripeRoutes(page);
  await page.goto("/billing");
  await expect(page.getByText("Credits never expire.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Buy 500 X posts, $20" }).click();
  await expect(page).toHaveURL(stripe);
  expect(state.credits).toEqual([{ pack: "x500" }]);
  await page.goto("/billing?credits=success");
  await expect(page.getByRole("status").filter({ hasText: "Your credits will show here" })).toBeVisible();
  await expect(page).toHaveURL(/\/billing$/);
});

test("only the owner sees the credit packs", async ({ page }) => {
  await brain(page, "admin", { ...noPlan, plan: trial, limits });
  await page.goto("/billing");
  await expect(page.getByText("X posts", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Buy/ })).toHaveCount(0);
});

test("an unknown return value shows no banner and the page still works", async ({ page }) => {
  await brain(page, "owner", noPlan);
  await page.goto("/billing?checkout=__proto__");
  await expect(page.getByRole("main").getByText("No plan", { exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("a comped plan says it is free and offers nothing to manage or buy as a plan", async ({ page }) => {
  const comped = { ...trial, status: "active", trial_ends_at: null, comped: true };
  await brain(page, "owner", { ...noPlan, plan: comped, limits });
  await page.goto("/billing");
  await expect(page.getByText("A plan given by SocialReins. Nothing to pay.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Manage billing" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Choose/ })).toHaveCount(0);
});

test("a change held to the period end is shown, and a team over the smaller plan is told what that means", async ({ page }) => {
  const next = { plan_id: "scheduler", plan_name: "Scheduler", interval: "month", at: "2026-12-30T00:00:00Z", limits: { accounts: 3, members: 3, automation: false, contacts: null, inboxes: 1 } };
  const active = { ...trial, trial_ends_at: null, status: "active", current_period_end: "2026-12-30T00:00:00Z", next };
  await brain(page, "owner", { enabled: true, plan: active, limits, usage: { accounts: 5, members: 2, inboxes: 4 } });
  await page.goto("/billing");
  const box = page.getByTestId("plan-next");
  await expect(box).toContainText("this becomes Scheduler, billed monthly");
  await expect(box).toContainText("You have 5 connected accounts and Scheduler allows 3: nothing is removed, but no more can be connected until you are under it.");
  await expect(box).toContainText("You have 4 inboxes and Scheduler allows 1");
  await expect(box).not.toContainText("members and");
  await expect(box).toContainText("Scheduler has no automations, broadcasts or newsletters");
});

test("no held change shows nothing extra", async ({ page }) => {
  await brain(page, "owner", { enabled: true, plan: { ...trial, status: "active", next: null }, limits, usage: { accounts: 1, members: 1 } });
  await page.goto("/billing");
  await expect(page.getByTestId("plan-next")).toHaveCount(0);
});
