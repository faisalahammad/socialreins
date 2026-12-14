import type { Metadata } from "next";
import { TeamPublicPages } from "@/components/team";
import { TeamArea } from "@/components/team-tabs";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "SocialReins public pages" };

export default function Page() {
  return (
    <TeamArea menu="publishing">
      <PageHeader title="Public pages" />
      <TeamPublicPages />
    </TeamArea>
  );
}
