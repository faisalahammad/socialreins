import type { Metadata } from "next";
import { ApiTokens } from "@/components/api-tokens";
import { TeamArea } from "@/components/team-tabs";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "SocialReins API tokens" };

export default function Page() {
  return (
    <TeamArea menu="developers">
      <PageHeader title="API tokens" />
      <ApiTokens />
    </TeamArea>
  );
}
