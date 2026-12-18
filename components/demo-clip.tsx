"use client";

// One screen recording of Comments and the Inbox, shown on the landing page and on /features/inboxes.
// The clip is made by tests/demo/record.mjs and trimmed by tests/demo/clip.sh; the poster is a still
// from it, so the box is never empty and the page does not move when the browser loads the video.
import { useId } from "react";

const MP4 = "/demo/comments-inbox.mp4";
const WEBM = "/demo/comments-inbox.webm";
const POSTER = "/demo/comments-inbox-poster.jpg";

// Four lines, so the section reads without watching the clip. No em dashes.
const points = [
  "Filter Comments to one network, open a comment and reply under it.",
  "Open Details to turn that comment into a task and give it to a teammate.",
  "Switch to the Inbox, read a DM conversation and reply in the same box.",
  "The clip is the product itself; the studio, the comments and the orders are made up.",
];

export function DemoClip({ heading }: { heading: string }) {
  const id = useId();
  // The poster fills the box at once and the clip is fetched only when play is pressed: no metadata request on load,
  // so a browser cannot report a cancelled media request as failed.

  return (
    <section aria-labelledby={`${id}-title`} className="grid gap-6 rounded-3xl border border-ink/10 bg-paper p-4 sm:p-6 md:grid-cols-[1.9fr_1fr] md:items-center md:gap-8 md:p-8">
      <figure className="min-w-0">
        <div className="aspect-video overflow-hidden rounded-2xl border border-ink/15 bg-ink">
          <video
            className="size-full object-cover"
            width={1280}
            height={720}
            controls
            muted
            playsInline
            preload="none"
            poster={POSTER}
            aria-label="A screen recording of SocialReins: Comments and the Inbox"
            aria-describedby={`${id}-points`}
          >
            <source src={WEBM} type="video/webm" />
            <source src={MP4} type="video/mp4" />
            Your browser cannot play this clip. The same steps are listed beside it.
          </video>
        </div>
        <figcaption className="mt-3 text-sm text-ink-soft">
          SocialReins, 35 seconds: Comments, then the Inbox. No sound.
        </figcaption>
      </figure>
      <div className="grid gap-3">
        <h2 id={`${id}-title`} className="font-display text-2xl font-extrabold tracking-tight">
          {heading}
        </h2>
        <ul id={`${id}-points`} aria-label="What the clip shows" className="grid list-disc gap-2 pl-5 text-ink-soft">
          {points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
