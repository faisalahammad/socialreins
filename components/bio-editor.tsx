"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useCurrentSet, useSession } from "@/components/app-shell";
import { BioView } from "@/components/bio-view";
import { ConfirmDialog, Dialog, closeDialog } from "@/components/dialog";
import { Status, useAction } from "@/components/team-ui";
import { EmptyState, Icon, LoadFailed, Skeleton } from "@/components/ui";
import {
  bioAddress,
  deleteBio,
  draftId,
  getBio,
  hostOf,
  isProblem,
  MAX_BIO,
  MAX_LABEL,
  MAX_LINKS,
  MAX_TITLE,
  moveLink,
  saveBio,
  type BioDraft,
  type BioPage,
  type Problem,
} from "@/lib/bio";
import { manages } from "@/lib/teams";
import { apiUrl } from "@/lib/waitlist";
import type { Failure } from "@/lib/auth";

type Button = BioDraft["links"][number];

const empty = (title: string): BioDraft => ({ handle: "", title, bio: "", avatar_url: null, enabled: false, latest_posts: false, links: [] });
const draftOf = (p: BioPage): BioDraft => ({
  handle: p.handle,
  title: p.title,
  bio: p.bio,
  avatar_url: p.avatar_url,
  enabled: p.enabled,
  latest_posts: p.latest_posts ?? false,
  links: p.links.map(({ id, label, url, image_url, enabled }) => ({ id, label, url, image_url, enabled })),
});

const handleReasons: Record<string, string> = {
  reserved: "That address is reserved. Pick another.",
  length: "An address is 3 to 32 characters.",
  characters: "Use lower-case letters, digits and hyphens, not at the start or the end.",
  blocked: "That address is not allowed. Pick another.",
};
const fieldNames: Record<string, string> = {
  title: "The name is 1 to 80 characters on one line.",
  bio: "The text is up to 300 characters.",
  avatar_url: "The picture must be an https link to a public site.",
  links: "A page holds up to 30 buttons.",
};
// What brain's refusal means for this page, for the status line.
function overrides(p: Problem | null): Partial<Record<Failure, ReactNode>> {
  if (!p) return {};
  const m = /^links\.(\d+)\.(\w+)$/.exec(p.field ?? "");
  const button = m ? `Button ${m[1]}: ${m[2] === "label" ? `the label is 1 to ${MAX_LABEL} characters.` : m[2] === "url" ? "the link must be https to a public site (not an address, localhost or a private name)." : m[2] === "image_url" ? "the picture must be an https link to a public site." : "that button is repeated."}` : null;
  return {
    invalid_handle: handleReasons[p.reason ?? ""] ?? handleReasons.characters,
    invalid_bio: button ?? fieldNames[p.field ?? ""] ?? "Something on the page is not allowed. Check each field.",
    handle_taken: "Someone else has that address. Pick another.",
  };
}

// One editor for each set: switching the set in the top bar starts a fresh one.
export function BioEditor() {
  const [setId] = useCurrentSet();
  return <Editor key={setId} setId={setId} />;
}

