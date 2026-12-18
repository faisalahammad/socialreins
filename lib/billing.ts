import { api, getTabTeam, type Failure, type Role } from "@/lib/auth";

export type Plan = {
  id: string;
  name: string;
  status: string;
  trial_ends_at: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  // A free plan an admin gave: nothing to pay or manage. Optional until brain sends it.
  comped?: boolean;
  // A change held to the period end (a smaller plan, or monthly instead of yearly), as the portal schedules it. Optional until brain sends it.
  next?: PlanChange | null;
};
export type PlanChange = { plan_id: string; plan_name: string; interval: "month" | "year"; at: string; limits: Billing["limits"] };
// A Stripe price's amount in its smallest currency unit (cents for USD) and lowercase currency code.
export type Money = { amount: number; currency: string };
export type PlanPrice = { month: Money; year: Money };
// The amounts of the configured Stripe prices, so a self-hosted server with its own prices shows what it charges.
// A field is null when that price is not set or could not be read. Optional for older brains.
export type BillingPrices = {
  scheduler: PlanPrice | null;
  automation: PlanPrice | null;
  agency: PlanPrice | null;
  x100: Money | null;
  x500: Money | null;
};
// A limit of null is unlimited.
export type Billing = {
  enabled: boolean;
  plan: Plan | null;
  // ai_monthly: AI replies a month (UTC) on our key before AI credits; null when not metered. Optional until brain sends it.
  limits: { accounts: number | null; members: number | null; automation: boolean; contacts: number | null; inboxes?: number | null; ai_monthly?: number | null; learn_daily?: boolean };
  // ai_replies: this month's AI replies paid from the plan's allowance. learning_runs: this month's learning runs
  // that asked the model, and learning_run_calls the AI calls they were charged (lib/reply-learning.ts).
  usage: { accounts: number; members: number; contacts?: number; inboxes?: number; ai_replies?: number; learning_runs?: number; learning_run_calls?: number };
  // Whether checkout starts with the 7-day trial: once for each person, not for each team. Optional until brain sends it.
  trial_available?: boolean;
  // The plans checkout can sell now. Agency is left out until its Stripe prices are set. Optional until brain sends it.
  offers?: string[];
  // The configured Stripe price amounts, from the server's own Stripe catalog. Optional until brain sends it.
  prices?: BillingPrices;
};

// Formats an amount in a currency's smallest unit, e.g. 1900 USD as $19 and 1999 USD as $19.99.
export function formatMoney(amount: number, currency: string): string {
  const code = currency.toUpperCase();
  let digits = 2;
  try {
    digits = new Intl.NumberFormat("en-US", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return `${amount} ${code}`;
  }
  const whole = amount % 10 ** digits === 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: code,
    minimumFractionDigits: whole ? 0 : digits,
    maximumFractionDigits: digits,
  }).format(amount / 10 ** digits);
}

// A plan's price text for the interval. With `prices` present the server's configured Stripe amounts
// are used (null when that plan's price is unreadable, so a custom server never shows Cloud's fixed
// numbers); without `prices` an older brain falls back to the Cloud amounts.
export function planPriceText(
  billing: Billing | null | undefined,
  plan: { id: PlanChoice; monthly: number; yearly: number },
): { month: string; year: string; yearPerMonth: string } | null {
  if (billing?.prices === undefined) return { month: `$${plan.monthly}`, year: `$${plan.yearly}`, yearPerMonth: `$${(plan.yearly / 12).toFixed(2)}` };
  const p = billing.prices[plan.id];
  if (!p) return null;
  return {
    month: formatMoney(p.month.amount, p.month.currency),
    year: formatMoney(p.year.amount, p.year.currency),
    yearPerMonth: formatMoney(p.year.amount / 12, p.year.currency),
  };
}
export type Credits = { x: number; ai: number };

export const getBilling = () => api<Billing>("/v1/team/billing");
export const getCredits = () => api<Credits>("/v1/team/credits");

// One read a session for the team on screen: the top bar's plan line, the account menu and the Billing page ask
// for it, and only the first ask reaches brain. `force` reads it again (the page's Retry, the checkout poll).
let read: { team: string; value: Promise<Billing | Failure> } | null = null;
export function loadBilling(force = false): Promise<Billing | Failure> {
  const team = getTabTeam() ?? "";
  if (!force && read?.team === team) return read.value;
  const value = getBilling();
  read = { team, value };
  return value;
}

