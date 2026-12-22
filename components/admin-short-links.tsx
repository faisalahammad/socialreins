"use client";

import { useState } from "react";
import { findShortLink, shortCodeIn, switchShortLink, switchTeamShortLinks, type AdminShortLink } from "@/lib/admin";
import { heading } from "@/components/admin";
import { Status, useAction } from "@/components/team-ui";
import { SHORT_LINK_PREFIX } from "@/lib/short-links";

const messages = { not_found: "No short link has that code." };

// For a phishing report: where a short link goes, and a switch for it and for all links of its team.
export function AdminShortLinks() {
  const [typed, setTyped] = useState("");
  const [link, setLink] = useState<AdminShortLink | null>(null);
  const [wrong, setWrong] = useState(false);
  const { run, busy, problem, done } = useAction();

  function find(e: React.FormEvent) {
    e.preventDefault();
    const code = shortCodeIn(typed);
    setWrong(!code);
    setLink(null);
    if (!code) return;
    run("find", () => findShortLink(code), (found) => {
      setLink(found);
      return "";
    });
  }

  function one(l: AdminShortLink) {
    run("one", () => switchShortLink(l.code, !l.disabled), (now) => {
      setLink(now);
      return now.disabled ? "The link is off." : now.team_disabled ? "The link is back, but all links of its team are still off." : "The link works again.";
    });
  }

  function all(l: AdminShortLink) {
    const off = !l.team_disabled;
    if (off && !window.confirm(`Switch off every short link of ${l.team}, the ones it makes later too?`)) return;
    run("team", () => switchTeamShortLinks(l.team_id, off), () => {
      setLink({ ...l, team_disabled: off });
      return off ? `All short links of ${l.team} are off.` : `The short links of ${l.team} work again.`;
    });
  }

  const state = !link ? "" : link.team_disabled ? "Off with all links of its team" : link.disabled ? "Off" : "Works";
  return (
    <section aria-labelledby="admin-short-links" className="grid gap-3">
      <h2 id="admin-short-links" className={heading}>
        Short links
      </h2>
      <form onSubmit={find} className="flex flex-wrap items-end gap-2">
        <div className="grid min-w-0 flex-1 gap-1 sm:max-w-sm">
          <label htmlFor="admin-short-link" className="text-sm font-bold">
            Reported short link
          </label>
          <input
            id="admin-short-link"
            className="field"
            value={typed}
            onChange={(e) => (setTyped(e.target.value), setWrong(false))}
            placeholder={`${SHORT_LINK_PREFIX}Ab3dEf9`}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={wrong || undefined}
            aria-describedby={wrong ? "admin-short-link-wrong" : undefined}
          />
        </div>
        <button type="submit" className="btn btn-secondary btn-sm" disabled={busy !== null || !typed.trim()}>
          Look up
        </button>
      </form>
      {wrong && (
        <p id="admin-short-link-wrong" role="alert" className="waitlist-error">
          Paste a short link, or its 7 characters.
        </p>
      )}
      <Status problem={problem} done={done} overrides={messages} />
      {link && (
        <div className="card grid gap-3 p-4 text-sm">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="font-bold">Goes to</dt>
            {/* Text, not a link: it may be the phishing page. */}
            <dd className="break-all">{link.url}</dd>
            <dt className="font-bold">Team</dt>
            <dd className="break-all">{link.team}</dd>
            <dt className="font-bold">Clicks</dt>
            <dd className="tabular-nums">{link.clicks.toLocaleString("en")}</dd>
            <dt className="font-bold">Now</dt>
            <dd>{state}</dd>
          </dl>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-secondary btn-sm" disabled={busy !== null} onClick={() => one(link)}>
              {link.disabled ? "Switch this link on" : "Switch this link off"}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={busy !== null} onClick={() => all(link)}>
              {link.team_disabled ? "Switch the team's links on" : "Switch off all links of the team"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
