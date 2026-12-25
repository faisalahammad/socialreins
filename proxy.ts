import { NextResponse, type NextRequest } from "next/server";
import { aiAgent } from "@/lib/ai-agents";
import { brainProxyTarget, PROXY_PREFIX } from "@/lib/brain-proxy";
import { brainUrl } from "@/lib/brain-url";
import { brainOffersDrive } from "@/lib/drive-runtime";
import { EDITION_ENV, EDITION_HEADER, editionOf, FRONT_DOOR, hiddenOnSelfHost, isHealthcheckHost, originOf } from "@/lib/edition";
import { ingestOrigin } from "@/lib/error-tracking";
import { runtimeBrowserDsn } from "@/lib/error-tracking-runtime";
import { gaId } from "@/lib/ga";
import { permissionsPolicy } from "@/lib/security";
import { isShortCode, isVisit, resolveShortLink, shortLinkPage } from "@/lib/short-link-redirect";
import { selfHostLlms, selfHostRobots, selfHostSitemap } from "@/lib/self-host-files";
import { retiredAddress, retiredRedirect } from "@/lib/slug-redirect";
import { legacyRedirect, splitTeamPath } from "@/lib/team-path";
import { bioPage, wallExists } from "@/lib/wall-address";

const dev = process.env.NODE_ENV === "development";

const turnstile = "https://challenges.cloudflare.com";

// Google Analytics (components/analytics.tsx), only when GA_MEASUREMENT_ID is set.
const gaScript = "https://www.googletagmanager.com";
const gaHits = "https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com";

// Nothing here uses the camera, microphone, location or the Payment Request API. Passkeys (public key
// credentials) and copying an API token or webhook secret to the clipboard are used and stay allowed.
// The value lives in lib/security.ts, shared with the redirect responses in proxy.ts.
const permissions = permissionsPolicy();

// Google's Picker, for Google Drive for media (components/drive-picker.tsx): its script, and the frames it draws and talks through. Added per
// request, and only on a team's pages of a server that offers Drive (lib/drive-runtime.ts); no other page and no other server loads anything of Google's.
const picker = {
  script: "https://apis.google.com",
  frame: "https://docs.google.com https://drive.google.com https://content.googleapis.com",
};

