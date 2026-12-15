import { dsnOf, sentryOptions } from "@/lib/error-tracking";

// "Send a test error", the browser's half (the admin page): sends one clearly marked error to `dsn` with a client of its own, so it works
// before the page is reloaded with the new address, and says whether Sentry's server took it. The client is thrown away afterwards; the
// page's own error tracking is not touched.
export type BrowserTest =
  | { ok: true; eventId: string }
  // "off": no usable address. "blocked": the request never got an answer (an ad blocker, the page's security policy, no network).
  // "refused": Sentry answered with `status` (a wrong key or project is 401 or 403, a full quota 429).
  | { ok: false; reason: "off" | "blocked" | "refused"; status?: number };

const WAIT_MS = 8000;

export async function sendBrowserTestError(dsn: string | null | undefined, release = process.env.NEXT_PUBLIC_COMMIT): Promise<BrowserTest> {
  const checked = dsnOf(dsn);
  if (!checked) return { ok: false, reason: "off" };
  try {
    const { BrowserClient, defaultStackParser, makeFetchTransport } = await import("@sentry/nextjs");
    const client = new BrowserClient({ ...sentryOptions(checked, release), transport: makeFetchTransport, stackParser: defaultStackParser, integrations: [] });
    let status: number | undefined;
    client.on("afterSendEvent", (_event, response) => {
      status = response && typeof response === "object" && "statusCode" in response ? response.statusCode : undefined;
    });
    client.init();
    const eventId = client.captureException(new Error("SocialReins test error (browser). An admin pressed Send a test error; nothing is wrong."));
    await client.flush(WAIT_MS);
    await client.close(1000);
    if (status === undefined) return { ok: false, reason: "blocked" };
    return status >= 200 && status < 300 ? { ok: true, eventId } : { ok: false, reason: "refused", status };
  } catch {
    return { ok: false, reason: "blocked" };
  }
}
