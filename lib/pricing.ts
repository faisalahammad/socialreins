// The public pricing copy and the answers on /pricing, in one place: the page renders them and the
// SoftwareApplication and FAQPage structured data on /pricing read the same values.
// Decision 0006: USD, yearly (two months free) shown first. Cloud is invitation-only until open sign-up,
// so the button is still the waitlist.

import type { PlanChoice } from "@/lib/billing";

// The three Cloud plans (decisions 0006 and 0043), with the names brain gives them and the numbers every price on the site is built from:
// /pricing, the Billing page's cards and the top bar's Upgrade dialog all read this one list.
export type CloudPlan = { id: PlanChoice; name: string; monthly: number; yearly: number; features: string[] };
export const cloudPlans: CloudPlan[] = [
  { id: "scheduler", name: "Scheduler", monthly: 19, yearly: 190, features: ["10 connected accounts", "3 team members", "1 inbox", "No automations"] },
  {
    id: "automation",
    name: "Scheduler and Automation",
    monthly: 49,
    yearly: 490,
    features: ["30 connected accounts", "Unlimited team members", "10 inboxes", "Automations, broadcasts and newsletters", "2,500 contacts"],
  },
  {
    id: "agency",
    name: "Agency",
    monthly: 99,
    yearly: 990,
    features: ["100 connected accounts", "Unlimited team members", "50 inboxes", "Automations, broadcasts and newsletters", "25,000 contacts", "1,000 AI replies a month"],
  },
];
// The plans on sale: Agency only once brain says its Stripe prices are set (`offers` from the billing read). An older brain
// that sends no list leaves it out too.
export const sellable = (offers: string[] | undefined) => cloudPlans.filter((p) => p.id !== "agency" || offers?.includes("agency") === true);
// The price in words for the interval picked, so a monthly and a yearly answer never drift apart.
export const planPrice = (p: CloudPlan, interval: "year" | "month") => (interval === "year" ? `$${p.yearly} a year` : `$${p.monthly} a month`);

export type Plan = {
  name: string;
  tag: string;
  price: string;
  note: string;
  points: string[];
  cta: { label: string; href: string; external: boolean };
  // The same price for schema.org Offer, in the unit the page shows first.
  offer: { price: string; priceCurrency: "USD" };
};

const [scheduler, automation, agency] = cloudPlans;

export const plans: Plan[] = [
  {
    name: scheduler.name,
    tag: "Cloud, by invitation",
    price: planPrice(scheduler, "year"),
    note: `Or ${planPrice(scheduler, "month")}. A team's first plan starts with a 7-day free trial.`,
    points: [
      "10 connected accounts.",
      "3 team members.",
      "Scheduling, the calendar, queues, approvals and analytics.",
      "Nothing to install: we run it, and we register the apps with each network and handle their reviews, so you create no app or key.",
      "1 inbox, to read and answer comments and DMs.",
      "No automations.",
    ],
    cta: { label: "Join the waitlist", href: "/#waitlist", external: false },
    offer: { price: String(scheduler.yearly), priceCurrency: "USD" },
  },
  {
    name: automation.name,
    tag: "Cloud, by invitation",
    price: planPrice(automation, "year"),
    note: `Or ${planPrice(automation, "month")}. A team's first plan starts with a 7-day free trial.`,
    points: [
      "30 connected accounts.",
      "Unlimited team members.",
      "Everything in Scheduler.",
      "10 inboxes.",
      "Automations, broadcasts and newsletters, with 2,500 contacts.",
    ],
    cta: { label: "Join the waitlist", href: "/#waitlist", external: false },
    offer: { price: String(automation.yearly), priceCurrency: "USD" },
  },
  {
    name: agency.name,
    tag: "Cloud, by invitation",
    price: planPrice(agency, "year"),
    note: `Or ${planPrice(agency, "month")}. A team's first plan starts with a 7-day free trial.`,
    points: [
      "100 connected accounts, for the clients you manage.",
      "Unlimited team members.",
      "Everything in Scheduler and Automation.",
      "50 inboxes.",
      "Automations, broadcasts and newsletters, with 25,000 contacts.",
      "1,000 AI replies a month on our key.",
    ],
    cta: { label: "Join the waitlist", href: "/#waitlist", external: false },
    offer: { price: String(agency.yearly), priceCurrency: "USD" },
  },
  {
    name: "Self-hosted",
    tag: "Works today",
    price: "Free",
    note: "Open source, on your own server, free for good.",
    points: [
      "Every feature. There is no paid tier in the code.",
      "All nine networks, and you turn on only the ones you want.",
      "Your data stays on your own server, in your own Postgres database.",
      "One Docker Compose command to start, one line to update.",
      "You create your own developer app with each network you use, except Bluesky, Mastodon and Telegram, which need none.",
      "Report problems and ask questions on GitHub.",
    ],
    cta: { label: "Read the install guide", href: "/docs/self-hosted", external: false },
    offer: { price: "0", priceCurrency: "USD" },
  },
];

// The questions already answered on /pricing, word for word, for FAQPage structured data.
export const questions: [string, string][] = [
  ["Is the self-hosted version limited?", "No. There are no plan limits: it is the same code that runs the cloud version, under the AGPL-3.0 license, and nothing is held back for paying customers."],
  ["What does the cloud version cost?", "Scheduler is $190 a year or $19 a month. Scheduler and Automation is $490 a year or $49 a month. Agency is $990 a year or $99 a month. Yearly is two months free. Prices are in US dollars, and a team's first plan starts with a 7-day free trial."],
  ["Why do posts to X cost extra?", "X charges us for every post sent through its API, so posting to X on the cloud version uses prepaid credits: 100 posts for $5 or 500 for $20. Each part of a thread counts as one post. Credits never expire. The other networks do not charge for posting."],
  ["Can I change plan in the middle of a period?", "Yes. Moving to a bigger plan, or from monthly to yearly, starts at once, and you pay only the difference for the time left in your period, worked out to the day. Moving to a smaller plan, or from yearly to monthly, takes effect at the end of the period you already paid for, so you keep what you paid for until then, and the next invoice is the new, lower price. Cancelling also ends at the period end."],
  ["Can I cancel or get a refund?", "You can cancel at any time, and your plan keeps working until the end of the period you paid for. A period already started and credit packs are not refunded, except for a duplicate charge or our mistake; the free trial is the time to try it."],
  ["Does self-hosting cost anything at all?", "SocialReins itself is free. You pay for your own server, and X charges for its API. The other networks do not charge for posting."],
  ["Can I try the cloud version now?", "With an invite. SocialReins Cloud is open by invitation: join the waitlist and we email you yours. You can also self-host today."],
];
