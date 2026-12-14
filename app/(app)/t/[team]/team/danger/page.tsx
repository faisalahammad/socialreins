import type { Metadata } from "next";
import { TeamDanger } from "@/components/team";
import { TeamArea } from "@/components/team-tabs";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "SocialReins danger zone" };

export default function Page() {
  return (
    <TeamArea menu="team">
      <PageHeader title="Danger zone" />
      <TeamDanger />
    </TeamArea>
  );
}
