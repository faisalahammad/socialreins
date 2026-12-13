"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Failure } from "@/lib/auth";
import { useSession } from "@/components/app-shell";
import { TeamLink } from "@/components/team-link";
import { AdminLink } from "@/components/admin-link";
import { AI_PATH } from "@/lib/admin";
import { manages } from "@/lib/teams";
import { getAi, keyInput, MAX_VOICE, removeAiKey, saveAi, setAiKey, testAiKey, testText, usageText, writeVoice, type AiKey, type AiSettings, type Provider, type ReplyMode, type Source } from "@/lib/ai";
import { isFailure, linkButton, Status, useAction } from "@/components/team-ui";
import { LoadFailed, Skeleton } from "@/components/ui";
import { TeamReplySetup } from "@/components/reply-setup";

const heading = "font-display text-xl font-extrabold tracking-tight";
const MAX_TONE = 1500;
const apiName: Record<Provider, string> = { anthropic: "Anthropic", openai: "OpenAI" };
const sources: { value: Source; label: string; text: string }[] = [
  { value: "off", label: "Off", text: "No AI anywhere in this team: no suggestions, no AI replies, no AI steps in automations." },
  { value: "ours", label: "SocialReins AI", text: "Our key, nothing to set up. Each call uses one credit from the team's daily allowance." },
  { value: "own", label: "Your own key", text: "Any Anthropic-compatible or OpenAI-compatible API. Your provider bills you; nothing is metered here." },
];
const modes: { value: ReplyMode; label: string; text: string }[] = [
  { value: "off", label: "Off", text: "No AI help with comments." },
  { value: "suggest", label: "Suggestions only", text: "Open a comment in Comments to get 3 to 5 replies in one click. You pick one, edit it and send it. Nothing goes out without a click." },
  { value: "auto", label: "Reply automatically", text: "AI replies to new comments by itself, once each, at most once in 10 minutes per person, within the daily allowance. Suggestions stay on too." },
];
const overrides: Partial<Record<Failure, string>> = {
  invalid_key: "That key doesn't look right. Anthropic keys start with sk-ant-, OpenAI keys with sk-. A key for another endpoint needs its base URL.",
  invalid_base_url: "The base URL must start with https:// and point at a public server, with no ? part.",
  invalid_model: "Name the model to use. An endpoint with its own base URL needs one.",
  invalid_tone: `Keep the tone under ${MAX_TONE} characters, without {name} or {page}.`,
  no_ai_key: "Save a key first, then pick Your own key.",
  ours_unavailable: "SocialReins AI is not set up on this server. Use your own key.",
  ai_off: "Turn AI on first: pick SocialReins AI or Your own key.",
  forbidden: "Only team owners and admins can change AI settings.",
  invalid_voice: `Keep the voice under ${MAX_VOICE} characters.`,
  no_examples: "Send at least 3 replies after asking for suggestions first, so there is something to learn from.",
};
const replies = (n: number) => (n === 1 ? "1 reply" : `${n} replies`);

export function AiSettingsPage() {
  const { user } = useSession();
  const owner = manages(user.current_team.role);
  // undefined: loading.
  const [s, setS] = useState<AiSettings | Failure | undefined>(undefined);
  // Bumped when the key section changed the key, which changes the source in brain: the form starts again from it.
  const [keyed, setKeyed] = useState(0);
  const reload = () => getAi().then(setS);
  const keyChanged = () =>
    getAi().then((r) => {
      setS(r);
      setKeyed((n) => n + 1);
    });
  useEffect(() => {
    getAi().then(setS);
  }, []);

  if (s === undefined) return <Skeleton className="h-40 w-full" />;
  if (isFailure(s))
    return (
      <LoadFailed what="AI settings" retry={reload}>
        The AI settings couldn&apos;t be loaded.
      </LoadFailed>
    );
  return (
    <div className="grid max-w-2xl gap-10">
      {owner ? <SettingsForm key={keyed} s={s} onSaved={setS} /> : <ReadOnly s={s} />}
      {/* Only from a brain that has reply setup (it answers `reply_setup`), and with AI on. */}
      {typeof s.reply_setup === "boolean" && s.source !== "off" && <TeamReplySetup canWrite={owner} learning={s.learning} learn={s.learn} onSetup={() => setS((x) => (x && !isFailure(x) ? { ...x, reply_setup: true } : x))} />}
      {owner && <KeySection current={s.key} onChanged={keyChanged} />}
    </div>
  );
}

