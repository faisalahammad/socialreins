"use client";

import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import type { Failure } from "@/lib/auth";
import {
  fromUnit,
  getServerSettings,
  groupOf,
  inUse,
  PAIRED_KEYS,
  removeServerSetting,
  saveServerSettings,
  settingsBody,
  sourceText,
  toUnit,
  withoutSaved,
  type ServerSetting,
  type ServerSettingGroup,
  type ServerSettings,
  type Unit,
} from "@/lib/admin";
import { isFailure, problemText, Status, useAction } from "@/components/team-ui";
import { Forbidden } from "@/components/admin";
import { ConfirmDialog } from "@/components/dialog";
import { setupChanged } from "@/components/admin-setup";
import { RestartHow } from "@/components/restart-how";
import { KeyLikeField, SecretField } from "@/components/secret-field";
import { isKeyLike } from "@/lib/mask-secret";

// A page for one group of server settings (`/v1/admin/server-settings`), built from what the server says about each setting: its
// words, whether it is a secret, whether it only takes effect after a restart, and where its value comes from. A secret is sealed and
// never sent back, only its mask (`masked`): the page shows that, read-only, with a Replace button that opens an empty box, and a save
// that leaves the box shut or empty keeps the stored secret. An identifier that looks like a key (a DSN, a price ID) is shown shortened
// with an eye.
export type TestAction = {
  title: string;
  button: string;
  working: string;
  // Why the button is off, when it is.
  needs?: (g: ServerSettingGroup) => string | null;
  run: () => Promise<{ ok: boolean; provider?: string } | Failure>;
  done: (r: { ok: boolean; provider?: string }) => string;
};

type Props = {
  group: string;
  // The sentence at the top: what these settings are for.
  intro: ReactNode;
  // Numbered steps, when setting it up takes some.
  steps?: ReactNode[];
  // The badge: what the server does now.
  badge?: (g: ServerSettingGroup) => { text: string; on: boolean };
  placeholders?: Record<string, string>;
  // Settings that are a switch: shown as a checkbox, saved as "true" or "false". A switch with nothing saved shows what is in force, its default.
  toggles?: string[];
  // Settings that are a number the page shows in a unit (days, GB, MB): typed and shown in it, saved as the number brain keeps, with the value
  // in force written under the box.
  units?: Record<string, Unit>;
  overrides?: Partial<Record<Failure, ReactNode>>;
  test?: TestAction;
  // A save that cannot be taken back asks first: given the group and what would be sent (as brain keeps it), the words of the question, or null
  // when nothing needs asking.
  confirmSave?: (g: ServerSettingGroup, values: Record<string, string>) => ReactNode | null;
  // What the page adds above the settings: a warning that comes first.
  before?: (g: ServerSettingGroup) => ReactNode;
  // What the page adds after the settings (and before the test): its own sections, built from the group as brain says it now.
  after?: (g: ServerSettingGroup) => ReactNode;
  // Replaces the note shown while a restart is due, and the sentence after a save, when only part of the server waits for it.
  restartNote?: { pending: ReactNode; saved: string };
};

const shared: Partial<Record<Failure, ReactNode>> = {
  forbidden: "You don't have access to the admin panel.",
  not_found: "That setting doesn't exist.",
  invalid_value: "Check what you typed. Each box takes one line.",
};

