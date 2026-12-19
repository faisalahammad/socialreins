import type { ReactNode } from "react";
import { aiAgent } from "@/lib/ai-agents";

// Simplified marks for the AI agents menu and pages, drawn in each agent's colour so a name has a face.
// They are not official logos; the label beside each mark is always the accessible name.
type Mark = { bg: string; fg: string; label?: string; mark?: ReactNode };

const star = (color: string) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round">
    {Array.from({ length: 12 }, (_, i) => (
      <path key={i} d="M12 3.2v5.6" transform={`rotate(${i * 30} 12 12)`} />
    ))}
  </svg>
);

const crab = (color: string) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill={color}>
    <ellipse cx="12" cy="13" rx="6.2" ry="4.6" />
    <circle cx="5.6" cy="8.2" r="2.1" />
    <circle cx="18.4" cy="8.2" r="2.1" />
    <circle cx="12" cy="6" r="1.4" />
    <rect x="6.8" y="17.2" width="2" height="3.2" rx="1" />
    <rect x="10.2" y="18" width="2" height="3.2" rx="1" />
    <rect x="13.8" y="18" width="2" height="3.2" rx="1" />
    <rect x="15.2" y="17.2" width="2" height="3.2" rx="1" />
    <circle cx="9.8" cy="12" r="0.9" fill="#fff" />
    <circle cx="14.2" cy="12" r="0.9" fill="#fff" />
  </svg>
);

