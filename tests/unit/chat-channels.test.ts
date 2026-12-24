import { afterEach, describe, expect, it, vi } from "vitest";
import { addChannel, changeChannel, channelAddress, chatEvents, listChannels, removeChannel, telegramChat, telegramUrl, testChannel, testText } from "@/lib/chat-channels";
import { apiUrl } from "@/lib/waitlist";

const reply = (status: number, body?: unknown) =>
  vi.fn(async () => (body === undefined ? new Response(null, { status }) : Response.json(body, { status })));
const call = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls[0] as unknown as [string, RequestInit];
const channel = { id: "c1", kind: "slack", name: "#alerts", host: "hooks.slack.com", last4: "WXYZ", events: ["post_failed"], snippets: false, needs_reconnect: false, created_at: "2026-12-01T10:00:00Z" };

afterEach(() => vi.unstubAllGlobals());

describe("chat channel requests", () => {
  it("lists with the session cookie", async () => {
    const fetch = reply(200, [channel]);
    vi.stubGlobal("fetch", fetch);
    expect(await listChannels()).toEqual([channel]);
    expect(call(fetch)[0]).toBe(`${apiUrl}/v1/team/chat-channels`);
    expect(call(fetch)[1]).toMatchObject({ credentials: "include" });
  });

  it("adds a channel and keeps brain's refusal code", async () => {
    const body = { kind: "discord" as const, name: "d", url: "https://discord.com/api/webhooks/1/x", events: ["post_failed"], snippets: true };
    const fetch = reply(201, channel);
    vi.stubGlobal("fetch", fetch);
    expect(await addChannel(body)).toEqual(channel);
    expect(call(fetch)[1]).toMatchObject({ method: "POST" });
    expect(JSON.parse(call(fetch)[1].body as string)).toEqual(body);
    vi.stubGlobal("fetch", reply(422, { error: "channel_unreachable" }));
    expect(await addChannel(body)).toBe("channel_unreachable");
    vi.stubGlobal("fetch", reply(409, { error: "limit" }));
    expect(await addChannel(body)).toBe("limit");
  });

  it("changes, tests and removes by id", async () => {
    let fetch = reply(200, channel);
    vi.stubGlobal("fetch", fetch);
    await changeChannel("a/b", { snippets: true });
    expect(call(fetch)[0]).toBe(`${apiUrl}/v1/team/chat-channels/a%2Fb`);
    expect(call(fetch)[1]).toMatchObject({ method: "PATCH" });
    fetch = reply(200, { status: 200, error: null });
    vi.stubGlobal("fetch", fetch);
    await testChannel("c1");
    expect(call(fetch)[0]).toBe(`${apiUrl}/v1/team/chat-channels/c1/test`);
    fetch = reply(204);
    vi.stubGlobal("fetch", fetch);
    expect(await removeChannel("c1")).toBe("ok");
    expect(call(fetch)[1]).toMatchObject({ method: "DELETE" });
  });
});

describe("chat channel text", () => {
  it("shows the host and the end of the URL only", () => {
    expect(channelAddress(channel)).toBe("hooks.slack.com/…WXYZ");
  });

  it("reads a Telegram chat from an id, a name or a link", () => {
    expect(["-1001234567890", "@acme_team", "acme_team", "https://t.me/acme_team", "t.me/acme_team/12", "https://t.me/c/1234567890/12"].map(telegramChat)).toEqual(["-1001234567890", "@acme_team", "@acme_team", "@acme_team", "@acme_team", "-1001234567890"]);
    // An invite link names no chat: it goes as it is, and brain refuses it.
    expect(telegramChat("https://t.me/+AbCdEf")).toBe("https://t.me/+AbCdEf");
    expect(telegramUrl(" 1:x ", "@acme_team")).toBe("https://api.telegram.org/bot1:x/sendMessage?chat_id=%40acme_team");
  });

  it("says what a test did", () => {
    expect(testText({ status: 200, error: null })).toBe("The channel answered 200. Test message sent.");
    expect(testText({ status: 404, error: null })).toContain("retried");
    expect(testText({ status: null, error: "timeout" })).toBe("Test not delivered: it didn't answer within 10 seconds.");
  });

  it("lists brain's seven events, in its order", () => {
    expect(chatEvents.map((e) => e.id)).toEqual(["post_failed", "post_published", "account_reconnect", "approval_requested", "approval_decided", "review_answered", "inbox_digest"]);
  });
});
