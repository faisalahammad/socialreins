import { connection } from "next/server";
import { brainUrl } from "@/lib/brain-url";
import { runtimeBrowserDsn } from "@/lib/error-tracking-runtime";
import { gaId } from "@/lib/ga";
import { statusUrl } from "@/lib/status";

// Hands brain's URL (and the GA4 id, the status page and the error tracking DSN, each null when unset) to the browser at request time; the root layout loads this before any app code.
export async function GET() {
  await connection();
  return new Response(`window.__BRAIN_URL = ${JSON.stringify(brainUrl())};\nwindow.__GA_ID = ${JSON.stringify(gaId())};\nwindow.__STATUS_URL = ${JSON.stringify(statusUrl())};\nwindow.__SENTRY_DSN = ${JSON.stringify(await runtimeBrowserDsn())};\n`, {
    headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store" },
  });
}
