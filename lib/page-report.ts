import { apiUrl, captchaError, type Captcha } from "@/lib/waitlist";

const TIMEOUT_MS = 10_000;

export const REPORT_REASONS = [
  { value: "phishing", label: "Phishing or a scam" },
  { value: "spam", label: "Spam" },
  { value: "illegal", label: "Illegal content" },
  { value: "other", label: "Something else" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["value"];
export type ReportResult = "ok" | "invalid" | "gone" | "rate_limited" | "timeout" | "error" | Captcha;

type Report = { reason: ReportReason; message?: string; email: string; token?: string | null };

// A public report: brain stores it and mails the operators. 404 means the page or wall is no
// longer public (a taken-down wall answers 404 too).
async function send(path: string, report: Report): Promise<ReportResult> {
  try {
    const message = report.message?.trim() ?? "";
    const res = await fetch(`${apiUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reason: report.reason,
        ...(message && { message }),
        ...(report.email.trim() && { email: report.email.trim() }),
        ...(report.token && { turnstile_token: report.token }),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) return "ok";
    if (res.status === 404) return "gone";
    if (res.status === 429) return "rate_limited";
    if (res.status === 422 || res.status === 503) {
      const captcha = await captchaError(res);
      if (captcha) return captcha;
      return res.status === 422 ? "invalid" : "error";
    }
    return "error";
  } catch (e) {
    return e instanceof DOMException && e.name === "TimeoutError" ? "timeout" : "error";
  }
}

// "Report this page": 404 means the page is no longer public.
export const reportPage = (code: string, report: Report) =>
  send(`/v1/public/pages/${encodeURIComponent(code)}/report`, report);

// "Report this wall": the same form for a team's wall at /wall/<team>.
export const reportWall = (team: string, report: Report) =>
  send(`/v1/public/testimonials/${encodeURIComponent(team)}/report`, report);

// "Report this page" on a link in bio page at /l/<handle>.
export const reportBio = (handle: string, report: Report) =>
  send(`/v1/public/bio/${encodeURIComponent(handle)}/report`, report);
