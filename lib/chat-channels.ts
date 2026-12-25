import { api } from "@/lib/auth";

export type ChatKind = "slack" | "discord" | "telegram";
// The incoming webhook URL is never sent back: brain shows its host and the last 4 characters.
export type ChatChannel = { id: string; kind: ChatKind; name: string; host: string; last4: string; events: string[]; snippets: boolean; needs_reconnect: boolean; created_at: string };
export type NewChannel = { kind: ChatKind; name: string; url: string; events: string[]; snippets: boolean };
// The platform's HTTP status, or why it wasn't reached: blocked_address, timeout or unreachable.
export type ChannelTest = { status: number | null; error: string | null };

export const kindName: Record<ChatKind, string> = { slack: "Slack", discord: "Discord", telegram: "Telegram" };
export const urlExample: Record<"slack" | "discord", string> = {
  slack: "https://hooks.slack.com/services/T000/B000/XXXX",
  discord: "https://discord.com/api/webhooks/000/XXXX",
};

// The chat as Telegram's API wants it, from what a person has at hand: an id, a public @name, or a link to the chat or to any
// message in it (t.me/c/123/4 is a message in the private group -100123).
export function telegramChat(text: string): string {
  const raw = text.trim();
  const inside = /^(?:https?:\/\/)?t\.me\/c\/(\d+)(?:\/|$)/i.exec(raw);
  if (inside) return `-100${inside[1]}`;
  const named = /^(?:https?:\/\/)?t\.me\/([A-Za-z]\w{3,31})(?:\/\d+)?\/?$/i.exec(raw);
  if (named) return `@${named[1]}`;
  return /^[A-Za-z]\w{3,31}$/.test(raw) ? `@${raw}` : raw;
}
// The address brain sends a Telegram alert to: the team's own bot, and the chat it was added to.
export const telegramUrl = (token: string, chat: string) => `https://api.telegram.org/bot${token.trim()}/sendMessage?chat_id=${encodeURIComponent(telegramChat(chat))}`;

// In brain's order. `on`: ticked for a new channel.
export const chatEvents: { id: string; label: string; hint: string; on: boolean }[] = [
  { id: "post_failed", label: "A post failed", hint: "One message for each account it failed on. The platform's error text is added only if snippets are on.", on: true },
  { id: "post_published", label: "A post was published", hint: "One message for each account. Busy teams may find it noisy.", on: false },
  { id: "account_reconnect", label: "An account needs reconnecting", hint: "Its connection ended, was refused, or ends within 7 days.", on: true },
  { id: "approval_requested", label: "A post waits for approval", hint: "A member asked an owner or admin to approve it.", on: true },
  { id: "approval_decided", label: "A post was approved or sent back", hint: "Who decided; the note only if snippets are on.", on: true },
  { id: "review_answered", label: "A client answered a review link", hint: "Approved, asked for changes or commented; the client's words only if snippets are on.", on: true },
  { id: "inbox_digest", label: "Comments and mentions are waiting", hint: "One message a day with the count of unanswered ones.", on: true },
];

// Owners and admins only; brain answers forbidden to a member.
export const listChannels = () => api<ChatChannel[]>("/v1/team/chat-channels");
// Brain sends a "SocialReins connected" message first and saves only when the platform takes it, so allow longer.
// Needs a sign-in from the last 10 minutes, else brain answers reauth_required.
export const addChannel = (c: NewChannel) => api<ChatChannel>("/v1/team/chat-channels", "POST", c, 20_000);
export const changeChannel = (id: string, c: Partial<Pick<ChatChannel, "name" | "events" | "snippets">>) =>
  api<ChatChannel>(`/v1/team/chat-channels/${encodeURIComponent(id)}`, "PATCH", c);
export const removeChannel = (id: string) => api(`/v1/team/chat-channels/${encodeURIComponent(id)}`, "DELETE");
export const testChannel = (id: string) => api<ChannelTest>(`/v1/team/chat-channels/${encodeURIComponent(id)}/test`, "POST", undefined, 20_000);

const errors: Record<string, string> = {
  blocked_address: "the address is not a public one",
  timeout: "it didn't answer within 10 seconds",
  unreachable: "it couldn't be reached",
};

// What the test message did, in a sentence.
export function testText(t: ChannelTest) {
  if (t.status === null) return `Test not delivered: ${errors[t.error ?? ""] ?? "it couldn't be reached"}.`;
  const ok = t.status >= 200 && t.status < 300;
  return `The channel answered ${t.status}. ${ok ? "Test message sent." : "Check the channel's webhook; real alerts are retried."}`;
}

// The shown address of a channel: the host and the end of the URL, never the whole.
export const channelAddress = (c: Pick<ChatChannel, "host" | "last4">) => `${c.host}/…${c.last4}`;
