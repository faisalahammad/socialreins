"use client";

import { AdminSettingsGroup } from "@/components/admin-settings-group";
import { inUse, withoutSaved, type ServerSettingGroup } from "@/lib/admin";

const SWITCH = "billing.enabled";

// Flipping the switch changes what every team may do the moment it is saved, so it asks first, both ways.
export function billingQuestion(g: ServerSettingGroup, values: Record<string, string>): string | null {
  const row = g.settings.find((s) => s.key === SWITCH);
  if (!row || !(SWITCH in values)) return null;
  const now = inUse(row) === "true";
  const next = (values[SWITCH] || withoutSaved(row)) === "true";
  if (now === next) return null;
  return next
    ? "Every team then needs a plan, from the moment you save. A team without one can't publish or connect accounts, and its scheduled posts wait until its owner chooses a plan. You can give a team a free plan first, in Admin, Teams."
    : "Every team then has every feature with no limit, and nobody can buy a plan. Plans already sold keep charging in Stripe until you cancel them there.";
}

export function AdminBilling() {
  return (
    <AdminSettingsGroup
      group="billing"
      intro="Billing is an optional part of the server and off by default: this server is free, with no plan limits or charges, and leaving everything empty keeps it that way. Turn it on only if you want to charge teams on this server, as socialreins.com does: use your own Stripe account and prices below."
      badge={(g) => (g.configured ? { text: "Charging for plans", on: true } : { text: "Not charging: nothing is limited", on: false })}
      steps={[
        <>
          Make a Stripe account at{" "}
          <a href="https://dashboard.stripe.com" target="_blank" rel="noopener noreferrer" className="underline decoration-2 underline-offset-4">
            dashboard.stripe.com
          </a>{" "}
          and create a product with a monthly and a yearly price for each plan you sell.
        </>,
        <>Copy your secret key (Developers, API keys) and each price ID (starts with price_).</>,
        <>Add a webhook in Stripe that points to your API address followed by /webhooks/stripe, and copy its signing secret.</>,
        <>Paste them below, tick Charge for plans and press Save. It works at once, and you can turn it off again here.</>,
      ]}
      toggles={[SWITCH]}
      confirmSave={billingQuestion}
      placeholders={{
        "billing.stripe_secret_key": "sk_live_...",
        "billing.stripe_webhook_secret": "whsec_...",
        "billing.price_scheduler": "price_...",
        "billing.price_scheduler_yearly": "price_...",
        "billing.price_automation": "price_...",
        "billing.price_automation_yearly": "price_...",
      }}
      overrides={{
        billing_incomplete:
          "Teams couldn't pay yet: Charge for plans needs the Stripe secret key, the webhook signing secret and the monthly and yearly prices of the Scheduler and Automation plans. Nothing was saved.",
        invalid_value:
          "Check what you typed. The key starts with sk_ or rk_, the signing secret with whsec_, each price with price_ (and no price can be used twice), and the Agency plan needs both of its prices.",
      }}
    />
  );
}
