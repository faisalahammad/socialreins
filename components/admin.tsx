"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { Failure } from "@/lib/auth";
import {
  approvalText,
  approveSignup,
  getOverview,
  inviteSignups,
  invitedText,
  inviteState,
  listWaitlist,
  MAX_INVITES,
  nextPage,
  type Page,
  parsePage,
  previewInvites,
  previewNote,
  type InvitePreview,
  type Invited,
  parseVerified,
  previousPage,
  removeSignup,
  resendInvite,
  resendText,
  showing,
  waitlistQuery,
  type Signup,
  type Verified,
  type Waitlist,
} from "@/lib/admin";
import { ActionsMenu } from "@/components/actions-menu";
import { MaskedEmail, MaskedText, useReveal } from "@/components/masked-email";
import { maskEmail } from "@/lib/mask-email";
import { isFailure, linkButton, problemText, Status, useAction } from "@/components/team-ui";

export const heading = "font-display text-xl font-extrabold tracking-tight";
export const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });
export const th = "border-b border-ink/10 px-4 py-2 font-bold";
export const td = "px-4 py-2.5";
const overrides = {
  forbidden: "You don't have access to the admin panel.",
  not_found: "Someone else already removed that entry. It is gone from the list.",
  // Only a resend can be refused for this: a batch counts what the day's limit left out as `capped`.
  rate_limited: "The daily limit of invite emails was reached. Try again tomorrow.",
};
const filters: { value: Verified; label: string }[] = [
  { value: null, label: "All" },
  { value: true, label: "Verified" },
  { value: false, label: "Not verified" },
];

// brain decides who is a site admin; a stale admin flag still gets its refusal shown.
export function Forbidden() {
  return (
    <p role="alert" className="waitlist-error">
      You don&apos;t have access to the admin panel.
    </p>
  );
}

// A search that lives in the URL: submitting goes to `hrefFor(text)`, so a reload keeps it.
export function SearchBox({ label, q, hrefFor }: { label: string; q: string; hrefFor: (q: string) => string }) {
  const router = useRouter();
  return (
    <form
      role="search"
      className="flex w-full max-w-md items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(hrefFor(String(new FormData(e.currentTarget).get("q") ?? "").trim()));
      }}
    >
      {/* The key resets the box when the URL's search changes (Clear, Back). */}
      <input key={q} type="search" name="q" aria-label={label} placeholder={label} defaultValue={q} maxLength={200} className="field min-w-0 flex-1" />
      <button type="submit" className="btn btn-secondary btn-sm">
        Search
      </button>
      {q && (
        <Link href={hrefFor("")} className={linkButton}>
          Clear
        </Link>
      )}
    </form>
  );
}