function Editor({ setId }: { setId: string }) {
  const { user } = useSession();
  const canEdit = manages(user.current_team.role);
  const [page, setPage] = useState<BioPage | null | Failure | "loading">("loading");
  const [draft, setDraft] = useState<BioDraft>(() => empty(user.current_team.name));
  const [problem, setProblem] = useState<Problem | null>(null);
  const { busy, done, run, problem: failed } = useAction();
  const [editing, setEditing] = useState<{ at: number | null; button: Button } | null>(null);
  const [removing, setRemoving] = useState(false);

  const load = useCallback(() => {
    getBio(setId).then((r) => {
      setPage(r);
      if (r && typeof r === "object") setDraft(draftOf(r));
    });
  }, [setId]);
  useEffect(load, [load]);

  const saved = page && typeof page === "object" ? JSON.stringify(draftOf(page)) : JSON.stringify(empty(user.current_team.name));
  const changed = JSON.stringify(draft) !== saved;
  const clicks = useMemo(() => new Map((page && typeof page === "object" ? page.links : []).map((l) => [l.id, l.clicks])), [page]);
  const set = (change: Partial<BioDraft>) => setDraft((d) => ({ ...d, ...change }));
  const setLinks = (links: Button[]) => set({ links });

  async function save(e: FormEvent) {
    e.preventDefault();
    setProblem(null);
    const ok = await run(
      "save",
      async () => {
        const r = await saveBio(setId, { ...draft, handle: draft.handle.trim().toLowerCase(), avatar_url: draft.avatar_url?.trim() || null });
        if (isProblem(r)) {
          setProblem(r);
          return r.code;
        }
        return r;
      },
      (r) => {
        setPage(r);
        setDraft(draftOf(r));
        if (r.taken_down) return "Saved. The page stays down.";
        return r.enabled ? "Saved. The page is public." : "Saved. The page is off, so only you can see it here.";
      },
    );
    if (!ok) return;
  }

  if (page === "loading") return <Skeleton className="h-64" />;
  if (typeof page === "string")
    return (
      <LoadFailed what="the page" retry={() => (setPage("loading"), load())}>
        {page === "signed_out" ? "You are signed out." : "It couldn't be loaded."}
      </LoadFailed>
    );

  const shown = {
    handle: draft.handle.trim().toLowerCase() || "your-address",
    title: draft.title.trim() || "Your brand",
    bio: draft.bio,
    avatar_url: draft.avatar_url?.trim() || null,
    links: draft.links.filter((l) => l.enabled).map((l) => ({ id: l.id, label: l.label, url: l.url, image_url: l.image_url })),
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <form onSubmit={save} className="grid content-start gap-6">
        {!canEdit && <p className="text-ink-soft">Only owners and admins change this page. You can see it and how often each button was used.</p>}
        {page === null && canEdit && (
          <EmptyState title="No link in bio page yet" className="card p-4">
            One address for your profiles: your name, a line about you and the buttons you choose. It stays off until you turn it on.
          </EmptyState>
        )}
        {page?.taken_down && (
          <p role="note" className="waitlist-error">
            This page was taken down after a report, so nobody can open it. Contact support if you think that is a mistake.
          </p>
        )}
        <fieldset disabled={!canEdit || !!busy} className="grid gap-4">
          <label className="grid gap-1.5">
            <span className="label">Address</span>
            <span className="flex items-center gap-1 text-ink-soft">
              <span aria-hidden="true">socialreins.com/l/</span>
              <input
                className="field min-w-0 flex-1"
                aria-label="Address, after socialreins.com/l/"
                value={draft.handle}
                maxLength={32}
                required
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={problem?.code === "invalid_handle" || problem?.code === "handle_taken" || undefined}
                onChange={(e) => set({ handle: e.target.value })}
              />
            </span>
          </label>
          <label className="grid gap-1.5">
            <span className="label">Name</span>
            <input className="field" value={draft.title} maxLength={MAX_TITLE} required aria-invalid={problem?.field === "title" || undefined} onChange={(e) => set({ title: e.target.value })} />
          </label>
          <label className="grid gap-1.5">
            <span className="label">About</span>
            <textarea className="field min-h-20" value={draft.bio} maxLength={MAX_BIO} aria-invalid={problem?.field === "bio" || undefined} onChange={(e) => set({ bio: e.target.value })} />
          </label>
          <label className="grid gap-1.5">
            <span className="label">Picture link (optional)</span>
            <input className="field" type="url" placeholder="https://" value={draft.avatar_url ?? ""} aria-invalid={problem?.field === "avatar_url" || undefined} onChange={(e) => set({ avatar_url: e.target.value || null })} />
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1 accent-[var(--color-signal-deep)]" checked={draft.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
            <span>
              Put the page on the web
              <span className="block text-sm text-ink-soft">Off, the address answers &ldquo;not found&rdquo; and nothing is counted.</span>
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1 accent-[var(--color-signal-deep)]" checked={draft.latest_posts} onChange={(e) => set({ latest_posts: e.target.checked })} />
            <span>
              Show the latest posts
              <span className="block text-sm text-ink-soft">The last 6 public posts of this set, under the buttons.</span>
            </span>
          </label>
        </fieldset>

        <section aria-labelledby="bio-buttons" className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="bio-buttons" className="font-display text-lg font-extrabold tracking-tight">
              Buttons
            </h2>
            {canEdit && (
              <button type="button" className="btn btn-secondary btn-sm" disabled={draft.links.length >= MAX_LINKS} onClick={() => setEditing({ at: null, button: { id: draftId(), label: "", url: "", image_url: null, enabled: true } })}>
                <Icon name="plus" className="size-4" /> Add a button
              </button>
            )}
          </div>
          {draft.links.length === 0 ? (
            <p className="text-ink-soft">No buttons yet.</p>
          ) : (
            <ol className="grid gap-2">
              {draft.links.map((l, i) => (
                <li key={l.id} className="card flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className={`truncate font-bold ${l.enabled ? "" : "text-ink-soft line-through"}`}>{l.label}</p>
                    <p className="truncate text-sm text-ink-soft">{hostOf(l.url)}</p>
                  </div>
                  <p className="text-sm text-ink-soft" aria-label={`${clicks.get(l.id) ?? 0} clicks`}>
                    {clicks.has(l.id) ? `${clicks.get(l.id)!.toLocaleString()} clicks` : "New"}
                  </p>
                  {canEdit && (
                    <div className="flex items-center gap-1">
                      <button type="button" className="btn btn-quiet btn-sm" aria-label={`Move ${l.label} up`} disabled={i === 0} onClick={() => setLinks(moveLink(draft.links, i, i - 1))}>
                        <Icon name="down" className="size-4 rotate-180" />
                      </button>
                      <button type="button" className="btn btn-quiet btn-sm" aria-label={`Move ${l.label} down`} disabled={i === draft.links.length - 1} onClick={() => setLinks(moveLink(draft.links, i, i + 1))}>
                        <Icon name="down" className="size-4" />
                      </button>
                      <button type="button" className="btn btn-quiet btn-sm" onClick={() => setLinks(draft.links.map((x) => (x.id === l.id ? { ...x, enabled: !x.enabled } : x)))} aria-pressed={l.enabled}>
                        {l.enabled ? "On" : "Off"}
                      </button>
                      <button type="button" className="btn btn-quiet btn-sm" onClick={() => setEditing({ at: i, button: l })}>
                        Edit
                      </button>
                      <button type="button" className="btn btn-danger btn-sm" aria-label={`Remove ${l.label}`} onClick={() => setLinks(draft.links.filter((x) => x.id !== l.id))}>
                        <Icon name="trash" className="size-4" />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
          <p className="text-sm text-ink-soft">Counts are all-time visits through the page: a number per button, nothing about who. Removing a button deletes its count.</p>
        </section>

        <Status problem={failed} done={done} overrides={overrides(problem)} />
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn btn-primary" disabled={!!busy || !changed}>
              {busy ? "Saving..." : "Save the page"}
            </button>
            {changed && (
              <button type="button" className="btn btn-quiet" disabled={!!busy} onClick={() => (setProblem(null), setDraft(page ? draftOf(page) : empty(user.current_team.name)))}>
                Discard changes
              </button>
            )}
            {page && !page.taken_down && (
              <button type="button" className="btn btn-danger ml-auto" disabled={!!busy} onClick={() => setRemoving(true)}>
                Delete the page
              </button>
            )}
          </div>
        )}
        {page?.enabled && !page.taken_down && (
          <p className="text-sm">
            Public at{" "}
            <a className="font-bold underline underline-offset-4" href={bioAddress(page.handle)} target="_blank" rel="noreferrer">
              {bioAddress(page.handle).replace("https://", "")}
            </a>
          </p>
        )}
      </form>

      <aside aria-label="Preview" className="lg:sticky lg:top-4 lg:self-start">
        <p className="label mb-2">Preview{changed ? " (not saved)" : ""}</p>
        <div className="rounded-3xl border border-ink/15 bg-paper p-5">
          <BioView page={shown} api={apiUrl} preview />
          {draft.latest_posts && <p className="mt-6 rounded-2xl border border-dashed border-ink/20 p-4 text-center text-sm text-ink-soft">Your latest posts show here.</p>}
        </div>
      </aside>

      {editing && (
        <ButtonDialog
          button={editing.button}
          adding={editing.at === null}
          onClose={() => setEditing(null)}
          onSave={(b) => {
            setLinks(editing.at === null ? [...draft.links, b] : draft.links.map((x, i) => (i === editing.at ? b : x)));
            setEditing(null);
          }}
        />
      )}
      {removing && (
        <ConfirmDialog
          title="Delete this page?"
          action={["Yes, delete it", "Deleting..."]}
          busy={!!busy}
          problem={failed}
          onClose={() => setRemoving(false)}
          onConfirm={() =>
            run(
              "delete",
              () => deleteBio(setId),
              () => {
                setRemoving(false);
                setPage(null);
                setDraft(empty(user.current_team.name));
                return "The page is deleted. Its address is free again.";
              },
            )
          }
        >
          The address stops working at once and every count is lost.
        </ConfirmDialog>
      )}
    </div>
  );
}

function ButtonDialog({ button, adding, onSave, onClose }: { button: Button; adding: boolean; onSave: (b: Button) => void; onClose: () => void }) {
  const [b, setB] = useState(button);
  const ok = b.label.trim() !== "" && /^https:\/\/\S+$/.test(b.url.trim());
  return (
    <Dialog title={adding ? "Add a button" : "Edit the button"} onClose={onClose}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) onSave({ ...b, label: b.label.trim(), url: b.url.trim(), image_url: b.image_url?.trim() || null });
        }}
      >
        <label className="grid gap-1.5">
          <span className="label">Label</span>
          <input className="field" value={b.label} maxLength={MAX_LABEL} required autoFocus onChange={(e) => setB({ ...b, label: e.target.value })} />
        </label>
        <label className="grid gap-1.5">
          <span className="label">Link</span>
          <input className="field" type="url" placeholder="https://" value={b.url} required onChange={(e) => setB({ ...b, url: e.target.value })} />
          <span className="text-sm text-ink-soft">https only, to a public site.</span>
        </label>
        <label className="grid gap-1.5">
          <span className="label">Picture link (optional)</span>
          <input className="field" type="url" placeholder="https://" value={b.image_url ?? ""} onChange={(e) => setB({ ...b, image_url: e.target.value || null })} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary btn-sm" disabled={!ok}>
            {adding ? "Add" : "Done"}
          </button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={closeDialog}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}
