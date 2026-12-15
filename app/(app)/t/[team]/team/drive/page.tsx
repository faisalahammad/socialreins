import type { Metadata } from "next";
import { TeamDrive } from "@/components/drive-team";
import { TeamArea } from "@/components/team-tabs";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "SocialReins Google Drive for media" };

export default function Page() {
  return (
    <TeamArea menu="team">
      <PageHeader title="Google Drive" />
      <TeamDrive />
    </TeamArea>
  );
}
