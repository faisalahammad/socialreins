import type { ReviewMessage } from "@/lib/review";

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const did = { approved: "approved", changes: "asked for changes" } as const;

// Whether there is anything to read: a bare "approved" is already said by the answer above it.
export const hasTalk = (messages?: ReviewMessage[]) => !!messages?.some((m) => m.text);

// What the client and the team wrote under a post of a review link, oldest first, as plain text. `client` is what to call the client: "You" on their own page.
export function Talk({ messages, client }: { messages: ReviewMessage[]; client: "You" | "Client" }) {
  return (
    <ul className="grid gap-2 text-sm" aria-label="Comments">
      {messages.map((m, i) => (
        <li key={i} className={`rounded-xl border border-ink/10 p-3 ${m.from === "team" ? "ml-6 bg-ink/[0.04]" : "mr-6"}`}>
          <p className="text-ink-soft">
            <strong className="text-ink">{m.from === "client" ? client : m.name || (client === "You" ? "Reply" : "Team")}</strong>
            {m.decision && ` ${did[m.decision]}`}
            {`, ${when(m.at)}`}
          </p>
          {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
        </li>
      ))}
    </ul>
  );
}
