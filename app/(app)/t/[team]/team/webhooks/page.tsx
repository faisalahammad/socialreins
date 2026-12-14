import type { Metadata } from "next";
import { Webhooks } from "@/components/webhook";
import { TeamArea } from "@/components/team-tabs";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "SocialReins webhooks" };

export default function Page() {
  return (
    <TeamArea menu="developers">
      <PageHeader title="Webhooks" />
      <Webhooks />
    </TeamArea>
  );
}
