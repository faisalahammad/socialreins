import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EMAIL_PATH,
  emailBody,
  settingsBody,
  STORAGE_PATH,
  testStorage,
  getServerSettings,
  groupOf,
  mailProviderText,
  removeServerSetting,
  saveServerSettings,
  sendTestMail,
  addAdmin,
  ADMINS_PATH,
  adminSourceText,
  listAdmins,
  removeAdmin,
  appBody,
  appStatusText,
  approvalText,
  inviteState,
  resendInvite,
  resendText,
  listSocialApps,
  removeSocialApp,
  saveSocialApp,
  SOCIAL_APPS_PATH,
  MAX_STORAGE_BYTES,
  parseStorageBytes,
  setStorageBudget,
  inviteSignups,
  invitedText,
  failedQuery,
  listFailedPosts,
  parseFailedFilter,
  previewInvites,
  previewNote,
  listUsers,
  listWaitlist,
  nextPage,
  pageQuery,
  parseDomains,
  parsePage,
  parseVerified,
  previousPage,
  saveSignupSettings,
  showing,
  waitlistQuery,
} from "@/lib/admin";
import { apiUrl } from "@/lib/waitlist";

afterEach(() => vi.unstubAllGlobals());

describe("admin waitlist", () => {
  it("reads ?verified= as brain takes it", () => {
    expect(parseVerified("true")).toBe(true);
    expect(parseVerified("false")).toBe(false);
    expect(parseVerified(null)).toBeNull();
    expect(parseVerified("yes")).toBeNull();
  });

  it.each([
    [null, "/v1/admin/waitlist?limit=50"],
    [true, "/v1/admin/waitlist?verified=true&limit=50"],
    [false, "/v1/admin/waitlist?verified=false&limit=50"],
  ])("asks for verified=%s, and always for a page: without a limit brain sends up to 1000 rows", async (verified, path) => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ total: 0, verified: 0, signups: [] }));
    vi.stubGlobal("fetch", fetch);
    expect(await listWaitlist(verified)).toEqual({ total: 0, verified: 0, signups: [] });
    expect(fetch).toHaveBeenCalledWith(`${apiUrl}${path}`, expect.objectContaining({ credentials: "include" }));
  });

  it("asks for the page with the filters, the search and the page size", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ total: 0, verified: 0, matched: 0, signups: [] }));
    vi.stubGlobal("fetch", fetch);
    await listWaitlist(false, "a+b@", true, { limit: 25, offset: 75 });
    expect(fetch).toHaveBeenCalledWith(`${apiUrl}/v1/admin/waitlist?verified=false&hide_stale=true&q=a%2Bb%40&limit=25&offset=75`, expect.objectContaining({ credentials: "include" }));
  });

  it.each([
    [403, "forbidden", "forbidden"],
    [401, "unauthorized", "signed_out"],
  ])("maps %i %s to %s", async (status, error, result) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error }, { status })));
    expect(await listWaitlist(null)).toBe(result);
  });
});

