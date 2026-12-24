"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Icon } from "@/components/ui";
import { REPLY_ALT_MAX, REPLY_IMAGE_ACCEPT, replyImageSupport, takePictures, uploadProblem, type Picture, type ReplyImageRules } from "@/lib/reply-images";
import { uploadFile } from "@/lib/uploads";

// The pictures in a reply box. Each uploads to brain the moment it is picked (the same upload the post
// composer uses), so Send only names links. A picture that did not upload stays on screen with its
// reason; it is never dropped, and the reply does not go out until it is removed or added again.
export function useReplyPictures() {
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const files = useRef(new Map<number, File>());
  const aborts = useRef(new Map<number, AbortController>());
  const last = useRef(0);

  const patch = (key: number, to: Partial<Picture>) => setPictures((l) => l.map((p) => (p.key === key ? { ...p, ...to } : p)));

  async function send(key: number) {
    const file = files.current.get(key);
    if (!file) return;
    const controller = new AbortController();
    aborts.current.set(key, controller);
    patch(key, { state: "uploading", error: undefined });
    const r = await uploadFile(file, undefined, controller.signal);
    if (controller.signal.aborted) return;
    aborts.current.delete(key);
    if (typeof r === "object" && "url" in r) patch(key, { state: "ready", url: r.url });
    else patch(key, { state: "failed", error: uploadProblem(r) });
  }

  function add(picked: File[], rules: ReplyImageRules) {
    const { accepted, problems } = takePictures(picked, pictures.length, rules);
    setProblems(problems);
    const added = accepted.map((file) => {
      const key = ++last.current;
      files.current.set(key, file);
      return { key, name: file.name, file, preview: URL.createObjectURL(file), state: "uploading", alt: "" } satisfies Picture;
    });
    if (!added.length) return;
    setPictures((l) => [...l, ...added]);
    added.forEach((p) => void send(p.key));
  }

  function remove(key: number) {
    aborts.current.get(key)?.abort();
    aborts.current.delete(key);
    files.current.delete(key);
    const gone = pictures.find((p) => p.key === key);
    if (gone) URL.revokeObjectURL(gone.preview);
    setPictures((l) => l.filter((p) => p.key !== key));
    setProblems([]);
  }

  // The reply went out or was handed to a Pending row: the box starts empty. The previews live on in the row.
  const clear = () => {
    setPictures([]);
    setProblems([]);
  };
  // A not sent reply taken back into the box: only pictures that had uploaded ever reach a send. With `stale`
  // (brain no longer has one of them, and does not say which) each is marked to upload again from its file.
  const restore = (list: Picture[], stale = false) => {
    list.forEach((p) => p.file && files.current.set(p.key, p.file));
    setPictures(stale ? list.map((p) => ({ ...p, state: "failed", url: undefined, error: STALE })) : list);
    setProblems([]);
  };

  // What the box still holds when it goes away: its previews and uploads end with it. A reply handed on
  // (`clear`) leaves the box empty, so the row that took the pictures keeps its previews.
  const held = useRef(pictures);
  useEffect(() => {
    held.current = pictures;
  });
  useEffect(() => {
    const pending = aborts.current;
    return () => {
      pending.forEach((c) => c.abort());
      held.current.forEach((p) => URL.revokeObjectURL(p.preview));
    };
  }, []);

  return { pictures, problems, add, remove, retry: send, setAlt: (key: number, alt: string) => patch(key, { alt }), clear, restore };
}

// Brain answered `image_gone`: an upload it no longer holds. It does not say which one.
export const STALE = "Not stored any more. Try again uploads it again.";

export type ReplyPictures = ReturnType<typeof useReplyPictures>;

