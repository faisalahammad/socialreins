import { linkType, pageMedia } from "@/lib/posts";
import { apiUrl } from "@/lib/waitlist";

// What the composer shows for one attached file. An uploaded file comes straight from brain and any other picture through it, as on the
// public pages; a linked video plays from its own host, since the person writing the post linked it (the CSP allows that on a team's pages
// only). Null when a browser cannot show the file: a PDF, or a link whose name says nothing.
export type MediaPreview = { kind: "image" | "video"; src: string };
export function mediaPreview(url: string): MediaPreview | null {
  const type = linkType(url);
  const uploaded = url.startsWith(`${apiUrl}/media/`);
  if (type === "mp4" || type === "mov") {
    if (uploaded) return { kind: "video", src: url };
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      return null;
    }
    if (u.protocol !== "https:") return null;
    // A Dropbox share opens a page; with raw=1 it is the file.
    if (u.hostname === "www.dropbox.com" || u.hostname === "dropbox.com") {
      u.searchParams.delete("dl");
      u.searchParams.set("raw", "1");
    }
    return { kind: "video", src: u.href };
  }
  if (uploaded) return type && type !== "pdf" ? { kind: "image", src: url } : null;
  const m = pageMedia([url])[0];
  return m?.kind === "image" ? { kind: "image", src: m.src } : null;
}

const span = (seconds: number) => {
  const s = Math.floor(seconds);
  if (s < 60) return `${s} second${s === 1 ? "" : "s"}`;
  const rest = s % 60;
  return `${Math.floor(s / 60)} min${rest ? ` ${rest} s` : ""}`;
};
// TikTok tells how long a video each account may post and has the app stop a longer one. Whole seconds, so a 60.02 s file still fits a
// minute. Null when it fits, or when either length is unknown: TikTok then has the last word.
export function tiktokTooLong(seconds: number | null, max: number | null): string | null {
  if (seconds === null || !max || !Number.isFinite(seconds) || Math.floor(seconds) <= max) return null;
  return `This video is ${span(seconds)} long. TikTok lets this account post videos up to ${span(max)}.`;
}
