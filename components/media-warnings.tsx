"use client";

import type { Post } from "@/lib/posts";
import { TeamLink as Link } from "@/components/team-link";

// A post whose Google Drive video can no longer be read says so before its time comes (brain's `media_warnings`, worked out whenever the post is
// read, so mending the connection clears it). One line for each kind, over every post of a group.
export function mediaWarnings(posts: Post[]) {
  const seen = new Map<string, { code: string; provider: string; detail: string }>();
  for (const w of posts.flatMap((p) => p.media_warnings ?? [])) if (!seen.has(w.code)) seen.set(w.code, w);
  return [...seen.values()];
}

// For a row of a list: a short word, with the sentence on hover.
export function MediaWarningBadge({ posts }: { posts: Post[] }) {
  const found = mediaWarnings(posts);
  if (found.length === 0) return null;
  return (
    <span className="relative z-10 text-xs font-bold text-signal-deep" title={found.map((w) => w.detail).join(" ")} data-testid="media-warning">
      Google Drive video needs attention
    </span>
  );
}

// For the editor: the sentences, and where to mend it.
export function MediaWarningNote({ posts }: { posts: Post[] }) {
  const found = mediaWarnings(posts);
  if (found.length === 0) return null;
  return (
    <div role="alert" className="card grid gap-1 p-3" data-testid="media-warning">
      {found.map((w) => (
        <p key={w.code} className="font-bold text-signal-deep">
          {w.detail}
        </p>
      ))}
      <p className="text-sm">
        <Link href="/team/drive" className="underline decoration-2 underline-offset-4">
          Google Drive settings of the team
        </Link>
      </p>
    </div>
  );
}
