import { expect, test } from "@playwright/test";

// A relative Location is read against the site's own address: a redirect to another host would show as another origin.
const where = (res: { headers(): Record<string, string> }, base: string) => new URL(res.headers().location, base);

test("/app/<page> still redirects to /<page>, keeping the rest and the query", async ({ request, baseURL }) => {
  for (const [from, to] of [
    ["/app/connections", "/connections"],
    ["/app/posts/12?status=draft", "/posts/12?status=draft"],
    ["/app/team/members", "/team/members"],
    ["/app/profile", "/profile"],
  ]) {
    const res = await request.get(from, { maxRedirects: 0 });
    expect(res.status(), from).toBe(308);
    const url = where(res, baseURL!);
    expect(url.origin).toBe(new URL(baseURL!).origin);
    expect(url.pathname + url.search).toBe(to);
  }
});

// An encoded or doubled slash after /app/ must never lead a redirect to another site.
test("/app/ followed by slashes in any form never redirects off site", async ({ request, baseURL }) => {
  for (const tail of ["%2F%2Fevil.example", "%5C%5Cevil.example", "%2Fevil.example", "/evil.example", "//evil.example", "%2f%2fevil.example%2fx", "..%2F..%2Fevil.example", "%252F%252Fevil.example", "%09%2Fevil.example"]) {
    const res = await request.get(`/app/${tail}`, { maxRedirects: 0 });
    const location = res.headers().location;
    if (location) expect(where(res, baseURL!).origin, `${tail} -> ${location}`).toBe(new URL(baseURL!).origin);
    // Nothing the browser would read as a protocol-relative address either.
    if (location) expect(location, tail).not.toMatch(/^[/\\]{2}/);
  }
});

test("pages and redirects carry a Permissions-Policy that turns off the camera, microphone, location and payment", async ({ request }) => {
  const page = await request.get("/pricing");
  expect(page.headers()["permissions-policy"]).toBe("camera=(), microphone=(), geolocation=(), payment=(), publickey-credentials-get=(self), publickey-credentials-create=(self), clipboard-write=(self)");
  const redirect = await request.get("/app/connections", { maxRedirects: 0 });
  expect(redirect.headers()["permissions-policy"]).toBe(page.headers()["permissions-policy"]);
  expect(redirect.headers()["x-content-type-options"]).toBe("nosniff");
  expect(redirect.headers()["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(redirect.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
});

// The pages that folded into another when the sidebar got lean: old links, bookmarks and mails still land.
test("a page that folded into another redirects to its new place, keeping the rest and the query", async ({ request, baseURL }) => {
  for (const [from, to] of [
    ["/queue?set=s1", "/t/_/calendar/slots?set=s1"],
    ["/feeds", "/t/_/library/feeds"],
    ["/api-tokens?from=mail", "/t/_/team/tokens?from=mail"],
    ["/settings", "/t/_/team/tokens"],
    ["/t/acme22/queue?x=1", "/t/acme22/calendar/slots?x=1"],
    ["/t/acme22/feeds", "/t/acme22/library/feeds"],
    ["/t/acme22/api-tokens", "/t/acme22/team/tokens"],
    ["/t/acme22/settings?x=1", "/t/acme22/team/tokens?x=1"],
  ]) {
    const res = await request.get(from, { maxRedirects: 0 });
    expect(res.status(), from).toBe(307);
    const url = where(res, baseURL!);
    expect(url.origin, from).toBe(new URL(baseURL!).origin);
    expect(url.pathname + url.search, from).toBe(to);
  }
});

// The pages behind More kept their addresses: the old short ones still reach the team's, query and all,
// so task reminder mails (/t/<code>/tasks) and the rest land as before.
test("the pages behind More keep their addresses and their old short ones", async ({ request, baseURL }) => {
  for (const [from, to] of [
    ["/tasks?status=open&assignee=me", "/t/_/tasks?status=open&assignee=me"],
    ["/testimonials", "/t/_/testimonials"],
    ["/contacts?tag=vip&contact=k1", "/t/_/contacts?tag=vip&contact=k1"],
    ["/broadcasts/b-draft?edit=1", "/t/_/broadcasts/b-draft?edit=1"],
    ["/newsletters/new", "/t/_/newsletters/new"],
  ]) {
    const res = await request.get(from, { maxRedirects: 0 });
    expect(res.status(), from).toBe(307);
    const url = where(res, baseURL!);
    expect(url.pathname + url.search, from).toBe(to);
  }
  for (const kept of ["/t/acme22/tasks", "/t/acme22/testimonials", "/t/acme22/contacts", "/t/acme22/broadcasts", "/t/acme22/newsletters"]) {
    const res = await request.get(kept, { maxRedirects: 0 });
    expect(res.status(), kept).toBe(200);
  }
});
