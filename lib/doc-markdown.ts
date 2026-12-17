import TurndownService from "turndown";
import { EDITION_HEADER, type Edition } from "@/lib/edition";
import { SITE_URL, seoPages } from "@/lib/seo";

// Every docs page also exists as plain Markdown, at its own address plus ".md" (/docs/cloud/inbox.md, /docs.md for the index),
// for AI agents and for anyone who wants to paste a page into a chat. The Markdown is made from the page's own HTML, so the two
// cannot drift apart: app/docs/md/[...path]/route.ts reads the page and this file turns its <main> into Markdown.

/** The docs pages that have a Markdown twin: the ones in the SEO table under /docs. */
export const docPages = () => seoPages.map((p) => p.path).filter((p) => p === "/docs" || p.startsWith("/docs/"));

/** The Markdown address of a docs page. */
export const markdownPath = (path: string) => (path === "/docs" ? "/docs.md" : `${path}.md`);

/** The page a `/docs/md/<segments>` route stands for, or null when it is not a docs page. */
export function pageOfSegments(segments: string[]): string | null {
  const path = segments.length === 1 && segments[0] === "index" ? "/docs" : `/docs/${segments.join("/")}`;
  return docPages().includes(path) ? path : null;
}

function service(site: string): TurndownService {
  const td = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced", bulletListMarker: "-", emDelimiter: "*", hr: "---" });
  // The page chrome and anything that only works in a browser.
  td.remove(["header", "footer", "aside", "script", "style", "button", "form", "noscript", "template"]);
  td.addRule("svg", { filter: (n) => n.nodeName.toLowerCase() === "svg", replacement: () => "" });
  td.addRule("no-md", { filter: (n) => n.nodeType === 1 && (n as Element).hasAttribute("data-no-md"), replacement: () => "" });
  td.addRule("sr-only", { filter: (n) => n.nodeType === 1 && /(^|\s)sr-only(\s|$)/.test((n as Element).getAttribute("class") ?? "") && !/\w/.test((n as Element).textContent ?? ""), replacement: () => "" });
  // A link on the site goes to the Markdown twin when it is a docs page, so an agent keeps reading Markdown.
  td.addRule("site-link", {
    filter: (n) => n.nodeName === "A" && !!(n as Element).getAttribute("href"),
    replacement: (content, n) => {
      const text = content.trim();
      if (!text) return "";
      const raw = (n as Element).getAttribute("href")!;
      if (raw.startsWith("#") || /^(mailto:|tel:)/.test(raw)) return raw.startsWith("#") ? text : `[${text}](${raw})`;
      let url: URL;
      try {
        url = new URL(raw, site);
      } catch {
        return text;
      }
      const own = url.origin === site;
      const href = own && docPages().includes(url.pathname.replace(/\/$/, "") || "/") ? `${site}${markdownPath(url.pathname.replace(/\/$/, ""))}${url.hash}` : own ? `${site}${url.pathname}${url.search}${url.hash}` : url.href;
      return `[${text}](${href})`;
    },
  });
  // A table becomes a GitHub-style table: the header row from <th> (or the first row), then the rest.
  td.addRule("table", {
    filter: "table",
    replacement: (_content, n) => {
      const rows = Array.from((n as Element).querySelectorAll("tr")).map((tr) =>
        Array.from(tr.children).map((c) => (c.textContent ?? "").replace(/\s+/g, " ").replace(/\|/g, "\\|").trim()),
      );
      if (rows.length === 0) return "";
      const width = Math.max(...rows.map((r) => r.length));
      const pad = (r: string[]) => [...r, ...Array(width - r.length).fill("")];
      const line = (r: string[]) => `| ${pad(r).join(" | ")} |`;
      return `\n\n${line(rows[0])}\n| ${Array(width).fill("---").join(" | ")} |\n${rows.slice(1).map(line).join("\n")}\n\n`;
    },
  });
  return td;
}

/** The Markdown of a docs page from its HTML: the `<main>` without the header, footer and sidebar, under a note saying where it came from. */
// `site` is the address the page is served on: socialreins.com for Cloud, a self-hosted install's own address for that install.
export function htmlToMarkdown(html: string, path: string, site: string = SITE_URL): string | null {
  const main = /<main[\s\S]*<\/main>/.exec(html)?.[0];
  if (!main) return null;
  const body = service(site).turndown(main).replace(/\n{3,}/g, "\n\n").trim();
  const url = `${site}${path}`;
  return `> Markdown version of ${url}, made for AI agents. All pages: ${site}/llms.txt\n\n${body}\n`;
}

/** A docs page read from this server's own port (never from a host a request names) and turned into Markdown; null when it cannot be read. */
// `edition` and `site` are the caller's (lib/edition.ts): the call goes to this server's own loopback address, so the edition rides in a
// header that only counts there, and the page comes back as the visitor's edition would see it.
export async function readDocMarkdown(page: string, edition: Edition = "cloud", site: string = SITE_URL): Promise<string | null> {
  const res = await fetch(`http://127.0.0.1:${process.env.PORT ?? "3000"}${page}`, { headers: { Accept: "text/html", [EDITION_HEADER]: edition }, cache: "no-store", signal: AbortSignal.timeout(20_000) }).catch(() => null);
  return res?.ok ? htmlToMarkdown(await res.text(), page, site) : null;
}
