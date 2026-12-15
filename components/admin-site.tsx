"use client";

import { AdminSettingsGroup } from "@/components/admin-settings-group";
import { RestartHow } from "@/components/restart-how";

export function AdminSite() {
  return (
    <AdminSettingsGroup
      group="site"
      intro="Two optional things: a check that a person, not a bot, is signing up (Cloudflare Turnstile, free), and the address that receives messages from your contact form."
      badge={(g) => (g.configured ? { text: "Bot check is on", on: true } : { text: "Bot check is off", on: false })}
      steps={[
        <>
          In the{" "}
          <a href="https://dash.cloudflare.com" target="_blank" rel="noopener noreferrer" className="underline decoration-2 underline-offset-4">
            Cloudflare dashboard
          </a>{" "}
          open Turnstile and add a widget for your site&apos;s domain.
        </>,
        <>Copy its Site Key and Secret Key and paste them below. They go together.</>,
        <>Add the address that should get contact form messages. Press Save, then restart the server. <RestartHow /></>,
      ]}
      overrides={{
        invalid_value: "Check what you typed. The two Turnstile keys go together (both or neither), take no spaces, and the contact address must be an email address.",
      }}
      placeholders={{ "site.contact_to": "hello@example.com" }}
    />
  );
}
