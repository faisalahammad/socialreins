import { describe, expect, it } from "vitest";
import { isKeyLike, shortenId, shortenToken } from "@/lib/mask-secret";

describe("shortenToken", () => {
  it("keeps the first four and last four characters of a key and hides the middle", () => {
    expect(shortenToken("price_1AbCdEfGhIjKlMnOp")).toBe("pric…MnOp");
    expect(shortenToken("0123456789abcdef")).toBe("0123…cdef");
  });
  it("leaves a short word alone, so a name is not mistaken for a key", () => {
    expect(shortenToken("media")).toBe("media");
    expect(shortenToken("12345678901")).toBe("12345678901");
    expect(shortenToken("123456789012")).toBe("1234…9012");
  });
  it("cuts whole characters, and never text with spaces", () => {
    expect(shortenToken("éééééééééééé1234")).toBe("éééé…1234");
    expect(shortenToken("Name <someone@example.com>")).toBe("Name <someone@example.com>");
  });
});

describe("shortenId", () => {
  it("shortens the key in a Sentry address and keeps the host and the project", () => {
    expect(shortenId("https://0123456789abcdef0123456789abcdef@o1.ingest.sentry.io/2")).toBe("https://0123…cdef@o1.ingest.sentry.io/2");
    expect(shortenId("https://abc123@o1.ingest.sentry.io/2")).toBe("https://abc123@o1.ingest.sentry.io/2");
  });
  it("shortens an account ID in a storage address, and keeps a port", () => {
    expect(shortenId("https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com")).toBe("https://0123…cdef.r2.cloudflarestorage.com");
    expect(shortenId("https://0123456789abcdef.example.com:9000/path")).toBe("https://0123…cdef.example.com:9000/path");
    expect(shortenId("https://s3.eu-west-1.amazonaws.com")).toBe("https://s3.eu-west-1.amazonaws.com");
  });
  it("shortens a plain id such as a price, a site key or an app ID", () => {
    expect(shortenId("price_1AbCdEfGhIjKlMnOp")).toBe("pric…MnOp");
    expect(shortenId("123456789012345")).toBe("1234…2345");
    expect(shortenId("0x4AAAAAAABkMYinukE8nzY")).toBe("0x4A…8nzY");
  });
  it("leaves what is not a key as it is", () => {
    expect(shortenId("")).toBe("");
    expect(shortenId("auto")).toBe("auto");
    expect(shortenId("SocialReins <hello@example.com>")).toBe("SocialReins <hello@example.com>");
  });
  it("never keeps more than eight characters of a key", () => {
    const key = "0123456789abcdef0123456789abcdef";
    const shown = shortenId(key);
    expect(shown.length).toBe(9);
    expect(shown).not.toContain("456789abcdef0123");
  });
});

describe("isKeyLike", () => {
  it("is true for the settings that hold an identifier that looks like a key", () => {
    for (const k of ["billing.price_scheduler", "billing.price_x500", "site.turnstile_site_key", "monitoring.sentry_dsn", "storage.s3_endpoint"]) {
      expect(isKeyLike(k), k).toBe(true);
    }
  });
  it("is false for the rest", () => {
    for (const k of ["mail.from", "site.contact_to", "storage.s3_bucket", "storage.s3_region", "ai.daily_cap", "billing.enabled"]) {
      expect(isKeyLike(k), k).toBe(false);
    }
  });
});
