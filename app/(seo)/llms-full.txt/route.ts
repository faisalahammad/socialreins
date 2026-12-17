import { docPages, markdownPath, readDocMarkdown } from "@/lib/doc-markdown";
import { currentEdition, currentOrigin } from "@/lib/edition-server";
import { SITE_NAME, SITE_URL } from "@/lib/seo";

// /llms-full.txt: every docs page as Markdown in one file, for an agent that wants the whole manual in one read.
// Each page comes from the same code as its own ".md" address (lib/doc-markdown.ts), so the two never differ. A page that
// cannot be read right now is left out and listed at the top, so a partial file says so.
export async function GET() {
  // A self-hosted install names its own address, and its pages are read as its own visitors see them (lib/edition.ts).
  const edition = await currentEdition();
  const site = edition === "cloud" ? SITE_URL : await currentOrigin(SITE_URL);
  const pages = docPages();
  const read: (string | null)[] = new Array(pages.length).fill(null);
  let next = 0;
  // Four at a time: the pages render on this same server.
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < pages.length) {
        const i = next++;
        read[i] = await readDocMarkdown(pages[i], edition, site);
      }
    }),
  );
  const missing = pages.filter((_, i) => !read[i]);
  const body = pages.flatMap((page, i) => (read[i] ? [`<!-- ${site}${markdownPath(page)} -->`, "", read[i]!.replace(/^> Markdown version of .*\n\n/, "").trim(), "", "---", ""] : []));
  const text = [
    `# ${SITE_NAME} docs`,
    "",
    `> All ${SITE_NAME} docs pages in one file, as Markdown. Each page is also at its own address plus \`.md\`; the list is at ${site}/llms.txt.`,
    ...(missing.length ? ["", `Not included right now (try again in a minute): ${missing.map((p) => `${site}${markdownPath(p)}`).join(", ")}`] : []),
    "",
    "---",
    "",
    ...body,
  ].join("\n");
  return new Response(text, {
    // A partial file must not stay cached for long.
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": missing.length ? "no-store" : "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400", "X-Robots-Tag": "noindex" },
  });
}
