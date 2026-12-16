"use client";

// One directory badge: a link around the hotlinked image. A directory's server can refuse to be embedded (Found by Valley sends
// `cross-origin-resource-policy: same-origin`), and a broken image icon with its alt text looks worse than no badge, so the whole
// link is hidden once its image fails. The markup stays as the directory gave it and is in the server-rendered HTML either way.
import { useEffect, useRef, useState } from "react";

export type Badge = { href: string; src: string; alt: string; w: number; h: number; token?: string; title?: string; rel?: string };

export function FeaturedBadgeLink({ badge, copy }: { badge: Badge; copy?: boolean }) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // The image may have failed before React attached onError (a server-rendered page hydrates after the load).
  useEffect(() => {
    const el = img.current;
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  }, []);
  return (
    <a
      href={badge.href}
      target="_blank"
      rel={badge.rel ?? "noopener"}
      title={badge.title}
      data-s4b-token={badge.token}
      data-s4b-theme={badge.token ? "dark" : undefined}
      tabIndex={copy ? -1 : undefined}
      className="featured-badge"
      // Inline, because .featured-badge sets display and would beat the hidden attribute.
      style={failed ? { display: "none" } : undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={img} src={badge.src} alt={badge.alt} width={badge.w || undefined} height={badge.h} loading="lazy" decoding="async" onError={() => setFailed(true)} />
    </a>
  );
}
