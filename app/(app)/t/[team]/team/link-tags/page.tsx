import type { Metadata } from "next";
import { TeamLinkTags } from "@/components/team";
import { TeamArea } from "@/components/team-tabs";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "SocialReins link tags" };

export default function Page() {
  return (
    <TeamArea menu="publishing">
      <PageHeader title="Link tags" />
      <TeamLinkTags />
    </TeamArea>
  );
}
