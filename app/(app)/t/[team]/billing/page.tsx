import type { Metadata } from "next";
import { BillingPage } from "@/components/billing";
import { TeamArea } from "@/components/team-tabs";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "SocialReins plans" };

export default function Page() {
  return (
    <TeamArea menu="team">
      <PageHeader title="Plans" />
      <BillingPage />
    </TeamArea>
  );
}
