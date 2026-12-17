import { headers } from "next/headers";
import { EDITION_ENV, EDITION_HEADER, editionOf, originOf, type Edition } from "@/lib/edition";

// The edition of the request being rendered (lib/edition.ts), for server components and route handlers. It reads the same request headers
// proxy.ts reads, so the two always agree.
export async function currentEdition(): Promise<Edition> {
  const h = await headers();
  return editionOf({ host: h.get("host"), setting: process.env[EDITION_ENV], hint: h.get(EDITION_HEADER) });
}

export const isSelfHosted = async () => (await currentEdition()) === "self-hosted";

/** The address the visitor used, or `fallback` when the request does not name a usable one. */
export async function currentOrigin(fallback: string): Promise<string> {
  return originOf(await headers(), fallback);
}
