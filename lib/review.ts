import { api } from "@/lib/auth";
import { apiUrl } from "@/lib/waitlist";
import type { Platform } from "@/lib/counts";
import type { ThreadPart } from "@/lib/posts";

// Client review links (brain's /v1/review-links): a team shares some drafts or scheduled posts with a client who has no
// account. The client's answer is advice shown on the post; it never approves, edits or publishes anything.
export const MAX_REVIEW_POSTS = 50;
export const MAX_REVIEW_NAME = 60;
export const MAX_COMMENT = 1000;
export const REVIEW_DAYS = [3, 7, 14, 30, 90] as const;

export type ReviewLink = {
  id: string;
  name: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  status: "open" | "expired" | "revoked";
  posts: number;
  approved: number;
  changes: number;
  password_protected: boolean;
};
// One line of the talk under a post: a comment, or an answer (`decision`). `name` is who wrote for the team; the client's page never gets it.
export type ReviewMessage = { from: "client" | "team"; name?: string; decision: "approved" | "changes" | null; text: string | null; at: string };
export type ReviewPost = {
  post_id: string;
  number: number;
  platform: Platform;
  body: string;
  status: string;
  scheduled_at: string | null;
  decision: "approved" | "changes" | null;
  comment: string | null;
  decided_at: string | null;
  stale: boolean;
  messages?: ReviewMessage[];
};
export type ReviewDetail = ReviewLink & { items: ReviewPost[] };
export type ClientReview = { decision: "approved" | "changes"; comment: string | null; at: string };

// Which posts the new link's list shows: all, the drafts, or those that go out within so many days from `now` (ms), and of one label ("" for any).
export type ReviewShow = "all" | "draft" | "7" | "14" | "30";
export function shownForReview<T extends { status: string; scheduled_at: string | null; labels?: { id: string }[] | null }>(posts: T[], show: ReviewShow, label: string, now: number): T[] {
  return posts.filter((p) => {
    if (label && !p.labels?.some((l) => l.id === label)) return false;
    if (show === "all") return true;
    if (show === "draft") return p.status === "draft";
    return p.scheduled_at !== null && p.status !== "draft" && new Date(p.scheduled_at).getTime() <= now + Number(show) * 86_400_000;
  });
}

const enc = encodeURIComponent;
export const listReviewLinks = () => api<ReviewLink[]>("/v1/review-links");
export const getReviewLink = (id: string) => api<ReviewDetail>(`/v1/review-links/${enc(id)}`);
export const createReviewLink = (input: { name: string; post_ids: string[]; expires_in_days: number; password?: string }) => api<{ link: ReviewLink; token: string }>("/v1/review-links", "POST", input);
export const revokeReviewLink = (id: string) => api(`/v1/review-links/${enc(id)}`, "DELETE");

export const replyToClient = (id: string, post: string, text: string) => api<ReviewMessage>(`/v1/review-links/${enc(id)}/posts/${enc(post)}/messages`, "POST", { text });

// What the team sends a client: the page lives on this site, the token is the whole secret.
export const reviewUrl = (origin: string, token: string) => `${origin}/r/${token}`;
export const decisionName = { approved: "Client approved", changes: "Client asked for changes" } as const;

// The words for a link's counts: "2 approved, 1 asked for changes, 3 waiting".
export function reviewSummary(l: Pick<ReviewLink, "posts" | "approved" | "changes">): string {
  const waiting = Math.max(0, l.posts - l.approved - l.changes);
  const parts = [l.approved && `${l.approved} approved`, l.changes && `${l.changes} asked for changes`, waiting && `${waiting} waiting`].filter(Boolean);
  return parts.join(", ") || "No posts";
}

// ---- The client's page: read in the browser from brain with no cookie, so the limits count the client's own address. ----
export type PublicReviewPost = {
  id: string;
  open: boolean;
  platform: Platform | null;
  body: string | null;
  media: string[];
  media_alt: string[];
  thread: ThreadPart[];
  first_comment: string | null;
  scheduled_at: string | null;
  version: string | null;
  decision: "approved" | "changes" | null;
  comment: string | null;
  decided_at: string | null;
  changed: boolean;
  messages?: ReviewMessage[];
};
export type PublicReview = { name: string; expires_at: string; posts: PublicReviewPost[] };
export type ReviewRead = { page: PublicReview } | "gone" | "password_required" | "rate_limited" | "error";
export type ReviewAnswer = "ok" | "changed" | "gone" | "too_many" | "rate_limited" | "invalid" | "password_required" | "error";
export type ReviewUnlock = { unlock: string } | "wrong_password" | "gone" | "rate_limited" | "invalid" | "error";

// A token as brain makes it: 64 lower-case hex characters. Anything else is not asked about.
export const tokenShape = /^[0-9a-f]{64}$/;

const call = { credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer" } as const;

export async function readReview(token: string, unlock?: string): Promise<ReviewRead> {
  if (!tokenShape.test(token)) return "gone";
  try {
    const res = await fetch(`${apiUrl}/v1/public/review/${enc(token)}`, {
      ...call,
      headers: unlock ? { "X-Review-Unlock": unlock } : undefined,
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 404) return "gone";
    if (res.status === 401) return "password_required";
    if (res.status === 429) return "rate_limited";
    return res.ok ? { page: (await res.json()) as PublicReview } : "error";
  } catch {
    return "error";
  }
}

export async function unlockReview(token: string, password: string): Promise<ReviewUnlock> {
  if (!tokenShape.test(token)) return "gone";
  try {
    const res = await fetch(`${apiUrl}/v1/public/review/${enc(token)}/unlock`, {
      ...call,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      const body = (await res.json().catch(() => null)) as { unlock?: unknown } | null;
      return typeof body?.unlock === "string" ? { unlock: body.unlock } : "error";
    }
    if (res.status === 401) return "wrong_password";
    if (res.status === 404) return "gone";
    if (res.status === 422) return "invalid";
    if (res.status === 429) return "rate_limited";
    return "error";
  } catch {
    return "error";
  }
}

type Ruling = { decision: "approved" | "changes"; version: string; comment: string };
export const answerReview = (token: string, item: string, body: Ruling, unlock?: string) => write(token, item, "decision", body, unlock);
// A comment without an answer.
export const commentReview = (token: string, item: string, text: string, unlock?: string) => write(token, item, "messages", { text }, unlock);

async function write(token: string, item: string, what: "decision" | "messages", body: object, unlock?: string): Promise<ReviewAnswer> {
  try {
    const res = await fetch(`${apiUrl}/v1/public/review/${enc(token)}/posts/${enc(item)}/${what}`, {
      ...call,
      method: "POST",
      headers: { "Content-Type": "application/json", ...(unlock ? { "X-Review-Unlock": unlock } : {}) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return "ok";
    const code = ((await res.json().catch(() => null)) as { error?: string } | null)?.error;
    if (res.status === 401) return "password_required";
    if (res.status === 404) return "gone";
    if (res.status === 409) return "changed";
    if (res.status === 422) return "invalid";
    if (res.status === 429) return code === "too_many_answers" || code === "too_many_messages" ? "too_many" : "rate_limited";
    return "error";
  } catch {
    return "error";
  }
}
