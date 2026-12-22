import { api, type Team } from "@/lib/auth";
import { limits, withinLimit, type Platform } from "@/lib/counts";
import { SITE_URL } from "@/lib/seo";

// Short links with click counts (brain's `short_links` of PATCH /v1/team and of a post).
// Off by default. When a post with them on publishes, brain swaps each web link for <site>/l/<code> and counts the
// clicks per link and day, with nothing about the visitor. The redirect itself is lib/short-link-redirect.ts.

// What a short link starts with, as the copy says it: "socialreins.com/l/".
export const SHORT_LINK_PREFIX = `${new URL(SITE_URL).host}/l/`;

// The team's switch (owner or admin).
export const setShortLinks = (on: boolean) => api<Team>("/v1/team", "PATCH", { short_links: on });

// What a composer sends as the post's own setting: nothing while the switch is where it started (the team's for a new
// post, the post's own for an edit), since brain then takes the team's or keeps the post's; else the choice.
export const shortLinksOut = (on: boolean, start: boolean) => (on === start ? undefined : on);

// One short link of a post: made when the post published, `clicks` all days together.
export type PostShortLink = { code: string; short_url: string; url: string; clicks: number; disabled: boolean; created_at: string };
export const getShortLinks = (postId: string) => api<{ links: PostShortLink[] }>(`/v1/posts/${encodeURIComponent(postId)}/short-links`);

// A short link without its scheme, as a reader sees it in a post.
export const shortLinkText = (url: string) => url.replace(/^https?:\/\//, "");

// The addresses brain never shortens, since they are short already (core::utm::SHORTENERS, kept the same by hand).
const SHORTENERS = ["bit.ly", "t.co", "tinyurl.com", "ow.ly", "buff.ly", "lnkd.in", "is.gd", "goo.gl", "rebrand.ly", "cutt.ly", "shorturl.at", "t.ly", "tiny.cc", "bl.ink", "fb.me", "amzn.to", "wp.me", "dlvr.it", "j.mp", "trib.al"];
const MAX_TARGET_BYTES = 2048;

// Where a code's 7 characters stand before there is one: brain makes the codes when the post publishes.
export const UNKNOWN_CODE = "\u2022".repeat(7);

// Short links live on the address the app itself is served from (brain's SHORT_LINK_BASE, by default its WEB_URL).
const shortBase = () => (typeof window === "undefined" ? SITE_URL : window.location.origin);

function shortens(url: string, base: string) {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  const host = u.hostname.toLowerCase();
  const known = SHORTENERS.some((s) => host === s || host.endsWith(`.${s}`));
  const ours = host === new URL(base).hostname && u.pathname.startsWith("/l/");
  return !known && !ours && new TextEncoder().encode(url).length <= MAX_TARGET_BYTES;
}

// `text` with each web link that brain shortens as a short link of `code`. A link starts the text or follows a space or
// "(", ends at a space or a sentence mark of a script that writes no space after it, and never holds the punctuation
// behind it (core::post::links); one cut at a ")" that belongs to it is left as written.
export function shortened(text: string, code = UNKNOWN_CODE, base = shortBase()) {
  return text.replace(/(^|[\s(])(https?:\/\/[^\s\u0964\u0965\u3002\u3001\uff0c\uff01\uff1f\uff1b\uff1a\uff09\u300d\u300f\u3011]+)/g, (all, before: string, raw: string) => {
    const url = raw.replace(/[.,;:!?)"']+$/, "");
    const tail = raw.slice(url.length);
    const cut = tail.startsWith(")") && url.split("(").length > url.split(")").length;
    return cut || !shortens(url, base) ? all : `${before}${base}/l/${code}${tail}`;
  });
}

// What goes out for a post with short links on, as brain decides it (services/short_links.rs): the short links where the
// result fits the network's limit, else the text as written. `code` is for showing; the lengths are of a real code.
const ANY_CODE = "0".repeat(7);
export const textOut = (platform: Platform, text: string, on: boolean, xLong = false, code = UNKNOWN_CODE) =>
  on && withinLimit(platform, shortened(text, ANY_CODE), xLong) ? shortened(text, code) : text;
export const commentOut = (platform: Platform, text: string, on: boolean) =>
  on && [...shortened(text, ANY_CODE)].length <= (limits[platform].comment ?? 0) ? shortened(text, ANY_CODE) : text;
// The same text to measure, not to show.
export const textMeasured = (platform: Platform, text: string, on: boolean, xLong = false) => textOut(platform, text, on, xLong, ANY_CODE);
