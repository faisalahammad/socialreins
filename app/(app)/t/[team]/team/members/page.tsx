import type { Metadata } from "next";
import { TeamMembers } from "@/components/team";
import { TeamArea } from "@/components/team-tabs";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "SocialReins team members" };

export default function Page() {
  return (
    <TeamArea menu="team">
      <PageHeader title="Members" />
      <TeamMembers />
    </TeamArea>
  );
}
