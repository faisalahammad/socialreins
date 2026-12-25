"use client";

import { useState } from "react";
import { TeamLink as Link } from "@/components/team-link";
import { platformName, platformOf, PlatformIcon } from "@/components/platform-icons";
import { Icon, type IconName } from "@/components/ui";
import { accountName } from "@/components/connections";
import { atHandle, safeAvatar, type Connection } from "@/lib/connections";
import { authorName, relativeTime, type Item, type PostSummary } from "@/lib/inbox";
import { proxiedImage } from "@/lib/posts";

// The post a comment or mention answers, drawn the way its network draws a post: the author's picture and name,
// the handle and the time, the words, the picture or video and the network's own quiet action row. The reader
// opens it from the line under the author, above the thread, so it never scrolls with it. Everything in the row is read only:
// this app changes a post from its own page, never through a comment.
type Family = "bluesky" | "x" | "meta" | "threads";

export const familyOf = (platform: string): Family =>
  platform === "facebook" || platform === "instagram" ? "meta" : platform === "x" ? "x" : platform === "threads" ? "threads" : "bluesky";

// One set of small variations per family: the corner, the weight of the name and how the actions read.
export const postCardStyle: Record<Family, { card: string; name: string; body: string; media: string; actions: string; labels: boolean }> = {
  bluesky: {
    card: "rounded-3xl border border-ink/10 bg-paper",
    name: "font-bold",
    body: "text-[0.95rem] leading-relaxed",
    media: "rounded-2xl",
    actions: "text-ink-soft",
    labels: false,
  },
  x: {
    card: "rounded-2xl border border-ink/15 bg-paper",
    name: "font-extrabold",
    body: "text-[0.95rem] leading-relaxed",
    media: "rounded-2xl",
    actions: "text-ink-soft",
    labels: false,
  },
  meta: {
    card: "rounded-2xl border border-ink/10 bg-paper shadow-sm",
    name: "font-bold",
    body: "text-[0.95rem] leading-relaxed",
    media: "rounded-xl",
    actions: "text-ink-soft",
    // Facebook writes Like, Comment and Share beside its icons; Instagram keeps the icons alone.
    labels: true,
  },
  threads: {
    card: "rounded-2xl border border-ink/10 bg-paper",
    name: "font-bold",
    body: "text-[0.95rem] leading-relaxed",
    media: "rounded-xl",
    actions: "text-ink-soft",
    labels: false,
  },
};

const short = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

type Action = { icon: IconName; label: string; many: string; count: number | null };
// The network's row, in the order the network shows it. A count brain did not read is left out rather than
// guessed, and Meta names its actions where it does.
function actionsFor(family: Family, post: PostSummary): Action[] {
  const reply = post.reply_count ?? null;
  const repost = post.repost_count ?? null;
  const like = post.like_count ?? null;
  if (family === "meta") {
    return [
      { icon: "heart", label: "Like", many: "likes", count: like },
      { icon: "comment", label: "Comment", many: "comments", count: reply },
      { icon: "out", label: "Share", many: "shares", count: repost },
    ];
  }
  return [
    { icon: "comment", label: "Reply", many: "replies", count: reply },
    { icon: "repeat", label: "Repost", many: "reposts", count: repost },
    { icon: "heart", label: "Like", many: "likes", count: like },
    { icon: "out", label: "Share", many: "shares", count: null },
  ];
}

// The author of the post: our account when the post is ours, the person who mentioned us otherwise. A cached
// post of ours that brain did not publish still belongs to the account that received the comment.
export function postAuthor(item: Item, account?: Connection): { name: string; handle: string | null; avatar: string | null } {
  const post = item.post!;
  if (item.kind === "mention" && post.id === null) {
    return { name: authorName(item.author), handle: item.author.handle, avatar: item.author.avatar_url };
  }
  if (account) return { name: accountName(account), handle: account.handle, avatar: account.avatar_url };
  return { name: "Your account", handle: null, avatar: null };
}

// Whether the reader has a post to draw for this item: a DM and a YouTube video keep their own views.
export function hasPostCard(item: Pick<Item, "post" | "platform" | "kind">) {
  if (item.platform === "youtube" || item.kind === "dm") return false;
  const post = item.post;
  return Boolean(post && (post.text.trim() || post.media_url || post.url));
}

// The author's picture, with the initial when the network's link has expired, as in the list.
export function Face({ url, name, size = "size-10" }: { url: string | null; name: string; size?: string }) {
  const [broken, setBroken] = useState(false);
  const src = broken ? null : safeAvatar(url);
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- a remote avatar, no Next image loader configured
    <img src={src} alt="" width={40} height={40} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} className={`${size} shrink-0 rounded-full object-cover`} />
  ) : (
    <span aria-hidden="true" className={`grid ${size} shrink-0 place-items-center rounded-full bg-ink/10 font-bold`}>
      {name.replace(/^@/, "").charAt(0).toUpperCase()}
    </span>
  );
}

