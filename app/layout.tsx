import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { headers } from "next/headers";
import Script from "next/script";
import { Suspense } from "react";
import { Analytics } from "@/components/analytics";
import { ConsentBanner } from "@/components/consent-banner";
import { JsonLd } from "@/components/json-ld";
import { Pwa } from "@/components/pwa";
import { RouteFocus } from "@/components/route-focus";
import { SourceCapture } from "@/components/source-capture";
import { currentOrigin, isSelfHosted } from "@/lib/edition-server";
import { organizationSchema, SITE_URL, softwareApplicationSchema, websiteSchema } from "@/lib/seo";
import { Bricolage_Grotesque, Geist } from "next/font/google";
import "./globals.css";

// preload: false on both fonts: this app injects the font preloads after hydration (the root layout reads
// headers(), so every page streams), by which time the render-blocking stylesheet's @font-face rules have
// already started the font loads, and the late preloads only drew "unused preload" warnings in production.
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", preload: false });
const body = Geist({ subsets: ["latin"], variable: "--font-geist", preload: false });

// Bump this once whenever app/favicon.ico, app/icon.svg or app/apple-icon.png changes.
const ICONS_VERSION = "2026-12-11";

const base: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "SocialReins: open-source social media manager",
  description:
    "Open-source social media manager for Facebook, Instagram, Threads, LinkedIn, Bluesky, X, TikTok, YouTube and Pinterest. Self-host it free; Cloud by invitation.",
  // iOS home-screen app; the icon is app/apple-icon.png. "default" keeps the page below the status bar.
  appleWebApp: { capable: true, title: "SocialReins", statusBarStyle: "default" },
  // The files in app/ are still the source, but naming them here with one version gives every page a single, clean
  // icon URL: Next's own file-based links carry a content hash and a deploy query, and a browser that cached the
  // landing page before the brand mark kept showing its old tab icon. Bump ICONS_VERSION when an icon changes.
  icons: {
    icon: [
      { url: `/icon.svg?${ICONS_VERSION}`, type: "image/svg+xml" },
      { url: `/favicon.ico?${ICONS_VERSION}`, sizes: "48x48", type: "image/x-icon" },
    ],
    shortcut: `/favicon.ico?${ICONS_VERSION}`,
    apple: `/apple-icon.png?${ICONS_VERSION}`,
  },
};

// Cloud's metadata as it always was. A self-hosted install resolves every canonical link and share address against its own address, so
// none of its pages names socialreins.com (lib/edition.ts).
export async function generateMetadata(): Promise<Metadata> {
  return (await isSelfHosted()) ? { ...base, metadataBase: new URL(await currentOrigin(SITE_URL)) } : base;
}

const themeScript = `try{var t=localStorage.getItem("theme");document.documentElement.dataset.theme=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light"}catch(e){}`;

// viewportFit "cover" lets the app fill a notched phone; the app shell pads for the safe area (components/app-shell.tsx).
// The two colors are the page background in light and dark; the manifest has one color only (app/manifest.ts).
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf8f6" },
    { media: "(prefers-color-scheme: dark)", color: "#121212" },
  ],
};

// Every page needs the request's nonce for the inline theme script and Next.js's own scripts, so each
// request renders on the server (proxy.ts sends it). Without the opt-out, cacheComponents refuses to
// prerender any route that reads headers().
export const instant = false;

export default async function RootLayout({ children }: { children: ReactNode }) {
  // One nonce per request, from proxy.ts. Next.js puts the same value on every script it renders; the
  // inline theme script and the beforeInteractive config.js below need it by hand.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  // `data-edition` is on a self-hosted install's pages only (Cloud's HTML stays as it was): the browser reads it where the two differ (lib/edition-client.ts).
  const selfHosted = await isSelfHosted();
  return (
    // The theme script sets data-theme before React hydrates, so React must not flag the attribute.
    <html lang="en" className={`${display.variable} ${body.variable}`} data-edition={selfHosted ? "self-hosted" : undefined} suppressHydrationWarning>
      <head>
        {/* Before paint, so the app never flashes the wrong theme (components/theme.tsx keeps it in step after). */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        {/* One block per type, the same on every page: the organization, the site, and the product with its plans. */}
        <JsonLd data={organizationSchema} />
        <JsonLd data={websiteSchema} />
        <JsonLd data={softwareApplicationSchema} />
        <Script src="/config.js" strategy="beforeInteractive" nonce={nonce} />
        {children}
        {/* After the page, so its own focus (an opened item) is in place first: see components/route-focus.tsx. */}
        <RouteFocus />
        <SourceCapture />
        <Suspense fallback={null}>
          <Analytics nonce={nonce} />
          <ConsentBanner />
        </Suspense>
        <Pwa />
      </body>
    </html>
  );
}
