import type { Metadata } from "next";
import { AiSettingsPage } from "@/components/ai-settings";
import { TeamArea } from "@/components/team-tabs";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "SocialReins AI settings" };

export default function Page() {
  return (
    <TeamArea menu="publishing">
      <PageHeader title="AI" />
      <AiSettingsPage />
    </TeamArea>
  );
}
