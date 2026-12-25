import { afterEach, describe, expect, it, vi } from "vitest";
import {
  actionsSummary,
  automationInput,
  canEdit,
  changeTrigger,
  conditionNotes,
  fitsSet,
  draftOf,
  duplicateDraft,
  filterRuns,
  proportions,
  sameSteps,
  TEMPLATE_GROUPS,
  flowOutline,
  flowProblems,
  replyLimit,
  mastodonProblems,
  threadsProblems,
  newStep,
  payloadOk,
  postIds,
  postLink,
  postUri,
  reason,
  sample,
  slug,
  stepsBody,
  switchAutomation,
  toFlow,
  toSimple,
  uniquePayload,
  waitMinutes,
  waitParts,
  waitText,
  templateLength,
  templates,
  TRIGGERS,
  triggers,
  effectFits,
  isActivity,
  isSend,
  linkOk,
  whyNot,
  blockText,
  type Automation,
  type Run,
  type Draft,
  type StepDraft,
  type Step,
  costText,
  limitOf,
  timeProblems,
  whenOf,
  reasonLabel,
  type Trigger,
} from "@/lib/automations";
import { apiUrl } from "@/lib/waitlist";

const accounts = [{ provider: "bluesky", handle: "alice.bsky.social", external_id: "did:plc:alice" }];

afterEach(() => vi.unstubAllGlobals());

describe("post links", () => {
  it("turns Bluesky post links of connected accounts into at:// URIs", () => {
    expect(postUri("https://bsky.app/profile/alice.bsky.social/post/3abc", accounts)).toBe("at://did:plc:alice/app.bsky.feed.post/3abc");
    expect(postUri(" https://bsky.app/profile/Alice.bsky.social/post/3abc/?ref=x ", accounts)).toBe("at://did:plc:alice/app.bsky.feed.post/3abc");
    expect(postUri("https://bsky.app/profile/did:plc:bob/post/3abc", accounts)).toBe("at://did:plc:bob/app.bsky.feed.post/3abc");
    expect(postUri("at://did:plc:bob/app.bsky.feed.post/3abc", accounts)).toBe("at://did:plc:bob/app.bsky.feed.post/3abc");
  });

  it("refuses anything else", () => {
    expect(postUri("https://bsky.app/profile/stranger.bsky.social/post/3abc", accounts)).toBeNull();
    expect(postUri("https://bsky.app/profile/alice.bsky.social", accounts)).toBeNull();
    expect(postUri("http://bsky.app/profile/did:plc:bob/post/3abc", accounts)).toBeNull();
    expect(postUri("https://evil.com/profile/did:plc:bob/post/3abc", accounts)).toBeNull();
    expect(postUri("at://bob.bsky.social/app.bsky.feed.post/3abc", accounts)).toBeNull();
    expect(postUri("at://did:plc:bob/app.bsky.feed.like/3abc", accounts)).toBeNull();
  });

  it("links an at:// URI back to bsky.app", () => {
    expect(postLink("at://did:plc:bob/app.bsky.feed.post/3abc")).toBe("https://bsky.app/profile/did:plc:bob/post/3abc");
  });

  it("reads an X or YouTube link as the post id, and refuses another account's", () => {
    const x = [{ provider: "x", handle: "ann_lee", external_id: "9" }];
    expect(postUri("https://x.com/ann_lee/status/1234567890", x)).toBe("1234567890");
    expect(postUri("https://twitter.com/Ann_Lee/status/42?s=20", x)).toBe("42");
    expect(postUri("https://x.com/someone_else/status/42", x)).toBeNull();
    expect(postUri("https://www.youtube.com/watch?v=dQw4w9WgXcQ", accounts)).toBe("dQw4w9WgXcQ");
    expect(postUri("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=4s", accounts)).toBe("dQw4w9WgXcQ");
    expect(postUri("https://youtu.be/dQw4w9WgXcQ?t=1", accounts)).toBe("dQw4w9WgXcQ");
    expect(postUri("https://www.youtube.com/shorts/abcDEF12345", accounts)).toBe("abcDEF12345");
    // A link whose code is not the id brain matches is not read as one.
    expect(postUri("https://www.instagram.com/p/Cabc123/", accounts)).toBeNull();
    expect(postUri("https://www.threads.net/@ann/post/Cabc123", accounts)).toBeNull();
    expect(postUri("https://www.linkedin.com/feed/update/urn:li:activity:7", accounts)).toBeNull();
  });

  it("keeps an id the post picker offered", () => {
    expect(postIds(["123_456"], [], accounts, false, ["123_456"])).toEqual(["123_456"]);
    expect(postIds(["urn:li:share:7"], [], accounts)).toEqual([null]);
  });
});

describe("saved post ids", () => {
  it("keeps the ids an automation was loaded with and reads only new lines as Bluesky links", () => {
    const loaded = ["1234567890_987654321", "at://did:plc:bob/app.bsky.graph.list/3abc", "at://did:plc:bob/app.bsky.feed.post/3xyz"];
    const lines = ["1234567890_987654321", "at://did:plc:bob/app.bsky.graph.list/3abc", "https://bsky.app/profile/did:plc:bob/post/3xyz", "https://bsky.app/profile/alice.bsky.social/post/3new", "999_888"];
    expect(postIds(lines, loaded, accounts)).toEqual([...loaded, "at://did:plc:alice/app.bsky.feed.post/3new", null]);
    expect(postIds(["1234567890_987654321"], [], accounts)).toEqual([null]);
  });
});

describe("automations from a newer brain", () => {
  const known = { trigger: "comment_received", conditions: { account_ids: [] }, actions: [{ type: "send_dm", text: "x" }] };
  it("edits only a trigger it knows with plain actions or steps it knows", () => {
    const can = (x: object) => canEdit({ ...known, ...x } as unknown as Automation);
    expect(can({})).toBe(true);
    expect(can({ steps: null })).toBe(true);
    expect(can({ trigger: "button_clicked" })).toBe(false);
    expect(can({ trigger: "button_clicked", conditions: { account_ids: [], payloads: ["yes"] } })).toBe(true);
    expect(can({ trigger: "toString" })).toBe(false);
    const steps = [{ type: "send_dm", text: "Hi", buttons: [{ label: "Yes", payload: "yes" }] }, { type: "wait", minutes: 5 }, { type: "send_dm", text: "Bye" }];
    expect(can({ actions: [], steps })).toBe(true);
    expect(can({ actions: [], steps: [{ type: "reply_publicly", text: "Hi" }] })).toBe(true);
    // Both at once, or a step with something this page would drop on save.
    expect(can({ steps })).toBe(false);
    expect(can({ actions: [], steps: [] })).toBe(false);
    expect(can({ actions: [], steps: [{ type: "send_dm" }] })).toBe(false);
    expect(can({ actions: [], steps: [{ type: "send_dm", text: "Hi", buttons: [{ id: "b1", label: "More" }] }] })).toBe(false);
    expect(can({ actions: [], steps: [{ type: "send_dm", text: "Hi", video: "x" }] })).toBe(false);
    expect(can({ actions: [], steps: [{ type: "send_dm", text: "Hi", image: 1 }] })).toBe(false);
    expect(can({ actions: [], steps: [{ type: "branch", on: "x" }] })).toBe(false);
    expect(can({ actions: [], steps: [{ type: "wait", minutes: "5" }] })).toBe(false);
    expect(canEdit({ ...known, steps: [{}] } as unknown as Automation)).toBe(false);
    expect(canEdit({ ...known, actions: undefined } as unknown as Automation)).toBe(false);
    expect(canEdit({ ...known, conditions: null } as unknown as Automation)).toBe(false);
  });
});

describe("texts", () => {
  it("counts {name} at its longest and previews it", () => {
    expect(templateLength("Hi {name}")).toBe(3 + 64);
    expect(sample("Hi {name}, {name}")).toBe("Hi Sam, Sam");
    expect(templateLength("See {page}")).toBe(4 + 100);
    expect(sample("See {page}")).toBe("See (link to the public page)");
  });

  it("summarizes conditions, actions and reasons in plain words", () => {
    expect(conditionNotes({ account_ids: [], keywords: ["price"] })).toEqual([]);
    expect(conditionNotes({ account_ids: [], post_remote_ids: ["a", "b"], first_per_author: true })).toEqual(["On 2 posts", "First one per person"]);
    expect(conditionNotes({ account_ids: [], first_message: true })).toEqual(["First message only"]);
    const dm = { type: "send_dm" as const, text: "x" };
    const reply = { type: "reply_publicly" as const, text: "y" };
    expect(actionsSummary({ actions: [dm], fallback_public_reply: null })).toBe("Sends a DM");
    expect(actionsSummary({ actions: [dm], fallback_public_reply: "z" })).toBe("Sends a DM, or replies publicly if it can't");
    expect(actionsSummary({ actions: [dm, reply], fallback_public_reply: "z" })).toBe("Sends a DM and replies publicly");
    expect(actionsSummary({ actions: [reply], fallback_public_reply: null })).toBe("Replies publicly");
    expect(reason("dm_not_allowed")).toBe("They only accept DMs from people they follow");
    expect(reason("already_replied")).toBe("This comment already got its one private reply");
    expect(reason("outside_window")).toContain("within 24 hours");
    expect(reason("daily_cap")).toBe("The team reached 500 automation runs today");
    expect(reason("something_new")).toBe("something new");
    expect(reason(null)).toBeNull();
    expect(reason("already_tagged")).toBe("They already had this tag");
    expect(reason("tag_limit")).toContain("20 tags");
    expect(reason("no_contact")).toContain("no contact");
  });
});

// Every field set, so a builder that forgets its trigger's limits would send too much.
const full: Draft = {
  name: "Everything",
  trigger: "comment_received",
  keywords: ["price"],
  specific: true,
  posts: "at://did:plc:bob/app.bsky.feed.post/3abc",
  networks: [],
  firstPerAuthor: true,
  firstMessage: true,
  dm: "Hi {name}, see {page}",
  aiDraft: "",
  publicReply: "Sent you a DM",
  fallbackOn: true,
  fallback: "Check your DMs",
  tags: [],
  also: [],
  assign: null,
  hasLink: "any",
  sentiment: [],
  active: true,
  flow: false,
  steps: [],
  payloads: [],
  cooldown: "",
  dailyCap: "",
  question: false,
  languages: [],
  timed: false,
  zone: "UTC",
  weekdays: [],
  fromHour: "",
  toHour: "",
};
const scope = { social_set_id: null, account_ids: ["c1"] };
const uris = ["at://did:plc:bob/app.bsky.feed.post/3abc"];