// The CSP is set here, not in next.config headers (fixed at build), because connect-src names brain's origin from BRAIN_URL at run time and script-src needs a fresh nonce per request.
// 'strict-dynamic' lets the app add Google Analytics and Turnstile after consent without a nonce on those tags; Next.js puts the nonce on its own scripts from the request's CSP header.
// One image policy for every page: a public page's pictures come from brain (/v1/public/image), never from the author's host.
// `sentry` is the origin error reports go to, from the DSN in force at run time (lib/error-tracking-runtime.ts): none while error tracking is off.
const csp = (api: string, ga: boolean, nonce: string, sentry: string | null, drive: boolean, team: boolean) =>
  [
    "default-src 'self'",
    // Cloudflare Turnstile loads its script and runs its check in a frame (components/turnstile.tsx).
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' ${turnstile}${ga ? ` ${gaScript}` : ""}${drive ? ` ${picker.script}` : ""}${dev ? " 'unsafe-eval'" : ""}`,
    `frame-src ${turnstile}${drive ? ` ${picker.frame}` : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // The footer badges (components/featured-badges.tsx), then Bluesky, Facebook, Instagram, YouTube, X, Pinterest and TikTok avatars; safeAvatar in lib/connections.ts keeps to the same sources.
    // Brain serves what a post's author linked (a public page's picture, GET /v1/public/image), so the reader only ever loads it from us.
    `img-src 'self' data: ${api} https://twelve.tools https://startupfa.me https://img.turbo0.com https://shiporsleep.com https://launchstag.com https://nicklaunches.com https://auraplusplus.com https://api.useneedle.net https://submitforbacklinks.com https://found.joinvalley.co https://peerpush.com https://launchigniter.com https://huzzler.so https://www.opensourcealternatives.to https://hypestar.org/badges/support-hype-star-auto-v2.svg https://cdn.bsky.app/img/ https://*.fbcdn.net https://*.cdninstagram.com https://yt3.ggpht.com https://yt3.googleusercontent.com https://i.ytimg.com https://pbs.twimg.com https://i.pinimg.com https://*.tiktokcdn.com https://*.tiktokcdn-us.com${ga ? ` ${gaHits}` : ""}`,
    // Our own clips, and the composer's preview of a post's video: an upload from brain, or on a team's pages the https link the author gave.
    `media-src 'self' ${api}${team ? " https:" : ""}`,
    "font-src 'self'",
    `connect-src 'self' ${api}${ga ? ` ${gaHits}` : ""}${sentry ? ` ${sentry}` : ""}${dev ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

// The headers next.config.ts sets on every page, so a redirect carries them too.
function harden(res: NextResponse, policy: string) {
  res.headers.set("Content-Security-Policy", policy);
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", permissions);
  res.headers.set("Strict-Transport-Security", "max-age=31536000");
  return res;
}

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  // A fresh, unguessable value for each request; base64 keeps it a single CSP token.
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const sentry = ingestOrigin(await runtimeBrowserDsn());
  // Only a team's pages hold the composer, so only they ask brain whether Drive is offered.
  const teamPage = path.startsWith("/t/");
  const drive = teamPage && (await brainOffersDrive());
  const policy = () => csp(new URL(brainUrl()).origin, gaId() !== null, nonce, sentry, drive, teamPage);

  // A self-hosted install (lib/edition.ts) has no marketing site: `/` is the sign-in page (which sends a signed-in visitor on to the app), the
  // pages that sell the hosted service are a 404, and its own robots.txt, sitemap.xml and llms.txt name only what it serves. Cloud skips all of it.
  const host = req.headers.get("host");
  if (editionOf({ host, setting: process.env[EDITION_ENV], hint: req.headers.get(EDITION_HEADER) }) === "self-hosted") {
    // Railway's health check asks for `/` and wants a 200: it gets the home page as it is, never a redirect.
    if (path === "/" && !isHealthcheckHost(host)) {
      const res = NextResponse.redirect(new URL(FRONT_DOOR, req.url), 307);
      // Never kept: the same address is the landing page again the day the install is set to Cloud's edition.
      res.headers.set("Cache-Control", "no-store");
      return harden(res, policy());
    }
    if (hiddenOnSelfHost(path)) {
      const res = NextResponse.rewrite(new URL("/_not-found", req.url));
      res.headers.set("Cache-Control", "no-store");
      return harden(res, policy());
    }
    const file = path === "/robots.txt" ? selfHostRobots : path === "/sitemap.xml" ? selfHostSitemap : path === "/llms.txt" ? selfHostLlms : null;
    if (file) {
      const type = path === "/sitemap.xml" ? "application/xml" : "text/plain";
      return harden(new NextResponse(file(originOf(req.headers, req.nextUrl.origin)), { headers: { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "public, max-age=3600" } }), policy());
    }
  }

  // POST /oauth/authorize is brain's (the consent form); GET is web's page. Only with the one-address setup (lib/brain-proxy.ts).
  if (path === "/oauth/authorize" && req.method === "POST" && brainProxyTarget()) {
    return NextResponse.rewrite(new URL(`${PROXY_PREFIX}${path}${req.nextUrl.search}`, req.url));
  }

  // /t/<address that a team gave up>/...: a permanent redirect to the team's address now, keeping the path and the query.
  const team = splitTeamPath(path)[0];
  if (team) {
    const address = await retiredAddress(team, brainUrl());
    if (address) {
      const to = req.nextUrl.clone();
      to.pathname = retiredRedirect(path, address);
      const res = NextResponse.redirect(to, 308);
      // Never kept by a browser: a team that takes its old address back would otherwise send that browser round in a circle.
      res.headers.set("Cache-Control", "no-store");
      return harden(res, policy());
    }
  }

  // /ai-agents/<slug that is not an agent>: a real 404, decided before the page renders for the same reason as /wall.
  if (path.startsWith("/ai-agents/")) {
    const slug = path.slice("/ai-agents/".length).replace(/\/+$/, "");
    if (!aiAgent(slug)) {
      const res = NextResponse.rewrite(new URL("/_not-found", req.url));
      res.headers.set("Cache-Control", "no-store");
      return harden(res, policy());
    }
  }

  // /wall/<address that is no team's or was taken down>: a real 404. It has to be decided here,
  // before the page renders: under Cache Components the page's own notFound() arrives after the
  // shell, and its 200 status has already been sent. The site's not-found page carries the words.
  if (path.startsWith("/wall/")) {
    const address = path.slice("/wall/".length).replace(/\/+$/, "");
    if (!(await wallExists(address, brainUrl()))) {
      const requestHeaders = new Headers(req.headers);
      // The site's not-found page says which address is missing (app/not-found.tsx).
      requestHeaders.set("x-wall-missing", "1");
      const res = NextResponse.rewrite(new URL("/_not-found", req.url), { request: { headers: requestHeaders } });
      // Not kept: a team that makes its wall public soon is found on the next visit.
      res.headers.set("Cache-Control", "no-store");
      return harden(res, policy());
    }
  }

  // /l/<handle that is no page's or is off>: the same, for a link in bio page. A handle renamed lately goes to its new
  // address for good; a link already shared never leads to someone else's page.
  if (path.startsWith("/l/")) {
    const handle = path.slice("/l/".length).replace(/\/+$/, "");
    // A short link (/l/<code>) is asked first: only text shaped like a code, which no handle is, since a
    // handle is lower case and a code has a capital. brain counts the click from the visitor's user agent, which goes
    // on only for a person's GET, never a HEAD or a load ahead. A code brain does not know falls through to the handle.
    if (isShortCode(handle)) {
      const link = await resolveShortLink(handle, brainUrl(), isVisit(req.method, req.headers) ? req.headers.get("user-agent") : null);
      if (link !== "none") {
        // An answer that is not a destination is a page saying so, never a guess at where to go.
        let res: NextResponse;
        if (typeof link === "string") {
          const { html, status } = shortLinkPage(link);
          res = new NextResponse(html, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
        } else res = NextResponse.redirect(link.to, 302);
        // Never kept and never indexed: the next visit is asked and counted again, and a link switched off stops at once.
        res.headers.set("Cache-Control", "no-store");
        res.headers.set("X-Robots-Tag", "noindex, nofollow");
        return harden(res, policy());
      }
    }
    const page = await bioPage(handle, brainUrl());
    if (page.to) {
      const to = req.nextUrl.clone();
      to.pathname = `/l/${page.to}`;
      const res = NextResponse.redirect(to, 307);
      res.headers.set("Cache-Control", "no-store");
      return harden(res, policy());
    }
    if (!page.exists) {
      const requestHeaders = new Headers(req.headers);
      requestHeaders.set("x-bio-missing", "1");
      const res = NextResponse.rewrite(new URL("/_not-found", req.url), { request: { headers: requestHeaders } });
      res.headers.set("Cache-Control", "no-store");
      return harden(res, policy());
    }
  }

  // Old addresses (lib/team-path.ts): they moved out of next.config.ts so their redirects carry the same headers as a page.
  const legacy = legacyRedirect(path);
  if (legacy) {
    const to = req.nextUrl.clone();
    to.pathname = legacy.to;
    return harden(NextResponse.redirect(to, legacy.permanent ? 308 : 307), policy());
  }

  const requestHeaders = new Headers(req.headers);
  const value = policy();
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", value);
  const res = harden(NextResponse.next({ request: { headers: requestHeaders } }), value);
  // A client's review page (app/r/[token]): the token in the address is the whole secret, so the page is never kept, indexed or sent on as a referrer.
  if (path.startsWith("/r/")) {
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    res.headers.set("Referrer-Policy", "no-referrer");
  }
  return res;
}

// Brain's paths (lib/brain-proxy.ts) are left out, so an upload on its way to brain never passes through here (the limit on a
// body held for this function is 10 MB). A test keeps this list equal to BRAIN_PREFIXES and BRAIN_EXACT.
export const config = {
  matcher:
    "/((?!_next/static|_next/image|v1(?:/|$)|auth(?:/|$)|mcp(?:/|$)|connect(?:/|$)|webhooks(?:/|$)|media(?:/|$)|pictures(?:/|$)|review-login(?:/|$)|oauth/clients(?:/|$)|openapi\\.json$|oauth/register$|oauth/token$|connections/[^/]+/redirect$|\\.well-known/oauth-authorization-server$|\\.well-known/oauth-protected-resource(?:/mcp)?$).*)",
};
