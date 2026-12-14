import type { Metadata } from "next";
import { TeamPauseAutomations } from "@/components/team";
import { TeamArea } from "@/components/team-tabs";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "SocialReins pause automations" };

export default function Page() {
  return (
    <TeamArea menu="publishing">
      <PageHeader title="Pause automations" />
      <TeamPauseAutomations />
    </TeamArea>
  );
}