describe("limits", () => {
  it("reads a limit as a whole number in range, or none", () => {
    expect(limitOf("", 500)).toBeNull();
    expect(limitOf(" 60 ", 10080)).toBe(60);
    for (const bad of ["0", "-1", "1.5", "abc", "501"]) expect(limitOf(bad, 500)).toBeNaN();
  });

  it("starts a new automation at 10 minutes and sends an empty cool-down as 0, which brain reads as none", () => {
    expect(draftOf(undefined)).toMatchObject({ cooldown: "10" });
    expect(automationInput({ ...full, cooldown: "" }, scope, uris)).toMatchObject({ cooldown_minutes: 0 });
  });

  it("sends the cool-down and the daily limit, and reads them back", () => {
    const input = automationInput({ ...full, cooldown: "60", dailyCap: "25" }, scope, uris);
    expect(input).toMatchObject({ cooldown_minutes: 60, daily_cap: 25 });
    const saved = { ...input, id: "a1", activated_at: "", created_by: null, created_at: "", updated_at: "" } as Automation;
    expect(draftOf(saved)).toMatchObject({ cooldown: "60", dailyCap: "25" });
  });

  it("never sends a wrong limit as none", () => {
    // NaN would be written as null by JSON.stringify and clear a working limit: the form stops before that.
    expect(Number.isNaN(limitOf("0", 500))).toBe(true);
    expect(JSON.stringify({ n: limitOf("0", 500) })).toBe('{"n":null}');
  });

  it("names why runs were held back", () => {
    for (const code of ["paused", "own_account", "connected_account", "cooldown", "automation_cap"]) expect(reason(code)).not.toBe(code.replaceAll("_", " "));
    expect(reasonLabel("automation_cap")).toBe("daily limit");
    expect(reasonLabel("something_new")).toBe("something new");
  });
});

describe("conditions", () => {
  it("sends question, languages and times only where they apply", () => {
    const base = { ...full, trigger: "comment_received" as const };
    const input = automationInput({ ...base, question: true, languages: ["en"], timed: true, zone: "Asia/Dhaka", weekdays: [4, 0], fromHour: "9", toHour: "17" }, scope, uris);
    expect(input.conditions).toMatchObject({ question: true, languages: ["en"], when: { zone: "Asia/Dhaka", weekdays: [0, 4], from_hour: 9, to_hour: 17 } });
    // A follow has no text to judge; its times still apply.
    const follow = automationInput({ ...base, trigger: "new_follower", question: true, languages: ["en"], timed: true, weekdays: [1] }, scope, uris);
    expect(follow.conditions).toEqual({ ...scope, when: { zone: "UTC", weekdays: [1] } });
    // Nothing named means no time limit.
    expect(automationInput({ ...base, timed: true }, scope, uris).conditions).not.toHaveProperty("when");
    expect(automationInput({ ...base, timed: false, weekdays: [1] }, scope, uris).conditions).not.toHaveProperty("when");
  });

  it("reads them back and says them in words", () => {
    const c = { account_ids: [], question: true, languages: ["bn", "en"], when: { zone: "Asia/Dhaka", weekdays: [0, 1], from_hour: 9, to_hour: 17 } };
    expect(conditionNotes(c)).toEqual(["Only questions", "In Bangla, English", "Only Mon, Tue 9:00 to 17:00 Asia/Dhaka"]);
    const back = draftOf({ conditions: c, actions: [], steps: null, trigger: "mention_received", name: "n", active: true } as unknown as Automation);
    expect(back).toMatchObject({ question: true, languages: ["bn", "en"], timed: true, zone: "Asia/Dhaka", weekdays: [0, 1], fromHour: "9", toHour: "17" });
  });

  it("drops the text conditions under a trigger with no text", () => {
    const { draft, dropped } = changeTrigger({ ...full, question: true, languages: ["en"] }, "new_follower");
    expect(draft).toMatchObject({ question: false, languages: [] });
    expect(dropped).toEqual(expect.arrayContaining(["only questions", "languages"]));
  });
});

describe("time conditions", () => {
  it("names what keeps the times from being saved", () => {
    const timed = { ...full, timed: true, zone: "Asia/Dhaka" };
    expect(timeProblems({ ...full, timed: false })).toEqual([]);
    expect(timeProblems(timed)).toEqual(["Pick the days or the hours it may run, or untick Only at certain times."]);
    expect(timeProblems({ ...timed, weekdays: [1] })).toEqual([]);
    expect(timeProblems({ ...timed, fromHour: "9" })).toEqual(["Set both the start and the end hour, or neither."]);
    expect(timeProblems({ ...timed, fromHour: "9", toHour: "9" })).toEqual(["The start and the end of the hours must differ."]);
    // 0 to 24 is the whole day, which brain takes.
    expect(timeProblems({ ...timed, fromHour: "0", toHour: "24" })).toEqual([]);
    expect(timeProblems({ ...timed, weekdays: [1], zone: "Dhaka" })[0]).toContain("is not a time zone");
    expect(whenOf({ ...timed, fromHour: "9" })).toBeUndefined();
    expect(whenOf({ ...timed, fromHour: "22", toHour: "6" })).toEqual({ zone: "Asia/Dhaka", weekdays: [], from_hour: 22, to_hour: 6 });
  });

  it("says every day when all seven are named", () => {
    expect(conditionNotes({ account_ids: [], when: { zone: "UTC", weekdays: [0, 1, 2, 3, 4, 5, 6] } })).toEqual(["Only every day UTC"]);
  });
});

describe("triggers", () => {
  it("mirrors what brain's validate takes for each trigger", () => {
    const row = (t: keyof typeof triggers) => {
      const c = triggers[t];
      return [c.keywords, c.posts, c.firstPerAuthor, c.firstMessage, c.publicReply];
    };
    expect(TRIGGERS).toEqual(["comment_received", "dm_received", "mention_received", "new_follower", "like_received", "repost_received", "story_reply", "story_mention", "button_clicked"]);
    // A like or repost names posts but has no text, no "first" and nothing to reply under.
    expect([triggers.like_received, triggers.repost_received].map((c) => [c.keywords, c.posts, c.firstPerAuthor, c.firstMessage, c.publicReply, c.text])).toEqual([[false, true, false, false, false, false], [false, true, false, false, false, false]]);
    expect(triggers.like_received.note).toContain("Bluesky only");
    expect(triggers.repost_received.networks).toEqual(["bluesky"]);
    expect(TRIGGERS.filter(isActivity)).toEqual(["like_received", "repost_received"]);
    expect(row("button_clicked")).toEqual([false, false, false, false, false]);
    expect(triggers.button_clicked.payloads).toBe(true);
    expect(triggers.button_clicked.note).toContain("Facebook and Instagram only");
    expect(row("comment_received")).toEqual([true, true, true, false, true]);
    expect(row("dm_received")).toEqual([true, false, false, true, false]);
    expect(row("mention_received")).toEqual([true, false, true, false, true]);
    expect(row("new_follower")).toEqual([false, false, false, false, false]);
    expect(row("story_reply")).toEqual([true, false, false, false, false]);
    expect(triggers.new_follower.note).toContain("Bluesky only");
    expect(triggers.story_reply.note).toContain("Instagram only");
  });

  it("sends only the conditions and actions the trigger takes", () => {
    const both = [
      { type: "send_dm", text: "Hi {name}, see {page}" },
      { type: "reply_publicly", text: "Sent you a DM" },
    ];
    expect(automationInput(full, scope, uris)).toEqual({
      cooldown_minutes: 0,
      name: "Everything",
      trigger: "comment_received",
      conditions: { ...scope, keywords: ["price"], post_remote_ids: uris, first_per_author: true },
      actions: both,
      active: true,
      fallback_public_reply: "Check your DMs",
    });
    expect(automationInput({ ...full, trigger: "mention_received" }, scope, uris)).toMatchObject({
      conditions: { ...scope, keywords: ["price"] },
      actions: both,
      fallback_public_reply: "Check your DMs",
    });
    const dmOnly = [{ type: "send_dm", text: "Hi {name}, see {page}" }];
    const dm = automationInput({ ...full, trigger: "dm_received" }, scope, uris);
    expect(dm.conditions).toEqual({ ...scope, keywords: ["price"], first_message: true });
    expect(dm).toMatchObject({ actions: dmOnly, fallback_public_reply: null });
    const follower = automationInput({ ...full, trigger: "new_follower" }, scope, uris);
    expect(follower.conditions).toEqual(scope);
    expect(follower).toMatchObject({ actions: dmOnly, fallback_public_reply: null });
    const story = automationInput({ ...full, trigger: "story_reply" }, scope, uris);
    expect(story.conditions).toEqual({ ...scope, keywords: ["price"] });
    expect(story).toMatchObject({ actions: dmOnly, fallback_public_reply: null });
  });

  it("leaves out an empty text, and a fallback with no DM", () => {
    const reply = automationInput({ ...full, dm: " " }, scope, uris);
    expect(reply.actions).toEqual([{ type: "reply_publicly", text: "Sent you a DM" }]);
    expect(reply.fallback_public_reply).toBeNull();
    expect(automationInput({ ...full, fallbackOn: false }, scope, uris).fallback_public_reply).toBeNull();
    expect(automationInput({ ...full, specific: false }, scope, uris).conditions.post_remote_ids).toEqual([]);
  });

  it("drops what a new trigger does not take and names it", () => {
    const toDm = changeTrigger(full, "dm_received");
    expect(toDm.dropped).toEqual(["specific posts", "first comment per person", "public reply", "fallback reply", "{page} in the DM"]);
    expect(toDm.draft).toMatchObject({ trigger: "dm_received", keywords: ["price"], firstMessage: true, specific: false, posts: "", publicReply: "", fallbackOn: false, dm: "Hi {name}, see" });
    const toFollower = changeTrigger(full, "new_follower");
    expect(toFollower.dropped).toContain("keywords");
    expect(toFollower.dropped).toContain("first message only");
    expect(toFollower.draft.keywords).toEqual([]);
    expect(changeTrigger({ ...full, firstMessage: false }, "comment_received").dropped).toEqual([]);
    expect(changeTrigger(toDm.draft, "mention_received")).toMatchObject({ dropped: ["first message only"], draft: { keywords: ["price"] } });
  });

  it("opens each template on its trigger, and a saved automation with a reply and a fallback keeps both", () => {
    expect(templates.map((t) => [t.id, t.draft.trigger])).toEqual([
      ["comment-ai-draft", "comment_received"],
      ["comment-to-dm", "comment_received"],
      ["dm-keyword", "dm_received"],
      ["welcome", "dm_received"],
      ["new-follower", "new_follower"],
      ["mention-reply", "mention_received"],
      ["story-reply", "story_reply"],
      ["button-follow-up", "button_clicked"],
    ]);
    expect(draftOf(undefined, "welcome")).toMatchObject({ trigger: "dm_received", firstMessage: true, active: true });
    expect(draftOf(undefined, "nope")).toMatchObject({ trigger: "comment_received", name: "" });
    const saved = {
      name: "Both",
      trigger: "comment_received",
      active: false,
      conditions: { social_set_id: null, account_ids: [], post_remote_ids: uris, keywords: ["k"], first_per_author: false },
      actions: [
        { type: "send_dm", text: "dm" },
        { type: "reply_publicly", text: "reply" },
      ],
      fallback_public_reply: "fallback",
    } as unknown as Automation;
    const again = automationInput(draftOf(saved), { social_set_id: null, account_ids: [] }, uris);
    expect(again).toEqual({ cooldown_minutes: 0, name: "Both", trigger: "comment_received", active: false, conditions: saved.conditions, actions: saved.actions, fallback_public_reply: "fallback" });
  });
});