describe("admin waitlist search and approval", () => {
  it("builds ?verified=&q= without empty parts", () => {
    expect(waitlistQuery(null)).toBe("");
    expect(waitlistQuery(true, "  ")).toBe("?verified=true");
    expect(waitlistQuery(false, " a+b@x.com ")).toBe("?verified=false&q=a%2Bb%40x.com");
    expect(waitlistQuery(null, "acme")).toBe("?q=acme");
    expect(waitlistQuery(false, "", true)).toBe("?verified=false&hide_stale=true");
  });

  it("puts the page in the address, leaving out the defaults", () => {
    expect(waitlistQuery(null, "", false, { limit: 50, offset: 0 })).toBe("");
    expect(waitlistQuery(null, "", false, { limit: 100, offset: 0 })).toBe("?limit=100");
    expect(waitlistQuery(null, "", false, { limit: 50, offset: 150 })).toBe("?offset=150");
    expect(waitlistQuery(false, "x", true, { limit: 25, offset: 50 })).toBe("?verified=false&hide_stale=true&q=x&limit=25&offset=50");
  });

  it("names the person as it is told to, so a masked address stays masked", () => {
    const signup = { id: "w1", email: "harun@gmail.com", source: null, created_at: "", verified_at: "2026-11-01T00:00:00Z", approved_at: "", invite_sent_at: null, invite_unsure_at: null };
    const text = approvalText({ signup, mail: "sent" }, "ha***@gm***.com");
    expect(text).toBe("Approved ha***@gm***.com and sent the invite email.");
    expect(text).not.toContain("harun@gmail.com");
    expect(approvalText({ signup, mail: "already_approved" }, "ha***@gm***.com")).toMatch(/^ha\*\*\*@gm\*\*\*\.com was already approved/);
    expect(approvalText({ signup, mail: "failed" }, "ha***@gm***.com")).toMatch(/^Approved ha\*\*\*@gm\*\*\*\.com, so they/);
    // Without a name it is the address, as before.
    expect(approvalText({ signup, mail: "sent" })).toMatch(/^Approved harun@gmail\.com and sent/);
  });

  it("says what happened to the approval email", () => {
    const signup = { id: "w1", email: "a@example.com", source: null, created_at: "", verified_at: null, approved_at: "", invite_sent_at: null, invite_unsure_at: null };
    expect(approvalText({ signup, mail: "sent" })).toMatch(/sent the invite email\. This email was not verified\.$/);
    const verified = { ...signup, verified_at: "2026-11-01T00:00:00Z" };
    expect(approvalText({ signup: verified, mail: "sent" })).not.toMatch(/not verified/);
    expect(approvalText({ signup, mail: "already_approved" })).toMatch(/already approved\. No new invite email was sent\./);
    // The approval stands, and the words say how to put it right.
    expect(approvalText({ signup, mail: "failed" })).toMatch(/can sign up, but the invite email could not be sent\..*Resend invite/);
  });

  it("says the invite may have been sent when the mail service did not answer, so nobody sends it twice", () => {
    const signup = { id: "w1", email: "harun@gmail.com", source: null, created_at: "", verified_at: "2026-11-01T00:00:00Z", approved_at: "2026-11-02T00:00:00Z", invite_sent_at: null, invite_unsure_at: null };
    const text = approvalText({ signup, mail: "unsure" }, "ha***@gm***.com");
    expect(text).toBe(
      "Approved ha***@gm***.com, so they can sign up. The invite email may already have been sent: the mail service did not answer in time. Check their inbox or the mail provider's log before you choose Resend invite, so they do not get it twice.",
    );
    expect(text).not.toContain("could not be sent");
    expect(text).not.toContain("harun@gmail.com");
    expect(approvalText({ signup: { ...signup, verified_at: null }, mail: "unsure" })).toMatch(/get it twice\. This email was not verified\.$/);
  });

  it("says what a resend did, naming the person as told", () => {
    const signup = { id: "w1", email: "harun@gmail.com", source: null, created_at: "", verified_at: "2026-11-01T00:00:00Z", approved_at: "2026-11-02T00:00:00Z", invite_sent_at: null, invite_unsure_at: null };
    expect(resendText({ signup, mail: "sent" }, "ha***@gm***.com")).toBe("Sent the invite email to ha***@gm***.com.");
    expect(resendText({ signup, mail: "failed" }, "ha***@gm***.com")).toMatch(/^The invite email to ha\*\*\*@gm\*\*\*\.com could not be sent\..*email is set up/);
    expect(resendText({ signup, mail: "sent" })).toBe("Sent the invite email to harun@gmail.com.");
    // A timeout is not a refusal: the mail may be out already, so the words ask for a check before another resend.
    const unsure = resendText({ signup, mail: "unsure" }, "ha***@gm***.com");
    expect(unsure).toBe(
      "The invite email to ha***@gm***.com may already have been sent: the mail service did not answer in time. Check their inbox or the mail provider's log before you choose Resend invite again, so they do not get it twice.",
    );
    expect(unsure).not.toContain("could not be sent");
  });

  it("tells a signup waiting from one invited and one whose invite mail is missing", () => {
    expect(inviteState({ approved_at: null, invite_sent_at: null })).toBeNull();
    expect(inviteState({ approved_at: "2026-11-02T00:00:00Z", invite_sent_at: "2026-11-02T00:01:00Z" })).toBe("sent");
    expect(inviteState({ approved_at: "2026-11-02T00:00:00Z", invite_sent_at: null })).toBe("unsent");
    // An answer from before brain had the field: an approved signup is taken as invited.
    expect(inviteState({ approved_at: "2026-11-02T00:00:00Z" } as never)).toBe("sent");
  });

  it("resends by posting to the signup's own address, and maps a refusal", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ signup: { id: "w 1" }, mail: "sent" }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await resendInvite("w 1")).toEqual({ signup: { id: "w 1" }, mail: "sent" });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/v1\/admin\/waitlist\/w%201\/resend-invite$/);
    expect(fetchMock.mock.calls[0][1].method).toBe("POST");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: "rate_limited" }, { status: 429 })));
    expect(await resendInvite("w1")).toBe("rate_limited");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: "not_found" }, { status: 404 })));
    expect(await resendInvite("w1")).toBe("not_found");
  });
});

