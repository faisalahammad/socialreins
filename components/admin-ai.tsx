"use client";

import { AdminSettingsGroup } from "@/components/admin-settings-group";

export function AdminAi() {
  return (
    <AdminSettingsGroup
      group="ai"
      intro="AI writes reply suggestions and automatic replies. A team can bring its own key from its AI settings, so this page is only for the server's own key, which teams can choose to use."
      badge={(g) => (g.configured ? { text: "The server has an AI key", on: true } : { text: "No AI key: teams must bring their own", on: false })}
      steps={[
        <>
          Make an account at{" "}
          <a href="https://console.anthropic.com" target="_blank" rel="noopener noreferrer" className="underline decoration-2 underline-offset-4">
            console.anthropic.com
          </a>{" "}
          and add some credit.
        </>,
        <>Create an API key there and copy it.</>,
        <>Paste it below and press Save. It works straight away. Set a daily limit so one team cannot spend all of it.</>,
      ]}
      placeholders={{ "ai.anthropic_api_key": "sk-ant-...", "ai.daily_cap": "200" }}
      overrides={{ invalid_value: "Check what you typed. The key takes no spaces, and the limit is a whole number from 0 to 100000." }}
    />
  );
}