it("switches with enable and disable", async () => {
  const fetch = vi.fn(async () => Response.json({ id: "a1", active: false }));
  vi.stubGlobal("fetch", fetch);
  await switchAutomation("a1", false);
  expect((fetch.mock.calls[0] as unknown as [string, RequestInit])[0]).toBe(`${apiUrl}/v1/automations/a1/disable`);
  expect((fetch.mock.calls[0] as unknown as [string, RequestInit])[1]).toMatchObject({ method: "POST", credentials: "include" });
});

describe("flows", () => {
  type Dm = Extract<StepDraft, { type: "send_dm" }>;
  const dm = (text: string, ...labels: string[]): Dm => ({
    id: newStep("send_dm").id,
    type: "send_dm",
    text,
    buttons: labels.map((label) => ({ label, kind: "payload", payload: slug(label), url: "", own: false })),
  });
  const linked = (text: string, ...links: [string, string][]): Dm => ({
    id: newStep("send_dm").id,
    type: "send_dm",
    text,
    buttons: links.map(([label, url]) => ({ label, kind: "link", payload: "", url, own: true })),
  });
  const wait = (amount: string, unit: "minutes" | "hours" | "days" = "minutes"): StepDraft => ({ id: newStep("wait").id, type: "wait", amount, unit });
  const texts = (steps: Parameters<typeof flowProblems>[0], trigger: Draft["trigger"] = "dm_received") => flowProblems(steps, trigger).map((p) => [p.step, p.text]);

  it("converts a wait to minutes and back", () => {
    expect(waitMinutes("90", "minutes")).toBe(90);
    expect(waitMinutes("2", "hours")).toBe(120);
    expect(waitMinutes("7", "days")).toBe(10080);
    expect(waitMinutes(" 3 ", "days")).toBe(4320);
    // brain takes 1 to 10080 whole minutes.
    for (const [amount, unit] of [["0", "minutes"], ["8", "days"], ["169", "hours"], ["10081", "minutes"], ["1.5", "hours"], ["-1", "days"], ["", "minutes"], ["soon", "hours"]] as const)
      expect(waitMinutes(amount, unit), `${amount} ${unit}`).toBeNull();
    expect(waitParts(1440)).toEqual({ amount: "1", unit: "days" });
    expect(waitParts(120)).toEqual({ amount: "2", unit: "hours" });
    expect(waitParts(90)).toEqual({ amount: "90", unit: "minutes" });
    expect(waitParts(1500)).toEqual({ amount: "25", unit: "hours" });
    for (const m of [1, 59, 60, 90, 1440, 1500, 10080]) {
      const { amount, unit } = waitParts(m);
      expect(waitMinutes(amount, unit)).toBe(m);
    }
    expect([waitText(1), waitText(45), waitText(60), waitText(2880)]).toEqual(["1 minute", "45 minutes", "1 hour", "2 days"]);
  });

  it("makes a payload from a label, unique within the flow", () => {
    expect(slug("Yes, please!")).toBe("yes-please");
    expect(slug("  Show_me the  PRICE-list ")).toBe("show_me-the-price-list");
    expect(slug("হ্যাঁ")).toBe("");
    expect(slug("a".repeat(80))).toHaveLength(64);
    expect(uniquePayload("yes", [])).toBe("yes");
    expect(uniquePayload("yes", ["yes", "no"])).toBe("yes-2");
    expect(uniquePayload("yes", ["yes", "yes-2"])).toBe("yes-3");
    const long = uniquePayload("a".repeat(64), ["a".repeat(64)]);
    expect(long).toBe(`${"a".repeat(62)}-2`);
    for (const p of [slug("Yes, please!"), long, "a_b-9"]) expect(payloadOk(p)).toBe(true);
    for (const p of ["", "Yes", "a b", "é", "a".repeat(65)]) expect(payloadOk(p)).toBe(false);
  });

  it("finds what brain would refuse in a flow", () => {
    expect(texts([dm("Hi", "Yes", "No"), wait("1", "days"), dm("Still there?")])).toEqual([]);
    expect(texts([])).toEqual([[null, "A flow needs at least one step that sends something. Add a DM, or a mail to your team or a moderation step."]]);
    expect(texts([wait("5")])).toEqual([[null, "A flow needs at least one step that sends something. Add a DM, or a mail to your team or a moderation step."]]);
    expect(texts([wait("5"), dm("Hi"), wait("5")])).toEqual([
      [null, "A flow can't start with a wait. Move a DM above it."],
      [null, "A flow can't end with a wait. Add a step after it, or remove it."],
    ]);
    expect(texts([dm("Hi"), wait("8", "days"), dm("Bye")])).toEqual([[1, "Wait between 1 minute and 7 days, as a whole number."]]);
    expect(texts(Array.from({ length: 11 }, () => dm("Hi")))).toEqual([[null, "A flow takes up to 10 steps."]]);
    expect(texts([dm(" ")])).toEqual([[0, "Write the text."]]);
    // A public reply and {page} need a comment or a mention.
    const reply = newStep("reply_publicly", "Thanks!");
    expect(texts([reply], "mention_received")).toEqual([]);
    expect(texts([dm("See {page}")], "comment_received")).toEqual([]);
    expect(texts([dm("See {page}"), reply])).toEqual([
      [0, "{page} works only for comments and mentions."],
      [1, "This trigger has nothing to reply under. Remove this step."],
    ]);
    // Lengths count {name} as 64 and the labels as numbered lines, as brain does.
    expect(texts([dm("x".repeat(1000))])).toEqual([]);
    expect(texts([dm("x".repeat(996), "Yes")])).toEqual([[0, "Too long: at most 1000 characters, the button labels included."]]);
    expect(texts([newStep("reply_publicly", "{name}".repeat(5))], "comment_received")).toEqual([[0, "Too long: at most 300 characters."]]);
    // Buttons: up to 3, a label of 1 to 20, a payload brain takes, each its own.
    expect(texts([dm("Hi", "A", "B", "C", "D")])).toEqual([[0, "A DM takes up to 3 buttons."]]);
    expect(texts([{ ...dm("Hi"), buttons: [{ label: " ", kind: "payload", payload: "button", url: "", own: false }] }])).toEqual([[0, "Give every button a label."]]);
    expect(texts([{ ...dm("Hi"), buttons: [{ label: "x".repeat(21), kind: "payload", payload: "x", url: "", own: false }] }])[0]![1]).toContain("too long: at most 20");
    expect(texts([{ ...dm("Hi"), buttons: [{ label: "Yes", kind: "payload", payload: "Yes!", url: "", own: true }] }])).toEqual([[0, 'The payload "Yes!" doesn\'t work: 1 to 64 lower-case letters, digits, - and _.']]);
    expect(texts([dm("Hi", "Yes"), dm("Again", "Yes")])).toEqual([
      [0, 'Two buttons share the payload "yes". Give each its own under Advanced.'],
      [1, 'Two buttons share the payload "yes". Give each its own under Advanced.'],
    ]);
    // Link buttons: an https address with a host, no credentials, up to 2000 bytes.
    expect(linkOk("https://example.com/a?b=1")).toBe(true);
    for (const bad of ["", "http://example.com", "https://", "https://user:pass@example.com", "https://example.com/a b", `https://example.com/${"a".repeat(2000)}`])
      expect(linkOk(bad), bad).toBe(false);
    expect(texts([linked("Hi", ["Site", "https://example.com"])])).toEqual([]);
    expect(texts([linked("Hi", ["Site", "http://example.com"])])).toEqual([[0, 'The link "http://example.com" doesn\'t work: use a full https:// address.']]);
    expect(texts([linked("Hi", ["Site", ""])])).toEqual([[0, 'The link "" doesn\'t work: use a full https:// address.']]);
    // Meta's templates cap the text with a link button: 640 characters on Facebook, 80 on Instagram.
    expect(texts([linked("a".repeat(640), ["Site", "https://example.com"])])).toEqual([]);
    expect(texts([linked("a".repeat(641), ["Site", "https://example.com"])])).toEqual([[0, "A link button sends this DM as Meta's template, which takes up to 640 characters of text. Shorten it."]]);
    expect(flowProblems([linked("a".repeat(80), ["Site", "https://example.com"])], "dm_received", ["instagram"])).toEqual([]);
    expect(flowProblems([linked("a".repeat(81), ["Site", "https://example.com"])], "dm_received", ["instagram"]).map((p) => p.text)).toEqual([
      "With a link button on Instagram, the DM text can be at most 80 characters. Shorten it, or limit this automation to Facebook.",
    ]);
    // A payload button is a quick reply, not a template, so Instagram's 80 does not apply.
    expect(flowProblems([dm("a".repeat(81), "Yes")], "dm_received", ["instagram"])).toEqual([]);
  });

  it("turns one reply into a flow and back", () => {
    const one = { ...full, fallbackOn: false, fallback: "" };
    const flow = toFlow(one);
    expect(flow.dropped).toEqual([]);
    expect(stepsBody(flow.steps)).toEqual([
      { type: "send_dm", text: "Hi {name}, see {page}" },
      { type: "reply_publicly", text: "Sent you a DM" },
    ]);
    expect(toSimple(flow.steps)).toEqual({ dm: "Hi {name}, see {page}", publicReply: "Sent you a DM", aiDraft: "", tags: [], also: [], assign: null, dropped: [] });
    // The fallback has no place in a flow, a public reply none under a DM trigger, and an empty reply starts with one DM.
    expect(toFlow(full).dropped).toEqual(["the fallback reply"]);
    expect(stepsBody(toFlow({ ...one, trigger: "dm_received" }).steps)).toEqual([{ type: "send_dm", text: "Hi {name}, see {page}" }]);
    expect(stepsBody(toFlow({ ...one, dm: "", publicReply: "" }).steps)).toEqual([{ type: "send_dm", text: "" }]);
    expect(toSimple([newStep("reply_publicly", "Thanks!")])).toEqual({ dm: "", publicReply: "Thanks!", aiDraft: "", tags: [], also: [], assign: null, dropped: [] });
    // What one reply can't hold is named, and the first DM and public reply stay.
    expect(toSimple([dm("First", "Yes", "No"), wait("1", "days"), dm("Second"), wait("5"), dm("Third", "Ok"), newStep("reply_publicly", "A"), newStep("reply_publicly", "B")])).toEqual({
      dm: "First",
      publicReply: "A",
      aiDraft: "",
      tags: [],
      also: [],
      assign: null,
      dropped: ["2 waits", "3 buttons", "2 more DMs", "1 more public reply"],
    });
    expect(toSimple([dm("Hi", "Yes"), wait("5"), dm("Bye")]).dropped).toEqual(["1 wait", "1 button", "1 more DM"]);
  });

  const saved = {
    name: "Guide flow",
    active: true,
    trigger: "comment_received",
    conditions: { social_set_id: null, account_ids: ["c1"], post_remote_ids: [], keywords: ["guide"], first_per_author: false },
    actions: [],
    fallback_public_reply: null,
    steps: [
      { type: "send_dm", text: "Want the guide, {name}?", buttons: [{ label: "Yes please", payload: "guide_yes" }, { label: "No", payload: "no" }] },
      { type: "reply_publicly", text: "Check your DMs" },
      { type: "wait", minutes: 1440 },
      { type: "send_dm", text: "Still there?" },
    ],
  } as unknown as Automation;

  it("saves a loaded flow as it came, with steps and neither actions nor a fallback", () => {
    const d = draftOf(saved);
    expect(d).toMatchObject({ flow: true, dm: "", publicReply: "", fallbackOn: false });
    const input = automationInput(d, { social_set_id: null, account_ids: ["c1"] }, []);
    expect(input).toEqual({ cooldown_minutes: 0, name: "Guide flow", trigger: "comment_received", conditions: saved.conditions, steps: saved.steps, active: true });
    expect(Object.keys(input)).not.toContain("actions");
    expect(Object.keys(input)).not.toContain("fallback_public_reply");
    // A simple one still goes with actions and no steps.
    expect(Object.keys(automationInput(full, scope, uris))).not.toContain("steps");
    expect(draftOf({ ...saved, actions: [{ type: "send_dm", text: "Hi" }], steps: null } as Automation)).toMatchObject({ flow: false, steps: [], dm: "Hi" });
    expect(actionsSummary(saved)).toBe("4 steps: DM, public reply, wait 1 day, DM");
    expect(flowOutline([{ type: "send_dm", text: "a" }, { type: "wait", minutes: 90 }, { type: "send_dm", text: "b" }])).toBe("DM, wait 90 minutes, DM");
    expect(actionsSummary({ actions: [], fallback_public_reply: null, steps: [{ type: "send_dm", text: "a" }] })).toBe("1 step: DM");
  });

  it("keeps a loaded payload when its label changes, and trims labels", () => {
    const [first] = draftOf(saved).steps;
    expect(first).toMatchObject({ buttons: [{ label: "Yes please", payload: "guide_yes", own: true }, { own: true }] });
    expect(stepsBody([{ ...dm("Hi"), buttons: [{ label: "  Yes  ", kind: "payload", payload: "yes", url: "", own: false }] }])).toEqual([{ type: "send_dm", text: "Hi", buttons: [{ label: "Yes", payload: "yes" }] }]);
    // A link button saves only its URL, trims both fields, and comes back as a link draft.
    expect(stepsBody([linked("Hi", ["  Site  ", "  https://example.com/a  "])])).toEqual([
      { type: "send_dm", text: "Hi", buttons: [{ label: "Site", url: "https://example.com/a" }] },
    ]);
    const linkSaved = { ...saved, steps: [{ type: "send_dm", text: "Hi", buttons: [{ label: "Site", url: "https://example.com" }] }] } as Automation;
    expect(canEdit(linkSaved)).toBe(true);
    expect(draftOf(linkSaved).steps[0]).toMatchObject({ buttons: [{ label: "Site", kind: "link", payload: "", url: "https://example.com" }] });
    expect(canEdit({ ...saved, steps: [{ type: "send_dm", text: "Hi", buttons: [{ label: "Site", payload: "x", url: "https://example.com" }] }] } as Automation)).toBe(false);
    expect(flowOutline([
      { type: "send_dm", text: "Hi", buttons: [{ label: "Site", url: "https://example.com" }] },
    ])).toBe("DM");
  });

  it("drops what a new trigger can't send from the steps", () => {
    const d = { ...draftOf(saved), steps: [dm("See {page} now"), newStep("reply_publicly", "Thanks"), wait("5"), dm("Bye")] };
    const next = changeTrigger(d, "dm_received");
    expect(next.dropped).toEqual(["public reply steps", "{page} in the steps"]);
    expect(stepsBody(next.draft.steps)).toEqual([{ type: "send_dm", text: "See now" }, { type: "wait", minutes: 5 }, { type: "send_dm", text: "Bye" }]);
    expect(changeTrigger(d, "mention_received").dropped).toEqual([]);
  });

  it("keeps a DM's image, and says where Meta takes none", () => {
    const image = "https://brain.example/media/a.png";
    const pic: Dm = { ...dm("Here it is"), image };
    const step = { type: "send_dm" as const, text: "Here it is", image };
    expect(stepsBody([pic])).toEqual([step]);
    expect(draftOf({ ...saved, actions: [], steps: [step] }).steps[0]).toMatchObject({ image });
    expect(canEdit({ ...saved, actions: [], steps: [step] })).toBe(true);
    expect(sameSteps([step], [{ type: "send_dm", text: "Here it is" }])).toBe(false);
    expect(toSimple([pic]).dropped).toEqual(["1 image"]);
    const said = (steps: StepDraft[], trigger: Draft["trigger"], ...providers: string[]) => flowProblems(steps, trigger, providers).map((p) => [p.step, p.text]);
    const reply: StepDraft = { id: newStep("wait_for_reply").id, type: "wait_for_reply", amount: "1", unit: "days" };
    expect(said([pic], "dm_received", "facebook", "instagram")).toEqual([]);
    expect(said([pic], "comment_received", "facebook")).toEqual([[0, expect.stringContaining("can't carry an image")]]);
    expect(said([dm("Want it?"), reply, pic], "comment_received", "instagram")).toEqual([]);
    expect(said([pic], "dm_received", "bluesky")).toEqual([[0, expect.stringContaining("only on Facebook and Instagram")]]);
    // With another network beside Meta, or no account named, the text still goes where the image can't.
    expect(said([pic], "comment_received", "bluesky", "facebook")).toEqual([]);
    expect(said([pic], "comment_received")).toEqual([]);
    expect(said([{ ...dm("Hi"), sending: true }], "dm_received")).toEqual([[0, expect.stringContaining("still uploading")]]);
  });

  it("listens for button payloads only under the button trigger", () => {
    const d = draftOf(undefined, "button-follow-up", "guide_yes");
    expect(d).toMatchObject({ trigger: "button_clicked", payloads: ["guide_yes"], flow: false });
    expect(draftOf(undefined, "button-follow-up", "Not OK").payloads).toEqual([]);
    expect(draftOf(undefined, "welcome", "guide_yes").payloads).toEqual([]);
    const input = automationInput(d, { social_set_id: "s1", account_ids: [] }, []);
    expect(input.conditions).toEqual({ social_set_id: "s1", account_ids: [], payloads: ["guide_yes"] });
    expect(input.actions).toEqual([{ type: "send_dm", text: "Thanks, {name}! Here is more: " }]);
    const moved = changeTrigger(d, "dm_received");
    expect(moved.dropped).toEqual(["button payloads"]);
    expect(automationInput(moved.draft, { social_set_id: null, account_ids: [] }, []).conditions).not.toHaveProperty("payloads");
    expect(reason("automation_changed")).toContain("changed or switched off");
  });
});

