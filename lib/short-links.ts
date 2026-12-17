import { api, type Team } from "@/lib/auth";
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
