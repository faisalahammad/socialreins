"use client";

import { useCallback, useEffect, useState } from "react";
import type { Failure } from "@/lib/auth";
import { useSession } from "@/components/app-shell";
import { buyCredits, checkoutText, formatMoney, getCredits, isLive, loadBilling, openPortal, overNext, planPriceText, startCheckout, type Billing, type Credits, type Interval, type Pack, type Plan } from "@/lib/billing";
import { sellable } from "@/lib/pricing";
import { learningUsageText } from "@/lib/reply-learning";
import { TeamLink } from "@/components/team-link";
import { isFailure, linkButton, Status, useAction } from "@/components/team-ui";
import { LoadFailed, Skeleton } from "@/components/ui";

const heading = "font-display text-xl font-extrabold tracking-tight";
const date = (d: string) => new Date(d).toLocaleDateString(undefined, { dateStyle: "medium" });
const banners: Record<string, string> = {
  success: "Thanks. Your plan will show here in a moment.",
  canceled: "Checkout was canceled.",
  credits_success: "Thanks. Your credits will show here in a moment. Reload if they don't.",
  credits_canceled: "The credit purchase was canceled.",
};
// USD fallback: one credit is one X post, and credits never expire. A server with `prices` uses its own amounts.
const packs: { pack: Pack; posts: number; price: number }[] = [
  { pack: "x100", posts: 100, price: 5 },
  { pack: "x500", posts: 500, price: 20 },
];
const packLabel = (billing: Billing, p: { pack: Pack; posts: number; price: number }) => {
  if (billing.prices === undefined) return `Buy ${p.posts} X posts, $${p.price}`;
  const price = billing.prices[p.pack];
  return price ? `Buy ${p.posts} X posts, ${formatMoney(price.amount, price.currency)}` : `Buy ${p.posts} X posts`;
};
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

// When the plan ends or renews, in a sentence.
function planDate(p: Plan, owner: boolean) {
  if (p.comped && p.status === "active") return "A plan given by SocialReins. Nothing to pay.";
  if (p.status === "trialing" && p.trial_ends_at) return `Trial ends ${date(p.trial_ends_at)}.`;
  if (p.status === "past_due") return owner ? "Payment failed, update your card in Manage billing." : "Payment failed, retrying.";
  if (!p.current_period_end) return null;
  if (p.status === "canceled") return `Ended ${date(p.current_period_end)}.`;
  return p.cancel_at_period_end ? `Ends ${date(p.current_period_end)}, at the end of the paid period.` : `Renews ${date(p.current_period_end)}.`;
}

const limitText = (used: number, limit: number | null) => (limit === null ? `${used}, unlimited` : `${used} of ${limit}`);

export function BillingPage() {
  // Brain sends the browser back from Stripe to /billing?checkout= (a plan) or ?credits= (a pack), success or canceled; show it once, then clean the address.
  const [returned] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    const credits = q.get("credits");
    return q.get("checkout") ?? (credits ? `credits_${credits}` : null);
  });
  useEffect(() => {
    if (returned) window.history.replaceState(null, "", window.location.pathname);
  }, [returned]);
  return (
    <div className="grid max-w-3xl gap-10">
      {/* Own keys only: a query like ?checkout=__proto__ must not reach the prototype. */}
      {returned && Object.hasOwn(banners, returned) ? (
        <p role="status" className={returned.endsWith("success") ? "waitlist-done" : "text-ink-soft"}>
          {banners[returned]}
        </p>
      ) : null}
      <PlanSection polling={returned === "success"} />
      <p className="text-ink-soft">
        Where AI calls go, SocialReins AI or your own key, is set on the{" "}
        <TeamLink href="/ai" className={linkButton}>
          AI
        </TeamLink>{" "}
        page.
      </p>
    </div>
  );
}

