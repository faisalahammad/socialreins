import type { Failure } from "@/lib/auth";
import { storageFullText, uploadRefusal, type StorageFull, type Upload, isStorageFull } from "@/lib/uploads";

// Pictures on a reply, where brain sends them: a public reply on Bluesky, a Facebook or Instagram DM and
// a public reply to a Facebook comment. An Instagram comment reply (Meta has no media on it), Threads, X,
// LinkedIn, YouTube and Telegram send text only, so the control is hidden there rather than offered and
// ignored. The limits are brain's and each network's own.
export const REPLY_IMAGE_MAX = 4;
export const REPLY_ALT_MAX = 1000;
// Messenger and Instagram take 8 MB (JPEG, PNG or GIF; no WebP). Brain refuses more, and shrinks nothing for Meta.
export const META_IMAGE_BYTES = 8_000_000;
export const REPLY_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const META_IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif"];
export const REPLY_IMAGE_ACCEPT = REPLY_IMAGE_TYPES.join(",");

// What a reply can carry: how many pictures, which types, how large, whether an alt text is kept, and the
// sentence that says so. `hint` is null where the control is hidden.
export type ReplyImageRules = {
  supported: boolean;
  hint: string | null;
  network: string;
  max: number;
  types: string[];
  // A size limit in bytes; null where brain shrinks a picture to fit instead (Bluesky).
  bytes: number | null;
  alt: boolean;
};

const NONE: ReplyImageRules = { supported: false, hint: null, network: "", max: 0, types: [], bytes: null, alt: false };

// Whether a reply on `platform` can carry pictures, and what to tell the person about it.
export function replyImageSupport(platform: string | undefined, dm: boolean): ReplyImageRules {
  if (platform === "bluesky" && !dm) {
    return {
      supported: true,
      network: "Bluesky",
      max: REPLY_IMAGE_MAX,
      types: REPLY_IMAGE_TYPES,
      bytes: null,
      alt: true,
      hint: `Up to ${REPLY_IMAGE_MAX} images, JPEG, PNG, WebP or GIF. Bluesky allows 1 MB for each: a larger picture is shrunk to fit, except a GIF, which cannot be. The reply still needs text, up to 300 characters.`,
    };
  }
  if ((platform === "facebook" || platform === "instagram") && dm) {
    return {
      supported: true,
      network: platform === "facebook" ? "Facebook" : "Instagram",
      max: REPLY_IMAGE_MAX,
      types: META_IMAGE_TYPES,
      bytes: META_IMAGE_BYTES,
      alt: false,
      hint: `Up to ${REPLY_IMAGE_MAX} images, JPEG, PNG or GIF, 8 MB each. Each one is sent as its own message before your text, which is still needed. There is no alt text on a message.`,
    };
  }
  if (platform === "facebook" && !dm) {
    return {
      supported: true,
      network: "Facebook",
      max: 1,
      types: META_IMAGE_TYPES,
      bytes: META_IMAGE_BYTES,
      alt: false,
      hint: "One image, JPEG, PNG or GIF, 8 MB at most. It shows with your reply, which still needs text. There is no alt text on a comment.",
    };
  }
  return NONE;
}

// A picture in the reply box: uploading, ready (its brain link is `url`) or failed (`error` says why).
export type Picture = {
  key: number;
  name: string;
  // An object URL for the thumbnail, made from the file on this device.
  preview: string;
  // The file on this device, to upload again.
  file?: File;
  state: "uploading" | "ready" | "failed";
  url?: string;
  alt: string;
  error?: string;
};

// Which of the files the person picked go in: the ones that fit the room left, are an image type the network
// takes and are not over its size limit, and a sentence for each left out. Brain checks the bytes again.
const typeNames: Record<string, string> = { "image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WebP", "image/gif": "GIF" };
export function takePictures<T extends { name: string; type: string; size?: number }>(files: T[], have: number, rules: ReplyImageRules): { accepted: T[]; problems: string[] } {
  const accepted: T[] = [];
  const problems: string[] = [];
  const names = rules.types.map((t) => typeNames[t]);
  const kinds = `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
  for (const f of files) {
    if (have + accepted.length >= rules.max) {
      problems.push(`${f.name} was left out: a reply takes ${rules.max === 1 ? "one image" : `up to ${rules.max} images`}.`);
    } else if (!rules.types.includes(f.type)) {
      problems.push(`${f.name} was left out: ${rules.network} takes ${kinds} images.`);
    } else if (rules.bytes !== null && (f.size ?? 0) > rules.bytes) {
      problems.push(`${f.name} was left out: ${rules.network} takes images up to ${rules.bytes / 1_000_000} MB.`);
    } else {
      accepted.push(f);
    }
  }
  return { accepted, problems };
}

// Why the reply cannot go yet, or null. A picture that did not upload is never dropped on the way:
// the person removes it or tries it again, so no reply goes out without what they attached.
export function picturesBlock(pictures: Picture[]): string | null {
  if (pictures.some((p) => p.state === "uploading")) return "An image is still uploading.";
  if (pictures.some((p) => p.state === "failed")) return "An image did not upload. Remove it or add it again before sending.";
  if (pictures.some((p) => p.alt.length > REPLY_ALT_MAX)) return `An alt text is over ${REPLY_ALT_MAX} characters.`;
  return null;
}

// The body's `images`: only what uploaded, in order.
export const replyImages = (pictures: Picture[]) =>
  pictures.flatMap((p) => (p.state === "ready" && p.url ? [{ url: p.url, alt: p.alt.trim() }] : []));

// The sentence under a thumbnail whose upload failed.
export function uploadProblem(r: Failure | StorageFull | Upload): string {
  if (isStorageFull(r)) return `Not uploaded: ${storageFullText(r)}`;
  if (typeof r === "object") return "";
  if (r === "signed_out") return "Not uploaded: you are signed out. Sign in again; your reply is kept.";
  return `Not uploaded: ${uploadRefusal(r) ?? "something went wrong. Try again."}`;
}
