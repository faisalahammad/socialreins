"use client";

import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { useDismiss } from "@/components/menu";

const row = "flex items-center justify-between rounded-lg px-3 py-2.5 font-bold hover:bg-ink/5";

// A group that opens in place (Features, Socials, AI agents), so the whole menu fits a phone without a long scroll.
export function PhoneGroup({ name, children }: { name: string; children: ReactNode }) {
  return (
    <li>
      <details className="group/g">
        <summary className={`${row} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
          {name}
          <svg viewBox="0 0 12 12" aria-hidden="true" className="size-3 transition-transform group-open/g:rotate-180">
            <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </summary>
        <ul className="mb-1 grid gap-0.5 pl-2">{children}</ul>
      </details>
    </li>
  );
}

export function PhoneLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <li>
      <Link href={href} className={row}>
        {children}
      </Link>
    </li>
  );
}

// The phone's menu button, the last thing on the bar: three lines, and a panel that spans the header (which is `relative`). Only a phone
// sees it; from a tablet up the bar carries its own menus. A choice closes it, as Escape and a click elsewhere do.
export function PhoneMenu({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useDismiss(ref);
  return (
    <details ref={ref} className="group sm:hidden">
      <summary
        aria-label="Menu"
        className="grid size-10 cursor-pointer list-none place-items-center rounded-full border-2 border-ink hover:bg-ink hover:text-paper [&::-webkit-details-marker]:hidden"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 group-open:hidden">
          <path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="hidden size-5 group-open:block">
          <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      </summary>
      <nav
        aria-label="Pages"
        className="absolute inset-x-0 top-full z-30 mt-3 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-xl border-2 border-ink/10 bg-paper p-2 text-ink shadow-lg"
        // Only a link closes it: opening a group is a click inside too.
        onClick={(e) => (e.target as HTMLElement).closest("a") && ref.current?.removeAttribute("open")}
      >
        <ul className="grid gap-0.5">
          {children}
          {!signedIn && (
            <>
              <li className="mt-1 border-t border-ink/10 pt-1" aria-hidden="true" />
              <PhoneLink href="/login">Sign in</PhoneLink>
            </>
          )}
        </ul>
      </nav>
    </details>
  );
}