// A member sees what the team uses, not the forms.
function ReadOnly({ s }: { s: AiSettings }) {
  const source = sources.find((x) => x.value === s.source)!;
  const mode = modes.find((x) => x.value === s.features.comment_replies.mode)!;
  return (
    <section aria-labelledby="ai-source-heading" className="grid gap-3">
      <h2 id="ai-source-heading" className={heading}>
        AI source
      </h2>
      <p>
        <span className="font-bold">{source.label}.</span> {source.text}
      </p>
      {s.usage && <p className="text-ink-soft">{usageText(s.usage)}</p>}
      {s.source !== "off" && <p className="text-ink-soft">{s.learn ? "Suggestions learn from the replies this team sends after asking for them, never from another team's." : "Learning from sent replies is off."}</p>}
      {s.source !== "off" && (
        <p>
          Comment replies: <span className="font-bold">{mode.label}</span>.
        </p>
      )}
      <p className="text-ink-soft">Only team owners and admins can change AI settings.</p>
    </section>
  );
}

function SettingsForm({ s, onSaved }: { s: AiSettings; onSaved: (s: AiSettings) => void }) {
  const { user } = useSession();
  const [source, setSource] = useState<Source>(s.source);
  const [tone, setTone] = useState(s.tone ?? "");
  const [mode, setMode] = useState<ReplyMode>(s.features.comment_replies.mode);
  const [skip, setSkip] = useState(s.features.comment_replies.skip_handled);
  // On unless the team switched it off (an older brain does not send it).
  const [emojis, setEmojis] = useState(s.features.comment_replies.emojis !== false);
  const [learn, setLearn] = useState(s.learn);
  const [voice, setVoice] = useState(s.voice ?? "");
  const action = useAction();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const m = source === "off" ? "off" : mode;
    action.run("save", () => saveAi({ source, tone, features: { comment_replies: { mode: m, skip_handled: skip, emojis } }, learn, voice }), (r) => {
      onSaved(r);
      setMode(r.features.comment_replies.mode);
      return "Saved the AI settings.";
    });
  }

  const busy = action.busy !== null;
  return (
    <form onSubmit={onSubmit} className="grid gap-8">
      <section aria-labelledby="ai-source-heading" className="grid gap-3">
        <h2 id="ai-source-heading" className={heading}>
          AI source
        </h2>
        <fieldset className="grid gap-3">
          <legend className="sr-only">Where AI calls go</legend>
          {sources.map((x) => {
            const unavailable = x.value === "ours" && !s.ours_available;
            return (
              <label key={x.value} className="flex items-start gap-2.5">
                <input type="radio" name="ai-source" className="mt-1" checked={source === x.value} disabled={busy || unavailable} onChange={() => setSource(x.value)} />
                <span className="grid gap-0.5">
                  <span className="font-bold">{x.label}</span>
                  <span className="hint">
                    {!unavailable ? (
                      x.text
                    ) : user.is_admin ? (
                      <>
                        AI is not set up on this server.{" "}
                        <AdminLink href={AI_PATH} className="font-bold underline decoration-2 underline-offset-4">
                          Add an AI key in the admin console
                        </AdminLink>
                        .
                      </>
                    ) : (
                      "AI is not set up on this server. Ask the administrator of this server to set up AI."
                    )}
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>
        {source === "ours" && s.source === "ours" && s.usage && <p className="text-ink-soft">Credits: {usageText(s.usage)}</p>}
        {source === "ours" && s.metered && <p className="text-ink-soft">With a plan, calls use the plan&apos;s AI allowance, then AI credits. See Plans.</p>}
        {source === "own" && !s.key && <p className="text-ink-soft">Save your key below first.</p>}
      </section>

      {source !== "off" && (
        <section aria-labelledby="ai-features-heading" className="grid gap-5">
          <h2 id="ai-features-heading" className={heading}>
            Features
          </h2>
          <div className="grid gap-1.5">
            <label htmlFor="ai-tone" className="label">
              Tone
            </label>
            <textarea
              id="ai-tone"
              rows={3}
              maxLength={MAX_TONE}
              className="field"
              placeholder="Friendly, warm and brief."
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              aria-describedby="ai-tone-hint"
              aria-invalid={action.problem === "invalid_tone" || undefined}
            />
            <p id="ai-tone-hint" className="hint">
              How replies should sound, in your words. Used for suggestions and automatic replies.
            </p>
          </div>
          <fieldset className="grid gap-3">
            <legend className="label mb-2">Comment replies</legend>
            {modes.map((x) => (
              <label key={x.value} className="flex items-start gap-2.5">
                <input type="radio" name="ai-comment-replies" className="mt-1" checked={mode === x.value} disabled={busy} onChange={() => setMode(x.value)} />
                <span className="grid gap-0.5">
                  <span className="font-bold">{x.label}</span>
                  <span className="hint">{x.text}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {mode !== "off" && (
            <label className="ml-7 flex items-start gap-2.5">
              <input type="checkbox" className="mt-1" checked={emojis} disabled={busy} onChange={(e) => setEmojis(e.target.checked)} />
              <span className="grid gap-0.5">
                <span className="font-bold">Use emojis where they fit</span>
                <span className="hint">Up to two, such as a smile after thanks, so replies read lively. None for a serious or upset comment.</span>
              </span>
            </label>
          )}
          {mode === "auto" && (
            <label className="ml-7 flex items-start gap-2.5">
              <input type="checkbox" className="mt-1" checked={skip} disabled={busy} onChange={(e) => setSkip(e.target.checked)} />
              <span className="grid gap-0.5">
                <span className="font-bold">Skip comments an automation already handled</span>
                <span className="hint">For example a comment another automation already sent a DM for, or holds a draft reply for.</span>
              </span>
            </label>
          )}
          {s.auto_automation !== null && (
            <p className="text-ink-soft">
              Automatic replies run as the automation{" "}
              <TeamLink href={`/automations/${s.auto_automation}`} className={linkButton}>
                AI comment replies
              </TeamLink>
              , where you can see what it sent.
            </p>
          )}
          <fieldset className="grid gap-3">
            <legend className="label mb-2">Learning</legend>
            <label className="flex items-start gap-2.5">
              <input type="checkbox" className="mt-1" checked={learn} disabled={busy} onChange={(e) => setLearn(e.target.checked)} />
              <span className="grid gap-0.5">
                <span className="font-bold">Learn from our replies</span>
                <span className="hint">
                  When someone on the team sends a reply after asking for suggestions, it is kept to show the AI how this team answers. Only this team&apos;s replies are used, never another team&apos;s. Off: nothing new is kept and none are used.
                </span>
              </span>
            </label>
            <p className="text-ink-soft">{s.examples ? `${replies(s.examples)} kept to learn from.` : "No replies kept yet."}</p>
            {/* With reply setup the voice is shown, and replaced, as the team's Reply instructions. */}
            {typeof s.reply_setup !== "boolean" && (
              <div className="grid gap-1.5">
                <label htmlFor="ai-voice" className="label">
                  Voice
                </label>
                <textarea
                  id="ai-voice"
                  rows={3}
                  maxLength={MAX_VOICE}
                  className="field"
                  placeholder="Warm and brief, first names, plain words, no exclamation marks."
                  value={voice}
                  disabled={busy || !learn}
                  onChange={(e) => setVoice(e.target.value)}
                  aria-describedby="ai-voice-hint"
                  aria-invalid={action.problem === "invalid_voice" || undefined}
                />
                <p id="ai-voice-hint" className="hint">
                  How the team&apos;s replies sound. Used with learning on. Write it yourself, or let AI draft it from the kept replies, then edit and save.
                </p>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm justify-self-start"
                  disabled={busy || !learn || s.examples < 3}
                  onClick={() =>
                    action.run("voice", writeVoice, (r) => {
                      setVoice(r.voice);
                      return "Drafted a voice from your replies. Edit it if you like, then Save.";
                    })
                  }
                >
                  {action.busy === "voice" ? "Writing..." : "Write from our replies"}
                </button>
                {s.examples < 3 && learn && <p className="hint">Needs at least 3 kept replies.</p>}
              </div>
            )}
          </fieldset>
          <p className="text-ink-soft">More AI features will show here as they come.</p>
        </section>
      )}
      <div className="grid gap-3">
        <button type="submit" className="btn btn-primary justify-self-start" disabled={busy}>
          {action.busy === "save" ? "Saving..." : "Save"}
        </button>
        <Status problem={action.problem} done={action.done} overrides={overrides} />
      </div>
    </form>
  );
}

// Owners and admins only. The key goes to brain and is never shown again, only its last 4 characters.
function KeySection({ current, onChanged }: { current: AiKey | null; onChanged: () => void }) {
  const [provider, setProvider] = useState<Provider>(current?.provider ?? "anthropic");
  const [baseUrl, setBaseUrl] = useState(current?.base_url ?? "");
  const [model, setModel] = useState(current?.model ?? "");
  const [key, setKey] = useState("");
  const action = useAction();

  function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    action.run("save", () => setAiKey(keyInput(provider, key, baseUrl, model)), () => {
      setKey("");
      onChanged();
      return "Saved your key. AI calls now use it.";
    });
  }

  const busy = action.busy !== null;
  return (
    <section aria-labelledby="ai-key-heading" className="grid gap-3">
      <h2 id="ai-key-heading" className={heading}>
        Your own key
      </h2>
      <p>
        {current
          ? `Saved: ${apiName[current.provider]}-compatible key ending in ${current.last4}${current.base_url ? ` at ${current.base_url}` : ""}${current.model ? `, model ${current.model}` : ""}.`
          : "No key saved."}
      </p>
      <form onSubmit={onSave} className="grid gap-3">
        <div className="grid gap-1.5">
          <label htmlFor="ai-provider" className="label">
            API type
          </label>
          <select id="ai-provider" className="field w-auto justify-self-start" value={provider} onChange={(e) => setProvider(e.target.value as Provider)}>
            <option value="anthropic">Anthropic-compatible</option>
            <option value="openai">OpenAI-compatible</option>
          </select>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="ai-base-url" className="label">
            Base URL
          </label>
          <input
            id="ai-base-url"
            type="url"
            className="field"
            inputMode="url"
            spellCheck={false}
            placeholder={provider === "openai" ? "https://api.groq.com/openai/v1" : "https://api.anthropic.com"}
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            aria-describedby="ai-base-url-hint"
            aria-invalid={action.problem === "invalid_base_url" || undefined}
          />
          <p id="ai-base-url-hint" className="hint">
            Leave empty for {apiName[provider]} itself. Otherwise the address your provider gives for its SDK.
          </p>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="ai-model" className="label">
            Model
          </label>
          <input
            id="ai-model"
            className="field"
            spellCheck={false}
            placeholder={baseUrl.trim() ? "Needed with a base URL" : "Optional"}
            value={model}
            onChange={(e) => setModel(e.target.value)}
            aria-invalid={action.problem === "invalid_model" || undefined}
          />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="ai-key" className="label">
            API key
          </label>
          <input
            id="ai-key"
            type="password"
            className="field"
            required
            autoComplete="off"
            spellCheck={false}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            aria-describedby="ai-key-hint"
            aria-invalid={action.problem === "invalid_key" || undefined}
          />
          <p id="ai-key-hint" className="hint">
            Stored encrypted and never shown again. Saving it needs a sign-in from the last 10 minutes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {action.busy === "save" ? "Saving..." : "Save key"}
          </button>
          {current && (
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => action.run("test", testAiKey, testText)}>
              {action.busy === "test" ? "Testing..." : "Test"}
            </button>
          )}
          {current && (
            <button
              type="button"
              className={linkButton}
              disabled={busy}
              onClick={() =>
                action.run(
                  "remove",
                  async () => {
                    const r = await removeAiKey();
                    return r === "not_found" ? "ok" : r;
                  },
                  () => {
                    onChanged();
                    return "Removed the key.";
                  },
                )
              }
            >
              {action.busy === "remove" ? "Removing..." : "Remove key"}
            </button>
          )}
        </div>
      </form>
      <Status problem={action.problem} done={action.done} overrides={overrides} />
    </section>
  );
}
