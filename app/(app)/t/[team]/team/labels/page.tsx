import type { Metadata } from "next";
import { TeamLabels } from "@/components/labels";
import { TeamArea } from "@/components/team-tabs";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "SocialReins labels" };

export default function Page() {
  return (
    <TeamArea menu="publishing">
      <PageHeader title="Labels" />
      <TeamLabels />
    </TeamArea>
  );
}
