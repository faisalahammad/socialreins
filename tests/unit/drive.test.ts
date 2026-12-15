import { describe, expect, it } from "vitest";
import { DRIVE_TICK, DRIVE_WARNING, driveLanding, isDriveFile } from "@/lib/drive";
import { mediaWarnings } from "@/components/media-warnings";
import type { Post } from "@/lib/posts";

const connection = "01a27b44-f4dc-75c5-9cc9-298f539094c5";

describe("Google Drive media addresses", () => {
  it("knows brain's own address for a file that stays in Drive, on any host", () => {
    expect(isDriveFile(`https://brain.example.com/media/remote/drive/${connection}/1AbC-d_9`)).toBe(true);
    expect(isDriveFile(`http://localhost:8080/media/remote/drive/${connection}/x`)).toBe(true);
  });

  it("is not fooled by anything else", () => {
    for (const url of [
      "https://example.com/video.mp4",
      `https://brain.example.com/media/remote/other/${connection}/abc`,
      `https://brain.example.com/media/remote/drive/not-a-uuid/abc`,
      `https://brain.example.com/media/remote/drive/${connection}/a/b`,
      `https://brain.example.com/media/${connection}`,
      "not a url",
      "",
    ])
      expect(isDriveFile(url), url).toBe(false);
  });
});

describe("what brain's callback says on the way back", () => {
  it("says connected", () => {
    expect(driveLanding("?connected=drive")).toMatchObject({ ok: true });
  });

  it("says why it failed, in words", () => {
    expect(driveLanding("?connect_error=missing_scopes&provider=drive")).toEqual({ ok: false, text: expect.stringContaining("permission") });
    expect(driveLanding("?connect_error=drive_off&provider=drive")?.text).toMatch(/Turn Google Drive on/);
    expect(driveLanding("?connect_error=something_new&provider=drive")).toMatchObject({ ok: false });
  });

  it("ignores another network's result and crafted text", () => {
    expect(driveLanding("?connected=youtube")).toBeNull();
    expect(driveLanding("?connect_error=forbidden&provider=youtube")).toBeNull();
    expect(driveLanding("?connect_error=%3Cb%3Ehi&provider=drive")?.text).not.toContain("<b>");
    expect(driveLanding("")).toBeNull();
  });
});

describe("the warning before anyone connects or picks", () => {
  it("says the team can use the account's files, in the words agreed", () => {
    expect(DRIVE_WARNING).toBe("Everyone in this team can use files from this Google Drive account. Connect an account that holds only files your team may use.");
    expect(DRIVE_TICK).toBe("I understand my whole team can use this account's files");
  });
});

describe("a post's warnings", () => {
  const post = (media_warnings: Post["media_warnings"]) => ({ id: "p", media_warnings }) as Post;
  const w = (code: "source_disconnected" | "source_broken") => ({ code, provider: "drive", detail: `detail of ${code}` });

  it("lists each kind once over a group", () => {
    const got = mediaWarnings([post([w("source_broken")]), post([w("source_broken"), w("source_disconnected")]), post(undefined)]);
    expect(got.map((x) => x.code)).toEqual(["source_broken", "source_disconnected"]);
  });

  it("is empty for a post with none, or from a brain that does not say", () => {
    expect(mediaWarnings([post([]), post(undefined)])).toEqual([]);
  });
});