describe("tag the contact", () => {
  const tagged = { ...full, tags: ["vip", "lead"] };

  it("sends tags as actions beside the others, three at most, under every trigger", () => {
    expect(automationInput(tagged, scope, uris).actions).toEqual([
      { type: "send_dm", text: "Hi {name}, see {page}" },
      { type: "reply_publicly", text: "Sent you a DM" },
      { type: "tag_contact", tag: "vip" },
      { type: "tag_contact", tag: "lead" },
    ]);
    expect(automationInput({ ...tagged, tags: ["a", "b", "c", "d"] }, scope, uris).actions?.filter((a) => a.type === "tag_contact")).toHaveLength(3);
    const follower = automationInput({ ...changeTrigger(tagged, "new_follower").draft, dm: "Hi" }, scope, []);
    expect(follower.actions).toEqual([{ type: "send_dm", text: "Hi" }, { type: "tag_contact", tag: "vip" }, { type: "tag_contact", tag: "lead" }]);
  });

  it("reads the tags of a saved automation back and names them in the summary", () => {
    const actions = automationInput(tagged, scope, uris).actions!;
    const saved = { id: "a", number: 1, name: "A", active: true, activated_at: "", trigger: "comment_received", conditions: scope, actions, fallback_public_reply: null, created_by: null, created_at: "", updated_at: "" } as const;
    expect(canEdit(saved)).toBe(true);
    expect(draftOf(saved)).toMatchObject({ dm: "Hi {name}, see {page}", publicReply: "Sent you a DM", tags: ["vip", "lead"] });
    expect(actionsSummary(saved)).toBe("Sends a DM and replies publicly, tag: vip, tag: lead");
    // An action in a shape this page does not know leaves the automation read-only.
    expect(canEdit({ ...saved, actions: [...actions, { type: "add_to_list", list: "x" } as never] })).toBe(false);
    expect(canEdit({ ...saved, actions: [], steps: [{ type: "send_dm", text: "Hi" }, { type: "tag_contact", tag: "vip", extra: 1 } as never] })).toBe(false);
  });

  it("takes a post's own number as a post to watch, and says why a Threads action did not go", () => {
    const accounts = [{ provider: "threads", handle: "the_nomadic_dev", external_id: "1" }];
    // A number is a post only where the accounts in scope have such posts (Threads, Facebook, Instagram).
    expect(postUri("17900000000000001", accounts)).toBeNull();
    expect(postUri("17900000000000001", accounts, true)).toBe("17900000000000001");
    expect(postUri(" 17900000000000001 ", accounts, true)).toBe("17900000000000001");
    for (const bad of ["123", "12345678abc", "9".repeat(26)]) expect(postUri(bad, accounts, true), bad).toBeNull();
    expect(postUri("https://bsky.app/profile/x.bsky.social/post/3abc", [{ provider: "bluesky", handle: "x.bsky.social", external_id: "did:plc:x" }], true)).toBe("at://did:plc:x/app.bsky.feed.post/3abc");
    expect(postUri("https://www.threads.com/@the_nomadic_dev/post/DAbc", accounts)).toBeNull();
    for (const code of ["threads_no_dm", "threads_no_like", "threads_nested", "threads_replies_closed", "threads_permission_missing"]) {
      expect(reason(code), code).not.toBe(code.replaceAll("_", " "));
    }
    expect(reason("threads_no_dm")).toContain("public reply");
    expect(reason("threads_no_like")).toContain("no like");
    expect(reason("threads_nested")).toContain("directly under");
    expect(reason("threads_replies_closed")).toContain("limited who can reply");
    expect(reason("not_our_thread")).toContain("nothing was done");
  });

  it("holds a Threads flow to replies and mentions, a public reply and 500 bytes", () => {
    const reply = (text: string): StepDraft => ({ ...newStep("reply_publicly"), text }) as StepDraft;
    expect(flowProblems([reply("Thanks!")], "comment_received", ["threads"])).toEqual([]);
    expect(flowProblems([reply("Thanks!")], "mention_received", ["threads"])).toEqual([]);
    // No DM, and no trigger Threads lacks; a mixed scope is left to brain.
    expect(flowProblems([newStep("send_dm", "Hi")], "comment_received", ["threads"])).toEqual([{ step: 0, text: "Threads has no DMs and no private reply. Use a public reply." }]);
    expect(flowProblems([reply("Hi")], "new_follower", ["threads"]).map((p) => p.step)).toEqual([0, null]);
    expect(flowProblems([newStep("send_dm", "Hi")], "comment_received", ["threads", "bluesky"])).toEqual([]);
    // A Threads reply may be 400 characters (the limit is 500), where any other network stops at 300.
    expect(flowProblems([reply("a".repeat(400))], "comment_received", ["threads"])).toEqual([]);
    expect(flowProblems([reply("a".repeat(400))], "comment_received", ["bluesky"]).length).toBe(1);
    expect(replyLimit(["threads"]).max).toBe(500);
    expect(replyLimit(["threads", "x"]).max).toBe(300);
    expect(threadsProblems("comment_received", false)).toEqual([]);
    expect(threadsProblems("dm_received", true).length).toBe(2);
    // 126 emoji are 504 bytes.
    expect(flowProblems([reply("😀".repeat(126))], "comment_received", ["threads"])[0]?.text).toContain("Too long for Threads");
    expect(flowProblems([reply("😀".repeat(125))], "comment_received", ["threads"])).toEqual([]);
  });

  it("holds a Mastodon automation to replies and mentions, answered in public", () => {
    const said = (steps: StepDraft[], trigger: Trigger, networks = ["mastodon"]) => flowProblems(steps, trigger, networks);
    const reply = newStep("reply_publicly", "Thanks!");
    expect(said([reply], "comment_received")).toEqual([]);
    expect(said([reply], "mention_received")).toEqual([]);
    expect(said([newStep("send_dm", "Hi")], "comment_received")).toEqual([{ step: 0, text: "Automations send no private messages on Mastodon. Use a public reply." }]);
    expect(said([reply, newStep("like_comment"), newStep("hide_comment")], "comment_received").map((p) => p.step)).toEqual([1, 2]);
    expect(said([newStep("send_dm", "Hi")], "dm_received").map((p) => p.step)).toEqual([null, 0]);
    // A mixed scope is left to brain, which skips the Mastodon items.
    expect(said([newStep("send_dm", "Hi")], "comment_received", ["mastodon", "bluesky"])).toEqual([]);
    expect(mastodonProblems("mention_received", false)).toEqual([]);
    expect(mastodonProblems("dm_received", true)).toHaveLength(2);
    for (const t of ["comment_received", "mention_received"] as const) expect(triggers[t].networks).toContain("mastodon");
    for (const code of ["mastodon_unsupported_trigger", "mastodon_no_dm", "mastodon_replies_only"]) expect(blockText[code], code).toBeTruthy();
    for (const code of ["mastodon_no_dm", "mastodon_post_gone", "mastodon_unsure", "send_unsure", "mastodon_failed", "mastodon_reconnect_required"]) {
      expect(reason(code), code).not.toBe(code.replaceAll("_", " "));
    }
  });

  it("reads a Mastodon link as a post only on the account's own server, whose id it holds", () => {
    const accounts = [{ provider: "mastodon", handle: "@us@m.example", external_id: "109@m.example" }];
    expect(postUri("https://m.example/@us/113650000000000001", accounts)).toBe("113650000000000001");
    expect(postUri("https://M.example/@Us/113650000000000001/?x=1", accounts)).toBe("113650000000000001");
    // Another server numbers the same post its own way, and another person's post is not ours.
    for (const other of ["https://far.example/@us@m.example/5", "https://far.example/@us/5", "https://m.example/@bob/5", "https://m.example/@us"]) {
      expect(postUri(other, accounts), other).toBeNull();
    }
  });

  it("is a flow step that sends nothing: saved clean, outlined, and never the flow's only step", () => {
    const tag = { ...newStep("tag_contact"), tag: "  VIP, Gold " };
    const steps = [newStep("send_dm", "Hi"), tag];
    expect(flowProblems(steps, "dm_received")).toEqual([]);
    expect(stepsBody(steps)).toEqual([{ type: "send_dm", text: "Hi" }, { type: "tag_contact", tag: "vip gold" }]);
    expect(flowOutline(stepsBody(steps))).toBe("DM, tag: vip gold");
    expect(canEdit({ id: "f", number: 2, name: "F", active: true, activated_at: "", trigger: "dm_received", conditions: scope, actions: [], fallback_public_reply: null, created_by: null, created_at: "", updated_at: "", steps: stepsBody(steps) })).toBe(true);
    expect(flowProblems([tag], "dm_received")).toEqual([{ step: null, text: "A flow needs at least one step that sends something. Add a DM, or a mail to your team or a moderation step." }]);
    expect(flowProblems([newStep("send_dm", "Hi"), newStep("tag_contact")], "dm_received")).toEqual([{ step: 1, text: "Write the tag: 1 to 30 characters, no commas." }]);
  });

  it("moves between one reply and a flow with the tags", () => {
    const flow = toFlow(tagged);
    expect(flow.dropped).toEqual(["the fallback reply"]);
    expect(stepsBody(flow.steps).slice(2)).toEqual([{ type: "tag_contact", tag: "vip" }, { type: "tag_contact", tag: "lead" }]);
    expect(toSimple(flow.steps)).toMatchObject({ tags: ["vip", "lead"], dropped: [] });
    const many = [newStep("send_dm", "Hi"), ...["a", "b", "c", "d", "a"].map((t) => newStep("tag_contact", t))];
    expect(toSimple(many)).toMatchObject({ tags: ["a", "b", "c"], dropped: ["1 more tag"] });
  });
});