const marks: Record<string, Mark> = {
  chatgpt: {
    bg: "#9AD9C7",
    fg: "#fff",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
        {Array.from({ length: 6 }, (_, i) => (
          <rect key={i} x="9" y="2.4" width="6" height="10.4" rx="3" transform={`rotate(${i * 60} 12 12)`} />
        ))}
      </svg>
    ),
  },
  "openai-dots": {
    bg: "#F2F0EB",
    fg: "#8B8780",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6">
        <circle cx="12" cy="12" r="7.4" fill="#6F6A63" />
        <circle cx="12" cy="12" r="3.1" fill="#1E1E1E" />
      </svg>
    ),
  },
  claude: { bg: "#F8F0E4", fg: "#D97757", mark: star("#D97757") },
  "claude-duet": {
    bg: "#F3D6BC",
    fg: "#3B2A20",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
        <circle cx="9" cy="12" r="4.2" />
        <circle cx="15" cy="12" r="4.2" />
        <path d="M8 8.7c.7-1.2 2-1.6 3.1-1.1M16 15.3c-.7 1.2-2 1.6-3.1 1.1" />
      </svg>
    ),
  },
  "claude-cowork": { bg: "#2B2A29", fg: "#E58A61", mark: star("#E58A61") },
  "claude-code": {
    bg: "#BB6B4B",
    fg: "#fff",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M8.5 8 4.5 12l4 4M15.5 8l4 4-4 4M13.5 6.5l-3 11" />
      </svg>
    ),
  },
  codex: {
    bg: "#DED9FF",
    fg: "#4A47C8",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M5.5 14.5c0-4.2 3.2-7.4 7.1-7.4 3.4 0 5.9 2 5.9 4.8 0 2.5-2.1 4.3-4.8 4.3H8.4" />
        <path d="M8.4 16.2 5.5 14.5l2.6-2.4" />
      </svg>
    ),
  },
  cursor: {
    bg: "#2D2D30",
    fg: "#fff",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
        <path d="M12 3.2 19 7.2v8.2l-7 4-7-4V7.2l7-4Z" />
        <path d="M12 3.6v15.4M5.4 7.4 12 11.4l6.6-4" opacity="0.75" />
      </svg>
    ),
  },
  gemini: {
    bg: "#fff",
    fg: "#4285F4",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6">
        <defs>
          <linearGradient id="agent-gemini" x1="3" y1="21" x2="21" y2="3" gradientUnits="userSpaceOnUse">
            <stop stopColor="#4285F4" />
            <stop offset="0.55" stopColor="#9B72CB" />
            <stop offset="1" stopColor="#D96570" />
          </linearGradient>
        </defs>
        <path d="M12 1.5C12.6 7.6 16.4 11.4 22.5 12 16.4 12.6 12.6 16.4 12 22.5 11.4 16.4 7.6 12.6 1.5 12 7.6 11.4 11.4 7.6 12 1.5Z" fill="url(#agent-gemini)" />
      </svg>
    ),
  },
  openclaw: { bg: "#F8F3E8", fg: "#C9483D", mark: crab("#C9483D") },
  "hermes-agent": {
    bg: "#D7E7F5",
    fg: "#24313A",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="currentColor">
        <path d="M12 4.2c-2.6 0-4.4 1.8-4.4 4.2 0 1.1.4 2 1 2.7-.9 1-1.5 2.3-1.5 3.8 0 2.8 2.2 4.9 4.9 4.9s4.9-2.1 4.9-4.9c0-1.5-.6-2.8-1.5-3.8.6-.7 1-1.6 1-2.7 0-2.4-1.8-4.2-4.4-4.2Zm-2.2 4.6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm4.4 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm-2.2 2.7 1.3 2h-2.6l1.3-2Z" />
      </svg>
    ),
  },
  "grok-bot": {
    bg: "#fff",
    fg: "#111",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6">
        <circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M7.4 16.6 16.6 7.4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    ),
  },
  "grok-build": {
    bg: "#fff",
    fg: "#111",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M5.5 16.5c4-1.2 8.3-5.2 12.8-10" />
        <path d="M9 17.8c3.5-.6 6.8-2.8 9.5-6.2" />
      </svg>
    ),
  },
  deepseek: {
    bg: "#fff",
    fg: "#4D6BFE",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4.5 13.5c1.4-4.2 4.6-6.8 8.2-6.8 2.8 0 4.6 1.6 4.6 3.7 0 1.2-.7 2.2-1.8 2.2-1 0-1.7-.7-1.7-1.6" />
        <path d="M4.5 13.5c1.8 3.1 4.7 4.8 8.2 4.8 2.5 0 4.8-1 6.8-3" />
        <circle cx="9.5" cy="12.5" r="0.9" fill="currentColor" />
      </svg>
    ),
  },
  "kimi-k3": {
    bg: "#2E2E30",
    fg: "#fff",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6">
        <text x="5.5" y="17.5" fontFamily="Arial, sans-serif" fontWeight="800" fontSize="15" fill="currentColor">
          K
        </text>
        <circle cx="18.4" cy="7.4" r="1.5" fill="currentColor" opacity="0.85" />
      </svg>
    ),
  },
  muse: {
    bg: "#fff",
    fg: "#2563EB",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4.5 17.5V7l7.5 7 7.5-7v10.5" />
      </svg>
    ),
  },
  manus: {
    bg: "#fff",
    fg: "#1F1F1F",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M7 16.5c2.8-.6 4.6-2.7 5.3-5.2.5-1.8 2-3 3.8-3 1.6 0 2.6 1.1 2.6 2.6 0 2.8-2.7 5.6-6.6 6.6" />
        <path d="M7 12.5c1.4-1 3.2-1.4 4.8-1.1M12 17.2c2.2.8 4.7.7 7-.4" />
      </svg>
    ),
  },
  cue: {
    bg: "#fff",
    fg: "#6B6D70",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="currentColor">
        <path d="M7 7.2 8.5 4l2 2.2h3L15.5 4 17 7.2c1.6 1.4 2.4 3.3 2.4 5.5 0 3.4-2.7 5.6-7.4 5.6s-7.4-2.2-7.4-5.6c0-2.2.8-4.1 2.4-5.5Zm1.7 6.5a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4Zm6.6 0a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4Zm-3.3 1.6-1.1 1.6h2.2L12 15.3Z" />
      </svg>
    ),
  },
  rakazo: {
    bg: "#fff",
    fg: "#F2933F",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="currentColor">
        <path d="M12 4.2c-4.1 0-7 2.8-7 6.6v4.2c0 2.3 1.4 3.8 3.4 3.8 1.1 0 1.8-.5 2.4-1.4.4.9 1.1 1.4 2.2 1.4s1.8-.5 2.2-1.4c.6.9 1.3 1.4 2.4 1.4 2 0 3.4-1.5 3.4-3.8v-4.2c0-3.8-2.9-6.6-7-6.6Zm-2.6 8.3a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Zm5.2 0a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Z" />
      </svg>
    ),
  },
  "perplexity-computer": {
    bg: "#1D2120",
    fg: "#3FB7B1",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M12 4v16M4 12h16M6.4 6.4l11.2 11.2M17.6 6.4 6.4 17.6" />
        <path d="M9 6.5 12 9l3-2.5M9 17.5 12 15l3 2.5" />
      </svg>
    ),
  },
  nanoclaw: { bg: "#fff", fg: "#67B98C", mark: crab("#67B98C") },
  paperclip: {
    bg: "#3A3A3C",
    fg: "#fff",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16.8 8.2 9.6 15.4a2.5 2.5 0 0 1-3.5-3.5l7.8-7.8a4.1 4.1 0 0 1 5.8 5.8l-8.6 8.6a5.2 5.2 0 0 1-7.3-7.3l7.4-7.4" />
      </svg>
    ),
  },
  "mcp-server": {
    bg: "#fff",
    fg: "#1F1F1F",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4.5" y="4.5" width="6.5" height="6.5" rx="1.5" />
        <rect x="13" y="13" width="6.5" height="6.5" rx="1.5" />
        <path d="M11 7.8h4.2a2 2 0 0 1 2 2v3.2M13 16.2H8.8a2 2 0 0 1-2-2v-3.2" />
      </svg>
    ),
  },
  "ai-agents-cli": {
    bg: "#343434",
    fg: "#fff",
    mark: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M8.5 8 4.5 12l4 4M15.5 8l4 4-4 4M13.5 6.5l-3 11" />
      </svg>
    ),
  },
};

export function AiAgentIcon({ slug, label, className = "size-8" }: { slug: string; label?: string; className?: string }) {
  const mark = marks[slug] ?? { bg: "#E8E4DC", fg: "#1C1B18", label: (aiAgent(slug)?.name ?? slug).slice(0, 1).toUpperCase() };
  return (
    <span
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
      className={`grid shrink-0 place-items-center rounded-[0.58rem] ${className}`}
      style={{ backgroundColor: mark.bg, color: mark.fg }}
    >
      {mark.mark ?? <span className="font-display text-sm font-extrabold">{mark.label}</span>}
    </span>
  );
}
