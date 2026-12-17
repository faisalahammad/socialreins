import { api, failure, request, type Failure } from "@/lib/auth";
import { relativeTime } from "@/lib/inbox";
import type { Level, Rule } from "@/lib/reply-setup";

// What AI replies learned: short plain lines a learning run wrote from the replies the team
// sent, for the team and for each set with a level of its own. Absent from a brain that has no learning run: the web
// then shows nothing and calls none of these addresses (`learning` in the AI settings is the sign).
export type Verdict = "right" | "wrong";
export type LeftOut = "learn_off" | "marked_wrong" | "rule" | "repeated";
export type LearnedLine = {
  id: string;
  text: string;
  // A run keeps a pinned line untouched.
  pinned: boolean;
  edited: boolean;
  verdict: Verdict | null;
  in_prompt: boolean;
  left_out: LeftOut | null;
  // The rule a line with left_out "rule" goes against.
  rule: string | null;
  run_id: string | null;
  created_at: string;
  updated_at: string;
};
export type Changes = { added: string[]; removed: string[]; reworded: { from: string; to: string }[] };
export type RunStatus = "running" | "done" | "skipped_no_credits" | "skipped_no_evidence" | "failed";
export type LearningRun = {
  id: string;
  batch_id: string;
  level: Level;
  set_id: string | null;
  started_at: string;
  finished_at: string | null;
  model: string | null;
  trigger: "schedule" | "manual";
  status: RunStatus;
  reason: string | null;
  evidence: { typed: number; edited: number; picked: number; notes: number; new: number };
  changes: Changes;
  changed: boolean;
  input_tokens: number | null;
  output_tokens: number | null;
  // The AI calls the run was charged: 1, or 0 (own key, skipped, failed).
  cost: number;
  charged: string | null;
};
export type ScheduleName = "off" | "weekly" | "daily";
export type Cost = {
  unit: string;
  charged: boolean;
  paid_from: "own_key" | "plan_then_credits" | "daily_cap";
  per_run_cap: number;
  levels: number;
  per_run: number;
  monthly_weekly: number;
  monthly_daily: number;
};
export type Schedule = {
  schedule: ScheduleName;
  // The schedules this team may pick; another one answers 402 plan_limit.
  allowed: string[];
  next_run_at: string | null;
  // When Update now may be used again; null when it may be used now.
  update_now_at: string | null;
  cost: Cost;
};
// In GET /v1/team/ai.
export type LearningSummary = { schedule: Schedule; running: boolean; last_run: LearningRun | null; notice: "skipped_no_credits" | "failed" | null };
export type Learning = {
  level: Level;
  set_id: string | null;
  // The team's learning switch. Off: no run starts and no learned line is sent; the lines are kept.
  learn: boolean;
  setup: boolean;
  // False for a set that follows the team: it has no lines of its own.
  has_level: boolean;
  lines: LearnedLine[];
  limits: { lines: number; line_chars: number };
  running: boolean;
  last_run: LearningRun | null;
  last_change: LearningRun | null;
  history: LearningRun[];
  // The team only.
  schedule: Schedule | null;
  sets: { set_id: string; name: string; lines: number; last_run_at: string | null }[];
};
export type LinePatch = { text?: string; pinned?: boolean; verdict?: Verdict | "none" };

const enc = encodeURIComponent;
const line = (id: string) => `/v1/team/ai/learning/lines/${enc(id)}`;

// Without `set` the team's level, with it that set's.
export const getLearning = (set?: string) => api<Learning>(set ? `/v1/social-sets/${enc(set)}/learning` : "/v1/team/ai/learning");
// A line of the team or of a set, by its id. Each answers the line's whole level.
export const updateLine = (id: string, patch: LinePatch) => api<Learning>(line(id), "PATCH", patch);
export const deleteLine = (id: string) => api<Learning>(line(id), "DELETE");
// The line joins its level's rules and leaves the learned lines.
export const lineToRule = (id: string) => api<{ rules: Rule[]; learning: Learning }>(`${line(id)}/rule`, "POST");
export const saveSchedule = (schedule: ScheduleName) => api<Schedule>("/v1/team/ai/learning/schedule", "PUT", { schedule });

