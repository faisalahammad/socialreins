// Which kind of install this server is: SocialReins Cloud (socialreins.com) or a self-hosted one. The one signal is the address the
// visitor reached the site on. Cloud answers on socialreins.com (and its subdomains), a self-hosted install never can, so every
// install that is not on that domain is self-hosted without anyone setting anything. Nothing here asks brain, so a brain that is
// down cannot flip a page between the two.
//
// SOCIALREINS_EDITION (`cloud` or `self-hosted`) overrides the address. It is for places the address says nothing about: a developer's
// localhost working on the marketing pages, the end-to-end tests, a preview deploy of Cloud. Nothing else sets it.
//
// Pure functions only (no headers, no process.env), so the rules are tested one by one: tests/unit/edition.test.ts.

export type Edition = "cloud" | "self-hosted";

export const EDITION_ENV = "SOCIALREINS_EDITION";

// A request header the server sets on its own calls to itself (lib/doc-markdown.ts reads each docs page from this server's own port), so
// the page it reads is the same edition as the visitor's. It counts only when the request came to a loopback address, which no outside
// visitor can reach a server on.
export const EDITION_HEADER = "x-edition";

const parse = (value: string | null | undefined): Edition | null => (value === "cloud" || value === "self-hosted" ? value : null);

/** The host of a Host header: lower case, without the port or a trailing dot. */
export const hostOf = (host: string | null | undefined) => (host ?? "").trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");

export const isLoopbackHost = (host: string | null | undefined) => ["localhost", "127.0.0.1", "[::1]"].includes(hostOf(host));

/** Cloud's own address: socialreins.com and its subdomains (the same rule as components/legal-links.tsx's isHostedSite). */
export const isCloudHost = (host: string | null | undefined) => {
  const h = hostOf(host);
  return h === "socialreins.com" || h.endsWith(".socialreins.com");
};

/** Railway's health check asks for `/` under this host and wants a 200, so the home page is answered as it is, never redirected. */
export const isHealthcheckHost = (host: string | null | undefined) => hostOf(host) === "healthcheck.railway.app";

export function editionOf({ host, setting, hint }: { host: string | null | undefined; setting?: string | null; hint?: string | null }): Edition {
  const chosen = parse(setting?.trim());
  if (chosen) return chosen;
  const carried = isLoopbackHost(host) ? parse(hint) : null;
  if (carried) return carried;
  return isCloudHost(host) ? "cloud" : "self-hosted";
}

// The pages that sell or describe the hosted service and the SocialReins website. A self-hosted install does not serve them (a 404),
// so its visitors see the sign-in page, the app, the docs and the operator's own legal pages. Each entry is a first path segment and
// stands for the page and everything under it. tests/unit/edition.test.ts holds this list and `selfHostedRoutes` to every route of app/,
// so a new page has to be put on one side or the other.
export const marketingRoutes = [
  "/ai-agents",
  "/app-status",
  "/bluesky",
  "/changelog",
  "/compare",
  "/facebook",
  "/features",
  "/guides",
  "/instagram",
  "/linkedin",
  "/pinterest",
  "/post-types",
  "/pricing",
  "/socials",
  "/threads",
  "/tiktok",
  "/tools",
  "/x",
  "/youtube",
] as const;

// Every other first path segment of app/, served on both editions. A bare `/` is not here: Cloud serves its landing page, a self-hosted
// install redirects it to the sign-in page (proxy.ts).
export const selfHostedRoutes = [
  "/admin",
  "/brain-proxy",
  "/config.js",
  "/contact",
  "/data-deletion",
  "/docs",
  "/indexnow.txt",
  "/invitations",
  "/l",
  "/llms-full.txt",
  "/llms.txt",
  "/login",
  "/manifest.webmanifest",
  "/newsletter",
  "/oauth",
  "/opengraph-image.png",
  "/p",
  "/privacy",
  "/profile",
  "/r",
  "/robots.txt",
  "/security",
  "/signup",
  "/sitemap.xml",
  "/status",
  "/t",
  "/terms",
  "/twitter-image.png",
  "/version",
  "/waitlist",
  "/wall",
  "/welcome",
] as const;

const under = (path: string, route: string) => path === route || path.startsWith(`${route}/`);

/** Whether a self-hosted install answers 404 for this path. */
export const hiddenOnSelfHost = (path: string) => marketingRoutes.some((r) => under(path, r));

/** Whether a self-hosted install lists this page (sitemap, llms.txt): served, and not the bare `/` it redirects. */
export const listedOnSelfHost = (path: string) => path !== "/" && !hiddenOnSelfHost(path);

/** Where a self-hosted install sends `/`: the sign-in page, which sends a visitor who is already signed in on to the app (components/login-form.tsx). */
export const FRONT_DOOR = "/login?door=1";

/** The address the visitor used, for the files a self-hosted install makes for itself (sitemap, llms.txt): its own, never socialreins.com. */
export function originOf(headers: { get(name: string): string | null }, fallback: string): string {
  const host = (headers.get("host") ?? "").trim();
  if (!/^[a-z0-9.\-[\]:]+$/i.test(host) || host === "") return fallback;
  const proto = (headers.get("x-forwarded-proto") ?? "").split(",")[0].trim().toLowerCase();
  return `${proto === "http" || proto === "https" ? proto : isLoopbackHost(host) ? "http" : "https"}://${host}`;
}
