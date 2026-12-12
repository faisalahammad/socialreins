import { afterEach, describe, expect, it, vi } from "vitest";
import { replyToItem } from "@/lib/inbox";
import { picturesBlock, replyImages, replyImageSupport, takePictures, uploadProblem, type Picture } from "@/lib/reply-images";
import { apiUrl } from "@/lib/waitlist";

afterEach(() => vi.unstubAllGlobals());

const picture = (over: Partial<Picture> = {}): Picture => ({ key: 1, name: "cat.png", preview: "blob:1", state: "ready", url: "https://brain.test/media/a.png", alt: "", ...over });

describe("replyImageSupport", () => {
  it("offers pictures on a public Bluesky reply, with Bluesky's limits said", () => {
    const s = replyImageSupport("bluesky", false);
    expect(s.supported).toBe(true);
    expect(s.max).toBe(4);
    expect(s.alt).toBe(true);
    expect(s.hint).toMatch(/up to 4 images/i);
    expect(s.hint).toMatch(/1 MB/);
    expect(s.hint).toMatch(/GIF/);
    expect(s.hint).toMatch(/300 characters/);
  });

  it("offers up to four pictures on a Facebook or Instagram DM, with Meta's limits said and none of Bluesky's", () => {
    for (const [platform, network] of [["facebook", "Facebook"], ["instagram", "Instagram"]] as const) {
      const s = replyImageSupport(platform, true);
      expect(s).toMatchObject({ supported: true, max: 4, network, alt: false, bytes: 8_000_000 });
      expect(s.types).toEqual(["image/jpeg", "image/png", "image/gif"]);
      expect(s.hint).toMatch(/Up to 4 images, JPEG, PNG or GIF, 8 MB each/);
      expect(s.hint).toMatch(/own message before your text/);
      expect(s.hint).not.toMatch(/Bluesky|1 MB|300|WebP/);
    }
  });

  it("offers one picture on a Facebook comment reply, and none on an Instagram one", () => {
    const s = replyImageSupport("facebook", false);
    expect(s).toMatchObject({ supported: true, max: 1, alt: false, bytes: 8_000_000 });
    expect(s.hint).toMatch(/One image, JPEG, PNG or GIF, 8 MB at most/);
    expect(s.hint).not.toMatch(/Bluesky|1 MB|300|WebP/);
    expect(replyImageSupport("instagram", false).supported).toBe(false);
  });

  it("hides the control for a Bluesky DM and for every network whose reply sends text only", () => {
    expect(replyImageSupport("bluesky", true)).toMatchObject({ supported: false, hint: null, max: 0 });
    expect(replyImageSupport("instagram", false)).toMatchObject({ supported: false, hint: null });
    for (const network of ["x", "threads", "youtube", "linkedin", "telegram", undefined]) {
      for (const dm of [false, true]) expect(replyImageSupport(network, dm)).toMatchObject({ supported: false, hint: null });
    }
  });
});

describe("takePictures", () => {
  const file = (name: string, type = "image/png", size = 10) => ({ name, type, size });
  const bluesky = replyImageSupport("bluesky", false);
  const metaDm = replyImageSupport("facebook", true);
  const metaComment = replyImageSupport("facebook", false);

  it("takes at most four in all, naming each one left out", () => {
    const five = ["1", "2", "3", "4", "5"].map((n) => file(`${n}.png`));
    const { accepted, problems } = takePictures(five, 0, bluesky);
    expect(accepted.map((f) => f.name)).toEqual(["1.png", "2.png", "3.png", "4.png"]);
    expect(problems).toEqual(["5.png was left out: a reply takes up to 4 images."]);
    expect(takePictures([file("a.png"), file("b.png")], 3, bluesky).accepted).toHaveLength(1);
    expect(takePictures([file("a.png")], 4, bluesky).accepted).toHaveLength(0);
    expect(takePictures([file("a.png"), file("b.png"), file("c.png")], 2, metaDm).accepted).toHaveLength(2);
  });

  it("takes one on a Facebook comment reply, and says so for the rest", () => {
    const { accepted, problems } = takePictures([file("a.png"), file("b.png")], 0, metaComment);
    expect(accepted.map((f) => f.name)).toEqual(["a.png"]);
    expect(problems).toEqual(["b.png was left out: a reply takes one image."]);
    expect(takePictures([file("c.png")], 1, metaComment).accepted).toHaveLength(0);
  });

  it("leaves out what Bluesky does not take: PDFs, videos, anything that is no image", () => {
    const { accepted, problems } = takePictures([file("a.pdf", "application/pdf"), file("b.mp4", "video/mp4"), file("c.webp", "image/webp"), file("d.gif", "image/gif"), file("e", "")], 0, bluesky);
    expect(accepted.map((f) => f.name)).toEqual(["c.webp", "d.gif"]);
    expect(problems).toHaveLength(3);
    expect(problems[0]).toMatch(/a\.pdf was left out: Bluesky takes JPEG, PNG, WebP or GIF/);
  });

  it("leaves out WebP and anything over 8 MB for Meta, with Meta's own words", () => {
    const { accepted, problems } = takePictures([file("a.webp", "image/webp"), file("b.jpg", "image/jpeg"), file("big.png", "image/png", 8_000_001), file("edge.png", "image/png", 8_000_000)], 0, metaDm);
    expect(accepted.map((f) => f.name)).toEqual(["b.jpg", "edge.png"]);
    expect(problems).toEqual(["a.webp was left out: Facebook takes JPEG, PNG or GIF images.", "big.png was left out: Facebook takes images up to 8 MB."]);
    // Bluesky shrinks a big picture, so size alone never leaves one out there.
    expect(takePictures([file("big.png", "image/png", 50_000_000)], 0, bluesky).accepted).toHaveLength(1);
  });
});

