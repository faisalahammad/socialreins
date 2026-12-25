"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { platformName } from "@/components/platform-icons";
import { PlatformMark } from "@/components/posts";
import { hasTalk, Talk } from "@/components/review-talk";
import { Icon } from "@/components/ui";
import { pageMedia } from "@/lib/posts";
import { answerReview, commentReview, MAX_COMMENT, readReview, unlockReview, type PublicReview, type PublicReviewPost, type ReviewAnswer } from "@/lib/review";

// The client's page at /r/<token>: a team's posts as they will go out, each to approve or send back with a comment. Read in the browser from
// brain with no cookie and never cached or indexed. The text is the team's own, shown as plain text (no link is made clickable), and the
// page can only record an answer or a comment. It cannot edit, approve for the team or publish.

function Part({ body, media, alt }: { body: string; media: string[]; alt?: string[] }) {
  return (
    <div className="grid gap-3">
      {body.trim() && <p className="whitespace-pre-wrap break-words text-lg">{body}</p>}
      {pageMedia(media, false, alt).map((m, i) => {
        if (m.kind === "link")
          return (
            <a key={i} href={m.href} target="_blank" rel="nofollow ugc noopener noreferrer" className="btn btn-secondary btn-sm justify-self-start">
              {m.label}
              <Icon name="external" className="size-4" />
            </a>
          );
        // eslint-disable-next-line @next/next/no-img-element -- fetched by brain, never from the author's host
        return <img key={i} src={m.src} alt={m.alt ?? ""} loading="lazy" referrerPolicy="no-referrer" className="max-h-[32rem] w-full rounded-2xl object-contain" />;
      })}
    </div>
  );
}

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" });

const problems: Partial<Record<ReviewAnswer, string>> = {
  changed: "This post was edited while you were looking. It has been reloaded: check it, then answer again.",
  gone: "This post is not up for review any more.",
  too_many: "This post has had too many answers or comments. Ask the sender.",
  rate_limited: "Too many answers from this connection. Wait a minute, then try again.",
  invalid: "Check your comment: asking for changes needs one, up to 1000 characters.",
  password_required: "This link locked again. Enter the password to see the posts.",
  error: "That didn't go through. Try again in a moment.",
};

function PasswordGate({ token, onUnlocked, onGone }: { token: string; onUnlocked: (unlock: string) => void; onGone: () => void }) {
  const id = useId();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!password) {
      setProblem("Enter the password.");
      return;
    }
    setBusy(true);
    setProblem(null);
    const r = await unlockReview(token, password);
    setBusy(false);
    if (typeof r === "object") {
      onUnlocked(r.unlock);
    } else if (r === "gone") {
      onGone();
    } else {
      setProblem(
        r === "wrong_password"
          ? "That password is not right. Check it and try again."
          : r === "rate_limited"
            ? "Too many tries. Wait a minute, then try again."
            : r === "invalid"
              ? "Enter the password the sender gave you."
              : "That didn't go through. Try again in a moment.",
      );
    }
  }

  return (
    <section className="card grid max-w-md gap-4 p-6" aria-labelledby={`${id}-title`}>
      <div className="flex items-center gap-2">
        <Icon name="lock" className="size-5" />
        <h1 id={`${id}-title`} className="font-display text-2xl font-extrabold tracking-tight">
          Password protected
        </h1>
      </div>
      <p className="text-ink-soft">Enter the password the sender gave you to see the posts.</p>
      <form onSubmit={(e) => void send(e)} className="grid gap-3">
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-password`} className="label">
            Password
          </label>
          <input
            id={`${id}-password`}
            type="password"
            className="field"
            autoFocus
            autoComplete="off"
            maxLength={100}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (problem) setProblem(null);
            }}
            aria-invalid={problem ? true : undefined}
          />
        </div>
        <button type="submit" className="btn btn-primary justify-self-start" disabled={busy}>
          {busy ? "Unlocking..." : "Unlock"}
        </button>
        <p role="alert" className="waitlist-error min-h-5">
          {problem}
        </p>
      </form>
    </section>
  );
}

function Card({ post, token, unlock, onAnswered }: { post: PublicReviewPost; token: string; unlock: string | null; onAnswered: (note: string | null) => void }) {
  const id = useId();
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState<"approved" | "changes" | "comment" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  if (!post.open)
    return (
      <li className="card p-5">
        <p className="text-ink-soft">This post is no longer waiting for review.</p>
      </li>
    );

  async function send(e: FormEvent | null, what: "approved" | "changes" | "comment") {
    e?.preventDefault();
    if (what !== "approved" && !comment.trim()) {
      setProblem(what === "changes" ? "Say what to change." : "Write a comment first.");
      return;
    }
    flushSync(() => {
      setProblem(null);
      setBusy(what);
    });
    const text = comment.trim();
    const r = await (what === "comment"
      ? commentReview(token, post.id, text, unlock ?? undefined)
      : answerReview(token, post.id, { decision: what, version: post.version!, comment: text }, unlock ?? undefined));
    setBusy(null);
    if (r === "ok") {
      setComment("");
      onAnswered(null);
    } else {
      setProblem(problems[r] ?? problems.error!);
      if (r === "changed" || r === "gone" || r === "password_required") onAnswered(problems[r]!);
    }
  }

  const talk = hasTalk(post.messages);
  return (
    <li className="card grid gap-4 p-5" aria-label={`${post.platform ? platformName(post.platform) : "Post"} post`}>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
        {post.platform && (
          <span className="inline-flex items-center gap-1.5 font-bold text-ink">
            <PlatformMark platform={post.platform} className="size-4" />
            {platformName(post.platform)}
          </span>
        )}
        <span>{post.scheduled_at ? `Goes out ${when(post.scheduled_at)}` : "No time set yet"}</span>
      </p>
      <Part body={post.body ?? ""} media={post.media} alt={post.media_alt} />
      {post.thread.map((t, i) => (
        <Part key={i} body={t.body} media={t.media} alt={t.media_alt} />
      ))}
      {post.first_comment?.trim() && (
        <p className="whitespace-pre-wrap break-words rounded-xl border border-ink/10 p-3 text-sm">
          <strong>First comment: </strong>
          {post.first_comment}
        </p>
      )}
      {post.changed && (
        <p role="status" className="rounded-xl border border-ink/20 p-3 text-sm font-bold">
          This post was edited after you answered. Please look at it again.
        </p>
      )}
      {post.decision && (
        <p role="status" className="rounded-xl bg-ink/[0.06] p-3 text-sm">
          <strong>{post.decision === "approved" ? "You approved this" : "You asked for changes"}</strong>
          {post.decided_at ? ` on ${when(post.decided_at)}` : ""}.
          {post.comment && !talk && <span className="mt-1 block whitespace-pre-wrap break-words">{post.comment}</span>}
        </p>
      )}
      {talk && <Talk messages={post.messages!} client="You" />}
      <form onSubmit={(e) => void send(e, "approved")} className="grid gap-3">
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-c`} className="label">
            Comment (needed when you ask for changes)
          </label>
          <textarea id={`${id}-c`} className="field" rows={3} maxLength={MAX_COMMENT} value={comment} onChange={(e) => setComment(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy !== null}>
            {busy === "approved" ? "Sending..." : "Approve"}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy !== null} onClick={() => void send(null, "changes")}>
            {busy === "changes" ? "Sending..." : "Ask for changes"}
          </button>
          <button type="button" className="btn btn-quiet btn-sm" disabled={busy !== null} onClick={() => void send(null, "comment")}>
            {busy === "comment" ? "Sending..." : "Just comment"}
          </button>
        </div>
        <p role="alert" className="waitlist-error min-h-5">
          {problem}
        </p>
      </form>
    </li>
  );
}

