"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { getMe, setTabTeam, type Failure, type Team } from "@/lib/auth";
import { listTeams } from "@/lib/teams";
import { decide, destination, getClient, readConsent, type OAuthClient } from "@/lib/mcp-oauth";
import { isFailure, problemText } from "@/components/team-ui";

const overrides: Partial<Record<Failure, string>> = {
  not_found: "This app is not registered with SocialReins. Start connecting again from the app.",
  invalid_redirect_uri: "This link does not match how the app registered. Start connecting again from the app.",
  invalid_code_challenge: "The app sent an incomplete sign-in request. Start connecting again from the app.",
  invalid_resource: "The app asked for access to a server other than SocialReins.",
  forbidden: "Only owners and admins of a team can connect an app to it.",
  review_account: "The review account cannot connect apps.",
  reauth_required: "Confirm it's you to connect the app.",
};

// The consent page of MCP sign-in: an app such as Claude or ChatGPT sends the person here; they pick the team and
// how much the app may do, then Allow or Deny sends them back to the app. Allowing makes an API token named after the
// app, which shows and can be revoked under Settings, API tokens. Signed out goes to sign-in and comes back.
export function OAuthConsent() {
  const router = useRouter();
  const path = usePathname();
  const query = useSearchParams();
  const request = readConsent(query);
  const here = `${path}?${query.toString()}`;
  const [client, setClient] = useState<OAuthClient | Failure | null>(null);
  const [teams, setTeams] = useState<Team[] | Failure | null>(null);
  const [team, setTeam] = useState("");
  const [readOnly, setReadOnly] = useState(request?.readOnly ?? false);
  const [inbox, setInbox] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Failure | null>(null);

  useEffect(() => {
    if (!request) return;
    getMe().then((me) => {
      if (me === "signed_out") return router.replace(`/login?next=${encodeURIComponent(here)}`);
      if (typeof me !== "object") return setTeams("error");
      if (me.user.terms && !me.user.terms.accepted) return router.replace(`/welcome/terms?next=${encodeURIComponent(here)}`);
      listTeams().then((r) => {
        if (isFailure(r)) return setTeams(r);
        const managed = r.filter((t) => t.role !== "member");
        setTeams(managed);
        setTeam((managed.find((t) => t.id === me.user.current_team.id) ?? managed[0])?.code ?? "");
      });
    });
    getClient(request).then(setClient);
    // The request is read once from the address; it does not change while the page is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!request) {
    return (
      <p role="alert" className="waitlist-error">
        This link is not a complete request to connect an app. Start connecting again from the app.
      </p>
    );
  }
  if (client === null || teams === null) return <p className="text-ink-soft">Checking your sign-in...</p>;
  if (isFailure(client)) {
    return (
      <p role="alert" className="waitlist-error">
        {problemText(client, overrides)}
      </p>
    );
  }
  if (isFailure(teams)) {
    return (
      <p role="alert" className="waitlist-error">
        {problemText(teams)}
      </p>
    );
  }

  async function answer(allow: boolean) {
    if (!request) return;
    setBusy(true);
    setProblem(null);
    if (team) setTabTeam(team);
    const r = await decide(request, allow, readOnly, inbox);
    if (isFailure(r)) {
      setBusy(false);
      return setProblem(r);
    }
    // To the app's own address (checked by brain against what it registered), which may be an app scheme.
    window.location.assign(r.redirect_to);
  }

  const name = client.name;
  return (
    <form
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        answer(true);
      }}
    >
      <div className="grid gap-3">
        <h1 className="font-display text-4xl font-extrabold leading-tight tracking-tight text-balance">Connect {name} to SocialReins</h1>
        <p className="text-ink-soft">
          {name} will use SocialReins on your behalf for the team you pick: with full access it can create, schedule and change posts; with read only it can
          only look. It gets an API token named &ldquo;{name} (MCP)&rdquo;, which you can revoke any time under Settings, API tokens.
        </p>
        <p>
          Access goes to <strong className="break-all">{destination(request.redirectUri)}</strong>. The app chose its own name and we have not checked it, so
          allow it only if you know this address.
        </p>
      </div>
      {teams.length === 0 ? (
        <p role="alert" className="waitlist-error">
          Only owners and admins of a team can connect an app to it. Ask an owner of your team, or deny.
        </p>
      ) : (
        <>
          <div className="grid gap-1.5">
            <label htmlFor="oauth-team" className="label">
              Team
            </label>
            <select id="oauth-team" className="field" value={team} disabled={busy} onChange={(e) => setTeam(e.target.value)}>
              {teams.map((t) => (
                <option key={t.id} value={t.code}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <fieldset className="grid gap-2">
            <legend className="label mb-2">Access</legend>
            <label className="flex items-start gap-2.5">
              <input type="radio" name="oauth-access" className="mt-1" checked={!readOnly} disabled={busy} onChange={() => setReadOnly(false)} />
              <span className="grid gap-0.5">
                <span className="font-bold">Full access</span>
                <span className="hint">Read, create, schedule and change posts, lists, the library and feeds.</span>
              </span>
            </label>
            <label className="flex items-start gap-2.5">
              <input type="radio" name="oauth-access" className="mt-1" checked={readOnly} disabled={busy} onChange={() => setReadOnly(true)} />
              <span className="grid gap-0.5">
                <span className="font-bold">Read only</span>
                <span className="hint">Look at posts, accounts and analytics; change nothing.</span>
              </span>
            </label>
          </fieldset>
          <label className="flex items-start gap-2.5">
            <input type="checkbox" className="mt-1" checked={inbox} disabled={busy} onChange={(e) => setInbox(e.target.checked)} />
            <span className="grid gap-0.5">
              <span className="font-bold">{readOnly ? "Also read comments and messages" : "Also read and answer comments and messages"}</span>
              <span className="hint">{name} sees what people write to you, private messages included. LinkedIn stays out.</span>
            </span>
          </label>
        </>
      )}
      {problem && (
        <p role="alert" className="waitlist-error">
          {problemText(problem, overrides)}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {teams.length > 0 && (
          <button type="submit" className="btn btn-primary" disabled={busy || !team}>
            {busy ? "Connecting..." : `Allow ${name}`}
          </button>
        )}
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => answer(false)}>
          Deny
        </button>
      </div>
    </form>
  );
}
