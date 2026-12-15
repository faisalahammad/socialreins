import type { NextConfig } from "next";
import { brainRewrites } from "./lib/brain-proxy";
import { permissionsPolicy } from "./lib/security";

const nextConfig: NextConfig = {
  output: "standalone",
  // AGENTS.md is hand-written; the generated Next.js block contains em dashes.
  agentRules: false,
  // `next dev` and `next build` would otherwise append an "upgrade reminders" block to AGENTS.md (a changed file nobody
  // meant to touch, in every contributor's working tree).
  experimental: { agentUpgrade: false },
  // brain/ is the Rust API submodule: never part of the web build or its standalone output.
  outputFileTracingExcludes: { "*": ["brain/**"] },
  cacheComponents: true,
  // Railway builds with the commit in RAILWAY_GIT_COMMIT_SHA (the Dockerfile passes it on). A tab left open across a
  // deploy then reloads on its next navigation instead of asking for chunks the new build removed; unset (a local or
  // self-hosted build), nothing changes.
  deploymentId: process.env.RAILWAY_GIT_COMMIT_SHA || undefined,
  partialPrefetching: true,
  // The browser's error reports say which build they came from; it has no other way to read the commit.
  env: { NEXT_PUBLIC_COMMIT: process.env.RAILWAY_GIT_COMMIT_SHA ?? "" },
  // The app moved off /app, then under /t/<team code>/ (lib/team-path.ts). The redirects live in proxy.ts, since
  // next.config.ts redirects answer before the headers below are added.
  headers: async () => [
    {
      source: "/:path*",
      // Content-Security-Policy is set in proxy.ts.
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: permissionsPolicy() },
        // Browsers ignore this over plain http, so a local or http-only install is unaffected.
        // Once seen over https it holds for the hostname on every port for a year.
        // No includeSubDomains: a self-hoster's other subdomains are not ours to decide for.
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
      ],
    },
  ],
  // A docs page as Markdown, for AI agents and the Copy page menu: /docs/cloud/inbox.md and /docs.md (app/docs/md).
  rewrites: async () => [
    { source: "/docs.md", destination: "/docs/md/index" },
    { source: "/docs/:path(.+)\\.md", destination: "/docs/md/:path" },
    // Brain's paths on this address, for an install that sets BRAIN_PROXY_URL (lib/brain-proxy.ts); without it the route answers 404.
    ...brainRewrites(),
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