export function ReviewView({ token }: { token: string }) {
  const [page, setPage] = useState<PublicReview | "gone" | "error" | "rate_limited" | "password" | "loading">("loading");
  const [unlock, setUnlock] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // Bumped to read the page again: after an answer, and for Retry.
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    readReview(token, unlock ?? undefined).then((r) => {
      if (!live) return;
      if (r === "password_required") {
        setUnlock(null);
        setPage("password");
      } else {
        setPage(typeof r === "string" ? r : r.page);
      }
    });
    return () => {
      live = false;
    };
  }, [token, tries, unlock]);
  const reload = () => setTries((n) => n + 1);

  if (page === "loading") return <p className="text-ink-soft">Loading the posts...</p>;
  if (page === "password")
    return (
      <PasswordGate
        token={token}
        onUnlocked={(value) => {
          setPage("loading");
          setUnlock(value);
        }}
        onGone={() => setPage("gone")}
      />
    );
  if (page === "gone") return <p>This link is not available. It may have expired or been switched off. Ask the sender for a new one.</p>;
  if (page === "error" || page === "rate_limited")
    return (
      <div className="grid justify-items-start gap-2">
        <p role="alert" className="waitlist-error">
          {page === "rate_limited" ? "Too many requests from this connection. Wait a minute, then try again." : "The posts couldn't be loaded. Try again in a moment."}
        </p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => (setPage("loading"), reload())}>
          Retry
        </button>
      </div>
    );
  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="font-display text-3xl font-extrabold tracking-tight">{page.name}</h1>
        <p className="text-ink-soft">
          Look at each post as it will go out, then approve it or ask for changes. Nothing is published or changed by what you press here. This link works until {when(page.expires_at)}.
        </p>
      </header>
      {note && (
        <p role="status" className="rounded-xl border border-ink/20 p-3 text-sm font-bold">
          {note}
        </p>
      )}
      <ul className="grid gap-5" aria-label="Posts to review">
        {page.posts.map((p) => (
          <Card
            key={`${p.id}:${p.version}`}
            post={p}
            token={token}
            unlock={unlock}
            onAnswered={(n) => {
              setNote(n);
              reload();
            }}
          />
        ))}
      </ul>
    </div>
  );
}
