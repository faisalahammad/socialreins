import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AiAgentPage } from "@/components/ai-agent-page";
import { AI_AGENTS_PATH, aiAgent, aiAgents } from "@/lib/ai-agents";
import { pageMetadata } from "@/lib/seo";

export function generateStaticParams() {
  return aiAgents.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const found = aiAgent(slug);
  if (!found) return {};
  return pageMetadata(`${AI_AGENTS_PATH}/${found.slug}`);
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!aiAgent(slug)) notFound();
  return <AiAgentPage slug={slug} />;
}