export function AdminSettingsGroup({ group: name, intro, steps, badge, placeholders = {}, toggles = [], units = {}, overrides, test, confirmSave, before, after, restartNote }: Props) {
  const id = useId();
  const [group, setGroup] = useState<ServerSettingGroup | Failure | null>(null);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [removing, setRemoving] = useState<ServerSetting | null>(null);
  const [asking, setAsking] = useState<{ question: ReactNode; values: Record<string, string> } | null>(null);
  const save = useAction();
  const tried = useAction();
  const messages = { ...shared, ...overrides };

  const show = (all: ServerSettings) => {
    const g = groupOf(all, name);
    if (!g) return setGroup("not_found");
    setGroup(g);
    // Plain values show as saved. A secret has no entry until Replace opens its box, so nothing of it is sent by a Save.
    setTyped(
      Object.fromEntries(
        g.settings
          .filter((s) => !s.secret)
          .map((s) => [s.key, toggles.includes(s.key) ? (inUse(s) ?? "") : units[s.key] && s.value ? toUnit(s.value, units[s.key]) : (s.value ?? "")]),
      ),
    );
    setupChanged();
  };
  useEffect(() => {
    getServerSettings().then((s) => (isFailure(s) ? setGroup(s) : show(s)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, []);

  if (group === "forbidden") return <Forbidden />;
  if (isFailure(group))
    return (
      <p role="alert" className="waitlist-error">
        These settings couldn&apos;t be loaded. {problemText(group)}
      </p>
    );
  if (!group)
    return (
      <p role="status" className="text-ink-soft">
        Loading the settings...
      </p>
    );

  const current = badge?.(group);
  const needs = test?.needs?.(group) ?? null;
  const saved = group.settings.filter((s) => s.source === "saved");
  // Taking a value away can do what a save asks about first (delete inbox items, start charging), so it says the same.
  const removal = removing && (confirmSave?.(group, { [removing.key]: withoutSaved(removing) }) ?? null);

  function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // A box nobody touched sends the saved number itself: what it shows may be rounded.
    const kept = (k: string, v: string) => {
      const value = (group as ServerSettingGroup).settings.find((s) => s.key === k)?.value;
      return value && toUnit(value, units[k]) === v.trim() ? value : fromUnit(v, units[k]);
    };
    const scaled = settingsBody(group as ServerSettingGroup, Object.fromEntries(Object.entries(typed).map(([k, v]) => [k, units[k] ? kept(k, v) : v])));
    const question = confirmSave?.(group as ServerSettingGroup, scaled) ?? null;
    if (question) setAsking({ question, values: scaled });
    else send(scaled);
  }
  async function send(values: Record<string, string>) {
    const ok = await save.run("save", () => saveServerSettings(values), (all) => {
      show(all);
      const g = groupOf(all, name);
      return g?.restart_pending ? (restartNote?.saved ?? "Saved. Restart the server for this to take effect.") : "Saved.";
    });
    if (ok) setAsking(null);
  }
  async function remove(s: ServerSetting) {
    const ok = await save.run("remove", () => removeServerSetting(s.key), (all) => {
      show(all);
      return "Removed. The server's own setting is used again, if it has one.";
    });
    if (ok) setRemoving(null);
  }
  function onTest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (test) tried.run("test", test.run, test.done);
  }

  return (
    <div className="grid gap-5">
      <p className="card p-4 font-bold">{intro}</p>
      {before?.(group)}
      <section aria-labelledby={`${id}-settings`} className="card grid gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id={`${id}-settings`} className="font-display text-lg font-extrabold tracking-tight">
            {group.label}
          </h2>
          {current && (
            <span className={`badge ${current.on ? "bg-signal-deep text-paper" : "bg-ink/10 text-ink-soft"}`} data-testid="group-status">
              {current.text}
            </span>
          )}
        </div>
        {group.restart_pending && (
          <p role="note" className="card p-3 font-bold" data-testid="restart-pending">
            {restartNote?.pending ?? "You changed these settings. They take effect when the server restarts."}
            {/* A page with steps already says how in the step that asks for the restart, and one with its own note says its own. */}
            {!steps && !restartNote && (
              <>
                {" "}
                <RestartHow />
              </>
            )}
          </p>
        )}
        {steps && <ol className="grid list-decimal gap-2 pl-5">{steps.map((t, i) => <li key={i}>{t}</li>)}</ol>}
        <form onSubmit={onSave} className="grid gap-3">
          {group.settings.map((s) =>
            toggles.includes(s.key) ? (
              <div key={s.key} className="grid gap-1.5">
                <label className="flex items-center gap-2 font-bold">
                  <input
                    type="checkbox"
                    checked={typed[s.key] === "true"}
                    aria-describedby={`${id}-${s.key}-hint`}
                    onChange={(e) => setTyped({ ...typed, [s.key]: e.target.checked ? "true" : "false" })}
                  />
                  {s.label}
                </label>
                <p id={`${id}-${s.key}-hint`} className="hint">
                  {s.help}
                  {s.restart && " Takes effect after the server restarts."}
                </p>
              </div>
            ) : (
            <div key={s.key} className="grid gap-1.5">
              <label htmlFor={`${id}-${s.key}`} className="label">
                {s.label}
                {units[s.key] && ` (${units[s.key].unit})`}
              </label>
              {s.secret ? (
                <SecretField
                  id={`${id}-${s.key}`}
                  label={s.label}
                  masked={s.has_value ? (s.masked ?? "••••••••") : null}
                  value={typed[s.key] ?? null}
                  onChange={(v) => setTyped((t) => (v === null ? Object.fromEntries(Object.entries(t).filter(([k]) => k !== s.key)) : { ...t, [s.key]: v }))}
                  placeholder={placeholders[s.key]}
                  describedBy={`${id}-${s.key}-hint`}
                />
              ) : isKeyLike(s.key) ? (
                <KeyLikeField
                  id={`${id}-${s.key}`}
                  label={s.label}
                  saved={s.value ?? ""}
                  value={typed[s.key] ?? ""}
                  onChange={(v) => setTyped({ ...typed, [s.key]: v })}
                  placeholder={placeholders[s.key]}
                  describedBy={`${id}-${s.key}-hint`}
                />
              ) : (
                <input
                  id={`${id}-${s.key}`}
                  type="text"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="field"
                  placeholder={placeholders[s.key] ?? ""}
                  aria-describedby={`${id}-${s.key}-hint`}
                  value={typed[s.key] ?? ""}
                  onChange={(e) => setTyped({ ...typed, [s.key]: e.target.value })}
                />
              )}
              {units[s.key] && inUse(s) !== null && (
                <p className="hint" data-testid={`in-use-${s.key}`}>
                  In use now: {toUnit(inUse(s) ?? "", units[s.key])} {units[s.key].unit} ({sourceText(s)}).
                </p>
              )}
              <p id={`${id}-${s.key}-hint`} className="hint">
                {s.help}
                {s.secret && " It is stored encrypted. Only its end is shown here, so it cannot be read back; Replace it to change it."}
                {s.secret && s.source === "env" && " The one in use is set in the server's settings; saving one here replaces it."}
                {s.source === "env" && !s.secret && " The server's own setting is in use; saving a value here replaces it."}
                {s.restart && " Takes effect after the server restarts."}
              </p>
            </div>
            ),
          )}
          <Status problem={save.problem} done={save.done} overrides={messages} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className="btn btn-primary btn-sm" disabled={save.busy !== null}>
              {save.busy === "save" ? "Saving..." : "Save"}
            </button>
            {saved.map((s) => (
              <button key={s.key} type="button" className="btn btn-secondary btn-sm" disabled={save.busy !== null} onClick={() => setRemoving(s)}>
                Remove the saved {s.label.toLowerCase()}
              </button>
            ))}
          </div>
        </form>
      </section>
      {after?.(group)}
      {test && (
        <form onSubmit={onTest} aria-labelledby={`${id}-test`} className="card grid gap-3 p-5">
          <h2 id={`${id}-test`} className="font-display text-lg font-extrabold tracking-tight">
            {test.title}
          </h2>
          <Status problem={tried.problem} done={tried.done} overrides={messages} />
          <div>
            <button type="submit" className="btn btn-secondary btn-sm" disabled={tried.busy !== null || needs !== null}>
              {tried.busy === "test" ? test.working : test.button}
            </button>
            {needs && <p className="hint mt-2">{needs}</p>}
          </div>
        </form>
      )}
      {asking && (
        <ConfirmDialog
          title="Save this change?"
          action={["Yes, save", "Saving..."]}
          busy={save.busy === "save"}
          problem={save.failedKey === "save" ? save.problem : null}
          overrides={messages}
          onConfirm={() => send(asking.values)}
          onClose={() => setAsking(null)}
        >
          {asking.question}
        </ConfirmDialog>
      )}
      {removing && (
        <ConfirmDialog
          title={`Remove the saved ${removing.label.toLowerCase()}?`}
          action={["Yes, remove", "Removing..."]}
          busy={save.busy === "remove"}
          problem={save.failedKey === "remove" ? save.problem : null}
          overrides={messages}
          onConfirm={() => remove(removing)}
          onClose={() => setRemoving(null)}
        >
          It is deleted{PAIRED_KEYS.includes(removing.key) && ", with the other key it works with"}. If the server has its own setting for it, that is used again.
          {removal && <> {removal}</>}
        </ConfirmDialog>
      )}
    </div>
  );
}