describe("assigning to a teammate", () => {
  const dm = (text = "Hi") => newStep("send_dm", text);

  it("saves an assignment beside the reply or as a flow step, and reads it back", () => {
    const one = { ...full, fallbackOn: false, fallback: "", dm: "Hi", publicReply: "", assign: "u-1" };
    const actions = automationInput(one, scope, uris).actions;
    expect(actions).toEqual([{ type: "send_dm", text: "Hi" }, { type: "assign", user_id: "u-1" }]);
    const saved = { id: "a", number: 1, name: "Assign", active: true, activated_at: "", trigger: "dm_received", conditions: { account_ids: [] }, actions, fallback_public_reply: null, created_by: null, created_at: "", updated_at: "" } as Automation;
    expect(canEdit(saved)).toBe(true);
    expect(draftOf(saved)).toMatchObject({ flow: false, assign: "u-1" });
    expect(automationInput({ ...one, assign: "" }, scope, uris).actions).toEqual([{ type: "send_dm", text: "Hi" }]);
    expect(automationInput({ ...one, assign: null }, scope, uris).actions).toEqual([{ type: "send_dm", text: "Hi" }]);
    // Assign or tag the contact alone still does something.
    expect(automationInput({ ...one, dm: "", tags: ["vip"] }, scope, uris).actions).toEqual([{ type: "tag_contact", tag: "vip" }, { type: "assign", user_id: "u-1" }]);

    const flow = toFlow(one);
    expect(flow.steps.at(-1)).toMatchObject({ type: "assign", userId: "u-1" });
    expect(stepsBody(flow.steps)).toEqual([{ type: "send_dm", text: "Hi" }, { type: "assign", user_id: "u-1" }]);
    expect(toSimple(flow.steps)).toMatchObject({ dm: "Hi", assign: "u-1" });
    const flowSaved = { ...saved, actions: [], steps: stepsBody(flow.steps), fallback_public_reply: null };
    expect(canEdit(flowSaved)).toBe(true);
    expect(draftOf(flowSaved)).toMatchObject({ flow: true, assign: "u-1", steps: [{ type: "send_dm" }, { type: "assign", userId: "u-1" }] });
  });

  it("checks the teammate is picked and still on the team", () => {
    const step = (userId: string) => ({ ...newStep("assign", userId) });
    expect(flowProblems([dm(), step("u-1")], "dm_received", [], ["u-1"])).toEqual([]);
    expect(flowProblems([dm(), step("")], "dm_received", [], ["u-1"]).map((p) => p.text)).toContain("Pick a teammate to assign it to.");
    expect(flowProblems([dm(), step("gone")], "dm_received", [], ["u-1"]).map((p) => p.text)).toContain("That teammate is no longer on the team. Pick another.");
    expect(flowProblems([dm(), step("u-1"), step("u-1")], "dm_received", [], ["u-1"]).map((p) => p.text)).toContain("Assign it can be in a flow once.");
    // A flow still needs a step that does something: an assignment alone is not one.
    expect(flowProblems([step("u-1")], "dm_received", [], ["u-1"]).map((p) => p.text)).toContain("A flow needs at least one step that sends something. Add a DM, or a mail to your team or a moderation step.");
    // A like or repost has nobody to message, but with a mail beside it a teammate can still be assigned.
    expect(flowProblems([newStep("notify_team"), step("u-1")], "like_received", [], ["u-1"])).toEqual([]);
    // Switching to one reply keeps the assignment and names a second one as dropped.
    expect(toSimple([dm(), step("u-1"), step("u-2")])).toMatchObject({ dm: "Hi", assign: "u-1", dropped: ["1 assignment"] });
  });
});