describe("admin waitlist invites", () => {
  it("previews with the count and invites by id, as brain takes them", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ eligible: 3, left_today: 100, selected: [] })).mockResolvedValueOnce(Response.json({ sent: 2, failed: 0, capped: 0, skipped: 0, unsure: 0 }));
    vi.stubGlobal("fetch", fetch);
    expect(await previewInvites(2)).toEqual({ eligible: 3, left_today: 100, selected: [] });
    expect(fetch).toHaveBeenLastCalledWith(`${apiUrl}/v1/admin/waitlist-invites?count=2`, expect.objectContaining({ credentials: "include" }));
    expect(await inviteSignups(["a", "b"])).toEqual({ sent: 2, failed: 0, capped: 0, skipped: 0, unsure: 0, failed_signups: [], unsure_signups: [] });
    const [url, init] = fetch.mock.lastCall!;
    expect(url).toBe(`${apiUrl}/v1/admin/waitlist-invites`);
    expect(init).toEqual(expect.objectContaining({ method: "POST", body: JSON.stringify({ ids: ["a", "b"] }) }));
  });

  it("hands over who failed and who is unsure, and tolerates an answer without them", async () => {
    const failed = [{ id: "w1", email: "a@example.com" }];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ sent: 0, failed: 1, capped: 0, skipped: 0, unsure: 0, failed_signups: failed, unsure_signups: [] })));
    expect(await inviteSignups(["w1"])).toMatchObject({ failed: 1, failed_signups: failed, unsure_signups: [] });
  });

  it("maps a stale sign-in to the failure the page explains", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: "reauth_required" }, { status: 403 })));
    expect(await inviteSignups(["a"])).toBe("reauth_required");
  });

  it("says why a preview has nobody to invite, so Preview does not look dead", () => {
    expect(previewNote({ eligible: 0, left_today: 100, selected: [] })).toMatch(/No verified signups are waiting/);
    expect(previewNote({ eligible: 3, left_today: 0, selected: [] })).toMatch(/No invite emails are left today/);
    expect(previewNote({ eligible: 3, left_today: 10, selected: [] })).toBeNull();
  });

  it("says what happened to each kind of signup, and only what happened", () => {
    expect(invitedText({ sent: 1, failed: 0, capped: 0, skipped: 0, unsure: 0 })).toBe("Invited 1 person.");
    expect(invitedText({ sent: 5, failed: 0, capped: 0, skipped: 0, unsure: 0 })).toBe("Invited 5 people.");
    expect(invitedText({ sent: 0, failed: 0, capped: 0, skipped: 2, unsure: 0 })).toBe("Invited 0 people. 2 had been invited already, so no second email went out.");
    expect(invitedText({ sent: 0, failed: 1, capped: 2, skipped: 0, unsure: 0 })).toMatch(/2 must wait.*1 could not be emailed.*email is set up.*Resend invite/);
    // A refused mail keeps its approval now, so nothing says "try them again" as an invite.
    expect(invitedText({ sent: 0, failed: 1, capped: 0, skipped: 0, unsure: 0 })).not.toMatch(/not invited yet|try them again/);
    expect(invitedText({ sent: 0, failed: 0, capped: 0, skipped: 0, unsure: 2 })).toBe(
      "Invited 0 people. 2 invite emails may have been sent (the mail service did not answer in time). Those people are approved. Check their inbox or the mail provider's log before you choose Resend invite, so nobody gets two.",
    );
    expect(invitedText({ sent: 0, failed: 0, capped: 0, skipped: 0, unsure: 1 })).toMatch(/1 invite email may have been sent/);
  });
});

