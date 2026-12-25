"use client";

import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { closeDialog, ConfirmDialog, Dialog, SecretOnce } from "@/components/dialog";
import { platformName } from "@/components/platform-icons";
import { hasTalk, Talk } from "@/components/review-talk";
import { TeamLink } from "@/components/team-link";
import { isFailure, problemText, Status, useAction } from "@/components/team-ui";
import { TabIntro } from "@/components/team-tabs";
import { EmptyState, Icon, LoadFailed, SkeletonRows } from "@/components/ui";
import type { Failure } from "@/lib/auth";
import { unionLabels } from "@/lib/labels";
import { listPosts, postRef, type Post } from "@/lib/posts";
import {
  createReviewLink,
  decisionName,
  getReviewLink,
  listReviewLinks,
  MAX_COMMENT,
  MAX_REVIEW_NAME,
  MAX_REVIEW_POSTS,
  replyToClient,
  revokeReviewLink,
  reviewSummary,
  reviewUrl,
  shownForReview,
  REVIEW_DAYS,
  type ReviewDetail,
  type ReviewMessage,
  type ReviewLink,
  type ReviewPost,
  type ReviewShow,
} from "@/lib/review";

const overrides = {
  invalid_link: "Give the link a name of 1 to 60 characters and pick 1 to 50 drafts or scheduled posts.",
  too_many_links: "A team can have 50 open links. Revoke one first.",
  rate_limited: "You made many links in an hour. Try again later.",
  not_found: "This link is gone. Reload the page to see the latest.",
};
const replyOverrides = {
  closed: "The link ended or the post is no longer up for review, so the client can't read a reply here.",
  too_many_messages: "This post has 100 replies already.",
  not_found: "This link is gone. Reload the page to see the latest.",
};
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const statusName = { open: "Open", expired: "Expired", revoked: "Revoked" } as const;
const snippet = (text: string, n = 80) => (text.length > n ? `${[...text].slice(0, n).join("")}...` : text) || "(no text)";