// A post's picture as a small square, fetched through brain. A link that no longer answers (an expired network
// link, a file the host will not serve) leaves a plain tile, never the browser's broken-image mark.
export function Thumb({ src, className = "size-10 rounded-md" }: { src: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  return broken ? (
    <span data-media="none" aria-hidden="true" className={`grid shrink-0 place-items-center bg-ink/5 text-ink-soft/50 ${className}`}>
      <Icon name="image" className="size-4" />
    </span>
  ) : (
    // eslint-disable-next-line @next/next/no-img-element -- fetched by brain, never from the network's host
    <img data-media src={proxiedImage(src)} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className={`shrink-0 bg-ink/5 object-cover ${className}`} />
  );
}

// The same post, small, at the top of the reader: who posted it, where and when, the first lines and the picture
// as a thumbnail. The reader's Show the whole post swaps it for `PostCard`.
export function PostPreview({ item, account }: { item: Item; account?: Connection }) {
  const post = item.post;
  if (!post || !hasPostCard(item)) return null;
  const network = platformName(item.platform);
  const glyph = platformOf(item.platform);
  const who = postAuthor(item, account);
  const text = post.text.trim();
  const time = post.posted_at ? <time dateTime={post.posted_at}>{relativeTime(post.posted_at)}</time> : null;
  return (
    <article data-row="context" aria-label={`${network} post`} className="flex items-start gap-3 rounded-xl bg-ink/[0.04] p-3 text-sm">
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="flex min-w-0 items-center gap-1.5 text-xs text-ink-soft">
          {glyph && <PlatformIcon platform={glyph} className="size-3.5 shrink-0" />}
          <strong className="min-w-0 truncate text-ink">{who.name}</strong>
          {(time || post.url) && <span aria-hidden="true">·</span>}
          {post.url ? (
            <a href={post.url} target="_blank" rel="noopener noreferrer" className="shrink-0 font-bold hover:text-ink">
              {time ?? `Open on ${network}`}
              <span className="sr-only"> Open on {network}</span>
            </a>
          ) : (
            <span className="shrink-0">{time}</span>
          )}
        </p>
        {text ? <p className="line-clamp-3 break-words whitespace-pre-wrap">{text}</p> : <p className="text-ink-soft">{post.media_url ? "A post with no caption." : `A ${network} post.`}</p>}
      </div>
      {post.media_url && <Thumb src={post.media_url} className="size-16 rounded-lg" />}
    </article>
  );
}

export function PostCard({ item, account }: { item: Item; account?: Connection }) {
  const post = item.post;
  if (!post || !hasPostCard(item)) return null;
  const family = familyOf(item.platform);
  const look = postCardStyle[family];
  // Facebook writes its actions out; Instagram and the rest keep the icons alone.
  const labels = look.labels && item.platform === "facebook";
  const network = platformName(item.platform);
  const glyph = platformOf(item.platform);
  const who = postAuthor(item, account);
  const text = post.text.trim();
  const media = post.media_url ? proxiedImage(post.media_url) : null;
  const time = post.posted_at ? (
    <time dateTime={post.posted_at}>{relativeTime(post.posted_at)}</time>
  ) : null;
  const plainMeta = "font-bold underline decoration-2 underline-offset-4";
  return (
    <article data-row="context" aria-label={`${network} post`} className={`grid gap-3 p-4 text-sm ${look.card}`}>
      <div className="flex items-start gap-3">
        <Face url={who.avatar} name={who.name} />
        <div className="min-w-0 flex-1">
          <p className={`truncate ${look.name}`}>{who.name}</p>
          <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-ink-soft">
            {who.handle && <span className="min-w-0 truncate">{atHandle(who.handle)}</span>}
            {who.handle && (time || post.url) && <span aria-hidden="true">·</span>}
            {post.url ? (
              <a href={post.url} target="_blank" rel="noopener noreferrer" className="font-bold hover:text-ink">
                {time ?? `Open on ${network}`}
                <span className="sr-only"> Open on {network}</span>
              </a>
            ) : (
              time
            )}
            {post.number != null && (
              <>
                <span aria-hidden="true">·</span>
                <Link href={`/posts/${post.number}`} className={plainMeta}>
                  Open the post
                </Link>
              </>
            )}
          </p>
        </div>
        {glyph && <PlatformIcon platform={glyph} className="mt-1 size-4 shrink-0 opacity-40" />}
      </div>
      {text && <p className={`whitespace-pre-wrap break-words ${look.body}`}>{text}</p>}
      {media && (
        // eslint-disable-next-line @next/next/no-img-element -- fetched by brain, never from the network's host
        <img src={media} alt="" loading="lazy" referrerPolicy="no-referrer" className={`max-h-64 w-full object-cover ${look.media}`} />
      )}
      <div role="group" aria-label={`${network} actions, read only`} className={`flex items-center gap-5 border-t border-ink/10 pt-2 text-xs ${look.actions}`}>
        {actionsFor(family, post).map((a) => (
          <span key={a.label} className="inline-flex items-center gap-1.5" title={a.label}>
            <Icon name={a.icon} className="size-4" />
            {labels && <span className="font-bold">{a.label}</span>}
            {a.count != null ? <span>{short.format(a.count)}</span> : !labels && <span className="sr-only">{a.label}</span>}
            {a.count != null && <span className="sr-only"> {a.many}</span>}
          </span>
        ))}
      </div>
    </article>
  );
}
