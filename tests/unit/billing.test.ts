import { afterEach, describe, expect, it, vi } from "vitest";
import { failure } from "@/lib/auth";
import { canUpgrade, formatMoney, getBilling, loadBilling, openPortal, planLabel, planPriceText, startCheckout, stripeUrl, type Billing, type Plan } from "@/lib/billing";

const reply = (status: number, body?: unknown) =>
  vi.fn(async () => (body === undefined ? new Response(null, { status }) : Response.json(body, { status })));

afterEach(() => vi.unstubAllGlobals());

describe("plan limit answers", () => {
  it("name the limit", async () => {
    for (const limit of ["accounts", "members", "automation"])
      expect(await failure(Response.json({ error: "plan_limit", limit }, { status: 402 }))).toBe(`plan_limit_${limit}`);
  });
  it("fall back to a plain plan_limit for a limit this page doesn't know", async () => {
    expect(await failure(Response.json({ error: "plan_limit", limit: "seats" }, { status: 402 }))).toBe("plan_limit");
  });
});

describe("billing requests", () => {
  it("reads the plan", async () => {
    vi.stubGlobal("fetch", reply(200, { enabled: false }));
    expect(await getBilling()).toEqual({ enabled: false });
  });

  it("reads the plan once a session, and only asks again when forced", async () => {
    const sent = reply(200, { enabled: true, plan: null });
    vi.stubGlobal("fetch", sent);
    expect(await loadBilling()).toEqual({ enabled: true, plan: null });
    expect(await loadBilling()).toEqual({ enabled: true, plan: null });
    expect(sent).toHaveBeenCalledTimes(1);
    await loadBilling(true);
    expect(sent).toHaveBeenCalledTimes(2);
  });
});

describe("the plan line under the team's name", () => {
  const now = Date.parse("2026-12-01T12:00:00Z");
  const plan = (over: Partial<Plan> = {}): Plan => ({
    id: "scheduler",
    name: "Scheduler",
    status: "active",
    trial_ends_at: null,
    current_period_end: "2026-12-20T00:00:00Z",
    cancel_at_period_end: false,
    ...over,
  });
  const billing = (p: Plan | null, enabled = true): Billing => ({ enabled, plan: p, limits: { accounts: null, members: null, automation: true, contacts: null }, usage: { accounts: 0, members: 1 } });
  const trial = (ends: string | null) => plan({ status: "trialing", trial_ends_at: ends });

  it("says nothing when billing is off, while the answer is on its way, or when brain answers with what is not a plan", () => {
    expect(planLabel(billing(null, false), now)).toBeNull();
    // On SocialReins Cloud's own address, billing off is early access: said, with nothing to buy.
    expect(planLabel(billing(null, false), now, true)).toBe("Early access");
    expect(canUpgrade(billing(null, false), "owner")).toBe(false);
    expect(planLabel(null, now)).toBeNull();
    expect(planLabel("error", now)).toBeNull();
    // A mocked or older brain answers [] where the plan should be: no plan is advertised from it.
    expect(planLabel([] as unknown as Billing, now)).toBeNull();
  });

  it("says No plan when a plan can be bought and this team has none", () => {
    expect(planLabel(billing(null), now)).toBe("No plan");
    // A plan that ended is not live: the team has none again.
    expect(planLabel(billing(plan({ status: "canceled" })), now)).toBe("No plan");
  });

  it("names the plan once it is live", () => {
    expect(planLabel(billing(plan()), now)).toBe("Scheduler");
    expect(planLabel(billing(plan({ name: "Scheduler and Automation", status: "past_due" })), now)).toBe("Scheduler and Automation");
  });

  it("says Trial with the days left, in whole days, and ends today when none are left", () => {
    expect(planLabel(billing(trial("2026-12-04T12:00:00Z")), now)).toBe("Trial, 3 days left");
    expect(planLabel(billing(trial("2026-12-03T11:00:00Z")), now)).toBe("Trial, 2 days left");
    expect(planLabel(billing(trial("2026-12-02T12:00:00Z")), now)).toBe("Trial, 1 day left");
    expect(planLabel(billing(trial("2026-12-01T08:00:00Z")), now)).toBe("Trial, ends today");
    expect(planLabel(billing(trial("2026-11-20T12:00:00Z")), now)).toBe("Trial, ends today");
    expect(planLabel(billing(trial(null)), now)).toBe("Trial");
  });

  it("offers Upgrade to an owner with no live plan, and to nobody else", () => {
    expect(canUpgrade(billing(null), "owner")).toBe(true);
    expect(canUpgrade(billing(plan({ status: "canceled" })), "owner")).toBe(true);
    // A live plan, trial included, is managed on the Billing page, never bought again from the header.
    expect(canUpgrade(billing(plan()), "owner")).toBe(false);
    expect(canUpgrade(billing(trial("2026-12-04T12:00:00Z")), "owner")).toBe(false);
    expect(canUpgrade(billing(null), "admin")).toBe(false);
    expect(canUpgrade(billing(null), "member")).toBe(false);
    // Billing off: there is no plan to buy.
    expect(canUpgrade(billing(null, false), "owner")).toBe(false);
  });
});

