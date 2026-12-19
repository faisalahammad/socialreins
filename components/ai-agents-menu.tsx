import Link from "next/link";
import { AiAgentIcon } from "@/components/ai-agent-icons";
import { Menu } from "@/components/menu";
import { AI_AGENTS_PATH, aiAgents } from "@/lib/ai-agents";

// The header's "AI Agents" menu: every agent SocialReins connects to, in three columns of icon and name.
export function AiAgentsMenu({ className }: { className: string }) {
  return (
    <Menu
      summary="AI Agents"
      className={className}
      panel="sm:right-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[35rem] sm:grid-cols-3 sm:gap-x-1 sm:gap-y-0.5 sm:p-3"
    >
      {aiAgents.map((a) => (
        <li key={a.slug}>
          <Link href={`${AI_AGENTS_PATH}/${a.slug}`} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm font-bold hover:bg-ink/5">
            <AiAgentIcon slug={a.slug} className="size-7" />
            <span className="truncate">{a.name}</span>
          </Link>
        </li>
      ))}
      <li className="mt-1 border-t border-ink/10 pt-1.5 sm:col-span-3">
        <Link href={AI_AGENTS_PATH} className="block rounded-lg px-2.5 py-1.5 text-sm text-ink-soft hover:bg-ink/5">
          All AI agents and setup guides
        </Link>
      </li>
    </Menu>
  );
}