// The footer of a paged admin table: which rows show, of how many, and Previous and Next. `hrefFor` is the address of a page.
export function Pager({ page, rows, total, hrefFor }: { page: Page; rows: number; total: number; hrefFor: (p: Page) => string }) {
  const previous = previousPage(page, total);
  const next = nextPage(page, total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p role="status" className="text-sm text-ink-soft">
        {showing(page.offset, rows, total)}
      </p>
      {(previous || next) && (
        <nav aria-label="Pages" className="flex gap-2">
          {previous && (
            <Link href={hrefFor(previous)} className="btn btn-secondary btn-sm">
              Previous
            </Link>
          )}
          {next && (
            <Link href={hrefFor(next)} className="btn btn-secondary btn-sm">
              Next
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}

export function Admin() {
  const params = useSearchParams();
  const verified = parseVerified(params.get("verified"));
  const page = parsePage(params);
  const { q, limit, offset } = page;
  const hideStale = params.get("hide_stale") === "true";
  const key = waitlistQuery(verified, q, hideStale, page);
  // The same address with another filter, search or stale setting: back at the first page, at the same page size.
  const to = (v: Verified, text: string, stale: boolean) => `/admin/waitlist${waitlistQuery(v, text, stale, { limit, offset: 0 })}`;
  // The answer remembers its filter, so a new filter shows loading, not the old rows.
  const [loaded, setLoaded] = useState<{ key: string; data: Waitlist | Failure } | null>(null);
  // The waitlist answer has no approved total; the overview does. Kept in step with approve and remove below.
  const [approved, setApproved] = useState<number | "failed" | null>(null);
  const [signedUp, setSignedUp] = useState<number | "failed" | null>(null);
  // Bumped after a batch of invites, so the list and the totals are read again.
  const [reload, setReload] = useState(0);
  // Bumped when a row goes, so the page is read again (the rows after it move up) without reading the totals again.
  const [relist, setRelist] = useState(0);
  const [howMany, setHowMany] = useState("10");
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  // The row asked "send it again?" because its invite email went out already.
  const [resending, setResending] = useState<string | null>(null);
  // The last batch's answer, while some of its mails did not go out.
  const [batch, setBatch] = useState<Invited | null>(null);
  // Approved signups whose invite mail got no answer in time, for an answer from a brain that omits `invite_unsure_at`: newer brain keeps it on the signup, so a reload still says so and asks before a resend.
  const [unconfirmed, setUnconfirmed] = useState<ReadonlySet<string>>(new Set());
  const markUnconfirmed = (ids: string[], on: boolean) =>
    setUnconfirmed((cur) => {
      const next = new Set(cur);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  // Whose address is shown in full: by id, per page (see `useReveal`).
  const { isShown, toggle } = useReveal(key);
  const action = useAction();
  // How a person is named in a sentence or a label: masked, unless their address is shown.
  const who = (s: Signup) => (isShown(s.id) ? s.email : maskEmail(s.email));
  // Whether the invite mail may have gone out without confirmation. brain keeps the time on the signup (a reload still says so); the local set only fills in an answer or a brain that omits the field.
  const isUnsure = (s: Signup) => {
    const at: string | null | undefined = s.invite_unsure_at;
    return at === undefined ? unconfirmed.has(s.id) : at !== null;
  };

  useEffect(() => {
    let live = true;
    listWaitlist(verified, q, hideStale, { limit, offset }).then((data) => live && setLoaded({ key, data }));
    return () => {
      live = false;
    };
  }, [verified, q, hideStale, limit, offset, key, reload, relist]);
  useEffect(() => {
    let live = true;
    getOverview().then((o) => {
      if (!live) return;
      setApproved(isFailure(o) ? "failed" : o.waitlist.approved);
      setSignedUp(isFailure(o) ? "failed" : o.waitlist.signed_up);
    });
    return () => {
      live = false;
    };
  }, [reload]);

  const data = loaded?.key === key ? loaded.data : null;
  if (data === "forbidden") return <Forbidden />;

  // Patches only the list the action started on: after a change of filter the new answer already has it.
  const change = (f: (w: Waitlist) => Waitlist) => setLoaded((l) => (l && l.key === key && !isFailure(l.data) ? { ...l, data: f(l.data) } : l));
  const bump = (by: number) => setApproved((n) => (typeof n === "number" ? n + by : n));

  // The entry is gone, removed here or by another admin: the row and the totals follow.
  const drop = (s: Signup) => {
    setRemoving(null);
    setResending(null);
    change((w) => ({ total: w.total - 1, verified: w.verified - (s.verified_at ? 1 : 0), matched: w.matched - 1, signups: w.signups.filter((x) => x.id !== s.id) }));
    if (s.approved_at) bump(-1);
    // The next page's first row now belongs on this one, and the page links count from the new total.
    setRelist((n) => n + 1);
  };
  const orGone = <T,>(s: Signup, r: T | Failure) => {
    if (r === "not_found") drop(s);
    return r;
  };

  function onApprove(s: Signup) {
    action.run(`approve:${s.id}`, () => approveSignup(s.id).then((r) => orGone(s, r)), (r) => {
      change((w) => ({ ...w, signups: w.signups.map((x) => (x.id === s.id ? r.signup : x)) }));
      if (r.mail !== "already_approved") bump(1);
      if (r.mail === "unsure") markUnconfirmed([s.id], true);
      return approvalText(r, who(s));
    });
  }

  function onResend(s: Signup) {
    setResending(null);
    action.run(`resend:${s.id}`, () => resendInvite(s.id).then((r) => orGone(s, r)), (r) => {
      change((w) => ({ ...w, signups: w.signups.map((x) => (x.id === s.id ? r.signup : x)) }));
      // Whoever the batch answer named is settled once their mail went out.
      if (r.mail === "sent") {
        setBatch((b) => b && { ...b, failed_signups: b.failed_signups.filter((x) => x.id !== s.id), unsure_signups: b.unsure_signups.filter((x) => x.id !== s.id) });
        markUnconfirmed([s.id], false);
      } else if (r.mail === "unsure") {
        markUnconfirmed([s.id], true);
      }
      return resendText(r, who(s));
    });
  }

  function onPreview() {
    const count = Math.min(MAX_INVITES, Math.max(1, Math.floor(Number(howMany)) || 1));
    setHowMany(String(count));
    setPreview(null);
    action.run("preview", () => previewInvites(count), (p) => {
      setPreview(p);
      return p.selected.length === 0 ? "Nobody is waiting: every verified signup is invited already." : undefined;
    });
  }

  function onInvite(ids: string[]) {
    action.run(
      "invite",
      async () => {
        const r = await inviteSignups(ids);
        // Whatever the answer, some of them may be invited by now (a timeout does not stop brain): read the totals again and drop the preview.
        setPreview(null);
        setReload((n) => n + 1);
        return r;
      },
      (r) => {
        setBatch(r.failed_signups.length + r.unsure_signups.length > 0 ? r : null);
        markUnconfirmed(r.unsure_signups.map((x) => x.id), true);
        return invitedText(r);
      },
    );
  }

  function onRemove(s: Signup) {
    // Named as it is on screen when the person decided: a masked address stays masked in the message.
    const name = who(s);
    action.run(`remove:${s.id}`, () => removeSignup(s.id).then((r) => orGone(s, r)), () => {
      drop(s);
      return `Removed ${name} from the waitlist.`;
    });
  }

  // Cancel unmounts the focused button; put focus back on the row's Actions button.
  const cancelRemove = (id: string) => {
    flushSync(() => setRemoving(null));
    document.getElementById(`actions-${id}`)?.focus();
  };
  const cancelResend = (id: string) => {
    flushSync(() => setResending(null));
    document.getElementById(`actions-${id}`)?.focus();
  };

  return (
    <section aria-labelledby="waitlist-heading" className="grid gap-4">
      <h2 id="waitlist-heading" className={heading}>
        Signups
      </h2>
      {isFailure(data) ? (
        <p role="alert" className="waitlist-error">
          The waitlist couldn&apos;t be loaded. {problemText(data)}
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ["Total", data?.total],
              ["Verified", data?.verified],
              ["Unverified", data && data.total - data.verified],
              ["Invited", approved],
              ["Signed up", signedUp],
            ].map(([label, n]) => (
              <div key={label} className="card grid gap-1 p-4">
                <dt className="text-sm font-bold text-ink-soft">{label}</dt>
                <dd className="font-display text-2xl font-extrabold">{typeof n === "number" ? n.toLocaleString() : n === "failed" ? "-" : "..."}</dd>
              </div>
            ))}
          </dl>
          <Status problem={action.problem} done={action.done} overrides={overrides} />
          <section aria-labelledby="invite-heading" className="card grid gap-3 p-4">
            <h3 id="invite-heading" className="font-bold">
              Invite from the waitlist
            </h3>
            <p className="text-sm text-ink-soft">Invites the oldest verified signups first. Each gets an email that says how to start, and may sign up whatever the sign-up setting says.</p>
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                onPreview();
              }}
            >
              <label className="grid gap-1 text-sm font-bold">
                How many (1 to {MAX_INVITES})
                <input
                  type="number"
                  min={1}
                  max={MAX_INVITES}
                  inputMode="numeric"
                  className="field w-28"
                  disabled={action.busy !== null}
                  value={howMany}
                  onChange={(e) => {
                    setHowMany(e.target.value);
                    setPreview(null);
                  }}
                />
              </label>
              <button type="submit" className="btn btn-secondary btn-sm" disabled={action.busy !== null}>
                {action.busy === "preview" ? "Looking..." : "Preview"}
              </button>
            </form>
            {preview && preview.selected.length > 0 && (
              <div className="grid gap-3">
                <p>
                  {preview.selected.length} of {preview.eligible.toLocaleString()} verified signups waiting would be invited, oldest first. {preview.left_today.toLocaleString()} invite emails are left today.
                </p>
                <ol className="list-decimal pl-6 text-sm">
                  {preview.selected.map((s) => (
                    <li key={s.id}>
                      <MaskedEmail email={s.email} shown={isShown(s.id)} onToggle={() => toggle(s.id)} />{" "}
                      <span className="text-ink-soft">joined {day(s.created_at)}</span>
                    </li>
                  ))}
                </ol>
                <div className="flex gap-3">
                  <button type="button" className="btn btn-primary btn-sm" disabled={action.busy !== null} onClick={() => onInvite(preview.selected.map((s) => s.id))}>
                    {action.busy === "invite" ? "Inviting..." : `Invite ${preview.selected.length} ${preview.selected.length === 1 ? "person" : "people"}`}
                  </button>
                  <button type="button" className={linkButton} disabled={action.busy !== null} onClick={() => setPreview(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
            {preview && preview.selected.length === 0 && (
              <p role="status" className="text-sm text-ink-soft">
                {previewNote(preview)}
              </p>
            )}
          </section>
          {batch && batch.failed_signups.length + batch.unsure_signups.length > 0 && (
            <section aria-labelledby="not-emailed-heading" className="card grid gap-3 p-4">
              <h3 id="not-emailed-heading" className="font-bold">
                Invite emails that did not go out
              </h3>
              <p className="text-sm text-ink-soft">
                Email may not be set up: check{" "}
                <Link href="/admin/settings/email" className={linkButton}>
                  Email settings
                </Link>{" "}
                first.
              </p>
              {batch.failed_signups.length > 0 && (
                <div className="grid gap-2">
                  <p>
                    {batch.failed_signups.length} could not be emailed. They are approved and can sign up, and their row says Invite email not sent. Once email works, resend each invite:
                  </p>
                  <ul className="grid gap-1 text-sm">
                    {batch.failed_signups.map((s) => (
                      <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <MaskedEmail email={s.email} shown={isShown(s.id)} onToggle={() => toggle(s.id)} />
                        <button type="button" className={linkButton} aria-label={`Resend invite to ${who(s)}`} disabled={action.busy !== null} onClick={() => onResend(s)}>
                          {action.busy === `resend:${s.id}` ? "Sending invite..." : "Resend invite"}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {batch.unsure_signups.length > 0 && (
                <div className="grid gap-2">
                  <p>
                    {batch.unsure_signups.length} invite {batch.unsure_signups.length === 1 ? "email" : "emails"} may have been sent (the mail service did not answer in time). They are approved and can sign up. Check their inbox or the mail provider&apos;s log before you choose Resend invite, so nobody gets two:
                  </p>
                  <ul className="grid gap-1 text-sm">
                    {batch.unsure_signups.map((s) => (
                      <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <MaskedEmail email={s.email} shown={isShown(s.id)} onToggle={() => toggle(s.id)} />
                        <button type="button" className={linkButton} aria-label={`Resend invite to ${who(s)}`} disabled={action.busy !== null} onClick={() => onResend(s)}>
                          {action.busy === `resend:${s.id}` ? "Sending invite..." : "Resend invite"}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav aria-label="Filter" className="flex gap-1 rounded-full bg-ink/5 p-1">
              {filters.map((f) => (
                <Link
                  key={f.label}
                  aria-current={verified === f.value ? "true" : undefined}
                  href={to(f.value, q, hideStale)}
                  className={`rounded-full px-3 py-1.5 text-center text-sm font-bold ${verified === f.value ? "bg-paper text-ink shadow-sm" : "text-ink-soft hover:text-ink"}`}
                >
                  {f.label}
                </Link>
              ))}
            </nav>
            <SearchBox label="Search by email" q={q} hrefFor={(text) => to(verified, text, hideStale)} />
          </div>
          <p className="text-sm text-ink-soft">
            <Link href={to(verified, q, !hideStale)} className={linkButton}>
              {hideStale ? "Show stale entries" : "Hide stale entries"}
            </Link>{" "}
            {hideStale ? "Leaving out unverified signups older than 30 days." : "Stale means not verified after 30 days."}
          </p>
          <p className="text-sm text-ink-soft">
            Approve and send invite lets one person sign up, whatever the sign-up setting says, and emails them how to start. Resend invite sends that email again. The box above does the same for the oldest verified signups in one batch. Everyone approved counts as Invited.
          </p>
          {!data ? (
            <p role="status" className="text-ink-soft">
              Loading the waitlist...
            </p>
          ) : data.signups.length === 0 ? (
            <p className="text-ink-soft">{q ? `No signups match "${q}".` : data.matched > 0 ? "No signups on this page." : "No signups here yet."}</p>
          ) : (
            // Scrolls sideways on phones rather than squeezing the emails.
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[54rem] border-collapse text-sm">
                <caption className="sr-only">Waitlist signups, newest first</caption>
                <thead>
                  <tr className="text-left text-xs text-ink-soft">
                    {["Email", "Name", "Source", "Joined", "Status", "Actions"].map((h) => (
                      <th key={h} scope="col" className={th}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.signups.map((s) => (
                    <tr key={s.id} className="border-t border-ink/10 first:border-t-0">
                      <th scope="row" className={`${td} text-left font-bold`}>
                        <MaskedEmail email={s.email} shown={isShown(s.id)} onToggle={() => toggle(s.id)} />
                      </th>
                      <td className={td}>{s.name && <MaskedText text={s.name} shown={isShown(s.id)} onToggle={() => toggle(s.id)} />}</td>
                      <td className={`${td} text-ink-soft`}>{s.source}</td>
                      <td className={`${td} whitespace-nowrap`}>{day(s.created_at)}</td>
                      <td className={`${td} whitespace-nowrap`}>
                        <span className="flex flex-wrap gap-1">
                          <span className="badge tone" data-status={s.verified_at ? "verified" : undefined}>
                            {s.verified_at ? `Verified ${day(s.verified_at)}` : "Not verified"}
                          </span>
                          {s.approved_at && (
                            <span className="badge tone" data-status="approved">
                              Approved {day(s.approved_at)}
                            </span>
                          )}
                          {inviteState(s) === "sent" && s.invite_sent_at && (
                            <span className="badge tone" data-status="sent">
                              Invite sent {day(s.invite_sent_at)}
                            </span>
                          )}
                          {inviteState(s) === "unsent" && (
                            <span className="badge tone" data-status={isUnsure(s) ? "unsure" : "failed"}>
                              {isUnsure(s) ? "Invite email unconfirmed" : "Invite email not sent"}
                            </span>
                          )}
                        </span>
                        {inviteState(s) === "unsent" &&
                          (isUnsure(s) ? (
                            <p className="mt-1 max-w-xs whitespace-normal text-xs text-ink-soft">
                              The mail service did not answer in time, so the email may have been sent. Check their inbox or the mail provider&apos;s log before you choose Resend invite.
                            </p>
                          ) : (
                            <p className="mt-1 max-w-xs whitespace-normal text-xs text-ink-soft">
                              Email may not be set up: check{" "}
                              <Link href="/admin/settings/email" className={linkButton}>
                                Email settings
                              </Link>
                              , then choose Resend invite.
                            </p>
                          ))}
                      </td>
                      <td className={td}>
                        {removing === s.id ? (
                          <div className="flex min-w-64 flex-wrap items-center gap-x-4 gap-y-1">
                            <p id={`remove-q-${s.id}`} className="basis-full">
                              Remove {who(s)} from the waitlist?
                              {s.approved_at && " It is approved: removing it takes the approval away, so this person may no longer be able to sign up."}
                            </p>
                            <button
                              type="button"
                              autoFocus
                              className={linkButton}
                              aria-describedby={`remove-q-${s.id}`}
                              disabled={action.busy !== null}
                              onClick={() => onRemove(s)}
                            >
                              {action.busy === `remove:${s.id}` ? "Removing..." : "Yes, remove"}
                            </button>
                            <button type="button" className={linkButton} disabled={action.busy !== null} onClick={() => cancelRemove(s.id)}>
                              Cancel
                            </button>
                          </div>
                        ) : resending === s.id ? (
                          <div className="flex min-w-64 flex-wrap items-center gap-x-4 gap-y-1">
                            <p id={`resend-q-${s.id}`} className="basis-full">
                              {inviteState(s) === "unsent"
                                ? `The invite email to ${who(s)} may already have been sent. Check their inbox or the mail provider's log first. Send it again?`
                                : `Send the invite email to ${who(s)} again? They got one on ${s.invite_sent_at ? day(s.invite_sent_at) : "an earlier day"}.`}
                            </p>
                            <button type="button" autoFocus className={linkButton} aria-describedby={`resend-q-${s.id}`} disabled={action.busy !== null} onClick={() => onResend(s)}>
                              Yes, resend
                            </button>
                            <button type="button" className={linkButton} disabled={action.busy !== null} onClick={() => cancelResend(s.id)}>
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <ActionsMenu
                            id={`actions-${s.id}`}
                            label={`Actions for ${who(s)}`}
                            text={
                              action.busy === `approve:${s.id}` || action.busy === `resend:${s.id}`
                                ? "Sending invite..."
                                : action.busy === `remove:${s.id}`
                                  ? "Removing..."
                                  : "Actions"
                            }
                            actions={[
                              s.approved_at
                                ? {
                                    label: "Resend invite",
                                    disabled: action.busy !== null,
                                    // Sent once already, or sent with no answer: ask first, so one click cannot mail the same person twice. Known not sent: just send it.
                                    onSelect: () => (inviteState(s) === "sent" || isUnsure(s) ? setResending(s.id) : onResend(s)),
                                  }
                                : {
                                    label: s.verified_at ? "Approve and send invite" : "Approve and send invite (not verified)",
                                    disabled: action.busy !== null,
                                    onSelect: () => onApprove(s),
                                  },
                              { label: "Remove", disabled: action.busy !== null, onSelect: () => setRemoving(s.id) },
                            ]}
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data && <Pager page={page} rows={data.signups.length} total={data.matched} hrefFor={(p) => `/admin/waitlist${waitlistQuery(verified, q, hideStale, p)}`} />}
        </>
      )}
    </section>
  );
}
