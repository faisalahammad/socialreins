"use client";

import { useEffect, useId, useImperativeHandle, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from "react";
import type { Failure } from "@/lib/auth";
import {
  chars,
  checkText,
  drafts,
  followTeam,
  getReplyPreview,
  getReplySetup,
  isEmpty,
  languageNames,
  lineSource,
  oneLine,
  saveReplySetup,
  setupInput,
  unchanged,
  type Draft,
  type Preview,
  type ReplySetup,
  type Rule,
  type SetMode,
} from "@/lib/reply-setup";
import type { LearningSummary } from "@/lib/reply-learning";
import { ConfirmDialog } from "@/components/dialog";
import { SetLearned, TeamLearned } from "@/components/reply-learning";
import { isFailure, linkButton, problemText, Status, useAction } from "@/components/team-ui";
import { TeamLink } from "@/components/team-link";
import { Icon, LoadFailed, Skeleton } from "@/components/ui";

const modeName = (m: SetMode) => (m === "suggest" ? "On" : m === "off" ? "Off" : "Follow the team");

const overrides = (s: ReplySetup): Partial<Record<Failure, string>> => ({
  invalid_instructions: `Keep the instructions under ${s.limits.instructions_chars} characters.`,
  too_many_rules: `${s.limits.rules} rules at most. Delete one first.`,
  invalid_rule: `A rule is 1 to ${s.limits.rule_chars} characters.`,
  invalid_check: "That rule's check isn't valid. Edit the rule and save again.",
  confirm_none: "Write instructions or a rule first.",
  invalid_mode: "Pick Follow the team, On or Off.",
  invalid_rules_off: "Too many team rules are switched off. Reload the page and try again.",
  invalid_language: "Pick the languages from the list.",
  too_many_languages: `${s.limits.extra_languages} other languages at most.`,
  forbidden: "Only team owners and admins can change AI replies.",
});

// "Checked" on a rule brain checks on every reply; the tooltip says what it looks for.
function Checked({ rule }: { rule: Rule }) {
  if (!rule.check) return null;
  const what = checkText(rule.check);
  return (
    <span className="badge tone shrink-0" title={what}>
      Checked<span className="sr-only">. {what}</span>
    </span>
  );
}

// What the editor lets the learned lines beside it do: show the level's rules after a line became one.
export type EditorHandle = { ruled: (rules: Rule[]) => void };

// The team's instructions and rules on the AI page, and under them what its replies learned. `onSetup` tells the page
// the team finished its setup. `learning` comes from a brain that has the learning run: without it nothing about
// learned lines shows or is asked for. `learn` is the team's learning switch as last saved.
export function TeamReplySetup({ canWrite, onSetup, learning, learn = true }: { canWrite: boolean; onSetup: () => void; learning?: LearningSummary; learn?: boolean }) {
  // undefined: loading.
  const [s, setS] = useState<ReplySetup | Failure | undefined>(undefined);
  const ref = useRef<HTMLElement>(null);
  const editor = useRef<EditorHandle>(null);
  const load = () => getReplySetup().then(setS);
  useEffect(() => {
    getReplySetup().then((r) => {
      setS(r);
      // The section arrives after the page: a link to it (from the reader's "Set up AI replies") still lands on it.
      if (window.location.hash === "#reply-instructions") requestAnimationFrame(() => ref.current?.scrollIntoView());
    });
  }, []);
  return (
    <>
      <section ref={ref} id="reply-instructions" aria-labelledby="reply-instructions-heading" className="grid scroll-mt-20 gap-4">
        <h2 id="reply-instructions-heading" className="font-display text-xl font-extrabold tracking-tight">
          Reply instructions
        </h2>
        {s === undefined ? (
          <Skeleton className="h-32 w-full" />
        ) : isFailure(s) ? (
          <LoadFailed what="reply instructions" retry={load}>
            The reply instructions couldn&apos;t be loaded.
          </LoadFailed>
        ) : (
          <>
            <ReplySetupEditor
              initial={s}
              canWrite={canWrite}
              handle={editor}
              onChanged={(r) => {
                if (r?.setup) onSetup();
              }}
            />
            {s.sets.length > 0 && (
              <p className="hint">
                Sets with their own:{" "}
                {s.sets.map((x, n) => (
                  <span key={x.set_id}>
                    {n > 0 && ", "}
                    <TeamLink href={`/sets?replies=${encodeURIComponent(x.set_id)}`} className="underline">
                      {x.name}
                    </TeamLink>
                  </span>
                ))}
              </p>
            )}
          </>
        )}
      </section>
      {learning && (
        <TeamLearned
          key={String(learn)}
          canWrite={canWrite}
          notice={learning.notice}
          onRuled={(rules) => {
            editor.current?.ruled(rules);
            // A rule is content: it finishes the setup, as saving it would.
            onSetup();
          }}
        />
      )}
    </>
  );
}

const readSet = (id: string) =>
  Promise.all([getReplySetup(id), getReplySetup()]).then(([own, team]) => (isFailure(own) ? own : isFailure(team) ? team : { own, team: team.rules }));

// One set's own, in its row on the Sets page: it loads the set's level and the team's rules it can switch off, and
// with `learning` (a brain that has the learning run) the set's own learned lines.
export function SetReplySetup({ set, canWrite, learning = false }: { set: { id: string; name: string }; canWrite: boolean; learning?: boolean }) {
  const [s, setS] = useState<{ own: ReplySetup; team: Rule[] } | Failure | undefined>(undefined);
  // Counts the saves: a set gets a level of its own, or loses it, by saving, so its learned lines are read again.
  const [saves, setSaves] = useState(0);
  const ref = useRef<HTMLElement>(null);
  const editor = useRef<EditorHandle>(null);
  useEffect(() => {
    readSet(set.id).then(setS);
    ref.current?.scrollIntoView({ block: "nearest" });
  }, [set.id]);
  return (
    <section ref={ref} aria-label={`AI replies for ${set.name}`} className="grid gap-4 rounded-md bg-ink/[0.03] p-3">
      {s === undefined ? (
        <Skeleton className="h-32 w-full" />
      ) : isFailure(s) ? (
        <LoadFailed
          className=""
          what="AI replies"
          retry={() => {
            setS(undefined);
            readSet(set.id).then(setS);
          }}
        >
          AI replies couldn&apos;t be loaded. {problemText(s)}
        </LoadFailed>
      ) : (
        <>
          <ReplySetupEditor initial={s.own} canWrite={canWrite} set={set} teamRules={s.team} handle={editor} onChanged={() => setSaves((n) => n + 1)} />
          {learning && <SetLearned key={saves} set={set} canWrite={canWrite} onRuled={(rules) => editor.current?.ruled(rules)} />}
        </>
      )}
    </section>
  );
}

// The editor both levels share: instructions, rules, Save and the prompt preview. A set adds its switch, the team's
// rules with a switch each, and Follow the team again. A member gets the same content as text.
export function ReplySetupEditor({
  initial,
  canWrite,
  set,
  teamRules = [],
  onChanged,
  handle,
}: {
  initial: ReplySetup;
  canWrite: boolean;
  set?: { id: string; name: string };
  teamRules?: Rule[];
  onChanged?: (s: ReplySetup) => void;
  handle?: RefObject<EditorHandle | null>;
}) {
  const id = useId();
  // What brain last answered.
  const [now, setNow] = useState(initial);
  const [instructions, setInstructions] = useState(initial.instructions ?? "");
  const [rules, setRules] = useState<Draft[]>(() => drafts(initial.rules));
  const [fresh, setFresh] = useState("");
  const [mode, setMode] = useState<SetMode>(initial.mode);
  const [off, setOff] = useState<string[]>(initial.rules_off);
  // The primary language ("" for a set: follow the team's) and the others beside it.
  const [language, setLanguage] = useState(initial.language ?? "");
  const [extra, setExtra] = useState<string[]>(initial.extra_languages);
  // Edited since the last answer: the preview then says it shows what is saved.
  const [edited, setEdited] = useState(false);
  // Counts the answers, so the preview closes and loads again after each.
  const [answers, setAnswers] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const added = useRef(0);
  const addRef = useRef<HTMLInputElement>(null);
  const action = useAction();
  const busy = action.busy !== null;
  const { limits } = now;

  function show(r: ReplySetup) {
    setNow(r);
    setInstructions(r.instructions ?? "");
    setRules(drafts(r.rules));
    setFresh("");
    setMode(r.mode);
    setOff(r.rules_off);
    setLanguage(r.language ?? "");
    setExtra(r.extra_languages);
    setEdited(false);
    setAnswers((n) => n + 1);
    onChanged?.(r);
  }
  const touch = () => setEdited(true);
  // A learned line became a rule: brain answered the level's rules. The new one joins the list; rules being edited stay.
  useImperativeHandle(
    handle,
    () => ({
      ruled(list) {
        setNow((n) => ({ ...n, rules: list, setup: true }));
        setRules((d) => [...d, ...drafts(list.filter((r) => !d.some((x) => x.id === r.id)))]);
        setAnswers((n) => n + 1);
      },
    }),
    [],
  );

  // The typed rule counts too, so Save right after typing one does not lose it.
  const all = oneLine(fresh) ? [...rules, { key: "new", text: fresh }] : rules;
  const empty = isEmpty(instructions, all, off);
  // A set with nothing of its own and no switch is a set that follows the team.
  const follows = !!set && mode === null && empty && !language;
  const needsSetup = set ? mode === "suggest" && !now.setup : !now.setup;
  const own = now.setup || now.mode !== null || !!now.instructions || now.rules.length > 0 || now.rules_off.length > 0 || !!now.language;
  const full = rules.length >= limits.rules;

  function add() {
    const text = oneLine(fresh);
    if (!text || full) return;
    added.current += 1;
    setRules((r) => [...r, { key: `new-${added.current}`, text }]);
    setFresh("");
    touch();
  }
  // Enter never sends the form from a rule: in the add box it adds, in a rule it goes on to the add box.
  function onRuleKey(e: KeyboardEvent<HTMLInputElement>, adds: boolean) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (adds) add();
    else addRef.current?.focus();
  }

  const unfollow = async () => {
    const r = await followTeam(set!.id);
    return r === "ok" ? { ...now, setup: false, setup_at: null, mode: null, instructions: null, instructions_from: null, rules: [], rules_off: [], language: null, extra_languages: [] } : r;
  };

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (follows)
      return action.run("save", unfollow, (r) => {
        show(r);
        return "Saved. This set follows the team.";
      });
    action.run("save", () => saveReplySetup(setupInput(instructions, all, set && { mode, rulesOff: off }, hasLanguages ? { primary: language || null, extra: language || !set ? extra : [] } : undefined), set?.id), (r) => {
      show(r);
      return "Saved.";
    });
  }

  const count = chars(instructions);
  // The languages replies may be in. A team always has a primary one (English until it picks); a set may
  // follow the team's instead.
  // A brain from before the languages sends none: the block is left out, and nothing about them is sent.
  const hasLanguages = (limits.languages ?? []).length > 0;
  const primary = set ? language : language || "en";
  const others = (limits.languages ?? []).filter((l) => l.code !== primary);
  const picked = extra.filter((c) => c !== primary);
  const languagesBlock = hasLanguages && (
    <fieldset className="grid gap-2" disabled={busy}>
      <legend className="label">Languages</legend>
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-language`} className="text-sm font-bold">
          Primary language
        </label>
        <select
          id={`${id}-language`}
          className="field w-auto justify-self-start"
          value={primary}
          onChange={(e) => {
            setLanguage(e.target.value);
            setExtra((x) => x.filter((c) => c !== e.target.value));
            touch();
          }}
          aria-invalid={action.problem === "invalid_language" || undefined}
        >
          {set && <option value="">Follow the team</option>}
          {limits.languages.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
      </div>
      {primary && (
        <div role="group" aria-labelledby={`${id}-others`} className="grid gap-1.5">
          <p id={`${id}-others`} className="text-sm font-bold">
            Also reply in
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            {others.map((l) => {
              const on = picked.includes(l.code);
              return (
                <label key={l.code} className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={!on && picked.length >= limits.extra_languages}
                    onChange={() => {
                      setExtra(on ? picked.filter((c) => c !== l.code) : [...picked, l.code]);
                      touch();
                    }}
                  />
                  {l.name}
                </label>
              );
            })}
          </div>
        </div>
      )}
      <p className="hint">
        {primary
          ? `A reply is in the commenter's language when it is one of these, and in ${languageNames([primary], limits.languages)} when it is any other.`
          : "This set replies in the languages the team picked."}
      </p>
    </fieldset>
  );
  const teamList = teamRules.length > 0 && (
    <div className="grid gap-1.5">
      <p id={`${id}-team`} className="label">
        Team rules
      </p>
      <ul aria-labelledby={`${id}-team`} className="grid gap-1.5">
        {teamRules.map((r) => {
          const on = !off.includes(r.id);
          return (
            <li key={r.id} className="flex items-center gap-2">
              <span className={`min-w-0 flex-1 break-words text-sm ${on ? "" : "text-ink-soft line-through"}`}>{r.text}</span>
              <Checked rule={r} />
              {canWrite ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={r.text}
                  disabled={busy}
                  onClick={() => {
                    setOff((o) => (on ? [...o, r.id] : o.filter((x) => x !== r.id)));
                    touch();
                  }}
                  className={`relative h-6 w-10 shrink-0 rounded-full transition-colors motion-reduce:transition-none disabled:cursor-progress ${on ? "bg-ink" : "bg-ink/20"}`}
                >
                  <span aria-hidden="true" className={`absolute top-1 left-1 size-4 rounded-full bg-paper transition-transform motion-reduce:transition-none ${on ? "translate-x-4 bg-signal" : ""}`} />
                </button>
              ) : (
                <span className="shrink-0 text-sm font-bold text-ink-soft">{on ? "On" : "Off"}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
  const preview = <PromptPreview key={answers} set={set?.id} edited={edited} />;

  if (!canWrite)
    return (
      <div className="grid gap-4">
        {set && (
          <p>
            AI replies: <span className="font-bold">{modeName(now.mode)}</span>
          </p>
        )}
        {hasLanguages && (
          <div className="grid gap-1">
            <p className="label">Languages</p>
            <p className="text-sm">{now.language ? languageNames([now.language, ...now.extra_languages], limits.languages) : set ? "Follows the team" : "English"}</p>
          </div>
        )}
        <div className="grid gap-1">
          <p className="label">Instructions</p>
          {now.instructions ? <p className="whitespace-pre-wrap break-words text-sm">{now.instructions}</p> : <p className="hint">None</p>}
        </div>
        <div className="grid gap-1">
          <p id={`${id}-rules`} className="label">
            Rules
          </p>
          {now.rules.length === 0 ? (
            <p className="hint">None</p>
          ) : (
            <ul aria-labelledby={`${id}-rules`} className="grid gap-1.5">
              {now.rules.map((r) => (
                <li key={r.id} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 break-words text-sm">{r.text}</span>
                  <Checked rule={r} />
                </li>
              ))}
            </ul>
          )}
        </div>
        {teamList}
        {preview}
      </div>
    );

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      {needsSetup && (
        <p>
          <span className="badge bg-signal-deep text-paper" title="AI replies start once this is saved.">
            Setup needed
          </span>
        </p>
      )}
      {set && (
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-mode`} className="label">
            AI replies
          </label>
          <select
            id={`${id}-mode`}
            className="field w-auto justify-self-start"
            value={mode ?? ""}
            disabled={busy}
            onChange={(e) => {
              setMode(e.target.value === "" ? null : (e.target.value as SetMode));
              touch();
            }}
            aria-invalid={action.problem === "invalid_mode" || undefined}
          >
            <option value="">Follow the team</option>
            <option value="suggest">On</option>
            <option value="off">Off</option>
          </select>
        </div>
      )}
      {languagesBlock}
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-instructions`} className="label">
          Instructions
        </label>
        <textarea
          id={`${id}-instructions`}
          rows={4}
          maxLength={limits.instructions_chars}
          className="field"
          placeholder="Never promise a refund. Sign off with our first name."
          value={instructions}
          disabled={busy}
          onChange={(e) => {
            setInstructions(e.target.value);
            touch();
          }}
          aria-describedby={`${id}-count`}
          aria-invalid={action.problem === "invalid_instructions" || undefined}
        />
        <p id={`${id}-count`} className="hint">
          {count} of {limits.instructions_chars}
          {now.instructions_from === "voice" && ". This is your Voice. Saving makes it your instructions."}
        </p>
      </div>
      <div className="grid gap-1.5">
        <p id={`${id}-rules`} className="label">
          Rules
        </p>
        {rules.length > 0 && (
          <ul aria-labelledby={`${id}-rules`} className="grid gap-1.5">
            {rules.map((r, n) => (
              <li key={r.key} className="flex items-center gap-2">
                <input
                  className="field min-w-0 flex-1"
                  aria-label={`Rule ${n + 1}`}
                  maxLength={limits.rule_chars}
                  value={r.text}
                  disabled={busy}
                  onChange={(e) => {
                    setRules((list) => list.map((x) => (x.key === r.key ? { ...x, text: e.target.value } : x)));
                    touch();
                  }}
                  onKeyDown={(e) => onRuleKey(e, false)}
                  aria-invalid={(action.problem === "invalid_rule" && !oneLine(r.text)) || undefined}
                />
                {unchanged(r) && <Checked rule={r.saved!} />}
                <button
                  type="button"
                  className="icon-btn shrink-0 enabled:hover:text-signal-deep"
                  disabled={busy}
                  aria-label={`Delete rule ${n + 1}: ${r.text}`}
                  title="Delete"
                  onClick={() => {
                    setRules((list) => list.filter((x) => x.key !== r.key));
                    touch();
                    addRef.current?.focus();
                  }}
                >
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <input
            ref={addRef}
            className="field min-w-0 flex-1"
            aria-label="Add a rule"
            placeholder="Add a rule, e.g. Max 2 sentences"
            maxLength={limits.rule_chars}
            value={fresh}
            disabled={busy || full}
            onChange={(e) => setFresh(e.target.value)}
            onKeyDown={(e) => onRuleKey(e, true)}
          />
          <button type="button" className="btn btn-secondary" disabled={busy || full || !oneLine(fresh)} onClick={add}>
            Add
          </button>
        </div>
        {full && <p className="hint">{limits.rules} rules at most.</p>}
      </div>
      {teamList}
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {action.busy === "save" ? "Saving..." : needsSetup && empty ? "Start without instructions" : "Save"}
        </button>
        {set && own && (
          <button type="button" className={linkButton} disabled={busy} aria-haspopup="dialog" onClick={() => setConfirming(true)}>
            Follow the team again
          </button>
        )}
      </div>
      <Status problem={action.failedKey === "save" ? action.problem : null} done={action.done} overrides={overrides(now)} />
      {preview}
      {confirming && set && (
        <ConfirmDialog
          title="Follow the team again?"
          action={["Yes, follow the team", "Saving..."]}
          busy={action.busy === "follow"}
          problem={action.failedKey === "follow" ? action.problem : null}
          overrides={overrides(now)}
          onClose={() => setConfirming(false)}
          onConfirm={() =>
            action.run("follow", unfollow, (r) => {
              setConfirming(false);
              show(r);
              return `${set.name} follows the team again.`;
            })
          }
        >
          {set.name}&apos;s own switch, instructions and rules are deleted.
        </ConfirmDialog>
      )}
    </form>
  );
}

// The team's part of the prompt as brain sends it, loaded when it is opened: where each line comes from, then the text.
function PromptPreview({ set, edited }: { set?: string; edited: boolean }) {
  // null: not asked yet, or loading.
  const [p, setP] = useState<Preview | Failure | null>(null);
  return (
    <details
      className="group grid gap-2"
      onToggle={(e) => {
        if (!e.currentTarget.open) return;
        setP(null);
        getReplyPreview(set).then(setP);
      }}
    >
      <summary className="flex cursor-pointer list-none items-center gap-1.5 justify-self-start rounded-md text-sm font-medium text-ink-soft hover:text-ink [&::-webkit-details-marker]:hidden">
        Show the full prompt
        <Icon name="down" className="size-4 group-open:rotate-180" />
      </summary>
      <div className="mt-2 grid gap-3">
        {p === null ? (
          <p role="status" className="hint">
            Loading...
          </p>
        ) : isFailure(p) ? (
          <p role="alert" className="waitlist-error">
            The prompt couldn&apos;t be loaded. {problemText(p)}
          </p>
        ) : (
          <>
            {edited && <p className="hint">Shows what is saved.</p>}
            <ul aria-label="Where each line comes from" className="grid gap-1.5">
              {p.lines.map((l, n) => (
                <li key={n} className="flex items-start gap-2 text-sm">
                  <span className="badge tone shrink-0">{lineSource(l)}</span>
                  <span className="min-w-0 whitespace-pre-wrap break-words">{l.text}</span>
                </li>
              ))}
            </ul>
            {!!p.learned_off?.length && (
              <ul aria-label="Left out" className="grid gap-1.5">
                {p.learned_off.map((l) => (
                  <li key={l.line_id} className="flex items-start gap-2 text-sm text-ink-soft">
                    <span className="badge tone shrink-0">Left out</span>
                    <span className="min-w-0 break-words">
                      {l.text}
                      <span className="block">Conflicts with rule: {l.rule}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <pre role="group" aria-label="Prompt" tabIndex={0} className="max-h-80 overflow-y-auto rounded-md bg-ink/[0.05] p-3 font-mono text-xs break-words whitespace-pre-wrap">
              {[p.guidance, p.prompt].filter((t) => t.trim()).join("\n\n")}
            </pre>
          </>
        )}
      </div>
    </details>
  );
}
