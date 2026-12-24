"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import type { Failure } from "@/lib/auth";
import { useSession } from "@/components/app-shell";
import { closeDialog, ConfirmDialog, Dialog } from "@/components/dialog";
import { TabIntro } from "@/components/team-tabs";
import { isFailure, problemText, Status, useAction } from "@/components/team-ui";
import { EmptyState, Icon, LoadFailed, SkeletonRows } from "@/components/ui";
import { platformName } from "@/components/platform-icons";
import { manages } from "@/lib/teams";
import {
  byName,
  colorName,
  createLabel,
  deleteLabel,
  LABEL_COLORS,
  labelHue,
  labelsOf,
  listLabels,
  MAX_LABEL_NAME,
  MAX_POST_LABELS,
  setPostLabels,
  unionLabels,
  updateLabel,
  type Label,
  type LabelColor,
} from "@/lib/labels";
import type { Post } from "@/lib/posts";

const overrides = {
  label_name_taken: "The team already has a label with that name.",
  invalid_label: "A label needs a name of 1 to 30 characters and one of the colours.",
  too_many_labels: "A team can have 100 labels. Delete one first.",
  invalid_labels: "A label on this post is gone or is not the team's. Reload and try again.",
  not_found: "This label is gone. Reload the page to see the latest.",
};
const card = "card grid min-w-0 grid-cols-1 gap-4 p-5";

// One label: a coloured dot and its name in the page's own ink, so the text keeps its contrast in both themes.
export function LabelChip({ label, className = "" }: { label: Label; className?: string }) {
  return (
    <span className={`inline-flex max-w-full items-center gap-1 rounded-full border border-ink/15 px-2 py-0.5 text-xs font-semibold ${className}`} data-label-color={label.color}>
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: labelHue[label.color] }} />
      <span className="truncate">{label.name}</span>
    </span>
  );
}

// A post's labels as chips; nothing for none.
export function LabelChips({ labels, className = "" }: { labels?: Label[]; className?: string }) {
  if (!labels?.length) return null;
  return (
    <span className={`flex flex-wrap gap-1 ${className}`} data-labels>
      <span className="sr-only">Labels: </span>
      {labels.map((l) => (
        <LabelChip key={l.id} label={l} />
      ))}
    </span>
  );
}

// A post's labels as dots, for a calendar cell with no room for names (the names are for screen readers and the tooltip).
export function LabelDots({ labels }: { labels?: Label[] }) {
  if (!labels?.length) return null;
  return (
    <span className="flex shrink-0 items-center gap-0.5" data-labels title={labels.map((l) => l.name).join(", ")}>
      <span className="sr-only">Labels: {labels.map((l) => l.name).join(", ")}. </span>
      {labels.map((l) => (
        <span key={l.id} aria-hidden="true" className="size-2 rounded-full" style={{ background: labelHue[l.color] }} />
      ))}
    </span>
  );
}

// The team's labels, loaded once by whoever needs them. undefined: loading.
export function useLabels() {
  const [labels, setLabels] = useState<Label[] | Failure | undefined>(undefined);
  const load = () => listLabels().then((r) => setLabels(isFailure(r) ? r : [...r].sort(byName)));
  useEffect(() => {
    void load();
  }, []);
  return { labels, setLabels, reload: () => (setLabels(undefined), load()) };
}

