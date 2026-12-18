"use client";

import { AdminSettingsGroup } from "@/components/admin-settings-group";
import { RestartHow } from "@/components/restart-how";

export function AdminBilling() {
  return (
    <AdminSettingsGroup
      group="billing"
      intro="Billing is off by default: this server is free, with no plan limits or charges, and leaving everything empty keeps it that way. Turn it on only if you want to charge teams on this server, as socialreins.com does: use your own Stripe account and prices below."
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
        <>Paste them below, tick Charge for plans, press Save and restart the server. <RestartHow /></>,
      ]}
      toggles={["billing.enabled"]}
      placeholders={{
        "billing.stripe_secret_key": "sk_live_...",
        "billing.stripe_webhook_secret": "whsec_...",
        "billing.price_scheduler": "price_...",
        "billing.price_scheduler_yearly": "price_...",
        "billing.price_automation": "price_...",
        "billing.price_automation_yearly": "price_...",
      }}
      overrides={{
        invalid_value:
          "Check what you typed. The key starts with sk_ or rk_, the signing secret with whsec_, each price with price_ (and no price can be used twice), and the Agency plan needs both of its prices.",
      }}
    />
  );
}