// "Update now" answered 429: the seconds to wait, when brain's Retry-After can be read.
export type Limited = { limited: true; seconds: number | null };
export const isLimited = (r: unknown): r is Limited => typeof r === "object" && r !== null && "limited" in r;
// Starts a run. The answer says `running` while the model is asked: read getLearning again until it does not.
export async function runLearning(): Promise<Learning | Limited | Failure> {
  const res = await request("/v1/team/ai/learning/run", "POST");
  if (typeof res === "string") return res;
  try {
    if (res.ok) return (await res.json()) as Learning;
    if (res.status === 429) {
      const seconds = Number(res.headers.get("Retry-After"));
      return { limited: true, seconds: Number.isFinite(seconds) && seconds > 0 ? seconds : null };
    }
    return await failure(res);
  } catch {
    return "error";
  }
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// "2 lines added, 1 removed, 1 reworded"; empty for no change.
export function changesText(c: Changes): string {
  const parts = ([[c.added.length, "added"], [c.removed.length, "removed"], [c.reworded.length, "reworded"]] as const).filter(([n]) => n > 0);
  return parts.map(([n, word], i) => (i === 0 ? `${count(n, "line")} ${word}` : `${n} ${word}`)).join(", ");
}

// How a run ended, in a few words: the History list and, as a sentence, what Update now did.
export function statusText(run: Pick<LearningRun, "status" | "reason" | "changes">): string {
  switch (run.status) {
    case "running":
      return "Running";
    case "done":
      return changesText(run.changes) || "No changes";
    case "skipped_no_evidence":
      return "Nothing new to learn yet";
    case "skipped_no_credits":
      return run.reason === "ai_daily_cap" ? "Skipped: daily AI limit reached" : "Skipped: no AI credits";
    default:
      return "Failed";
  }
}

// What Update now did, in one line. No run at all is a team with nothing to learn from yet.
export function resultText(run: Pick<LearningRun, "status" | "reason" | "changes"> | null): string {
  if (!run) return "Nothing new to learn yet.";
  if (run.status === "failed") return "The run failed. Try again later.";
  if (run.status === "running") return "Still running. Check back later.";
  return `${statusText(run)}.`;
}

export const triggerText = (t: LearningRun["trigger"]) => (t === "manual" ? "Update now" : "Scheduled");

// The replies and notes a run had to learn from.
export function evidenceText(e: LearningRun["evidence"]): string {
  const all = e.typed + e.edited + e.picked + e.notes;
  return `${count(all, "example")}${e.new > 0 && e.new < all ? `, ${e.new} new` : ""}`;
}

// What one run was charged.
export function runCostText(run: Pick<LearningRun, "cost" | "charged">): string {
  if (run.cost > 0) return count(run.cost, "AI call");
  return run.charged === "own_key" ? "Own key" : "No charge";
}

// What a run costs this team, in one short line, with the month's most for the schedule picked.
export function costText(c: Cost, schedule: ScheduleName): string {
  if (c.paid_from === "own_key") return "Uses your own key";
  if (!c.charged || c.per_run <= 0) return "No charge";
  const run = `${c.per_run > 1 ? "Up to " : ""}${count(c.per_run, "AI call")} per run`;
  if (c.paid_from === "daily_cap") return `${run}, from the daily allowance`;
  const month = schedule === "weekly" ? c.monthly_weekly : schedule === "daily" ? c.monthly_daily : 0;
  return month > 0 ? `${run}, up to ${month} a month` : run;
}

// "Next run in 3 days". Brain sends no time while a run is due, so a schedule that is on without one runs soon.
export function nextRunText(s: Pick<Schedule, "schedule" | "next_run_at">, learn: boolean, now = Date.now()): string {
  if (s.schedule === "off" || !learn) return "";
  if (!s.next_run_at || Date.parse(s.next_run_at) - now < 60_000) return "Next run soon";
  return `Next run ${relativeTime(s.next_run_at, now)}`;
}

// How long until Update now may be used again: "8 minutes", or empty when it may be used now.
export function waitText(until: string | null, now = Date.now()): string {
  const seconds = until ? Math.ceil((Date.parse(until) - now) / 1000) : 0;
  if (!(seconds > 0)) return "";
  return seconds < 60 ? "a minute" : count(Math.ceil(seconds / 60), "minute");
}

// Why a learned line is not in the prompt. Learning being off is said once for the whole list, not on each line.
export function leftOutText(l: Pick<LearnedLine, "in_prompt" | "left_out" | "rule">): string {
  if (l.in_prompt) return "";
  switch (l.left_out) {
    case "rule":
      return `Conflicts with rule: ${l.rule ?? ""}`.trim();
    case "marked_wrong":
      return "Not used: marked wrong";
    case "repeated":
      return "Not used: already said";
    default:
      return "";
  }
}

export const scheduleName: Record<ScheduleName, string> = { off: "Off", weekly: "Weekly", daily: "Daily" };
// Why a schedule cannot be picked.
export const scheduleLocked = (s: ScheduleName) => (s === "daily" ? "On the top plan" : "On a paid plan");

// The month's learning runs on the Billing page: "3 runs, 2 AI calls".
export const learningUsageText = (runs: number, calls = 0) => `${count(runs, "run")}${calls > 0 ? `, ${count(calls, "AI call")}` : ""}`;

// A run that ended badly, as the failure its sentence is kept under; null for one that ended well.
export function runFailure(run: Pick<LearningRun, "status" | "reason"> | null): Failure | null {
  if (run?.status === "failed") return "ai_failed";
  if (run?.status === "skipped_no_credits") return run.reason === "ai_daily_cap" ? "ai_daily_cap" : "no_ai_credits";
  return null;
}

// What each refusal of a learning call means, in a sentence. `wait` is how long until Update now may be used again.
export function learningProblems(lineChars: number, wait = ""): Partial<Record<Failure, string>> {
  return {
    ai_off: "Turn AI on first.",
    learn_off: "Learning is off. Turn on Learn from our replies first.",
    setup_needed: "Save the reply instructions first.",
    running: "A run is already going.",
    rate_limited: wait ? `Try again in ${wait}.` : "Try again in a few minutes.",
    ai_failed: resultText({ status: "failed", reason: null, changes: none }),
    no_ai_credits: resultText({ status: "skipped_no_credits", reason: null, changes: none }),
    ai_daily_cap: resultText({ status: "skipped_no_credits", reason: "ai_daily_cap", changes: none }),
    invalid_line: `A line is one plain sentence of 1 to ${lineChars} characters, with no link or @name.`,
    too_many_rules: "The rules list is full. Delete a rule first.",
    invalid_schedule: "Pick Off, Weekly or Daily.",
    forbidden: "Only team owners and admins can change AI replies.",
  };
}
const none: Changes = { added: [], removed: [], reworded: [] };
