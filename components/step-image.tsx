"use client";

import { useRef, useState } from "react";
import { Icon } from "@/components/ui";
import { META_IMAGE_BYTES, replyImageSupport, takePictures, uploadProblem } from "@/lib/reply-images";
import { uploadFile } from "@/lib/uploads";

// Facebook and Instagram take the same pictures in a message.
const rules = { ...replyImageSupport("facebook", true), network: "Meta", max: 1 };

// The one picture of a flow's DM step. It uploads when it is picked; the step keeps only its link. `onChange` reaches
// the step as it is when the upload ends, and `sending` stops a save until then.
export function StepImage({ id, image, sending, onChange }: { id: string; image?: string; sending?: boolean; onChange: (to: { image?: string; sending?: boolean }) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const add = useRef<HTMLButtonElement>(null);
  const [problem, setProblem] = useState("");

  async function pick(file: File) {
    const { accepted, problems } = takePictures([file], 0, rules);
    setProblem(problems[0] ?? "");
    if (!accepted.length) return;
    onChange({ sending: true });
    const r = await uploadFile(file);
    const url = typeof r === "object" && "url" in r ? r.url : undefined;
    onChange({ image: url, sending: undefined });
    if (!url) setProblem(uploadProblem(r));
  }

  return (
    <div className="grid justify-items-start gap-2">
      <input
        ref={input}
        type="file"
        accept={rules.types.join(",")}
        tabIndex={-1}
        aria-hidden="true"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          // The same file can be picked again after it was removed.
          e.target.value = "";
          if (file) void pick(file);
        }}
      />
      {image ? (
        <div className="flex items-center gap-3">
          <Picture src={image} className="size-16" />
          <button
            type="button"
            className="btn btn-quiet btn-sm"
            onClick={() => {
              onChange({ image: undefined });
              // Add an image takes this button's place once the step has no picture.
              requestAnimationFrame(() => add.current?.focus());
            }}
          >
            <Icon name="close" className="size-4" />
            Remove image
          </button>
        </div>
      ) : (
        <button ref={add} type="button" className="btn btn-secondary btn-sm" aria-disabled={sending || undefined} aria-describedby={`${id}-hint`} onClick={() => !sending && input.current?.click()}>
          <Icon name="image" className="size-4" />
          {sending ? "Uploading..." : "Add an image"}
        </button>
      )}
      <p id={`${id}-hint`} className="hint">
        Sent just before the text, on Facebook and Instagram only. JPEG, PNG or GIF, up to {META_IMAGE_BYTES / 1_000_000} MB.
      </p>
      {problem && (
        <p role="alert" className="waitlist-error">
          {problem}
        </p>
      )}
    </div>
  );
}

// A step's picture wherever a flow is shown.
export function Picture({ src, className = "size-24" }: { src: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="The step's image" className={`${className} rounded-lg object-cover`} />;
}
