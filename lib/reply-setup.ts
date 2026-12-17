import { api } from "@/lib/auth";

// A team's own instructions and rules for AI replies, for the team and for one set.
// What a program checks on every suggestion, for a rule brain could read one from.
export type Check =
  | { kind: "banned_text"; text: string }
  | { kind: "no_emoji" }
  | { kind: "no_hashtags" }
  | { kind: "max_sentences"; max: number }
  | { kind: "max_characters"; max: number }
  | { kind: "max_words"; max: number };
// `recognised`: brain read `check` from the rule's own words when it was saved.
export type Rule = { id: string; text: string; checked: boolean; check: Check | null; recognised: boolean };
export type Level = "team" | "set";
// A set's own switch: null follows the team.
export type SetMode = "off" | "suggest" | null;
export type Language = { code: string; name: string };
// `languages`: the ones a level may pick; `extra_languages`: how many it may add beside the primary one.
export type Limits = { instructions_chars: number; rules: number; rule_chars: number; languages: Language[]; extra_languages: number };
export type ReplySetup = {
  level: Level;
  set_id: string | null;
  // This level saved its setup. Until the level in effect has, Generate replies answers 409 setup_needed.
  setup: boolean;
  setup_at: string | null;
  mode: SetMode;
  instructions: string | null;
  // "voice": never written, and this is the team's old voice standing in. The first save makes it the instructions.
  instructions_from: "saved" | "voice" | null;
  rules: Rule[];
  // A set only: the team rules it switched off for itself.
  rules_off: string[];
  // The language replies fall back to. The team: English until picked. A set: null follows the team's.
  language: string | null;
  // The others replies may be in, beside `language`.
  extra_languages: string[];
  // The team only: the sets that saved a level of their own.
  sets: { set_id: string; name: string; mode: SetMode; setup: boolean }[];
  limits: Limits;
};
// "learned": a learned line (lib/reply-learning.ts), the last and weakest part.
export type PreviewLine = { kind: "tone" | "voice" | "instructions" | "rule" | "learned"; from: "team" | "set" | "default"; text: string; rule_id: string | null; check: Check | null; line_id?: string | null };
// A learned line a checked rule keeps out of the prompt.
export type LearnedOff = { line_id: string; from: "team" | "set"; text: string; rule: string };
export type Preview = { level: Level; set_id: string | null; prompt: string; guidance: string; languages?: string[]; lines: PreviewLine[]; rules_off: Rule[]; learned_off?: LearnedOff[] };

// A rule in the editor: one brain answered (with its id), or one typed since. `saved` is the text brain answered, so a
// rule whose words changed is sent without its old check and brain reads the new words.
export type Draft = { key: string; id?: string; text: string; saved?: Rule };
type RuleInput = { id?: string; text: string; checked?: boolean; check?: Check | null; recognised?: boolean };
// `primary` null: the team's English, or for a set the team's languages.
export type LanguagesInput = { primary: string | null; extra: string[] };
export type SetupInput = { instructions: string; rules: RuleInput[]; none?: true; mode?: SetMode; rules_off?: string[]; languages?: LanguagesInput };

const enc = encodeURIComponent;
const at = (set?: string) => (set ? `/v1/social-sets/${enc(set)}/reply-setup` : "/v1/team/ai/reply-setup");

// Without `set` the team's level, with it that set's.
export const getReplySetup = (set?: string) => api<ReplySetup>(at(set));
export const saveReplySetup = (input: SetupInput, set?: string) => api<ReplySetup>(at(set), "PUT", input);
// The set follows the team again: its switch, instructions and rules are gone.
export const followTeam = (set: string) => api(at(set), "DELETE");
// The team's part of the prompt as it is sent, with the set's on top. No model is asked and nothing is charged.
export const getReplyPreview = (set?: string) => api<Preview>(`/v1/team/ai/reply-setup/preview${set ? `?set=${enc(set)}` : ""}`);

// Characters as brain counts them (code points, not UTF-16 units).
export const chars = (text: string) => [...text].length;
// A rule is one line: brain folds the whitespace the same way.
export const oneLine = (text: string) => text.split(/\s+/).filter(Boolean).join(" ");

export const drafts = (rules: Rule[]): Draft[] => rules.map((r) => ({ key: r.id, id: r.id, text: r.text, saved: r }));

// Whether a rule still shows what brain answered for it.
export const unchanged = (d: Draft) => !!d.saved && oneLine(d.text) === d.saved.text;

// What a save sends. A rule left as answered goes back whole, so a check set by hand is kept; a changed one goes
// with its id and words only. Empty rules are dropped, and a repeated one is sent once (brain keeps the first).
// Nothing to save is "I want none" (the button then says Start without instructions until the level is set up).
// A set switched off saves its switch alone, so switching it on later still asks for its setup.
export function setupInput(instructions: string, rules: Draft[], set?: { mode: SetMode; rulesOff: string[] }, languages?: LanguagesInput): SetupInput {
  const seen = new Set<string>();
  const list: RuleInput[] = [];
  for (const d of rules) {
    const text = oneLine(d.text);
    if (!text || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    if (unchanged(d)) list.push({ ...d.saved! });
    else list.push(d.id ? { id: d.id, text, checked: d.saved?.checked ?? true } : { text });
  }
  const out: SetupInput = { instructions: instructions.trim(), rules: list };
  if (set) {
    out.mode = set.mode;
    out.rules_off = set.rulesOff;
  }
  if (languages) out.languages = languages;
  const empty = !out.instructions && list.length === 0 && !set?.rulesOff.length;
  if (empty && set?.mode !== "off") out.none = true;
  return out;
}

// Whether a level holds anything of its own.
export const isEmpty = (instructions: string, rules: Draft[], rulesOff: string[] = []) =>
  !instructions.trim() && rules.every((r) => !oneLine(r.text)) && rulesOff.length === 0;

// What a check looks for, for the Checked badge's tooltip.
export function checkText(c: Check): string {
  const n = (max: number, one: string) => `${max} ${max === 1 ? one : `${one}s`}`;
  switch (c.kind) {
    case "banned_text":
      return `Every reply is checked: it never holds "${c.text}".`;
    case "no_emoji":
      return "Every reply is checked: no emoji.";
    case "no_hashtags":
      return "Every reply is checked: no hashtags.";
    case "max_sentences":
      return `Every reply is checked: at most ${n(c.max, "sentence")}.`;
    case "max_characters":
      return `Every reply is checked: at most ${n(c.max, "character")}.`;
    case "max_words":
      return `Every reply is checked: at most ${n(c.max, "word")}.`;
  }
}

// Where the setup of a level is: the team's on the AI page, a set's in its row on the Sets page.
export const setupPath = (level: Level, set: string | null) => (level === "set" && set ? `/sets?replies=${enc(set)}` : "/ai#reply-instructions");

const kinds: Record<PreviewLine["kind"], string> = { tone: "Tone", voice: "Voice", instructions: "Instructions", rule: "Rule", learned: "Learned" };
const froms: Record<PreviewLine["from"], string> = { team: "Team", set: "Set", default: "Default" };
// "Team rule", "Set instructions", "Default tone", "Team learned".
export const lineSource = (l: Pick<PreviewLine, "kind" | "from">) => `${froms[l.from] ?? l.from} ${(kinds[l.kind] ?? l.kind).toLowerCase()}`;

// The languages as words: "Bengali, English". A code brain no longer lists is shown as it is.
export const languageNames = (codes: string[], list: Language[]) => codes.map((c) => list.find((l) => l.code === c)?.name ?? c).join(", ");
