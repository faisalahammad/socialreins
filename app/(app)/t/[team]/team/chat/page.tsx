import type { Metadata } from "next";
import { ChatChannels } from "@/components/chat-channels";
import { TeamArea } from "@/components/team-tabs";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "SocialReins chat alerts" };

export default function Page() {
  return (
    <TeamArea menu="developers">
      <PageHeader title="Chat alerts" />
      <ChatChannels />
    </TeamArea>
  );
}
