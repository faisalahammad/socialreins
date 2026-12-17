import { headers } from "next/headers";
import { isSelfHosted } from "@/lib/edition-server";

// One structured data block. The payload is built in lib/seo.ts from real page data; the < escape keeps
// a string in it from closing the script tag early. The CSP nonce comes from proxy.ts, like every other
// inline script the app renders.
// A self-hosted install renders none: the blocks name socialreins.com, its organization and its pages, which are Cloud's, not that install's.
export async function JsonLd({ data }: { data: object }) {
  if (await isSelfHosted()) return null;
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
