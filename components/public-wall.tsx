"use client";

import { useEffect, useState } from "react";
import { getWall, wallAttribution, type Wall } from "@/lib/testimonials";

// What a wall's address says when it is no team's, or when its wall was taken down: the page has
// always worded it so, and its own not-found page keeps the words.
export function WallMissing() {
  return (
    <>
      <h1 className="font-display text-2xl font-extrabold tracking-tight">No wall at this address</h1>
      <p className="text-ink-soft">
        Either the address is not a team&apos;s, or the team does not have a wall. Check the link, or ask the team for
        theirs.
      </p>
    </>
  );
}

// The wall's quotes, read in the browser like a public post page: brain limits its public route
// per IP and the page itself is one answer for any visitor.
export function PublicWallView({ team }: { team: string }) {
  const [wall, setWall] = useState<Wall | null | "error" | "loading">("loading");
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    getWall(team).then((w) => live && setWall(w));
    return () => {
      live = false;
    };
  }, [team, tries]);

  if (wall === "loading") return <p className="text-ink-soft">Loading the wall...</p>;
  if (wall === "error")
    return (
      <div className="grid justify-items-start gap-2">
        <p role="alert" className="waitlist-error">
          The wall couldn&apos;t be loaded. Try again in a moment.
        </p>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            setWall("loading");
            setTries((n) => n + 1);
          }}
        >
          Retry
        </button>
      </div>
    );
  if (wall === null)
    return (
      <WallMissing />
    );
  return (
    <>
      <header className="grid gap-2">
        <p className="text-sm font-bold tracking-wide text-ink-soft uppercase">What people say</p>
        <h1 className="font-display text-3xl font-extrabold tracking-tight break-words">{wall.team}</h1>
        <p className="text-sm text-ink-soft">
          {wall.items.length === 0
            ? "Nothing is on this wall yet."
            : `${wall.items.length === 1 ? "One quote" : `${wall.items.length} quotes`}. Each is shown with its author's name and network because they agreed to it.`}
        </p>
      </header>
      {wall.items.length === 0 ? (
        <p className="card px-4 py-3 text-ink-soft">
          The team has not put any testimonial on its wall. Only a quote whose author said yes can appear here.
        </p>
      ) : (
        <ul aria-label={`What people say about ${wall.team}`} className="grid gap-3">
          {wall.items.map((q, i) => (
            <li key={`${q.published_at}-${i}`} className="card grid gap-3 p-5">
              <blockquote className="border-l-2 border-signal pl-3 text-lg whitespace-pre-wrap break-words">
                {q.text}
              </blockquote>
              <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-soft">
                <span className="font-bold text-ink">{wallAttribution(q) || "Someone"}</span>
                <span>
                  added <time dateTime={q.published_at}>{new Date(q.published_at).toLocaleDateString(undefined, { dateStyle: "long" })}</time>
                </span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