// Ticks the labels of a post. `onChange` gets the ids picked; nothing is saved here.
export function LabelPicker({ labels, picked, onChange, disabled }: { labels: Label[]; picked: string[]; onChange: (ids: string[]) => void; disabled?: boolean }) {
  const full = picked.length >= MAX_POST_LABELS;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Labels">
      {labels.map((l) => {
        const on = picked.includes(l.id);
        return (
          <li key={l.id}>
            <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm font-semibold has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-[var(--color-signal-deep)] ${on ? "border-ink bg-ink/[0.06]" : "border-ink/15"}`}>
              <input type="checkbox" className="sr-only" checked={on} disabled={disabled || (!on && full)} onChange={() => onChange(on ? picked.filter((x) => x !== l.id) : [...picked, l.id])} />
              <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: labelHue[l.color] }} />
              {l.name}
              {on && <Icon name="check" className="size-3.5" />}
            </label>
          </li>
        );
      })}
    </ul>
  );
}

// The Labels block of the post's page: tick or untick, then Save. Labels belong to the whole group, so the one Save labels every
// version of a post made for several networks. It sets only the labels (PUT /v1/posts/{id}/labels), so the post's text, time and
// approval stay as they are.
export function PostLabels({ posts, onSaved }: { posts: Post[]; onSaved: (p: Post) => void }) {
  const { labels } = useLabels();
  // null until the person ticks something: until then the block shows the union of the versions, however late the group loads.
  const [ticked, setTicked] = useState<string[] | null>(null);
  const picked = ticked ?? unionLabels(posts).map((l) => l.id);
  const { busy, problem, done, run } = useAction();
  const same = (p: Post) => labelsOf(p).map((l) => l.id).sort().join() === [...picked].sort().join();
  const todo = posts.filter((p) => !same(p));
  const [partial, setPartial] = useState("");
  // One call per version that differs; the first refusal stops it and is said, and the versions done show their new labels.
  async function save() {
    setPartial("");
    for (const p of todo) {
      const r = await setPostLabels(p.id, picked);
      if (isFailure(r)) {
        setPartial(`${posts.length - todo.length + todo.indexOf(p)} of ${posts.length} versions are labelled; ${platformName(p.platform)} is not. Save again to finish.`);
        return r;
      }
      onSaved(r);
    }
    return posts[0]!;
  }
  if (labels === undefined || isFailure(labels) || (labels.length === 0 && picked.length === 0)) return null;
  return (
    <section aria-labelledby="post-labels" className="card grid gap-2 p-4 sm:p-5">
      <h2 id="post-labels" className="label">
        Labels
      </h2>
      <LabelPicker labels={labels} picked={picked} onChange={setTicked} disabled={busy !== null} />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={busy !== null || todo.length === 0}
          onClick={() => run("labels", save, () => (posts.length > 1 ? `Labels saved on all ${posts.length} versions. The posts themselves are unchanged.` : "Labels saved. The post itself is unchanged."))}
        >
          {busy ? "Saving..." : "Save labels"}
        </button>
      </div>
      {partial && problem && <p className="text-sm text-signal-deep">{partial}</p>}
      <Status problem={problem} done={done} overrides={overrides} />
    </section>
  );
}

// The bar under the Posts list while posts are being picked: puts one label on every picked post, or takes it off. Like
// PostLabels it sets only the labels, one call per version that changes, and says which posts were left as they were.
export function BulkLabels({ rows, total, labels, onAll, onSaved, onClose }: { rows: Post[][]; total: number; labels: Label[]; onAll: () => void; onSaved: (p: Post) => void; onClose: () => void }) {
  const [chosen, setChosen] = useState("");
  const { busy, problem, done, run } = useAction();
  const [left, setLeft] = useState("");
  const id = labels.some((l) => l.id === chosen) ? chosen : (labels[0]?.id ?? "");
  const name = labels.find((l) => l.id === id)?.name ?? "";
  const posts = (n: number) => (n === 1 ? "1 post" : `${n} posts`);
  async function apply(add: boolean) {
    setLeft("");
    let changed = 0;
    let full = 0;
    for (const [i, row] of rows.entries()) {
      let touched = false;
      for (const p of row) {
        const ids = labelsOf(p).map((l) => l.id);
        if (ids.includes(id) === add) continue;
        if (add && ids.length >= MAX_POST_LABELS) {
          full++;
          break;
        }
        const r = await setPostLabels(p.id, add ? [...ids, id] : ids.filter((x) => x !== id));
        if (isFailure(r)) {
          setLeft(`Stopped after ${i} of ${posts(rows.length)}. Try again to finish.`);
          return r;
        }
        onSaved(r);
        touched = true;
      }
      if (touched) changed++;
    }
    if (full) setLeft(`${posts(full)} already had ${MAX_POST_LABELS} labels and stayed as they were.`);
    return { changed };
  }
  const go = (add: boolean) => run(add ? "add" : "remove", () => apply(add), ({ changed }) => (changed === 0 ? "Nothing to change." : `${add ? `Put "${name}" on` : `Took "${name}" off`} ${posts(changed)}.`));
  return (
    <section aria-label="Label posts" className="card sticky bottom-3 z-20 grid gap-2 bg-paper p-3 shadow-lg">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-bold tabular-nums" aria-live="polite">
          {posts(rows.length)} picked
        </p>
        {rows.length < total && (
          <button type="button" className="btn btn-quiet btn-sm" disabled={busy !== null} onClick={onAll}>
            Pick all {total}
          </button>
        )}
        <select aria-label="Label to add or remove" className="field w-auto max-w-full py-1 text-sm" value={id} disabled={busy !== null} onChange={(e) => setChosen(e.target.value)}>
          {labels.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <button type="button" className="btn btn-primary btn-sm" disabled={busy !== null || rows.length === 0} onClick={() => go(true)}>
          {busy === "add" ? "Adding..." : "Add"}
        </button>
        <button type="button" className="btn btn-secondary btn-sm" disabled={busy !== null || rows.length === 0} onClick={() => go(false)}>
          {busy === "remove" ? "Removing..." : "Remove"}
        </button>
        <button type="button" className="btn btn-quiet btn-sm ml-auto" disabled={busy !== null} onClick={onClose}>
          Done
        </button>
      </div>
      {left && <p className="text-sm text-signal-deep">{left}</p>}
      <Status problem={problem} done={done} overrides={overrides} />
    </section>
  );
}

// The Labels tab of Team (brain's /v1/labels): owners and admins make, rename, recolour and delete the team's labels.
export function TeamLabels() {
  const { user } = useSession();
  if (!manages(user.current_team.role)) return <p className="text-ink-soft">Only team owners and admins can manage labels.</p>;
  return <LabelsPage />;
}

function LabelsPage() {
  const { labels, setLabels, reload } = useLabels();
  const [editing, setEditing] = useState<Label | "new" | null>(null);
  const [removing, setRemoving] = useState<Label | null>(null);
  const main = useAction();
  const list = labels && !isFailure(labels) ? labels : null;
  const put = (l: Label) => setLabels((all) => (all && !isFailure(all) ? [...all.filter((x) => x.id !== l.id), l].sort(byName) : all));

  function onSave(l: Label | "new", body: { name: string; color: LabelColor }) {
    void main.run("save", () => (l === "new" ? createLabel(body) : updateLabel(l.id, body)), (r) => {
      put(r);
      setEditing(null);
      return l === "new" ? `Added ${r.name}.` : `Saved ${r.name}. Posts that carry it show the change.`;
    });
  }
  function onRemove(l: Label) {
    void main.run("remove", () => deleteLabel(l.id), () => {
      setRemoving(null);
      setLabels((all) => (all && !isFailure(all) ? all.filter((x) => x.id !== l.id) : all));
      return `Deleted ${l.name}. It is off every post; the posts themselves are unchanged.`;
    });
  }

  return (
    <>
      <TabIntro
        action={
          <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
            <Icon name="plus" className="size-4" />
            Add label
          </button>
        }
      >
        Labels sort your posts: put them on a post in the composer or on its page, then filter the calendar, the post list and the analytics by one. They never change how a
        post publishes.
      </TabIntro>
      {editing && <LabelDialog label={editing} busy={main.busy === "save"} problem={main.failedKey === "save" ? main.problem : null} onSave={(b) => onSave(editing, b)} onClose={() => setEditing(null)} />}
      {removing && (
        <ConfirmDialog
          title="Delete label"
          action={["Yes, delete", "Deleting..."]}
          busy={main.busy !== null}
          problem={main.failedKey === "remove" ? main.problem : null}
          overrides={overrides}
          onConfirm={() => onRemove(removing)}
          onClose={() => setRemoving(null)}
        >
          Delete {removing.name}? It comes off every post that has it. The posts keep their text, time and status.
        </ConfirmDialog>
      )}
      <Status problem={null} done={main.done} overrides={overrides} />
      {labels === undefined ? (
        <SkeletonRows label="Loading labels..." rows={3} className="card" />
      ) : isFailure(labels) ? (
        <LoadFailed what="labels" retry={reload}>
          The labels couldn&apos;t be loaded. {problemText(labels)}
        </LoadFailed>
      ) : list && list.length === 0 ? (
        <EmptyState title="No label yet." className="card p-5">
          Add one, such as a campaign or a topic, then put it on posts.
        </EmptyState>
      ) : (
        <ul className={`${card} p-0`} aria-label="Labels">
          {list!.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] p-4 last:border-b-0">
              <LabelChip label={l} className="text-sm" />
              <span className="hint">{colorName(l.color)}</span>
              <span className="ml-auto flex gap-2">
                <button type="button" className="btn btn-secondary btn-sm" disabled={main.busy !== null} onClick={() => setEditing(l)}>
                  Edit<span className="sr-only"> {l.name}</span>
                </button>
                <button type="button" className="btn btn-quiet btn-danger btn-sm" disabled={main.busy !== null} onClick={() => setRemoving(l)}>
                  Delete<span className="sr-only"> {l.name}</span>
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function LabelDialog({ label, busy, problem, onSave, onClose }: { label: Label | "new"; busy: boolean; problem: Failure | null; onSave: (b: { name: string; color: LabelColor }) => void; onClose: () => void }) {
  const [name, setName] = useState(label === "new" ? "" : label.name);
  const [color, setColor] = useState<LabelColor>(label === "new" ? "blue" : label.color);
  const id = useId();
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSave({ name: name.trim(), color });
  }
  return (
    <Dialog title={label === "new" ? "Add label" : "Edit label"} onClose={onClose}>
      <form onSubmit={onSubmit} className="grid grid-cols-1 gap-4">
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-name`} className="label">
            Name
          </label>
          <input id={`${id}-name`} className="field" required maxLength={MAX_LABEL_NAME} autoFocus autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={problem === "label_name_taken" || undefined} />
        </div>
        <fieldset className="grid gap-1.5">
          <legend className="label">Colour</legend>
          <div className="flex flex-wrap gap-2">
            {LABEL_COLORS.map((c) => (
              <label key={c} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm font-semibold has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-[var(--color-signal-deep)] ${color === c ? "border-ink bg-ink/[0.06]" : "border-ink/15"}`}>
                <input type="radio" name={`${id}-color`} className="sr-only" checked={color === c} onChange={() => setColor(c)} />
                <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: labelHue[c] }} />
                {colorName(c)}
              </label>
            ))}
          </div>
        </fieldset>
        <Status problem={problem} done={null} overrides={overrides} />
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !name.trim()}>
            {busy ? "Saving..." : "Save"}
          </button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={closeDialog}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}
