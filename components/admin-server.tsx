"use client";

import { useId } from "react";
import { AdminSettingsGroup } from "@/components/admin-settings-group";
import { inUse, PRIVACY_URL_KEY, RETENTION_KEY, SERVER_UNITS, TERMS_REQUIRED_KEY, TERMS_URL_KEY, withoutSaved, type ServerSettingGroup } from "@/lib/admin";

// Whether people are asked to accept Terms and a Privacy Policy, and which of the operator's own addresses is still missing. `configured` is
// brain's own word: false while they are asked and an address is missing on a server that is not the hosted service.
export function legalState(g: ServerSettingGroup): { asked: boolean; missing: ("Terms of Service" | "Privacy Policy")[] } {
  const value = (key: string) => g.settings.find((s) => s.key === key);
  const terms = value(TERMS_REQUIRED_KEY);
  const asked = terms ? inUse(terms) !== "false" : true;
  const missing: ("Terms of Service" | "Privacy Policy")[] = [];
  if (!value(TERMS_URL_KEY)?.value) missing.push("Terms of Service");
  if (!value(PRIVACY_URL_KEY)?.value) missing.push("Privacy Policy");
  return { asked, missing };
}

// A shorter keep-time deletes inbox items for good at the next daily run, so a save that would shorten it (or end "keep everything") asks first.
// `values` is what would be sent; an empty box means the server's own setting, else the default.
export function retentionQuestion(g: ServerSettingGroup, values: Record<string, string>): string | null {
  const row = g.settings.find((s) => s.key === RETENTION_KEY);
  if (!row || !(RETENTION_KEY in values)) return null;
  const now = Number(inUse(row) ?? "");
  const next = Number(values[RETENTION_KEY] === "" ? withoutSaved(row) : values[RETENTION_KEY]);
  if (!Number.isFinite(now) || !Number.isFinite(next) || next <= 0) return null;
  if (now !== 0 && next >= now) return null;
  return `From the next daily run, inbox items older than ${next} days are deleted for good, with their replies. ${now === 0 ? "Today nothing is deleted." : `Today the limit is ${now} days.`} Contacts, posts and media stay. This cannot be undone.`;
}

export function badgeText(g: ServerSettingGroup): { text: string; on: boolean } {
  const { asked, missing } = legalState(g);
  if (!asked) return { text: "Sign-up does not ask for Terms or a Privacy Policy", on: false };
  if (g.configured === false) return { text: "Asked to accept, but showing the hosted SocialReins texts", on: false };
  return { text: missing.length === 0 ? "Asked to accept your own Terms and Privacy Policy" : "Asked to accept Terms and a Privacy Policy", on: true };
}

function LegalWarning({ g }: { g: ServerSettingGroup }) {
  const id = useId();
  const { asked, missing } = legalState(g);
  // Brain says whether this is a problem (it is not on the hosted service itself); the page only says which one is missing.
  if (!asked || g.configured !== false) return null;
  return (
    <section role="alert" aria-labelledby={id} className="card grid gap-2 border-2 border-signal-deep p-5" data-testid="legal-warning">
      <h2 id={id} className="font-display text-lg font-extrabold tracking-tight">
        People are shown texts that are not yours
      </h2>
      <p>
        People are asked to accept Terms and a Privacy Policy when they sign up, but you have not set the address of your own {missing.join(" or ")}. Until you do, they are
        shown the hosted SocialReins {missing.length === 2 ? "texts" : "text for it"}, which belong to Binary Labs LLC and do not describe how your server works. SocialReins does not write these
        texts for you: put yours on a page of your own and paste its address above, or turn the question off if only your own team uses this server.
      </p>
    </section>
  );
}

export function AdminServer() {
  return (
    <AdminSettingsGroup
      group="server"
      toggles={[TERMS_REQUIRED_KEY]}
      units={SERVER_UNITS}
      confirmSave={retentionQuestion}
      intro={
        <>
          How this server treats the people who sign up and the files they add. Everything here is optional: each value falls back to the server&apos;s own setting, then to the default,
          and the page says which one is in force. Terms, retention and the storage limit apply at once; the video size applies after the server restarts.
        </>
      }
      badge={badgeText}
      placeholders={{
        [TERMS_URL_KEY]: "https://example.com/terms",
        [PRIVACY_URL_KEY]: "https://example.com/privacy",
      }}
      overrides={{ invalid_value: "Check the values. An address starts with https://, a day count is a whole number up to 3650, and a size is a number within the limit written under its box." }}
      restartNote={{
        pending: "You changed the video size. The API server uses it after its next restart. Everything else here already applies.",
        saved: "Saved. Terms, retention and the storage limit apply now. Restart the API server for the video size to take effect.",
      }}
      before={(g) => <LegalWarning g={g} />}
    />
  );
}
