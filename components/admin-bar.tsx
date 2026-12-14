"use client";

import { useEffect, useRef } from "react";
import { TeamLink as Link } from "@/components/team-link";

// A permanent notice above every admin page: sticky at the top over the sidebar, never dismissed, never hidden by
// scrolling or by the collapsed sidebar. The admin console acts on the whole server, so it must never be mistaken
// for the app. Colours are in `.admin-bar` (app/globals.css). It publishes its own height as `--admin-bar` on <html>,
// which the sidebar and the top bar use as their top offset, so a bar that wraps on a phone pushes them down with it.
export function AdminBar() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const root = document.documentElement;
    const measure = () => root.style.setProperty("--admin-bar", `${el.getBoundingClientRect().height}px`);
    measure();
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    watch?.observe(el);
    return () => {
      watch?.disconnect();
      // Zero, not removed: Next keeps the hidden admin shell (and this bar) in the page after leaving, so the
      // `html:has(.admin-bar)` fallback in globals.css would keep the app's sidebar and top bar pushed down.
      root.style.setProperty("--admin-bar", "0px");
    };
  }, []);
  return (
    <div ref={bar} role="note" aria-label="Admin console warning" className="admin-bar">
      <span>You are in the admin console. Changes here apply to the whole server at once and are permanent. Be careful.</span>
      <Link href="/home">Leave the admin console</Link>
    </div>
  );
}