describe("duplicateDraft", () => {
  const source = (extra: Partial<Automation>): Automation => ({
    id: "a1",
    number: 3,
    name: "Guide flow",
    active: true,
    activated_at: "",
    trigger: "comment_received",
    conditions: { social_set_id: null, account_ids: ["c1"], keywords: ["guide"], post_remote_ids: [], first_per_author: true },
    actions: [],
    fallback_public_reply: null,
    created_by: null,
    created_at: "",
    updated_at: "",
    ...extra,
  });
  const payloads = (d: Draft) => d.steps.flatMap((s) => (s.type === "send_dm" ? s.buttons.filter((b) => b.kind === "payload").map((b) => b.payload) : []));

  it("is switched off and named as a copy, within the 60 characters a name takes", () => {
    const d = duplicateDraft(source({ actions: [{ type: "send_dm", text: "Hi" }, { type: "tag_contact", tag: "vip" }], fallback_public_reply: "Check your DMs" }));
    expect(d).toMatchObject({ name: "Guide flow (copy)", active: false, flow: false, dm: "Hi", tags: ["vip"], fallbackOn: true, fallback: "Check your DMs", keywords: ["guide"], firstPerAuthor: true });
    const long = duplicateDraft(source({ name: "n".repeat(60), actions: [{ type: "send_dm", text: "Hi" }] }));
    expect(long.name).toBe(`${"n".repeat(53)} (copy)`);
    expect(long.name).toHaveLength(60);
  });

  it("copies the steps and gives every button a payload no button of the original or the copy has", () => {
    const steps = [
      { type: "send_dm" as const, text: "Want it?", buttons: [{ label: "Yes", payload: "yes" }, { label: "Yes!", payload: "yes-2" }] },
      { type: "wait" as const, minutes: 60 },
      { type: "send_dm" as const, text: "Sure?", buttons: [{ label: "No", payload: "no" }] },
      { type: "tag_contact" as const, tag: "asked" },
    ];
    const d = duplicateDraft(source({ steps }));
    expect(d.flow).toBe(true);
    expect(payloads(d)).toEqual(["yes-3", "yes-2-2", "no-2"]);
    expect(new Set([...payloads(d), "yes", "yes-2", "no"]).size).toBe(6);
    expect(payloads(d).every(payloadOk)).toBe(true);
    // Nothing the form refuses, and everything else as it was.
    expect(flowProblems(d.steps, "comment_received")).toEqual([]);
    expect(stepsBody(d.steps).map((s) => (s.type === "send_dm" ? { ...s, buttons: s.buttons?.map((b) => b.label) } : s))).toEqual([
      { type: "send_dm", text: "Want it?", buttons: ["Yes", "Yes!"] },
      { type: "wait", minutes: 60 },
      { type: "send_dm", text: "Sure?", buttons: ["No"] },
      { type: "tag_contact", tag: "asked" },
    ]);
  });

  it("keeps a link button as it is when copying", () => {
    const steps = [
      { type: "send_dm" as const, text: "See", buttons: [{ label: "Site", url: "https://example.com" }, { label: "Yes", payload: "yes" }] },
    ];
    const d = duplicateDraft(source({ steps }));
    expect(stepsBody(d.steps)).toEqual([
      { type: "send_dm", text: "See", buttons: [{ label: "Site", url: "https://example.com" }, { label: "Yes", payload: "yes-2" }] },
    ]);
    expect(sameSteps(stepsBody(d.steps), [{ type: "send_dm", text: "See", buttons: [{ label: "Site", url: "https://example.com/" }, { label: "Yes", payload: "yes-2" }] }])).toBe(false);
  });

  it("keeps the payloads a button automation listens for", () => {
    const d = duplicateDraft(source({ trigger: "button_clicked", conditions: { social_set_id: null, account_ids: [], payloads: ["yes"] }, actions: [{ type: "send_dm", text: "Hi" }] }));
    expect(d.payloads).toEqual(["yes"]);
  });
});

describe("sameSteps", () => {
  it("compares steps whatever the order of their keys, and no buttons with none", () => {
    expect(sameSteps([{ type: "send_dm", text: "Hi", buttons: [] }, { type: "wait", minutes: 5 }], [{ text: "Hi", type: "send_dm" }, { minutes: 5, type: "wait" }])).toBe(true);
    expect(sameSteps([{ type: "send_dm", text: "Hi" }], [{ type: "send_dm", text: "Hi!" }])).toBe(false);
    expect(sameSteps([{ type: "send_dm", text: "Hi" }], [{ type: "reply_publicly", text: "Hi" }])).toBe(false);
    expect(sameSteps([{ type: "send_dm", text: "Hi", buttons: [{ label: "Yes", payload: "yes" }] }], [{ type: "send_dm", text: "Hi", buttons: [{ label: "Yes", payload: "y" }] }])).toBe(false);
    expect(sameSteps(null, undefined)).toBe(true);
    expect(sameSteps(null, [{ type: "send_dm", text: "Hi" }])).toBe(false);
  });
});

describe("filterRuns", () => {
  const run = (id: string, status: Run["status"]) => ({ id, status }) as Run;
  const runs = [run("1", "sent"), run("2", "failed"), run("3", "skipped"), run("4", "waiting"), run("5", "running"), run("6", "failed")];
  it("keeps every run under All and only its own status under a chip", () => {
    expect(filterRuns(runs, "all")).toBe(runs);
    expect(filterRuns(runs, "failed").map((r) => r.id)).toEqual(["2", "6"]);
    expect(filterRuns(runs, "waiting").map((r) => r.id)).toEqual(["4"]);
    expect(filterRuns(runs, "sent").map((r) => r.id)).toEqual(["1"]);
    expect(filterRuns([], "skipped")).toEqual([]);
  });
});

describe("proportions", () => {
  it("is null when nothing ran, so the bar stays empty", () => {
    expect(proportions({ sent: 0, skipped: 0, failed: 0 })).toBeNull();
  });
  it("shares 100 percent between sent, skipped and failed", () => {
    expect(proportions({ sent: 12, skipped: 3, failed: 1 })).toEqual({ sent: 75, skipped: 18.75, failed: 6.25 });
    expect(proportions({ sent: 0, skipped: 0, failed: 2 })).toEqual({ sent: 0, skipped: 0, failed: 100 });
    const p = proportions({ sent: 1, skipped: 1, failed: 1 })!;
    expect(p.sent + p.skipped + p.failed).toBeCloseTo(100);
  });
});

describe("the template gallery", () => {
  it("puts every template in a group, and marks two as popular", () => {
    expect(templates.every((t) => TEMPLATE_GROUPS.includes(t.group))).toBe(true);
    expect(TEMPLATE_GROUPS.every((g) => templates.some((t) => t.group === g))).toBe(true);
    expect(templates.filter((t) => t.popular).map((t) => t.id)).toEqual(["comment-to-dm", "welcome"]);
    expect(TRIGGERS.every((t) => triggers[t].networks.length > 0)).toBe(true);
  });
});

describe("AI steps", () => {
  const scope = { social_set_id: null, account_ids: [] };
  const saved = (steps: Automation["steps"]): Automation => ({ id: "a", number: 1, name: "A", active: true, activated_at: "", trigger: "comment_received", conditions: scope, actions: [], fallback_public_reply: null, created_by: null, created_at: "", updated_at: "", steps });

  it("saves the prompt, loads it back and counts as a send", () => {
    const steps = [newStep("ai_send_dm", "Thank them"), newStep("ai_reply_publicly", "Say hi")];
    expect(flowProblems(steps, "comment_received")).toEqual([]);
    const body = stepsBody(steps);
    expect(body).toEqual([
      { type: "ai_send_dm", prompt: "Thank them" },
      { type: "ai_reply_publicly", prompt: "Say hi" },
    ]);
    expect(canEdit(saved(body))).toBe(true);
    expect(canEdit(saved([{ type: "ai_send_dm", prompt: "x", text: "y" } as never]))).toBe(false);
    expect(stepsBody(draftOf(saved(body)).steps)).toEqual(body);
    expect(flowOutline(body)).toBe("AI DM, AI public reply");
    expect(sameSteps(body, [{ type: "ai_send_dm", prompt: "Thank them" }, { type: "ai_reply_publicly", prompt: "Say hi" }])).toBe(true);
    expect(sameSteps(body, [{ type: "ai_send_dm", prompt: "Other" }, { type: "ai_reply_publicly", prompt: "Say hi" }])).toBe(false);
  });

  it("finds what brain would refuse in a prompt", () => {
    expect(flowProblems([newStep("ai_send_dm", " ")], "dm_received")).toEqual([{ step: 0, text: "Write the prompt." }]);
    expect(flowProblems([newStep("ai_send_dm", "x".repeat(2001))], "dm_received")).toEqual([{ step: 0, text: "Too long: at most 2000 characters." }]);
    expect(flowProblems([newStep("ai_send_dm", "See {page}")], "comment_received")).toEqual([{ step: 0, text: "The AI can't use {page}. Remove it." }]);
    expect(flowProblems([newStep("ai_send_dm", "Greet {name}")], "comment_received")).toEqual([{ step: 0, text: "The AI is given their name already. Remove {name}." }]);
    expect(flowProblems([newStep("ai_reply_publicly", "Hi")], "dm_received")).toContainEqual({ step: 0, text: "This trigger has nothing to reply under. Remove this step." });
  });

  it("is dropped by a trigger with nothing to reply under, and by One reply", () => {
    const d = { ...draftOf(), flow: true, steps: [newStep("send_dm", "Hi"), newStep("ai_reply_publicly", "Say hi")] };
    const { draft, dropped } = changeTrigger(d, "dm_received");
    expect(dropped).toContain("public reply steps");
    expect(draft.steps.map((s) => s.type)).toEqual(["send_dm"]);
    expect(toSimple([newStep("send_dm", "Hi"), newStep("ai_send_dm", "x")]).dropped).toEqual(["1 AI step"]);
  });

  it("names its results and reasons", () => {
    expect(reason("no_ai_credits")).toBe("This month's AI replies and your AI credits are used up");
    expect(reason("ai_link")).toBe("Not sent: the AI added a link, address or @handle that is not in your prompt");
    expect(reason("ai_leak")).toBe("Not sent: the AI repeated your prompt");
    expect(reason("ai_rule")).toBe("Not sent: the AI broke one of your reply rules twice");
    expect(actionsSummary({ actions: [{ type: "ai_send_dm", prompt: "x" }], fallback_public_reply: null, steps: null })).toBe("AI DM");
  });
});