// The one control that adds a picture: an icon in the corner of the reply box, so the box's toolbar stays short. Its
// rules (how many, which kinds, how large) are its tooltip and its description, not a paragraph under the box.
// Hidden unless the network takes pictures on a reply (`replyImageSupport`).
export function ReplyImageButton({ pictures: r, platform, dm, describedBy, className = "" }: { pictures: ReplyPictures; platform: string | undefined; dm: boolean; describedBy: string; className?: string }) {
  const support = replyImageSupport(platform, dm);
  const input = useRef<HTMLInputElement>(null);
  if (!support.supported) return null;
  const full = r.pictures.length >= support.max;
  const hint = full ? `${support.max} of ${support.max} ${support.max === 1 ? "image" : "images"} added.` : support.hint;
  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    // The same file can be picked again after it was removed.
    e.target.value = "";
    if (picked.length) r.add(picked, support);
  };
  return (
    <span className={className}>
      <input ref={input} id="reply-images-input" type="file" accept={REPLY_IMAGE_ACCEPT} multiple tabIndex={-1} aria-hidden="true" className="hidden" onChange={onPick} />
      <button
        id={ADD_ID}
        type="button"
        aria-label="Add image"
        title={hint ?? undefined}
        className="grid size-8 place-items-center rounded-lg text-ink-soft hover:bg-ink/5 hover:text-ink disabled:opacity-50"
        disabled={full}
        aria-describedby={`${describedBy} reply-images-hint`}
        onClick={() => input.current?.click()}
      >
        <Icon name="image" className="size-5" />
      </button>
      <span id="reply-images-hint" className="sr-only">
        {hint}
      </span>
    </span>
  );
}
const ADD_ID = "reply-images-add";

// The pictures picked for the reply and what went wrong with any, under the box. Nothing while there are none.
export function ReplyImages({ pictures: r, platform, dm }: { pictures: ReplyPictures; platform: string | undefined; dm: boolean }) {
  const support = replyImageSupport(platform, dm);
  const [said, setSaid] = useState("");
  if (!support.supported) return null;
  if (r.problems.length === 0 && r.pictures.length === 0 && !said) return null;
  return (
    <div className="grid gap-2" data-reply-images>
      {r.problems.length > 0 && (
        <ul role="alert" className="waitlist-error grid gap-1">
          {r.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {r.pictures.length > 0 && (
        <ul aria-label="Images on this reply" className="grid gap-2">
          {r.pictures.map((p, n) => (
            <li key={p.key} className="grid grid-cols-[4rem_minmax(0,1fr)] items-start gap-3 rounded-lg border border-ink/10 p-2">
              {/* The picture is described by the alt text field beside it, so the thumbnail adds nothing to read out. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.preview} alt="" className="size-16 rounded-md object-cover" />
              <div className="grid min-w-0 gap-1">
                <p className="flex items-center gap-2 text-sm">
                  <strong className="min-w-0 truncate">
                    Image {n + 1}: {p.name}
                  </strong>
                  <button
                    id={`reply-remove-${p.key}`}
                    type="button"
                    className="btn btn-quiet btn-sm ml-auto shrink-0"
                    aria-label={`Remove image ${n + 1}, ${p.name}`}
                    onClick={() => {
                      const next = r.pictures[n + 1] ?? r.pictures[n - 1];
                      r.remove(p.key);
                      setSaid(`Image ${n + 1} removed.`);
                      // Add image is disabled until the list re-renders with room, so focus a thumbnail's alt text
                      // that stays, else Add image (enabled with none left).
                      // Where there is no alt text (Meta), the remaining picture's Remove button takes it.
                      document.getElementById(next ? `${support.alt ? "reply-alt" : "reply-remove"}-${next.key}` : ADD_ID)?.focus();
                    }}
                  >
                    <Icon name="close" className="size-4" />
                    Remove
                  </button>
                </p>
                {support.alt && (
                  <>
                    <label htmlFor={`reply-alt-${p.key}`} className="text-xs font-bold text-ink-soft">
                      Alt text for image {n + 1}
                    </label>
                    <input
                      id={`reply-alt-${p.key}`}
                      className="field py-1.5 text-sm"
                      value={p.alt}
                      maxLength={REPLY_ALT_MAX}
                      placeholder="What the picture shows, for people who cannot see it"
                      onChange={(e) => r.setAlt(p.key, e.target.value)}
                      // Enter would send the reply this field sits in.
                      onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                    />
                  </>
                )}
                {p.state === "uploading" && (
                  <p role="status" className="text-xs text-ink-soft">
                    Uploading...
                  </p>
                )}
                {p.state === "failed" && (
                  <p role="alert" className="waitlist-error flex flex-wrap items-center gap-2 text-xs">
                    {p.error}
                    <button type="button" className="font-bold underline" onClick={() => r.retry(p.key)}>
                      Try again
                    </button>
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p role="status" className="sr-only">
        {said}
      </p>
    </div>
  );
}
