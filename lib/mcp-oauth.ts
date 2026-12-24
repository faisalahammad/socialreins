import { api } from "@/lib/auth";

// What an MCP client (Claude, ChatGPT, Cursor...) sends to the consent page, from the query of
// /oauth/authorize (OAuth 2.1 with PKCE). brain checks every part again when the person answers.
export type ConsentRequest = {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  state: string | null;
  resource: string | null;
  // The client asked for read only ("read" without "write").
  readOnly: boolean;
};

// null: the link is not a code request with a client and a redirect, so there is nowhere safe to send an answer.
export function readConsent(q: URLSearchParams): ConsentRequest | null {
  const clientId = q.get("client_id");
  const redirectUri = q.get("redirect_uri");
  if (q.get("response_type") !== "code" || !clientId || !redirectUri) return null;
  const scopes = (q.get("scope") ?? "").split(/\s+/).filter(Boolean);
  return {
    clientId,
    redirectUri,
    codeChallenge: q.get("code_challenge") ?? "",
    codeChallengeMethod: q.get("code_challenge_method") ?? "",
    state: q.get("state"),
    resource: q.get("resource"),
    readOnly: scopes.includes("read") && !scopes.includes("write"),
  };
}

// Where an answer goes, in words a person can judge: the site's name, this computer, or the app scheme. The app picks its own
// name, so this is the only part of the request it cannot make up.
export function destination(redirectUri: string): string {
  try {
    const u = new URL(redirectUri);
    if (u.protocol === "https:") return u.host;
    if (u.protocol === "http:") return "an app on this computer";
    return `the app that opens ${u.protocol}// links`;
  } catch {
    return redirectUri;
  }
}

export type OAuthClient = { client_id: string; name: string };

// The app's registered name, after brain checked the redirect is one it registered.
export const getClient = (r: ConsentRequest) =>
  api<OAuthClient>(`/oauth/clients/${encodeURIComponent(r.clientId)}?redirect_uri=${encodeURIComponent(r.redirectUri)}`);

// The person's answer, in the team the tab names (X-Team). Answers where to send the browser: the app's
// redirect with a one-time code, or with error=access_denied.
export const decide = (r: ConsentRequest, allow: boolean, readOnly: boolean, inbox: boolean) =>
  api<{ redirect_to: string }>("/oauth/authorize", "POST", {
    client_id: r.clientId,
    redirect_uri: r.redirectUri,
    allow,
    code_challenge: r.codeChallenge,
    code_challenge_method: r.codeChallengeMethod,
    read_only: readOnly,
    // Sent only when ticked: comments and messages stay out of reach otherwise.
    ...(inbox && { inbox: true }),
    ...(r.state !== null && { state: r.state }),
    ...(r.resource && { resource: r.resource }),
  });