describe("admin list pages", () => {
  const page = (query: string) => parsePage(new URLSearchParams(query));

  it("reads ?q=&limit=&offset= within what brain accepts", () => {
    expect(page("")).toEqual({ q: "", limit: 50, offset: 0 });
    expect(page("q=%20ada%20&limit=20&offset=40")).toEqual({ q: "ada", limit: 20, offset: 40 });
    expect(page("limit=0&offset=-5")).toEqual({ q: "", limit: 50, offset: 0 });
    expect(page("limit=201&offset=1.5")).toEqual({ q: "", limit: 50, offset: 0 });
    expect(page("limit=abc&offset=x")).toEqual({ q: "", limit: 50, offset: 0 });
    // Too big to hold exactly: brain would answer 422.
    expect(page(`limit=${"9".repeat(30)}&offset=${"9".repeat(30)}`)).toEqual({ q: "", limit: 50, offset: 0 });
    expect(page("offset=9007199254740992")).toEqual({ q: "", limit: 50, offset: 0 });
    expect(page("offset=9007199254740991").offset).toBe(Number.MAX_SAFE_INTEGER);
    expect(page(`q=${"a".repeat(300)}`).q).toHaveLength(200);
  });

  it("writes the query without defaults", () => {
    expect(pageQuery({ q: "", limit: 50, offset: 0 })).toBe("");
    expect(pageQuery({ q: "a b", limit: 20, offset: 40 })).toBe("?q=a+b&limit=20&offset=40");
    expect(pageQuery({ q: "", limit: 50, offset: 50 })).toBe("?offset=50");
  });

  it("steps to the previous and next page, or null at an end", () => {
    const p = { q: "x", limit: 50, offset: 50 };
    expect(previousPage(p)).toEqual({ q: "x", limit: 50, offset: 0 });
    expect(previousPage({ ...p, offset: 0 })).toBeNull();
    expect(previousPage({ ...p, offset: 20 })).toEqual({ q: "x", limit: 50, offset: 0 });
    // Past the end, Previous goes straight to the last page with rows.
    expect(previousPage({ ...p, offset: 500 }, 120)).toEqual({ q: "x", limit: 50, offset: 100 });
    expect(previousPage({ ...p, offset: 500 }, 100)).toEqual({ q: "x", limit: 50, offset: 50 });
    expect(previousPage({ ...p, offset: 500 }, 0)).toEqual({ q: "x", limit: 50, offset: 0 });
    expect(previousPage({ ...p, offset: 100 }, 120)).toEqual({ q: "x", limit: 50, offset: 50 });
    expect(nextPage(p, 101)).toEqual({ q: "x", limit: 50, offset: 100 });
    expect(nextPage(p, 100)).toBeNull();
  });

  it("says which rows are showing", () => {
    expect(showing(0, 50, 1234)).toBe("Showing 1 to 50 of 1,234");
    expect(showing(50, 3, 53)).toBe("Showing 51 to 53 of 53");
    expect(showing(0, 0, 0)).toBe("Showing 0 of 0");
    expect(showing(100, 0, 53)).toBe("Showing 0 of 53");
  });

  it("asks brain for the page", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ total: 0, users: [] }));
    vi.stubGlobal("fetch", fetch);
    await listUsers({ q: "ada", limit: 50, offset: 100 });
    expect(fetch).toHaveBeenCalledWith(`${apiUrl}/v1/admin/users?q=ada&offset=100`, expect.objectContaining({ credentials: "include" }));
  });
});

describe("admin team upload storage", () => {
  it("reads the budget box: blank is the default, digits are bytes, 0 is unlimited", () => {
    expect(parseStorageBytes("")).toBeNull();
    expect(parseStorageBytes("   ")).toBeNull();
    expect(parseStorageBytes("0")).toBe(0);
    expect(parseStorageBytes(" 5368709120 ")).toBe(5368709120);
    expect(parseStorageBytes(String(MAX_STORAGE_BYTES))).toBe(MAX_STORAGE_BYTES);
    // Anything brain would answer 422 to is refused here, before the call.
    for (const bad of ["-1", String(MAX_STORAGE_BYTES + 1), "5 GB", "1.5", "0x10", "9007199254740992"]) {
      expect(parseStorageBytes(bad)).toBe("invalid");
    }
  });

  it("sets a team's own budget, or clears it", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ used: 64, budget: 200_000_000 }));
    vi.stubGlobal("fetch", fetch);
    expect(await setStorageBudget("t1", 200_000_000)).toEqual({ used: 64, budget: 200_000_000 });
    expect(fetch).toHaveBeenLastCalledWith(
      `${apiUrl}/v1/admin/teams/t1/storage-budget`,
      expect.objectContaining({ method: "PUT", body: JSON.stringify({ bytes: 200_000_000 }) }),
    );
    await setStorageBudget("t1", null);
    expect(fetch).toHaveBeenLastCalledWith(
      `${apiUrl}/v1/admin/teams/t1/storage-budget`,
      expect.objectContaining({ body: JSON.stringify({ bytes: null }) }),
    );
  });
});