describe("flowProblems with a Facebook or Instagram scope", () => {
  const dm = (text: string) => newStep("send_dm", text);
  const wait = (amount: number, unit: "minutes" | "hours" | "days") => ({ ...newStep("wait"), amount: String(amount), unit }) as ReturnType<typeof newStep>;
  const texts = (steps: ReturnType<typeof newStep>[], trigger: Draft["trigger"], providers: string[]) => flowProblems(steps, trigger, providers).map((p) => p.step);

  it("checks Meta's rules only when every account is Facebook or Instagram", () => {
    const two = [dm("Hi"), wait(5, "minutes"), dm("Again")];
    expect(texts(two, "comment_received", ["facebook"])).toEqual([2]);
    expect(texts(two, "comment_received", ["facebook", "bluesky"])).toEqual([]);
    expect(texts(two, "comment_received", [])).toEqual([]);
    expect(texts([dm("Hi"), wait(1, "days"), dm("Later")], "dm_received", ["instagram"])).toEqual([2]);
    expect(texts([dm("Hi"), wait(23, "hours"), dm("Later")], "dm_received", ["instagram"])).toEqual([]);
    expect(texts([newStep("reply_publicly", "Hi"), wait(7, "days"), dm("Late")], "comment_received", ["facebook"])).toEqual([2]);
    expect(texts([dm("ক".repeat(400))], "dm_received", ["instagram"])).toEqual([0]);
    expect(texts([dm("ক".repeat(400))], "dm_received", ["facebook"])).toEqual([]);
  });
});

describe("waiting for a reply and the steps that send nothing", () => {
  const dm = (text = "Hi") => newStep("send_dm", text);
  const wait = (type: "wait" | "wait_for_reply", amount = "1", unit: "minutes" | "hours" | "days" = "hours") => ({ ...newStep(type), amount, unit });

  it("treats a wait for a reply as a wait: never first or last, and a valid time", () => {
    expect(flowProblems([wait("wait_for_reply"), dm()], "dm_received").map((p) => p.text)).toContain("A flow can't start with a wait. Move a DM above it.");
    expect(flowProblems([dm(), wait("wait_for_reply")], "dm_received").map((p) => p.text)).toContain("A flow can't end with a wait. Add a step after it, or remove it.");
    expect(flowProblems([dm(), wait("wait_for_reply", "9", "days"), dm()], "dm_received").map((p) => p.text)).toContain("Wait between 1 minute and 7 days, as a whole number.");
    expect(flowProblems([dm(), wait("wait_for_reply"), dm()], "dm_received")).toEqual([]);
  });

  it("lets a comment's flow send more after the person has written, as Meta does", () => {
    const meta = ["facebook"];
    // Two DMs in a row answer one comment: one private reply only.
    expect(flowProblems([dm(), dm("Two")], "comment_received", meta).map((p) => p.step)).toEqual([1]);
    // With a wait for their reply between, the second goes in their conversation.
    expect(flowProblems([dm(), wait("wait_for_reply", "1", "days"), dm("Two"), dm("Three")], "comment_received", meta)).toEqual([]);
    // The new 24 hours still end: a wait of a day after the answer is too long.
    expect(flowProblems([dm(), wait("wait_for_reply", "1", "days"), wait("wait", "2", "days"), dm("Two")], "comment_received", meta).map((p) => p.step)).toEqual([3]);
  });

  it("counts a mail, a hide or a like as doing something, once each, and hide and like for comments only", () => {
    expect(flowProblems([newStep("hide_comment")], "comment_received")).toEqual([]);
    expect(flowProblems([newStep("hide_comment")], "dm_received").map((p) => p.text)).toContain("Hiding works on comments, and liking and reposting on comments and mentions. Remove those steps.");
    expect(flowProblems([newStep("notify_team"), newStep("notify_team"), dm()], "dm_received").map((p) => p.text)).toContain("Mail your team can be in a flow once.");
    expect(flowProblems([newStep("stop_automations")], "dm_received")).toHaveLength(1);
  });

  it("saves the steps as brain takes them and keeps what the builder can't show out of it", () => {
    const steps = [dm(), wait("wait_for_reply", "2", "hours"), newStep("notify_team"), newStep("like_comment")];
    expect(stepsBody(steps)).toEqual([{ type: "send_dm", text: "Hi" }, { type: "wait_for_reply", minutes: 120 }, { type: "notify_team" }, { type: "like_comment" }]);
    const a = (steps: unknown[]) => ({ trigger: "comment_received", conditions: { account_ids: [] }, actions: [], steps }) as unknown as Parameters<typeof canEdit>[0];
    expect(canEdit(a([{ type: "send_dm", text: "x" }, { type: "wait_for_reply", minutes: 5 }, { type: "hide_comment" }]))).toBe(true);
    expect(canEdit(a([{ type: "send_dm", text: "x" }, { type: "assign", user_id: "u1" }]))).toBe(true);
    expect(canEdit(a([{ type: "send_dm", text: "x" }, { type: "assign" }]))).toBe(false);
    expect(canEdit(a([{ type: "send_dm", text: "x" }, { type: "assign", user_id: "" }]))).toBe(false);
    expect(canEdit(a([{ type: "send_dm", text: "x" }, { type: "assign", user_id: "u1", extra: "x" }]))).toBe(false);
    // A condition the builder has no field for would be lost on a save.
    const withCondition = (conditions: object) => ({ trigger: "comment_received", conditions: { account_ids: [], ...conditions }, actions: [{ type: "send_dm", text: "x" }] }) as unknown as Parameters<typeof canEdit>[0];
    expect(canEdit(withCondition({ has_link: true, sentiment: ["negative"] }))).toBe(true);
    for (const c of [{ when: { zone: "UTC" } }, { question: true }, { languages: ["en"] }]) expect(canEdit(withCondition(c))).toBe(false);
    expect(sameSteps([{ type: "wait_for_reply", minutes: 5 }, { type: "notify_team" }], [{ type: "wait_for_reply", minutes: 5 }, { type: "notify_team" }])).toBe(true);
    expect(sameSteps([{ type: "wait_for_reply", minutes: 5 }], [{ type: "wait", minutes: 5 }])).toBe(false);
    expect(flowOutline([{ type: "send_dm", text: "x" }, { type: "wait_for_reply", minutes: 60 }, { type: "hide_comment" }])).toBe("DM, wait for a reply up to 1 hour, hide the comment");
  });
});

describe("the link rule, the mood and the extra actions of one reply", () => {
  it("sends only what the trigger reads, and the extras that apply", () => {
    const d = { ...full, hasLink: "yes" as const, sentiment: ["negative" as const], also: ["hide_comment" as const, "notify_team" as const, "stop_automations" as const], dm: "", publicReply: "", tags: [] };
    const input = automationInput(d, scope, uris);
    expect(input.conditions).toMatchObject({ has_link: true, sentiment: ["negative"] });
    expect(input.actions).toEqual([{ type: "notify_team" }, { type: "hide_comment" }, { type: "stop_automations" }]);
    // A DM has no comment to hide; a button tap and a follow carry no text.
    const dm = automationInput({ ...d, trigger: "dm_received", payloads: [] }, scope, uris);
    expect(dm.actions).toEqual([{ type: "notify_team" }, { type: "stop_automations" }]);
    expect(automationInput({ ...d, trigger: "story_mention" }, scope, uris).conditions).not.toHaveProperty("has_link");
  });

  it("turns an effect-only reply into a flow without an empty DM, and back", () => {
    const d = { ...full, dm: "", publicReply: "", tags: [], also: ["hide_comment" as const] };
    const flow = toFlow(d);
    expect(flow.steps.map((s) => s.type)).toEqual(["hide_comment"]);
    expect(toSimple(flow.steps).also).toEqual(["hide_comment"]);
  });

  it("reads them back, drops them with a trigger that cannot take them, and says them in the notes", () => {
    const saved = { id: "a", name: "Spam", active: true, activated_at: "", trigger: "comment_received", conditions: { account_ids: [], has_link: false, sentiment: ["positive"] }, actions: [{ type: "like_comment" }, { type: "send_dm", text: "Hi" }], fallback_public_reply: null, created_by: null, created_at: "", updated_at: "" } as unknown as Parameters<typeof draftOf>[0];
    const d = draftOf(saved);
    expect([d.hasLink, d.sentiment, d.also]).toEqual(["no", ["positive"], ["like_comment"]]);
    expect(conditionNotes(saved!.conditions)).toEqual(["Only text without a link", "Mood: positive"]);
    const moved = changeTrigger(d, "new_follower");
    expect(moved.draft).toMatchObject({ hasLink: "any", sentiment: [], also: [] });
    expect(moved.dropped).toEqual(expect.arrayContaining(["the link rule", "the mood rule", "hide, like and repost"]));
  });
});

