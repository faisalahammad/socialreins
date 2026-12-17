import { robotsFor } from "@/app/robots";
import { listedOnSelfHost } from "@/lib/edition";
import { llmsTxt, sitemapEntries } from "@/lib/seo";

// robots.txt, sitemap.xml and llms.txt of a self-hosted install. proxy.ts answers the three itself, from the address the visitor used:
// the files of app/ are Cloud's (they name socialreins.com and every marketing page), and a self-hosted install does not serve those pages.

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

export function selfHostRobots(origin: string): string {
  const robots = robotsFor(`${origin}/sitemap.xml`);
  const rules = Array.isArray(robots.rules) ? robots.rules : [robots.rules];
  const lines = rules.flatMap((r) => {
    const agents = Array.isArray(r.userAgent) ? r.userAgent : [r.userAgent ?? "*"];
    const list = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
    return [...agents.map((a) => `User-Agent: ${a}`), ...list(r.allow).map((p) => `Allow: ${p}`), ...list(r.disallow).map((p) => `Disallow: ${p}`), ""];
  });
  return [...lines, `Sitemap: ${robots.sitemap}`, ""].join("\n");
}

export function selfHostSitemap(origin: string): string {
  const urls = sitemapEntries(origin, listedOnSelfHost).map((e) => {
    const modified = e.lastModified ? `<lastmod>${new Date(e.lastModified).toISOString().slice(0, 10)}</lastmod>` : "";
    return `<url><loc>${escape(e.url)}</loc>${modified}<changefreq>${e.changeFrequency}</changefreq><priority>${e.priority}</priority></url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

export const selfHostLlms = (origin: string) => llmsTxt(origin, listedOnSelfHost);
