"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { getProviders } from "@/lib/auth";

// The server operator's own Terms of Service and Privacy Policy (admin, Settings, Server). Brain tells every visitor in /auth/providers; while an
// address is not set the link goes to this site's own /terms or /privacy page, the hosted service's texts.
export type LegalAddresses = { terms: string | null; privacy: string | null };

// One read shared by every link on a page, kept for half a minute so a change an admin just saved shows without a reload.
const KEEP_MS = 30_000;
let read: { at: number; answer: Promise<LegalAddresses> } | null = null;

// The hosted service (socialreins.com) shows its own texts and has none to point at: it asks brain nothing, so its pages make no extra request.
export const isHostedSite = (hostname: string) => hostname === "socialreins.com" || hostname.endsWith(".socialreins.com");

export function legalAddresses(now = Date.now()): Promise<LegalAddresses> {
  if (typeof location !== "undefined" && isHostedSite(location.hostname)) return Promise.resolve({ terms: null, privacy: null });
  if (!read || now - read.at > KEEP_MS) read = { at: now, answer: getProviders().then((p) => ({ terms: p.termsUrl, privacy: p.privacyUrl })) };
  return read.answer;
}

// For tests: forget the last read.
export const forgetLegalAddresses = () => {
  read = null;
};

// `loaded` is false until brain has answered. Until then (and for good when it does not answer) both are null, the hosted pages.
export function useLegalAddresses(): LegalAddresses & { loaded: boolean } {
  const [found, setFound] = useState<LegalAddresses | null>(null);
  useEffect(() => {
    let live = true;
    legalAddresses().then((a) => live && setFound(a));
    return () => {
      live = false;
    };
  }, []);
  return { terms: found?.terms ?? null, privacy: found?.privacy ?? null, loaded: found !== null };
}

export type LegalKind = "terms" | "privacy";

// A link to the operator's own text, in a new tab since it lives on another site, or this site's page for it.
export function LegalLink({ kind, className, children }: { kind: LegalKind; className: string; children: ReactNode }) {
  const own = useLegalAddresses()[kind];
  return own ? (
    <a href={own} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  ) : (
    <Link href={`/${kind}`} className={className}>
      {children}
    </Link>
  );
}
