import { afterEach, describe, expect, it, vi } from "vitest";
import { answerReview, commentReview, readReview, reviewSummary, reviewUrl, tokenShape, unlockReview } from "@/lib/review";

const token = "ab12".repeat(16);
const reply = (status: number, body?: unknown) =>
  vi.fn(async () => (body === undefined ? new Response(null, { status }) : Response.json(body, { status })));
const call = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls[0] as unknown as [string, RequestInit];

afterEach(() => vi.unstubAllGlobals());

describe("client review links", () => {
  it("only asks brain about a token of the shape brain makes", () => {
    expect(tokenShape.test("a1".repeat(32))).toBe(true);
    expect(tokenShape.test("A1".repeat(32))).toBe(false);
    expect(tokenShape.test("a1".repeat(31))).toBe(false);
    expect(tokenShape.test("../".repeat(22))).toBe(false);
    expect(tokenShape.test("")).toBe(false);
  });
  it("words the counts of a link", () => {
    expect(reviewSummary({ posts: 4, approved: 2, changes: 1 })).toBe("2 approved, 1 asked for changes, 1 waiting");
    expect(reviewSummary({ posts: 2, approved: 0, changes: 0 })).toBe("2 waiting");
    expect(reviewSummary({ posts: 0, approved: 0, changes: 0 })).toBe("No posts");
  });
  it("builds the address from the site's own origin", () => {
    expect(reviewUrl("https://socialreins.com", "ab")).toBe("https://socialreins.com/r/ab");
  });
  it("reads a locked link, unlocks it and sends the unlock token on reads and answers", async () => {
    let fetch = reply(401, { error: "password_required" });
    vi.stubGlobal("fetch", fetch);
    expect(await readReview(token)).toBe("password_required");
    fetch = reply(200, { name: "June", expires_at: "2026-12-25T00:00:00Z", posts: [] });
    vi.stubGlobal("fetch", fetch);
    expect(await readReview(token, "unlock-token")).toMatchObject({ page: { name: "June" } });
    expect(call(fetch)[1].headers).toMatchObject({ "X-Review-Unlock": "unlock-token" });
    fetch = reply(401, { error: "wrong_password" });
    vi.stubGlobal("fetch", fetch);
    expect(await unlockReview(token, "nope")).toBe("wrong_password");
    expect(JSON.parse(call(fetch)[1].body as string)).toEqual({ password: "nope" });
    fetch = reply(200, { unlock: "unlock-token" });
    vi.stubGlobal("fetch", fetch);
    expect(await unlockReview(token, "secret-pass")).toEqual({ unlock: "unlock-token" });
    fetch = reply(401, { error: "password_required" });
    vi.stubGlobal("fetch", fetch);
    expect(await answerReview(token, "item", { decision: "approved", version: "v", comment: "" }, "unlock-token")).toBe("password_required");
    expect(call(fetch)[1].headers).toMatchObject({ "X-Review-Unlock": "unlock-token" });
  });
  it("sends a comment without an answer", async () => {
    let fetch = reply(201, { from: "client", decision: null, text: "Why Friday?", at: "2026-12-25T00:00:00Z" });
    vi.stubGlobal("fetch", fetch);
    expect(await commentReview(token, "item", "Why Friday?", "unlock-token")).toBe("ok");
    expect(call(fetch)[0]).toMatch(new RegExp(`/v1/public/review/${token}/posts/item/messages$`));
    expect(JSON.parse(call(fetch)[1].body as string)).toEqual({ text: "Why Friday?" });
    expect(call(fetch)[1].headers).toMatchObject({ "X-Review-Unlock": "unlock-token" });
    fetch = reply(429, { error: "too_many_messages" });
    vi.stubGlobal("fetch", fetch);
    expect(await commentReview(token, "item", "again")).toBe("too_many");
  });
});