describe("admin sign-up settings", () => {
  it("reads the domains box as a list", () => {
    expect(parseDomains("")).toEqual([]);
    expect(parseDomains(" Example.com,\n acme.io\n\nexample.com , Ada@Example.org ")).toEqual(["example.com", "acme.io", "ada@example.org"]);
  });

  it.each(["reauth_required", "invalid_mode", "invalid_domains"])("keeps brain's %s", async (error) => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ error }, { status: error === "reauth_required" ? 403 : 422 }));
    vi.stubGlobal("fetch", fetch);
    expect(await saveSignupSettings("domains", ["example.com"])).toBe(error);
    expect(fetch).toHaveBeenCalledWith(
      `${apiUrl}/v1/admin/settings/signup`,
      expect.objectContaining({ method: "PUT", body: JSON.stringify({ mode: "domains", domains: ["example.com"] }) }),
    );
  });
});

describe("admin social apps", () => {
  const app = {
    provider: "x",
    name: "X",
    configured: true,
    source: "saved",
    client_id: "abc",
    has_secret: true,
    id_label: "Client ID",
    secret_label: "Client secret",
    redirect_uri: "https://api.example.com/connect/x/callback",
    redirect_uris: ["https://api.example.com/connect/x/callback"],
    docs_url: "https://developer.x.com/en/portal/dashboard",
    extra: [],
  };

  it("lists the apps and never asks for more than the list", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json([app]));
    vi.stubGlobal("fetch", fetch);
    expect(await listSocialApps()).toEqual([app]);
    expect(fetch).toHaveBeenCalledWith(`${apiUrl}/v1/admin/settings/apps`, expect.objectContaining({ credentials: "include" }));
  });

  it("saves one network's app and removes it, by its name in the address", async () => {
    // A fresh Response per call: a body can be read only once.
    const fetch = vi.fn().mockImplementation(async () => Response.json(app));
    vi.stubGlobal("fetch", fetch);
    expect(await saveSocialApp("x", { client_id: "abc", client_secret: "s3cret" })).toEqual(app);
    expect(fetch).toHaveBeenLastCalledWith(
      `${apiUrl}/v1/admin/settings/apps/x`,
      expect.objectContaining({ method: "PUT", body: JSON.stringify({ client_id: "abc", client_secret: "s3cret" }) }),
    );
    expect(await removeSocialApp("google")).toEqual(app);
    expect(fetch).toHaveBeenLastCalledWith(`${apiUrl}/v1/admin/settings/apps/google`, expect.objectContaining({ method: "DELETE" }));
  });

  it.each(["reauth_required", "invalid_client_id", "invalid_client_secret", "invalid_extra", "client_secret_required"])("keeps brain's %s", async (error) => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ error }, { status: error === "reauth_required" ? 403 : 422 }));
    vi.stubGlobal("fetch", fetch);
    expect(await saveSocialApp("meta", { client_id: "a" })).toBe(error);
  });

  it("names where each app comes from", () => {
    expect(appStatusText).toEqual({
      none: "Not set up",
      saved: "Set up from the admin panel",
      env: "Set up from the server's settings",
    });
  });

  it("sends the id trimmed, the secret only when typed and the extra only when touched", () => {
    expect(appBody("  abc  ", "  s3cret ", null)).toEqual({ client_id: "abc", client_secret: "s3cret" });
    // A blank secret keeps the saved one: it is not sent at all.
    expect(appBody("abc", "", null)).toEqual({ client_id: "abc" });
    expect(appBody("abc", "   ", "")).toEqual({ client_id: "abc" });
    expect(appBody("abc", "s", " hook ")).toEqual({ client_id: "abc", client_secret: "s", extra: "hook" });
  });

  it("links to the page that sets the apps up", () => {
    expect(SOCIAL_APPS_PATH).toBe("/admin/settings/apps");
  });
});

