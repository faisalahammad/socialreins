import { describe, expect, it } from "vitest";
import { mediaPreview, tiktokTooLong } from "@/lib/media-preview";
import { proxiedImage } from "@/lib/posts";
import { apiUrl } from "@/lib/waitlist";

describe("mediaPreview", () => {
  it("shows an uploaded file straight from brain", () => {
    expect(mediaPreview(`${apiUrl}/media/abc.mp4`)).toEqual({ kind: "video", src: `${apiUrl}/media/abc.mp4` });
    expect(mediaPreview(`${apiUrl}/media/abc.mov`)).toEqual({ kind: "video", src: `${apiUrl}/media/abc.mov` });
    expect(mediaPreview(`${apiUrl}/media/abc.jpg`)).toEqual({ kind: "image", src: `${apiUrl}/media/abc.jpg` });
    expect(mediaPreview(`${apiUrl}/media/abc.pdf`)).toBeNull();
  });

  it("plays a linked video from its host and shows a linked picture through brain", () => {
    expect(mediaPreview("https://example.com/clip.mp4?v=2")).toEqual({ kind: "video", src: "https://example.com/clip.mp4?v=2" });
    expect(mediaPreview("https://www.dropbox.com/scl/fi/x/clip.mp4?rlkey=k&dl=0")).toEqual({ kind: "video", src: "https://www.dropbox.com/scl/fi/x/clip.mp4?rlkey=k&raw=1" });
    expect(mediaPreview("https://example.com/a.png")).toEqual({ kind: "image", src: proxiedImage("https://example.com/a.png") });
  });

  it("shows nothing for a link that is not https, is no address yet, or names no file type", () => {
    for (const url of ["http://example.com/clip.mp4", "clip.mp4", "https://example.com/clip", "https://example.com/a.pdf", ""]) expect(mediaPreview(url), url).toBeNull();
  });
});

describe("tiktokTooLong", () => {
  it("says so when the video is longer than the account may post", () => {
    expect(tiktokTooLong(725, 600)).toBe("This video is 12 min 5 s long. TikTok lets this account post videos up to 10 min.");
    expect(tiktokTooLong(61, 60)).toBe("This video is 1 min 1 s long. TikTok lets this account post videos up to 1 min.");
    expect(tiktokTooLong(2.4, 1)).toBe("This video is 2 seconds long. TikTok lets this account post videos up to 1 second.");
  });

  it("lets a video that fits go, to the second, and one whose length is not known", () => {
    expect(tiktokTooLong(600, 600)).toBeNull();
    expect(tiktokTooLong(600.04, 600)).toBeNull();
    for (const [s, max] of [[null, 600], [900, null], [Infinity, 600], [NaN, 600]] as const) expect(tiktokTooLong(s, max)).toBeNull();
  });
});
