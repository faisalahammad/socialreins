"use client";

import { useEffect, useState } from "react";
import { closeDialog, Dialog } from "@/components/dialog";
import { TeamLink } from "@/components/team-link";
import { Status, useAction } from "@/components/team-ui";
import { checkoutText, loadBilling, planPriceText, startCheckout, type Billing, type Interval, type PlanChoice } from "@/lib/billing";
import { isFailure } from "@/components/team-ui";
import { sellable } from "@/lib/pricing";

// The top bar's Upgrade, for an owner: the paid plans with the price of the interval picked and one Upgrade each,
// then a link to the Billing page. Nothing else lives here: cards, downgrades and usage stay on that page.
export function UpgradeDialog({ onClose }: { onClose: () => void }) {
  const [period, setPeriod] = useState<Interval>("year");
  // The plan whose Stripe page is opening: every button stays off meanwhile, so a second click can't start a second session.
  const [leaving, setLeaving] = useState<PlanChoice | null>(null);
  const action = useAction();
  // Which plans can be bought (Agency joins once brain says its prices are set) and the configured Stripe amounts.
  const [billing, setBilling] = useState<Billing | null>(null);
  useEffect(() => {
    let live = true;
    loadBilling().then((b) => live && !isFailure(b) && setBilling(b));
    return () => {
      live = false;
    };
  }, []);
  const off = action.busy !== null || leaving !== null;
  const go = (plan: PlanChoice) =>
    action.run(plan, () => startCheckout(plan, period), ({ url }) => {
      setLeaving(plan);
      window.location.assign(url);
    });

  return (
    <Dialog title="Upgrade" onClose={onClose}>
      <fieldset className="flex flex-wrap gap-4">
        <legend className="sr-only">Billing period</legend>
        {(["year", "month"] as const).map((i) => (
          <label key={i} className="flex items-center gap-2">
            <input type="radio" name="upgrade-period" value={i} checked={period === i} onChange={() => setPeriod(i)} />
            {i === "year" ? "Yearly, 2 months free" : "Monthly"}
          </label>
        ))}
      </fieldset>
      <ul className="grid gap-2">
        {sellable(billing?.offers).map((p) => {
          const price = planPriceText(billing, p);
          const label = price ? (period === "year" ? `${price.year} a year` : `${price.month} a month`) : "The price is shown at checkout.";
          return (
          <li key={p.id} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 shadow-[0_0_0_1px_var(--line)]">
            <span className="grid min-w-0">
              <span className="font-bold">{p.name}</span>
              <span className="text-ink-soft">{label}</span>
            </span>
            <button type="button" className="btn btn-primary btn-sm shrink-0" disabled={off} onClick={() => go(p.id)} aria-label={`Upgrade to ${p.name}`}>
              {action.busy === p.id || leaving === p.id ? "Opening..." : "Upgrade"}
            </button>
          </li>
          );
        })}
      </ul>
      <Status problem={action.problem} done={null} overrides={checkoutText} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TeamLink href="/billing" className="font-semibold text-signal-deep hover:underline">
          See billing and usage
        </TeamLink>
        <button type="button" className="btn btn-quiet btn-sm" onClick={closeDialog}>
          Cancel
        </button>
      </div>
    </Dialog>
  );
}
