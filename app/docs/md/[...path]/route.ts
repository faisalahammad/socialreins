import { pageOfSegments, readDocMarkdown } from "@/lib/doc-markdown";
import { currentEdition, currentOrigin } from "@/lib/edition-server";
import { SITE_URL } from "@/lib/seo";

// /docs/<page>.md (and /docs.md): a docs page as Markdown, for AI agents and for the Copy page menu. next.config.ts rewrites
// the ".md" address here. The page is read from this server's own port, never from a host the request names, then turned into
// Markdown by lib/doc-markdown.ts, so the Markdown is always what the page says.
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const page = pageOfSegments((await params).path);
  if (!page) return new Response("Not found\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const edition = await currentEdition();
  const site = edition === "cloud" ? SITE_URL : await currentOrigin(SITE_URL);
  const markdown = await readDocMarkdown(page, edition, site);
  if (!markdown) return new Response("This page could not be read right now. Try again in a minute.\n", { status: 502, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(markdown, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      "X-Robots-Tag": "noindex",
      // Cloud's page is the canonical one; a self-hosted install's copy names none.
      ...(edition === "cloud" ? { Link: `<${SITE_URL}${page}>; rel="canonical"` } : {}),
    },
  });
}
