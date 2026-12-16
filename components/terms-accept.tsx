"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { acceptTerms, getMe, safeNext, signOut, type Failure, type MeResult } from "@/lib/auth";
import { LegalLink, useLegalAddresses } from "@/components/legal-links";
import { linkButton } from "@/components/team-ui";

const failures: Partial<Record<Failure, string>> = {
  stale_terms: "The Terms changed while you were reading. Check the new versions, then agree again.",
  rate_limited: "Too many attempts from this connection. Wait a minute, then try again.",
  timeout: "That took too long to answer. Try again in a moment.",
};

// The one gate of the app: a signed-in person who has not accepted the Terms and Privacy Policy
// cannot use it until they do. The button is the only way forward; Sign out leaves.
export function TermsAccept() {
  const router = useRouter();
  // Where they were going, e.g. the page the shell sent them from; only a path on this site.
  const next = safeNext(useSearchParams().get("next"));
  const [me, setMe] = useState<MeResult | null>(null);
  const [state, setState] = useState<"idle" | "saving" | Failure>("idle");
  const own = useLegalAddresses();

  useEffect(() => {
    getMe().then((r) => (r === "signed_out" ? router.replace("/login") : setMe(r)));
  }, [router]);

  // Nothing to ask: they already agreed (or this brain has no terms), so straight on.
  const settled = typeof me === "object" && me !== null && (!me.user.terms || me.user.terms.accepted);
  useEffect(() => {
    if (settled) router.replace(next);
  }, [settled, router, next]);

  if (me === "error" || me === "not_found") {
    return (
      <p role="alert" className="waitlist-error">
        Sign-in couldn&apos;t be checked. Reload to try again.
      </p>
    );
  }
  if (me === null || me === "signed_out" || !own.loaded) return <p className="text-ink-soft">Checking your sign-in...</p>;
  const terms = me.user.terms;
  if (!terms || terms.accepted) return <p className="text-ink-soft">Taking you to the app...</p>;
  const version = terms.current;

  async function onAgree() {
    setState("saving");
    const r = await acceptTerms(version);
    if (r === "ok") return router.replace(next);
    setState(r);
    // The text changed under them: read the version brain offers now, so the next press sends it.
    if (r === "stale_terms") getMe().then((x) => typeof x === "object" && x !== null && setMe(x));
  }

  async function onSignOut() {
    await signOut();
    router.replace("/");
  }

  const failed = state !== "idle" && state !== "saving";
  return (
    <div className="grid gap-6">
      <div className="grid gap-3">
        <h1 className="font-display text-4xl font-extrabold leading-tight tracking-tight text-balance">
          Agree to our Terms and Privacy Policy
        </h1>
        <p className="text-ink-soft">
          {own.terms || own.privacy
            ? "Before you use the app, please accept the two documents that cover this server:"
            : "SocialReins is run by Binary Labs LLC. Before you use the app, please accept the two documents that cover it:"}
        </p>
      </div>
      <ul className="grid gap-3">
        <li>
          <LegalLink kind="terms" className={linkButton}>
            Terms of Service
          </LegalLink>
          {!own.terms && <span className="text-ink-soft">: what the service does and does not promise, what it asks of you, and how plans and payment work.</span>}
        </li>
        <li>
          <LegalLink kind="privacy" className={linkButton}>
            Privacy Policy
          </LegalLink>
          {!own.privacy && <span className="text-ink-soft">: what we store about you and the accounts you connect, why, and who else sees it.</span>}
        </li>
      </ul>
      <p className="text-ink-soft">
        You can download a copy of your data or delete your account at any time from your profile page.
      </p>
      {failed && (
        <p role="alert" className="waitlist-error">
          {failures[state] ?? "That didn't go through. Try again in a moment."}
        </p>
      )}
      <button type="button" className="btn btn-primary h-11 w-full" disabled={state === "saving"} onClick={onAgree}>
        {state === "saving" ? "Saving..." : "I agree to the Terms and Privacy Policy"}
      </button>
      <p className="text-ink-soft">
        You can leave and decide later:{" "}
        <button type="button" className={linkButton} onClick={onSignOut}>
          Sign out
        </button>
      </p>
    </div>
  );
}
