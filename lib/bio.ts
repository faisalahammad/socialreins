import { api, failure, request, type Failure } from "@/lib/auth";
import { SITE_URL } from "@/lib/seo";

// A team's link in bio page: a set's brand name, picture, line of text and buttons, public at /l/<handle>.
export type BioLink = { id: string; label: string; url: string; image_url: string | null; enabled: boolean; clicks: number };
export type BioPage = {
  social_set_id: string;
  handle: string;
  title: string;
  bio: string;
  avatar_url: string | null;
  enabled: boolean;
  // An admin of the server took the page down: it is not public whatever `enabled` says, and cannot be deleted.
  taken_down?: boolean;
  // The public page lists the set's latest published posts; absent from a brain before this switch.
  latest_posts?: boolean;
  links: BioLink[];
};
// What the public page shows: only the buttons that are on, and no count.
export type PublicBio = {
  handle: string;
  title: string;
  bio: string;
  avatar_url: string | null;
  links: { id: string; label: string; url: string; image_url: string | null }[];
  // The latest public posts, newest first, when the page shows them.
  posts?: PublicPost[];
};
export type PublicPost = { platform: string; url: string; text: string; image_url: string | null; published_at: string };

export const MAX_LINKS = 30;
export const MAX_TITLE = 80;
export const MAX_BIO = 300;
export const MAX_LABEL = 80;

const enc = encodeURIComponent;
const withSet = (setId: string) => (setId ? `?social_set_id=${enc(setId)}` : "");

// The page of a set (the team's default set for ""), or null before one is made.
export const getBio = (setId: string) => api<BioPage | null>(`/v1/bio${withSet(setId)}`);
export type BioDraft = {
  handle: string;
  title: string;
  bio: string;
  avatar_url: string | null;
  enabled: boolean;
  latest_posts: boolean;
  links: Pick<BioLink, "id" | "label" | "url" | "image_url" | "enabled">[];
};
// A refusal with what brain names: the field of `invalid_bio`, the reason of `invalid_handle`.
export type Problem = { code: Failure; field?: string; reason?: string };
export const isProblem = (r: unknown): r is Problem => typeof r === "object" && r !== null && "code" in r;

// Replaces the whole page. A button keeps its click count by its id; one left out is deleted.
export async function saveBio(setId: string, draft: BioDraft): Promise<BioPage | Problem> {
  const res = await request("/v1/bio", "PUT", { ...(setId && { social_set_id: setId }), ...draft });
  if (typeof res === "string") return { code: res };
  if (res.ok) return (await res.json()) as BioPage;
  const code = await failure(res.clone());
  const extra = await res.json().catch(() => null);
  return { code, ...(typeof extra?.field === "string" && { field: extra.field }), ...(typeof extra?.reason === "string" && { reason: extra.reason }) };
}
export const deleteBio = (setId: string) => api(`/v1/bio${withSet(setId)}`, "DELETE");

// The public page for the server, with brain's own address (BRAIN_URL).
export async function getPublicBio(handle: string, base: string, timeoutMs = 5000): Promise<PublicBio | null | "error"> {
  const name = handle.trim().toLowerCase();
  // Not an address anyone can have: no page, and brain is not asked.
  if (!/^[a-z0-9-]{3,32}$/.test(name)) return null;
  const key = process.env.WEB_SERVER_KEY?.trim();
  try {
    const res = await fetch(`${base}/v1/public/bio/${enc(name)}`, { signal: AbortSignal.timeout(timeoutMs), ...(key && { headers: { "x-web-key": key } }) });
    if (res.status === 404) return null;
    return res.ok ? ((await res.json()) as PublicBio) : "error";
  } catch {
    return "error";
  }
}

// Where a button leads a visitor: brain's redirect counts the visit and sends them on. The page's own
// link never goes straight to the destination, so the count is the server's, with no script on the page.
export const goUrl = (base: string, handle: string, id: string) => `${base}/v1/public/bio/${enc(handle)}/go/${enc(id)}`;

// A picture a visitor's browser loads comes from brain, never from the author's host (proxy.ts).
export const bioImage = (base: string, url: string) => `${base}/v1/public/image?url=${enc(url)}`;

export const bioAddress = (handle: string) => `${SITE_URL}/l/${handle}`;

// The destination's host, shown under a button.
export function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export const moveLink = <T,>(list: T[], from: number, to: number): T[] => {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  next.splice(to, 0, next.splice(from, 1)[0]!);
  return next;
};

// A new button's id: a draft id for a button brain has not seen, which brain replaces with its own.
export const draftId = () => crypto.randomUUID();