describe("Stripe urls", () => {
  it("accepts only https on Stripe's checkout and billing hosts", () => {
    expect(stripeUrl("https://checkout.stripe.com/c/pay_1")).toBe("https://checkout.stripe.com/c/pay_1");
    expect(stripeUrl("https://billing.stripe.com/p/session/x")).toBe("https://billing.stripe.com/p/session/x");
    for (const bad of [
      "http://checkout.stripe.com/c/1",
      "https://stripe.com/c/1",
      "https://checkout.stripe.com.evil.example/c/1",
      "https://evil.example/checkout.stripe.com",
      "https://checkout.stripe.com:8443/c/1",
      "https://user@evil.example/",
      "javascript:alert(1)",
      "not a url",
      "",
      null,
      undefined,
      42,
    ])
      expect(stripeUrl(bad)).toBeNull();
  });

  it("checkout and portal turn a missing or foreign url into stripe_failed and keep brain's errors", async () => {
    vi.stubGlobal("fetch", reply(200, { url: "https://checkout.stripe.com/c/1" }));
    expect(await startCheckout("scheduler")).toEqual({ url: "https://checkout.stripe.com/c/1" });
    vi.stubGlobal("fetch", reply(200, { url: "https://evil.example/" }));
    expect(await openPortal()).toBe("stripe_failed");
    vi.stubGlobal("fetch", reply(200, {}));
    expect(await startCheckout("automation")).toBe("stripe_failed");
    vi.stubGlobal("fetch", reply(409, { error: "already_subscribed" }));
    expect(await startCheckout("scheduler")).toBe("already_subscribed");
    const sent = reply(200, { url: "https://checkout.stripe.com/c/2" });
    vi.stubGlobal("fetch", sent);
    await startCheckout("scheduler");
    await startCheckout("automation", "month");
    const bodies = sent.mock.calls.map((c: unknown[]) => JSON.parse((c[1] as RequestInit).body as string));
    expect(bodies).toEqual([{ plan: "scheduler", interval: "year" }, { plan: "automation", interval: "month" }]);
  });
});

describe("configured Stripe prices", () => {
  const prices = {
    scheduler: { month: { amount: 2500, currency: "eur" }, year: { amount: 25000, currency: "eur" } },
    automation: null,
    agency: null,
    x100: { amount: 700, currency: "usd" },
    x500: null,
  };
  const billing = (over: Partial<Billing> = {}): Billing => ({
    enabled: true,
    plan: null,
    limits: { accounts: null, members: null, automation: true, contacts: null },
    usage: { accounts: 0, members: 1 },
    prices,
    ...over,
  });

  it("formats minor units in their own currency, dropping a zero cents part", () => {
    expect(formatMoney(1900, "usd")).toBe("$19");
    expect(formatMoney(1999, "usd")).toBe("$19.99");
    expect(formatMoney(25000, "eur")).toBe("€250");
    expect(formatMoney(25000 / 12, "eur")).toBe("€20.83");
    expect(formatMoney(500, "jpy")).toBe("¥500");
  });

  it("uses the server's configured amounts for each plan instead of Cloud's fixed numbers", () => {
    expect(planPriceText(billing(), { id: "scheduler", monthly: 19, yearly: 190 })).toEqual({ month: "€25", year: "€250", yearPerMonth: "€20.83" });
    expect(planPriceText(billing(), { id: "automation", monthly: 49, yearly: 490 })).toBeNull();
  });

  it("falls back to the Cloud amounts only when an older brain sends no prices", () => {
    expect(planPriceText(billing({ prices: undefined }), { id: "scheduler", monthly: 19, yearly: 190 })).toEqual({
      month: "$19",
      year: "$190",
      yearPerMonth: "$15.83",
    });
  });
});
