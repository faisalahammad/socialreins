import type { Metadata } from "next";
import { ReviewLinks } from "@/components/review-links";
import { TeamArea } from "@/components/team-tabs";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Client review on SocialReins" };

export default function Page() {
  return (
    <TeamArea menu="publishing" wide>
      <PageHeader title="Client review" />
      <ReviewLinks />
    </TeamArea>
  );
}