describe("admin admins", () => {
  const list = { admins: [{ email: "boss@example.com", source: "saved", removable: true }], notice: null };

  it("lists the admins", async () => {
    const fetch = vi.fn().mockImplementation(async () => Response.json(list));
    vi.stubGlobal("fetch", fetch);
    expect(await listAdmins()).toEqual(list);
    expect(fetch).toHaveBeenCalledWith(`${apiUrl}/v1/admin/admins`, expect.objectContaining({ credentials: "include" }));
  });

  it("names an admin with the address trimmed, and removes one by its address", async () => {
    const fetch = vi.fn().mockImplementation(async () => Response.json(list));
    vi.stubGlobal("fetch", fetch);
    expect(await addAdmin("  Boss@Example.com ")).toEqual(list);
    expect(fetch).toHaveBeenLastCalledWith(
      `${apiUrl}/v1/admin/admins`,
      expect.objectContaining({ method: "POST", body: JSON.stringify({ email: "Boss@Example.com" }) }),
    );
    expect(await removeAdmin("boss+a@example.com")).toEqual(list);
    expect(fetch).toHaveBeenLastCalledWith(`${apiUrl}/v1/admin/admins/boss%2Ba%40example.com`, expect.objectContaining({ method: "DELETE" }));
  });

  it.each(["reauth_required", "invalid_email", "set_by_server", "last_admin"])("keeps brain's %s", async (error) => {
    const fetch = vi.fn().mockImplementation(async () => Response.json({ error }, { status: error === "reauth_required" ? 403 : 422 }));
    vi.stubGlobal("fetch", fetch);
    expect(await removeAdmin("a@example.com")).toBe(error);
  });

  it("says where each admin comes from, and has a page address", () => {
    expect(Object.keys(adminSourceText).sort()).toEqual(["env", "first_user", "owner", "saved"]);
    expect(adminSourceText.first_user).toBe("The first account on this server");
    expect(ADMINS_PATH).toBe("/admin/admins");
  });
});

describe("admin server settings", () => {
  const all = {
    groups: [
      {
        group: "email",
        label: "Email",
        help: "",
        configured: false,
        provider: "log",
        settings: [{ key: "mail.from", label: "Send mail from", help: "", secret: false, env: "MAIL_FROM", restart: false, source: "none", has_value: false, value: null }],
      },
    ],
  };

  it("reads the settings, and finds a group", async () => {
    const fetch = vi.fn().mockImplementation(async () => Response.json(all));
    vi.stubGlobal("fetch", fetch);
    const got = await getServerSettings();
    expect(got).toEqual(all);
    expect(fetch).toHaveBeenCalledWith(`${apiUrl}/v1/admin/server-settings`, expect.objectContaining({ credentials: "include" }));
    if (typeof got === "string") throw new Error("failed");
    expect(groupOf(got, "email")?.label).toBe("Email");
    expect(groupOf(got, "storage")).toBeNull();
  });

  it("saves values together, removes one by its key, and sends a test mail with the address trimmed", async () => {
    const fetch = vi.fn().mockImplementation(async () => Response.json(all));
    vi.stubGlobal("fetch", fetch);
    await saveServerSettings({ "mail.from": "a@example.com" });
    expect(fetch).toHaveBeenLastCalledWith(
      `${apiUrl}/v1/admin/server-settings`,
      expect.objectContaining({ method: "PUT", body: JSON.stringify({ values: { "mail.from": "a@example.com" } }) }),
    );
    await removeServerSetting("mail.resend_api_key");
    expect(fetch).toHaveBeenLastCalledWith(`${apiUrl}/v1/admin/server-settings/mail.resend_api_key`, expect.objectContaining({ method: "DELETE" }));
    await sendTestMail("  me@example.com ");
    expect(fetch).toHaveBeenLastCalledWith(
      `${apiUrl}/v1/admin/server-settings/email/test`,
      expect.objectContaining({ method: "POST", body: JSON.stringify({ to: "me@example.com" }) }),
    );
  });

  it.each(["reauth_required", "invalid_value", "mail_from_required", "mail_not_configured", "mail_failed"])("keeps brain's %s", async (error) => {
    const status = error === "reauth_required" ? 403 : error === "mail_failed" ? 502 : 422;
    const fetch = vi.fn().mockImplementation(async () => Response.json({ error }, { status }));
    vi.stubGlobal("fetch", fetch);
    expect(await saveServerSettings({ "mail.from": "a@example.com" })).toBe(error);
  });

  it("sends the address always and a secret only once it was typed", () => {
    expect(emailBody(" Hi <hi@example.com> ", "", "")).toEqual({ "mail.from": "Hi <hi@example.com>" });
    expect(emailBody("", " re_key ", "")).toEqual({ "mail.from": "", "mail.resend_api_key": "re_key" });
    expect(emailBody("a@example.com", "", " smtps://u:p@h ")).toEqual({ "mail.from": "a@example.com", "mail.smtp_url": "smtps://u:p@h" });
  });

  it("sends every plain setting (a blank one clears it) and a secret only once it was typed", () => {
    const setting = (key: string, secret: boolean) => ({ key, label: key, help: "", secret, env: "X", restart: true, source: "none" as const, has_value: false, value: null });
    const group = { group: "storage", label: "Media storage", help: "", settings: [setting("storage.s3_bucket", false), setting("storage.s3_region", false), setting("storage.s3_secret_access_key", true)] };
    expect(settingsBody(group, { "storage.s3_bucket": " media ", "storage.s3_secret_access_key": "  " })).toEqual({ "storage.s3_bucket": "media", "storage.s3_region": "" });
    expect(settingsBody(group, { "storage.s3_secret_access_key": " s3-secret " })).toEqual({
      "storage.s3_bucket": "",
      "storage.s3_region": "",
      "storage.s3_secret_access_key": "s3-secret",
    });
  });

  it("tests the storage with a POST, and keeps brain's storage errors", async () => {
    const fetch = vi.fn().mockImplementation(async () => Response.json({ ok: true, provider: "disk" }));
    vi.stubGlobal("fetch", fetch);
    expect(await testStorage()).toEqual({ ok: true, provider: "disk" });
    expect(fetch).toHaveBeenLastCalledWith(`${apiUrl}/v1/admin/server-settings/storage/test`, expect.objectContaining({ method: "POST" }));
    for (const [error, status] of [["storage_incomplete", 422], ["storage_failed", 502]] as const) {
      vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => Response.json({ error }, { status })));
      expect(await testStorage()).toBe(error);
    }
    expect(STORAGE_PATH).toBe("/admin/settings/storage");
  });

  it("says what mail does now, and has a page address", () => {
    expect(Object.keys(mailProviderText).sort()).toEqual(["log", "resend", "smtp"]);
    expect(mailProviderText.log).toMatch(/Not set up/);
    expect(EMAIL_PATH).toBe("/admin/settings/email");
  });
});

