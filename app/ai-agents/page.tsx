import type { Metadata } from "next";
import { AiAgentsIndex } from "@/components/ai-agent-page";
import { AI_AGENTS_PATH } from "@/lib/ai-agents";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata(AI_AGENTS_PATH);

export default function Page() {
  return <AiAgentsIndex />;
}