// Client review: a link a client without an account opens to see some posts and approve them or ask for changes. What the client says
// shows on the post as advice. It never approves for the team, edits or publishes.
export function ReviewLinks() {
  const [links, setLinks] = useState<ReviewLink[] | Failure | undefined>(undefined);
  const [creating, setCreating] = useState(false);
  const [made, setMade] = useState<{ link: ReviewLink; url: string } | null>(null);
  const [revoking, setRevoking] = useState<ReviewLink | null>(null);
  // The mail and chat alert of a client's comment link to `?link=<id>`: that link starts open and in view.
  const asked = useSearchParams().get("link");
  const [open, setOpen] = useState<string | null>(asked);
  const bringIntoView = useCallback((el: HTMLLIElement | null) => el?.scrollIntoView({ block: "nearest" }), []);
  const main = useAction();
  const load = () => listReviewLinks().then(setLinks);
  useEffect(() => {
    void load();
  }, []);

  function onRevoke(l: ReviewLink) {
    void main.run("revoke", () => revokeReviewLink(l.id), () => {
      setRevoking(null);
      void load();
      return `Revoked ${l.name}. Its address shows nothing now. The answers already given stay on the posts.`;
    });
  }

  return (
    <>
      <TabIntro
        action={
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
            <Icon name="plus" className="size-4" />
            New review link
          </button>
        }
      >
        Share drafts or scheduled posts with a client who has no account. They see each post as it will go out and approve it, ask for changes or comment, and you can reply under Answers. Their
        answer shows on the post; it never approves, edits or publishes anything for you. When a client writes, we email the link maker and team owners and admins, and
        any team chat channel with Client answered a review link turned on gets a message. A member&apos;s open links stop working when they are removed from the team or leave it.
      </TabIntro>
      {creating && (
        <CreateDialog
          onClose={() => setCreating(false)}
          onMade={(link, token) => {
            setCreating(false);
            setMade({ link, url: reviewUrl(window.location.origin, token) });
            void load();
          }}
        />
      )}
      {made && (
        <Dialog title="Your review link" onClose={() => setMade(null)}>
          <SecretOnce label={`Send this to the client (${made.link.name})`} secret={made.url}>
            <p className="hint">
              Anyone with this address can see these posts and answer for them until {when(made.link.expires_at)}, or until you revoke it. We email the link maker and team owners and admins when a client answers.
              {made.link.password_protected && " This link is password protected: give the client the password separately."}
            </p>
          </SecretOnce>
        </Dialog>
      )}
      {revoking && (
        <ConfirmDialog title="Revoke link" action={["Yes, revoke", "Revoking..."]} busy={main.busy !== null} problem={main.failedKey === "revoke" ? main.problem : null} overrides={overrides} onConfirm={() => onRevoke(revoking)} onClose={() => setRevoking(null)}>
          Revoke {revoking.name}? Its address stops working at once. The answers already given stay on the posts.
        </ConfirmDialog>
      )}
      <Status problem={null} done={main.done} overrides={overrides} />
      {links === undefined ? (
        <SkeletonRows label="Loading review links..." rows={3} className="card" />
      ) : isFailure(links) ? (
        <LoadFailed what="review links" retry={() => (setLinks(undefined), void load())}>
          The review links couldn&apos;t be loaded. {problemText(links)}
        </LoadFailed>
      ) : links.length === 0 ? (
        <EmptyState title="No review link yet." className="card p-5">
          Pick some drafts or scheduled posts and make a link for your client.
        </EmptyState>
      ) : (
        <ul className="card grid min-w-0 grid-cols-1 p-0" aria-label="Review links">
          {links.map((l) => (
            <li key={l.id} ref={l.id === asked ? bringIntoView : undefined} className="grid gap-3 border-b border-[var(--line)] p-4 last:border-b-0">
              <div className="flex flex-wrap items-center gap-2">
                <strong>{l.name}</strong>
                <span className="rounded-full border border-ink/15 px-2 py-0.5 text-xs font-semibold">{statusName[l.status]}</span>
                {l.password_protected && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-ink/15 px-2 py-0.5 text-xs font-semibold">
                    <Icon name="lock" className="size-3.5" />
                    Password
                  </span>
                )}
                <span className="hint">
                  {l.posts} {l.posts === 1 ? "post" : "posts"}: {reviewSummary(l)}
                </span>
                <span className="ml-auto flex gap-2">
                  <button type="button" className="btn btn-secondary btn-sm" aria-expanded={open === l.id} onClick={() => setOpen(open === l.id ? null : l.id)}>
                    {open === l.id ? "Hide" : "Answers"}
                    <span className="sr-only"> for {l.name}</span>
                  </button>
                  {l.status === "open" && (
                    <button type="button" className="btn btn-quiet btn-danger btn-sm" disabled={main.busy !== null} onClick={() => setRevoking(l)}>
                      Revoke<span className="sr-only"> {l.name}</span>
                    </button>
                  )}
                </span>
              </div>
              <p className="hint">
                Made {when(l.created_at)}. {l.status === "revoked" && l.revoked_at ? `Revoked ${when(l.revoked_at)}.` : `${l.status === "expired" ? "Expired" : "Works until"} ${when(l.expires_at)}.`}
              </p>
              {open === l.id && <Answers id={l.id} live={l.status === "open"} />}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// What the client said on each post of a link, as the post stands now, and the talk under it. An answer given before an edit is marked, not counted.
function Answers({ id, live: linkOpen }: { id: string; live: boolean }) {
  const [detail, setDetail] = useState<ReviewDetail | Failure | undefined>(undefined);
  useEffect(() => {
    let live = true;
    getReviewLink(id).then((d) => live && setDetail(d));
    return () => {
      live = false;
    };
  }, [id]);
  if (detail === undefined) return <p className="hint">Loading...</p>;
  if (isFailure(detail)) return <p role="alert" className="waitlist-error">{problemText(detail)}</p>;
  return (
    <ul className="grid gap-2" aria-label="Posts on this link">
      {detail.items.map((p) => (
        <li key={p.post_id} className="grid gap-1 rounded-xl border border-ink/10 p-3 text-sm">
          <span className="flex flex-wrap items-center gap-2">
            <TeamLink href={`/posts/${p.number}`} className="font-bold underline">
              #{p.number} {platformName(p.platform)}
            </TeamLink>
            <span className="text-ink-soft">{snippet(p.body)}</span>
          </span>
          <span>
            {p.decision ? (
              <>
                <strong>{decisionName[p.decision]}</strong>
                {p.decided_at ? ` on ${when(p.decided_at)}` : ""}.
                {p.comment && !hasTalk(p.messages) && <span className="block whitespace-pre-wrap break-words">{p.comment}</span>}
              </>
            ) : p.stale ? (
              "The client answered an earlier version. The post was edited since, so it waits for a new answer."
            ) : p.status === "draft" || p.status === "scheduled" ? (
              "Waiting for the client."
            ) : (
              "No longer open for review."
            )}
          </span>
          {hasTalk(p.messages) && <Talk messages={p.messages!} client="Client" />}
          {linkOpen && (p.status === "draft" || p.status === "scheduled") && (
            <Reply link={id} post={p} onSent={(m) => setDetail((d) => (d && !isFailure(d) ? { ...d, items: d.items.map((x) => (x.post_id === p.post_id ? { ...x, messages: [...(x.messages ?? []), m] } : x)) } : d))} />
          )}
        </li>
      ))}
    </ul>
  );
}

function Reply({ link, post, onSent }: { link: string; post: ReviewPost; onSent: (m: ReviewMessage) => void }) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const { busy, problem, done, run } = useAction();
  function send(e: FormEvent) {
    e.preventDefault();
    void run("reply", () => replyToClient(link, post.post_id, (text ?? "").trim()), (m) => {
      setText(null);
      onSent(m);
      return "Reply added.";
    });
  }
  return (
    <div className="grid gap-2">
      {text === null ? (
        <button type="button" className="btn btn-secondary btn-sm justify-self-start" onClick={() => setText("")}>
          Reply<span className="sr-only"> to the client on #{post.number}</span>
        </button>
      ) : (
        <form onSubmit={send} className="grid gap-2">
          <label htmlFor={id} className="label">
            Reply to the client
          </label>
          <textarea id={id} className="field" rows={2} autoFocus maxLength={MAX_COMMENT} value={text} onChange={(e) => setText(e.target.value)} aria-describedby={`${id}-hint`} />
          <p id={`${id}-hint`} className="hint">
            They see it on the review link. We can&apos;t email them, so tell them to look.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy !== null || !text.trim()}>
              {busy ? "Sending..." : "Send"}
            </button>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setText(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      <Status problem={problem} done={done} overrides={replyOverrides} />
    </div>
  );
}

function CreateDialog({ onClose, onMade }: { onClose: () => void; onMade: (l: ReviewLink, token: string) => void }) {
  const id = useId();
  const [name, setName] = useState("");
  const [days, setDays] = useState<number>(14);
  const [password, setPassword] = useState("");
  const [posts, setPosts] = useState<Post[] | Failure | undefined>(undefined);
  const [picked, setPicked] = useState<string[]>([]);
  const [show, setShow] = useState<ReviewShow>("all");
  const [label, setLabel] = useState("");
  const [now, setNow] = useState(0);
  const { busy, problem, run } = useAction();
  useEffect(() => {
    let live = true;
    Promise.all([listPosts({ status: "draft", limit: 100 }), listPosts({ status: "scheduled", limit: 100 })]).then(([d, s]) => {
      if (!live) return;
      setNow(Date.now());
      const bad = [d, s].find(isFailure);
      setPosts(bad ?? [...(d as Post[]), ...(s as Post[])].sort((a, b) => (a.scheduled_at ?? "9").localeCompare(b.scheduled_at ?? "9")));
    });
    return () => {
      live = false;
    };
  }, []);
  // A post made for several networks is several posts: ticking one ticks the versions with it.
  const withMates = useMemo(() => (p: Post) => (Array.isArray(posts) && p.group_id ? posts.filter((x) => x.group_id === p.group_id).map((x) => x.id) : [p.id]), [posts]);
  const toggle = (p: Post) => {
    const ids = withMates(p);
    setPicked((now) => (now.includes(p.id) ? now.filter((x) => !ids.includes(x)) : [...new Set([...now, ...ids])]));
  };
  const all = Array.isArray(posts) ? posts : [];
  const labels = unionLabels(all);
  const shown = shownForReview(all, show, label, now);
  const missing = shown.filter((p) => !picked.includes(p.id));
  const tooMany = picked.length > MAX_REVIEW_POSTS;

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void run("make", () => createReviewLink({ name: name.trim(), post_ids: picked, expires_in_days: days, ...(password ? { password } : {}) }), (r) => onMade(r.link, r.token));
  }
  return (
    <Dialog title="New review link" onClose={onClose} wide>
      <form onSubmit={onSubmit} className="grid grid-cols-1 gap-4">
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-name`} className="label">
            What the client sees as the title
          </label>
          <input id={`${id}-name`} className="field" required maxLength={MAX_REVIEW_NAME} autoFocus autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-days`} className="label">
            Works for
          </label>
          <select id={`${id}-days`} className="field" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {REVIEW_DAYS.map((d) => (
              <option key={d} value={d}>
                {d} days
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-password`} className="label">
            Password (optional)
          </label>
          <input
            id={`${id}-password`}
            type="password"
            className="field"
            minLength={4}
            maxLength={100}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby={`${id}-password-hint`}
          />
          <p id={`${id}-password-hint`} className="hint">
            If set, the client must enter it before seeing the posts. Send it separately from the link. 4 to 100 characters.
          </p>
        </div>
        <fieldset className="grid gap-2">
          <legend className="label">Posts to share ({picked.length} picked, up to {MAX_REVIEW_POSTS})</legend>
          {posts === undefined ? (
            <p className="hint">Loading posts...</p>
          ) : isFailure(posts) ? (
            <p role="alert" className="waitlist-error">{problemText(posts)}</p>
          ) : posts.length === 0 ? (
            <p className="hint">There are no drafts or scheduled posts to share.</p>
          ) : (
            <>
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Which posts" className="field w-auto py-1 text-sm" value={show} onChange={(e) => setShow(e.target.value as ReviewShow)}>
                <option value="all">All posts</option>
                <option value="7">Next 7 days</option>
                <option value="14">Next 14 days</option>
                <option value="30">Next 30 days</option>
                <option value="draft">Drafts</option>
              </select>
              {labels.length > 0 && (
                <select aria-label="Which label" className="field w-auto max-w-full py-1 text-sm" value={label} onChange={(e) => setLabel(e.target.value)}>
                  <option value="">Any label</option>
                  {labels.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              )}
              <button type="button" className="btn btn-secondary btn-sm" disabled={missing.length === 0} onClick={() => setPicked((old) => [...new Set([...old, ...shown.flatMap(withMates)])])}>
                Pick all {shown.length}
              </button>
              {picked.length > 0 && (
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => setPicked([])}>
                  Pick none
                </button>
              )}
            </div>
            {shown.length === 0 ? <p className="hint">No posts match.</p> : (
            <ul className="grid max-h-72 gap-1 overflow-y-auto rounded-xl border border-ink/10 p-2">
              {shown.map((p) => (
                <li key={p.id}>
                  <label className="flex cursor-pointer items-start gap-2 rounded-lg p-1.5 text-sm hover:bg-ink/[0.04]">
                    <input type="checkbox" className="mt-1" checked={picked.includes(p.id)} onChange={() => toggle(p)} />
                    <span className="min-w-0">
                      <strong>
                        #{postRef(p)} {platformName(p.platform)}
                      </strong>{" "}
                      <span className="text-ink-soft">{p.status === "draft" ? "Draft" : p.scheduled_at ? when(p.scheduled_at) : "Scheduled"}</span>
                      <span className="block truncate">{snippet(p.body)}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            )}
            </>
          )}
        </fieldset>
        {tooMany && <p role="alert" className="waitlist-error">A link takes up to {MAX_REVIEW_POSTS} posts.</p>}
        <Status problem={problem} done={null} overrides={overrides} />
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy !== null || !name.trim() || picked.length === 0 || tooMany}>
            {busy ? "Making..." : "Make the link"}
          </button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={closeDialog}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}
