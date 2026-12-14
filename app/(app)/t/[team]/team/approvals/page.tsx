import type { Metadata } from "next";
import { TeamApprovals } from "@/components/team";
import { TeamArea } from "@/components/team-tabs";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "SocialReins approvals" };

export default function Page() {
  return (
    <TeamArea menu="publishing">
      <PageHeader title="Approvals" />
      <TeamApprovals />
    </TeamArea>
  );
}