describe("admin failed posts", () => {
  const TEAM = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";

  it("reads the team and network of the page address, dropping what brain would refuse", () => {
    const read = (q: string) => parseFailedFilter(new URLSearchParams(q));
    expect(read("")).toEqual({ team: "", network: "" });
    expect(read(`team_id=${TEAM}&platform=bluesky`)).toEqual({ team: TEAM, network: "bluesky" });
    // A hand-edited address never reaches brain as a 422.
    expect(read("team_id=nope&platform=BLUE sky")).toEqual({ team: "", network: "" });
    expect(read(`platform=${"x".repeat(31)}`)).toEqual({ team: "", network: "" });
  });

  it("writes the query without defaults or empty parts", () => {
    const page = { limit: 50, offset: 0 };
    expect(failedQuery({ team: "", network: "" }, page)).toBe("");
    expect(failedQuery({ team: TEAM, network: "x" }, { limit: 20, offset: 40 })).toBe(`?team_id=${TEAM}&platform=x&limit=20&offset=40`);
    expect(failedQuery({ team: "", network: "" }, { limit: 50, offset: 50 })).toBe("?offset=50");
  });

  it("asks brain for one page, always with its limit", async () => {
    const answer = { total: 0, posts: [] };
    const fetch = vi.fn().mockImplementation(async () => Response.json(answer));
    vi.stubGlobal("fetch", fetch);
    expect(await listFailedPosts({ team: TEAM, network: "mastodon" }, { limit: 50, offset: 100 })).toEqual(answer);
    expect(fetch).toHaveBeenCalledWith(
      `${apiUrl}/v1/admin/failed-posts?team_id=${TEAM}&platform=mastodon&limit=50&offset=100`,
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it("keeps brain's refusal for a non-admin", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: "forbidden" }, { status: 403 })));
    expect(await listFailedPosts({ team: "", network: "" }, { limit: 50, offset: 0 })).toBe("forbidden");
  });
});