describe("like, repost and follow back", () => {
  it("fits each action to the triggers that can do it", () => {
    expect(effectFits("hide_comment", "comment_received")).toBe(true);
    expect(effectFits("hide_comment", "mention_received")).toBe(false);
    expect(effectFits("like_comment", "mention_received")).toBe(true);
    expect(effectFits("repost_comment", "like_received")).toBe(false);
    expect(effectFits("follow_back", "like_received")).toBe(true);
    expect(effectFits("notify_team", "dm_received")).toBe(true);
  });

  it("sends them in the form's order, and drops the ones a trigger cannot take", () => {
    const d: Draft = { ...full, dm: "Hi", tags: ["vip"], also: ["notify_team", "like_comment", "repost_comment", "follow_back", "stop_automations"] };
    expect(automationInput(d, scope, uris).actions?.map((a) => a.type)).toEqual(["send_dm", "reply_publicly", "tag_contact", "notify_team", "like_comment", "repost_comment", "follow_back", "stop_automations"]);
    // Nobody to message or tag behind a like: the DM, the tag and the post actions go, and they are named.
    const moved = changeTrigger(d, "like_received");
    expect(moved.dropped).toEqual(expect.arrayContaining(["DM", "tags", "hide, like and repost"]));
    expect(automationInput(moved.draft, scope, uris).actions?.map((a) => a.type)).toEqual(["notify_team", "follow_back", "stop_automations"]);
    // Even a draft that still holds them sends none.
    expect(automationInput({ ...moved.draft, dm: "Hi", tags: ["vip"] }, scope, uris).actions?.map((a) => a.type)).toEqual(["notify_team", "follow_back", "stop_automations"]);
  });

  it("says what a flow cannot hold behind a like", () => {
    const msg = (steps: StepDraft[], t: "like_received" | "comment_received") => flowProblems(steps, t).map((p) => p.text);
    expect(msg([newStep("follow_back"), newStep("notify_team")], "like_received")).toEqual([]);
    expect(msg([newStep("send_dm", "Hi"), newStep("follow_back")], "like_received")).toEqual(["A like or repost has nobody to message or tag. Remove the message, tag and reply steps."]);
    expect(msg([newStep("follow_back"), newStep("wait_for_reply"), newStep("notify_team")], "like_received")).toHaveLength(1);
    expect(msg([newStep("like_comment")], "like_received")[0]).toContain("liking and reposting on comments and mentions");
    expect(msg([newStep("repost_comment"), newStep("follow_back")], "comment_received")).toEqual([]);
  });

  it("keeps follow back and repost to triggers that Bluesky has, and starts no empty DM behind a like", () => {
    expect(effectFits("follow_back", "story_reply")).toBe(false);
    expect(effectFits("follow_back", "button_clicked")).toBe(false);
    expect(effectFits("repost_comment", "comment_received")).toBe(true);
    expect(effectFits("like_comment", "story_reply")).toBe(false);
    // One reply to a flow under a like with nothing ticked: no DM step to fill in, which a like could not send.
    expect(toFlow({ ...full, trigger: "like_received", dm: "", publicReply: "", fallbackOn: false, also: [] }).steps).toEqual([]);
    expect(toFlow({ ...full, trigger: "comment_received", dm: "", publicReply: "", fallbackOn: false, also: [] }).steps.map((s) => s.type)).toEqual(["send_dm"]);
    expect(flowProblems([newStep("wait")], "like_received").map((p) => p.text)[0]).toContain("follow back");
  });

  it("words why an automation did not run", () => {
    expect(whyNot("wrong_post")).toContain("posts this automation is limited to");
    expect(whyNot("wrong_network")).toBe("It came from a network this automation is not limited to");
    expect(whyNot("stopped_by_other")).toContain("stops the newer ones");
    expect(whyNot("a_new_one")).toBe("a new one");
  });
});

describe("x cost", () => {
  it("says what a run costs in dollars and credits", () => {
    expect(costText({ writes: 2, read_usd: 0.015, write_usd: 0.03, total_usd: 0.045, credits: 2.333 })).toBe("About $0.045 a run on X: $0.015 to read it and $0.03 for 2 writes. With billing on that is about 2.3 X credits.");
    expect(costText({ writes: 0, read_usd: 0.02, write_usd: 0, total_usd: 0.02, credits: 0.333 })).toBe("About $0.02 a run on X: $0.02 to read it. With billing on that is about 0.3 X credits.");
    expect(costText({ writes: 1, read_usd: 0.015, write_usd: 0.015, total_usd: 0.03, credits: 1.333 })).toContain("$0.015 for 1 write.");
  });

  it("names why X stopped an automation", () => {
    for (const code of ["x_no_credits", "x_usage_capped", "x_budget", "x_reconnect_required"]) expect(reason(code)).not.toBe(code.replaceAll("_", " "));
    expect(reasonLabel("x_budget")).toBe("X budget used");
  });
});

describe("linkedin", () => {
  it("words every LinkedIn reason and block", () => {
    for (const code of ["linkedin_no_dm", "linkedin_needs_approval", "linkedin_personal_profile", "linkedin_needs_scope", "linkedin_no_automations"]) {
      expect(reason(code), code).not.toBe(code.replaceAll("_", " "));
      expect(blockText[code], code).toBeTruthy();
    }
    for (const code of ["linkedin_unsupported_trigger", "linkedin_no_hide"]) expect(blockText[code], code).toBeTruthy();
  });
});

describe("an AI reply held for review", () => {
  const scope = { account_ids: [] };
  const base = draftOf(undefined, "comment-ai-draft");
  it("starts from the draft template, with the 10 minute cool-down, and sends one ai_draft_reply and no reply text", () => {
    expect(base).toMatchObject({ trigger: "comment_received", publicReply: "", dm: "", cooldown: "10" });
    const input = automationInput({ ...base, keywords: ["price"] }, scope, []);
    expect(input.actions).toEqual([{ type: "ai_draft_reply", prompt: base.aiDraft }]);
    expect(input).toMatchObject({ trigger: "comment_received", cooldown_minutes: 10 });
  });
  it("reads a saved one back, edits it, and says what it does", () => {
    const saved = { ...automationInput(base, scope, []), id: "a1", activated_at: "", created_by: null, created_at: "", updated_at: "" } as Automation;
    expect(canEdit(saved)).toBe(true);
    expect(draftOf(saved).aiDraft).toBe(base.aiDraft);
    expect(actionsSummary(saved)).toBe("Drafts a reply with AI for review");
    expect(actionsSummary({ ...saved, actions: [{ type: "send_dm", text: "hi" }, ...saved.actions, { type: "tag_contact", tag: "lead" }] })).toBe("Sends a DM and drafts a reply with AI for review, tag: lead");
  });
  it("is dropped by a trigger that has nothing to reply under, and becomes a flow step", () => {
    expect(changeTrigger(base, "dm_received")).toMatchObject({ draft: { aiDraft: "" }, dropped: ["AI draft"] });
    expect(automationInput({ ...base, trigger: "dm_received" }, scope, []).actions).toEqual([]);
    const flow = toFlow(base);
    expect(flow.dropped).toEqual([]);
    expect(stepsBody(flow.steps)).toEqual([{ type: "ai_draft_reply", prompt: base.aiDraft }]);
    expect(toSimple(flow.steps).aiDraft).toBe(base.aiDraft);
  });
});

describe("a flow's AI draft step", () => {
  const draft = (text: string): StepDraft => newStep("ai_draft_reply", text) as StepDraft;
  it("is a step of its own, never a send, and rides in the flow", () => {
    const s = draft("Say thanks");
    expect(stepsBody([s])).toEqual([{ type: "ai_draft_reply", prompt: "Say thanks" }]);
    expect(isSend(s)).toBe(false);
    expect(flowOutline(stepsBody([s]) as Step[])).toBe("ai draft for review");
    expect(sameSteps(stepsBody([s]) as Step[], [{ type: "ai_draft_reply", prompt: "Say thanks" }])).toBe(true);
    expect(sameSteps(stepsBody([s]) as Step[], [{ type: "ai_draft_reply", prompt: "Other" }])).toBe(false);
  });
  it("is checked as brain checks it", () => {
    const texts = (steps: StepDraft[], trigger: Draft["trigger"] = "comment_received") => flowProblems(steps, trigger).map((p) => p.text);
    expect(texts([draft("Say thanks")])).toEqual([]);
    expect(texts([draft(" ")], "comment_received")).toContain("Write the prompt.");
    expect(texts([draft("x")], "dm_received")).toContain("This trigger has nothing to reply under. Remove the AI draft.");
    expect(texts([newStep("reply_publicly", "Thanks"), draft("x")])).toContain("Use a public reply or an AI draft, not both.");
    expect(texts([draft("a"), draft("b")])).toContain("AI draft for review can be in a flow once.");
  });
  it("reads a saved flow back as a draft step", () => {
    const saved = {
      name: "Draft flow",
      active: true,
      trigger: "comment_received",
      conditions: { social_set_id: null, account_ids: [], post_remote_ids: [] },
      actions: [],
      steps: [{ type: "ai_draft_reply", prompt: "Say thanks" }],
      fallback_public_reply: null,
    } as unknown as Automation;
    expect(canEdit(saved)).toBe(true);
    const d = draftOf(saved);
    expect(d.flow).toBe(true);
    expect(stepsBody(d.steps)).toEqual([{ type: "ai_draft_reply", prompt: "Say thanks" }]);
    expect(toSimple(d.steps).aiDraft).toBe("Say thanks");
  });
});

describe("a comment rule for some networks", () => {
  it("saves the networks only for a comment or a mention", () => {
    expect(automationInput({ ...full, posts: "", networks: ["instagram"] }, scope, []).conditions).toMatchObject({ networks: ["instagram"] });
    expect(automationInput({ ...full, networks: [] }, scope, []).conditions).not.toHaveProperty("networks");
    expect(automationInput({ ...full, trigger: "dm_received", networks: ["instagram"] }, scope, []).conditions).not.toHaveProperty("networks");
    expect(automationInput({ ...full, trigger: "mention_received", networks: ["x"] }, scope, []).conditions).toMatchObject({ networks: ["x"] });
  });
  it("reads it back, says it, and drops it with a trigger that has no networks rule", () => {
    expect(draftOf({ ...(automationInput({ ...full, networks: ["bluesky", "instagram"] }, scope, []) as Automation), id: "a1", number: 1, activated_at: "", created_by: null, created_at: "", updated_at: "" }).networks).toEqual(["bluesky", "instagram"]);
    expect(conditionNotes({ account_ids: [], networks: ["bluesky", "instagram"] })).toEqual(["On Bluesky and Instagram"]);
    expect(changeTrigger({ ...full, networks: ["instagram"] }, "dm_received")).toMatchObject({ draft: { networks: [] } });
    expect(changeTrigger({ ...full, networks: ["instagram"] }, "dm_received").dropped).toContain("the networks");
  });
});

describe("fitsSet", () => {
  const sets = [
    { id: "s1", account_ids: ["a"] },
    { id: "s2", account_ids: ["b"] },
  ];
  const picked = { id: "s1", ids: ["a"] };
  it("shows everything when nothing is narrowed", () => {
    expect(fitsSet({ account_ids: ["b"] }, { id: "", ids: null }, sets)).toBe(true);
  });
  it("shows an automation that covers every account, under any set", () => {
    expect(fitsSet({ social_set_id: null, account_ids: [] }, picked, sets)).toBe(true);
    expect(fitsSet({}, picked, sets)).toBe(true);
  });
  it("shows one that names the picked set, or an account in it, or a set that shares an account", () => {
    expect(fitsSet({ social_set_id: "s1" }, picked, sets)).toBe(true);
    expect(fitsSet({ account_ids: ["a", "b"] }, picked, sets)).toBe(true);
    expect(fitsSet({ social_set_id: "s3" }, picked, [...sets, { id: "s3", account_ids: ["a", "c"] }])).toBe(true);
  });
  it("hides one that covers only other accounts", () => {
    expect(fitsSet({ account_ids: ["b"] }, picked, sets)).toBe(false);
    expect(fitsSet({ social_set_id: "s2" }, picked, sets)).toBe(false);
    // A set with no accounts (one id no account has) matches none that name accounts.
    expect(fitsSet({ account_ids: ["a"] }, { id: "s9", ids: ["0"] }, sets)).toBe(false);
  });
});