function PlanSection({ polling }: { polling: boolean }) {
  const { user } = useSession();
  const owner = user.current_team.role === "owner";
  const action = useAction();
  // The key of the button that sent the browser to Stripe: its buttons stay off until the page is shown again from history.
  const [leaving, setLeaving] = useState<string | null>(null);
  // Back from checkout and polling ended without a live plan.
  const [gaveUp, setGaveUp] = useState(false);
  const [period, setPeriod] = useState<Interval>("year");
  const [data, setData] = useState<{ billing: Billing; credits: Credits | Failure } | Failure | null>(null);
  const load = useCallback(async (force = false) => {
    setData(null);
    // The shell already asked for the plan on this page: the same read answers here, and only Retry and the poll ask again.
    const [billing, credits] = await Promise.all([loadBilling(force), getCredits()]);
    setData(isFailure(billing) ? billing : { billing, credits });
    return billing;
  }, []);
  useEffect(() => {
    let stop = false;
    (async () => {
      let b = await load();
      // Back from Stripe, the webhook may lag a few seconds: look again, up to 5 times, until a plan shows.
      for (let i = 0; polling && i < 5 && !stop && !isFailure(b) && !isLive(b.plan); i++) {
        await sleep(2000);
        const next = await loadBilling(true);
        if (stop || isFailure(next)) continue;
        b = next;
        setData((d) => (d && !isFailure(d) ? { ...d, billing: next } : d));
      }
      if (polling && !stop && !isFailure(b) && !isLive(b.plan)) setGaveUp(true);
    })();
    return () => {
      stop = true;
    };
  }, [load, polling]);
  // Back or forward from Stripe can restore this page from the browser's cache with the buttons still off.
  useEffect(() => {
    const show = (e: PageTransitionEvent) => e.persisted && setLeaving(null);
    window.addEventListener("pageshow", show);
    return () => window.removeEventListener("pageshow", show);
  }, []);
  const off = action.busy !== null || leaving !== null;
  const label = (key: string, text: string) => (action.busy === key || leaving === key ? "Opening..." : text);
  // Both buttons end on a Stripe page: send the browser there, and keep the buttons off meanwhile so a second click can't start a second session.
  const go = (key: string, call: () => Promise<{ url: string } | Failure>) =>
    action.run(key, call, ({ url }) => {
      setLeaving(key);
      window.location.assign(url);
    });

  if (data === null) return <Skeleton className="h-40 w-full" />;
  if (isFailure(data))
    return (
      <LoadFailed what="billing" retry={() => load(true)}>
        Billing couldn&apos;t be loaded.
      </LoadFailed>
    );
  const { billing, credits } = data;
  if (!billing.enabled)
    return (
      <section aria-labelledby="plan-heading" className="card grid gap-2 p-5">
        <h2 id="plan-heading" className={heading}>
          Plan
        </h2>
        <p>Billing is off: nothing is capped.</p>
      </section>
    );
  const { plan, limits, usage } = billing;
  return (
    <>
      <section aria-labelledby="plan-heading" className="card grid gap-2 p-5">
        <h2 id="plan-heading" className={heading}>
          Plan
        </h2>
        {plan ? (
          <>
            <p>
              <strong>{plan.name}</strong>, {plan.status.replaceAll("_", " ")}
            </p>
            {planDate(plan, owner) && <p className="text-ink-soft">{planDate(plan, owner)}</p>}
            {plan.next && (
              <div className="grid gap-1" data-testid="plan-next">
                <p>
                  From {date(plan.next.at)} this becomes <strong>{plan.next.plan_name}</strong>, billed {plan.next.interval === "year" ? "yearly" : "monthly"}.
                </p>
                {overNext(plan.next, usage).map((line) => (
                  <p key={line} role="note" className="text-ink-soft">
                    {line}
                  </p>
                ))}
                {plan.next.limits.automation === false && limits.automation && (
                  <p role="note" className="text-ink-soft">
                    {plan.next.plan_name} has no automations, broadcasts or newsletters, and none can be added.
                  </p>
                )}
              </div>
            )}
          </>
        ) : (
          <p>No plan</p>
        )}
        {isLive(plan) && !plan.comped && owner && (
          <button type="button" className="btn btn-primary justify-self-start" disabled={off} onClick={() => go("portal", openPortal)}>
            {label("portal", "Manage billing")}
          </button>
        )}
        {isLive(plan) && !plan.comped && owner && (
          <p className="max-w-prose text-ink-soft">
            Moving to a bigger plan, or to yearly, starts at once and you pay only the difference for the time left. Moving to a smaller plan, or to monthly, starts when this period ends, and so does cancelling.
          </p>
        )}
        {!owner && <p className="text-ink-soft">Only the team owner can change the plan.</p>}
        <Status problem={action.problem} done={action.done} overrides={checkoutText} />
      </section>
      {owner && polling && !isLive(plan) && <p role="status">{gaveUp ? "Still confirming. Refresh in a minute." : "Confirming your payment..."}</p>}
      {/* While the payment is being confirmed the plan may already be paid: no cards, or a second subscription could be started. */}
      {owner && !polling && !isLive(plan) && (
        <section aria-labelledby="choose-heading" className="grid gap-3">
          <h2 id="choose-heading" className={heading}>
            Choose a plan
          </h2>
          <fieldset className="flex flex-wrap gap-4">
            <legend className="sr-only">Billing period</legend>
            {(["year", "month"] as const).map((i) => (
              <label key={i} className="flex items-center gap-2">
                <input type="radio" name="interval" value={i} checked={period === i} onChange={() => setPeriod(i)} />
                {i === "year" ? "Yearly, 2 months free" : "Monthly"}
              </label>
            ))}
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {sellable(billing.offers).map((c) => {
              const price = planPriceText(billing, c);
              return (
              <div key={c.id} className="card grid content-between gap-4 p-5">
                <div className="grid gap-2">
                  <h3 className="font-bold">{c.name}</h3>
                  {price ? (
                    <p>
                      {period === "year" ? (
                        <>
                          <span className="text-lg font-bold">{price.year}</span> a year <span className="text-ink-soft">({price.yearPerMonth} a month)</span>
                        </>
                      ) : (
                        <>
                          <span className="text-lg font-bold">{price.month}</span> a month
                        </>
                      )}
                    </p>
                  ) : (
                    <p className="text-ink-soft">The price is shown at checkout.</p>
                  )}
                  <ul className="list-disc pl-5 text-ink-soft">
                    {c.features.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                </div>
                <button type="button" className="btn btn-primary justify-self-start" disabled={off} onClick={() => go(c.id, () => startCheckout(c.id, period))} aria-label={`Choose ${c.name}`}>
                  {label(c.id, "Choose")}
                </button>
              </div>
              );
            })}
          </div>
          <p className="text-ink-soft">{billing.trial_available === false ? "Your free trial has been used, so a plan is charged at once." : "A team's first plan starts with a 7-day free trial."}</p>
        </section>
      )}
      <section aria-labelledby="usage-heading" className="grid gap-2">
        <h2 id="usage-heading" className={heading}>
          Usage
        </h2>
        <dl className="card grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 p-5">
          <dt className="text-ink-soft">Accounts</dt>
          <dd>{limitText(usage.accounts, limits.accounts)}</dd>
          <dt className="text-ink-soft">Team members</dt>
          <dd>{limitText(usage.members, limits.members)}</dd>
          {usage.contacts !== undefined && (
            <>
              <dt className="text-ink-soft">Contacts</dt>
              <dd>{limitText(usage.contacts, limits.contacts)}</dd>
            </>
          )}
          {usage.inboxes !== undefined && (
            <>
              <dt className="text-ink-soft">Inboxes</dt>
              <dd>{limitText(usage.inboxes, limits.inboxes ?? null)}</dd>
            </>
          )}
          {typeof limits.ai_monthly === "number" && limits.ai_monthly > 0 && (
            <>
              <dt className="text-ink-soft">AI replies this month</dt>
              <dd>{limitText(usage.ai_replies ?? 0, limits.ai_monthly)}</dd>
            </>
          )}
          {usage.learning_runs !== undefined && (
            <>
              <dt className="text-ink-soft">Learning this month</dt>
              <dd>{learningUsageText(usage.learning_runs, usage.learning_run_calls)}</dd>
            </>
          )}
        </dl>
        {usage.contacts !== undefined && limits.contacts !== null && usage.contacts >= limits.contacts && (
          <p className="hint">
            You are at the contact limit of your plan. People you already have stay and keep updating. A new person&apos;s messages still arrive and automations still answer, but they are not added as a contact, so they have no tags or notes and their messages are not grouped as one conversation.
          </p>
        )}
      </section>
      <section aria-labelledby="credits-heading" className="grid gap-2">
        <h2 id="credits-heading" className={heading}>
          Credits
        </h2>
        {isFailure(credits) ? (
          <p role="alert" className="waitlist-error">
            Credits couldn&apos;t be loaded.
          </p>
        ) : (
          <dl className="card grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 p-5">
            <dt className="text-ink-soft">X posts</dt>
            <dd>{credits.x}</dd>
            <dt className="text-ink-soft">AI</dt>
            <dd>{credits.ai}</dd>
          </dl>
        )}
        {owner && (
          <>
            <div className="flex flex-wrap gap-3">
              {packs.map((p) => (
                <button key={p.pack} type="button" className="btn btn-secondary" disabled={off} onClick={() => go(p.pack, () => buyCredits(p.pack))}>
                  {label(p.pack, packLabel(billing, p))}
                </button>
              ))}
            </div>
            <p className="text-ink-soft">One credit posts once to X, and each thread part counts. Credits never expire.</p>
          </>
        )}
      </section>
    </>
  );
}