describe("picturesBlock and replyImages", () => {
  it("holds the reply back while a picture uploads or after one failed, so it never goes out as text alone", () => {
    expect(picturesBlock([])).toBeNull();
    expect(picturesBlock([picture()])).toBeNull();
    expect(picturesBlock([picture(), picture({ key: 2, state: "uploading", url: undefined })])).toMatch(/still uploading/);
    expect(picturesBlock([picture({ state: "failed", url: undefined, error: "x" })])).toMatch(/did not upload/);
    expect(picturesBlock([picture({ alt: "a".repeat(1001) })])).toMatch(/over 1000/);
  });

  it("sends the links of the uploaded ones in order, with trimmed alt text", () => {
    const list = [picture({ alt: "  A cat  " }), picture({ key: 2, url: "https://brain.test/media/b.png" })];
    expect(replyImages(list)).toEqual([
      { url: "https://brain.test/media/a.png", alt: "A cat" },
      { url: "https://brain.test/media/b.png", alt: "" },
    ]);
    // A picture without a link is never sent as one.
    expect(replyImages([picture({ state: "failed", url: undefined })])).toEqual([]);
  });
});

describe("uploadProblem", () => {
  it("says why a picture did not upload, and that the reply is kept", () => {
    expect(uploadProblem("media_type_not_supported")).toMatch(/not a JPEG, PNG, WebP, GIF/);
    expect(uploadProblem("media_too_large")).toMatch(/too large/);
    expect(uploadProblem("rate_limited")).toMatch(/too many uploads/);
    expect(uploadProblem("signed_out")).toMatch(/your reply is kept/);
    expect(uploadProblem("error")).toMatch(/Try again/);
    expect(uploadProblem({ error: "storage_limit", used: 2 * 1024 ** 3, budget: 1024 ** 3 })).toMatch(/storage is full/);
  });
});

describe("replyToItem with images", () => {
  const sentBody = (fetch: ReturnType<typeof vi.fn>) => JSON.parse(((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string) ?? "{}");
  // Queueing ends at once when brain refuses it, which is all these tests need of the wait.
  const refused = () => vi.fn(async () => Response.json({ error: "reply_in_progress" }, { status: 409 }));

  it("names the uploads in the body, and leaves `images` out when there are none", async () => {
    const fetch = refused();
    vi.stubGlobal("fetch", fetch);
    await replyToItem("p1", "hi", false, [{ url: "https://brain.test/media/a.png", alt: "A cat" }]);
    expect((fetch.mock.calls[0] as unknown as [string, RequestInit])[0]).toBe(`${apiUrl}/v1/inbox-items/p1/reply-jobs`);
    expect(sentBody(fetch)).toEqual({ text: "hi", images: [{ url: "https://brain.test/media/a.png", alt: "A cat" }] });
    const plain = refused();
    vi.stubGlobal("fetch", plain);
    await replyToItem("p1", "hi");
    expect(sentBody(plain)).toEqual({ text: "hi" });
  });

  it("returns brain's code and message when a picture was not taken: a refusal, never a sent reply", async () => {
    const message = "Bluesky did not take an image, so the reply was not sent. Try again.";
    vi.useFakeTimers();
    try {
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) =>
          url.endsWith("/reply-jobs")
            ? Response.json({ id: "j1", inbox_item_id: "p1", state: "queued" }, { status: 202 })
            : Response.json({ id: "j1", state: "failed", status: 422, error: "image_upload_failed", message }),
        ),
      );
      const done = replyToItem("p1", "hi", false, [{ url: "u", alt: "" }]);
      await vi.advanceTimersByTimeAsync(5000);
      expect(await done).toEqual({ code: "image_upload_failed", message });
    } finally {
      vi.useRealTimers();
    }
  });
});