export type PlanChoice = "scheduler" | "automation" | "agency";
export type Interval = "year" | "month";
// Only Stripe's own pages are followed, so a wrong or tampered answer can't send the browser elsewhere.
export function stripeUrl(url: unknown): string | null {
  if (typeof url !== "string") return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.port === "" && ["checkout.stripe.com", "billing.stripe.com"].includes(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
}
// A missing or foreign url is the same as Stripe failing: stripe_failed.
const toStripe = (r: { url?: unknown } | Failure): { url: string } | Failure => {
  if (typeof r === "string") return (r as string) === "ok" ? "stripe_failed" : r;
  const url = stripeUrl(r?.url);
  return url ? { url } : "stripe_failed";
};
// Owner only, and a sign-in from the last 10 minutes (reauth_required). Both answer {url}, a Stripe page to send the browser to.
export const startCheckout = async (plan: PlanChoice, interval: Interval = "year") =>
  toStripe(await api<{ url: string }>("/v1/team/billing/checkout", "POST", { plan, interval }));
// One-time X credit packs: the webhook grants the credits once Stripe reports the payment.
export type Pack = "x100" | "x500";
export const buyCredits = async (pack: Pack) => toStripe(await api<{ url: string }>("/v1/team/billing/credits", "POST", { pack }));
export const openPortal = async () => toStripe(await api<{ url: string }>("/v1/team/billing/portal", "POST", {}));
// A plan that counts as live: the team has one and can use it.
export const isLive = (p: Plan | null): p is Plan => !!p && ["trialing", "active", "past_due"].includes(p.status);

const DAY = 86_400_000;

// Whether this page is SocialReins Cloud's own site, by its address.
const CLOUD_HOST = "socialreins.com";
const onCloud = () => typeof window !== "undefined" && window.location.hostname === CLOUD_HOST;

// What the top bar says under the team's name: "No plan" (there is no free plan: self-hosting is the free way) when a plan can be bought and the team has no live one,
// the plan's own name once it is live, "Trial" with the days left while it is trialing, and nothing at all when
// billing is off (the header never advertises a plan nobody can buy).
// On SocialReins Cloud itself billing being off means early access (invited teams, nothing to pay yet), and the bar
// says so; a self-hosted install with billing off has no plans at all and still says nothing.
export function planLabel(billing: Billing | Failure | null | undefined, now = Date.now(), cloud = onCloud()): string | null {
  if (!billing || typeof billing !== "object") return null;
  const enabled = (billing as { enabled?: unknown }).enabled;
  if (enabled === false) return cloud ? "Early access" : null;
  if (enabled !== true) return null;
  const plan = billing.plan;
  if (!isLive(plan)) return "No plan";
  // A trial is named as the trial it is, with how long is left: the plan's name alone would read as paid.
  if (plan.status !== "trialing") return plan.name;
  const days = plan.trial_ends_at ? Math.ceil((Date.parse(plan.trial_ends_at) - now) / DAY) : null;
  if (days === null) return "Trial";
  if (days <= 0) return "Trial, ends today";
  return `Trial, ${days} ${days === 1 ? "day" : "days"} left`;
}

// The header's Upgrade button: an owner, and only where a plan can be bought and this team has no live one.
export function canUpgrade(billing: Billing | Failure | null | undefined, role: Role): boolean {
  return role === "owner" && typeof billing === "object" && billing?.enabled === true && planLabel(billing) !== null && !isLive(billing.plan);
}

// What checkout and the portal say when brain refuses, in plain words. The header's dialog and the Billing page share them.
export const checkoutText: Record<string, string> = {
  forbidden: "Only the team owner can change the plan.",
  already_subscribed: "This team already has a plan. Use Manage billing to change it.",
  no_customer: "There is no billing account yet. Choose a plan first.",
  billing_unavailable: "Billing is not available right now. Try again later.",
  stripe_failed: "Payment page could not be opened. Try again.",
  invalid_plan: "That plan is not available.",
  invalid_pack: "That credit pack is not available.",
};

// What the team uses beyond the plan it is moving to, in words. Nothing is removed at the change: brain only refuses to add more.
export function overNext(next: PlanChange, usage: Billing["usage"]): string[] {
  const rows: [string, number | undefined, number | null | undefined, string][] = [
    ["connected accounts", usage.accounts, next.limits.accounts, "no more can be connected"],
    ["members", usage.members, next.limits.members, "no more can join"],
    ["contacts", usage.contacts, next.limits.contacts, "new people stop being saved as contacts"],
    ["inboxes", usage.inboxes, next.limits.inboxes, "no more can be made"],
  ];
  return rows.flatMap(([what, used, limit, effect]) =>
    typeof used === "number" && typeof limit === "number" && used > limit ? [`You have ${used} ${what} and ${next.plan_name} allows ${limit}: nothing is removed, but ${effect} until you are under it.`] : [],
  );
}
