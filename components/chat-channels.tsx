"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Failure } from "@/lib/auth";
import { useSession } from "@/components/app-shell";
import { manages } from "@/lib/teams";
import {
  addChannel,
  changeChannel,
  channelAddress,
  chatEvents,
  kindName,
  listChannels,
  removeChannel,
  telegramUrl,
  testChannel,
  testText,
  urlExample,
  type ChatChannel,
  type ChatKind,
} from "@/lib/chat-channels";
import { closeDialog, ConfirmDialog, Dialog } from "@/components/dialog";
import { TabIntro } from "@/components/team-tabs";
import { isFailure, problemText, Status, useAction } from "@/components/team-ui";
import { EmptyState, Icon, LoadFailed, SkeletonRows } from "@/components/ui";

const MAX = 5;
const date = (d: string) => new Date(d).toLocaleDateString(undefined, { dateStyle: "medium" });
const overrides = {
  invalid_url: "That is not an incoming webhook URL of this platform. Slack's starts with https://hooks.slack.com/services/, Discord's with https://discord.com/api/webhooks/. For Telegram, check the bot token and the chat.",
  channel_unreachable: "The platform did not take the test message, so nothing was saved. Check the address and that the webhook still exists; on Telegram, that the bot is in the chat and may write there.",
  limit: `A team can connect ${MAX} channels. Remove one first.`,
  not_found: "This channel is gone. Reload the page to see the latest.",
};
const card = "card grid min-w-0 grid-cols-1 gap-4 p-5";

// The Chat alerts tab of Team: Slack, Discord and Telegram channels (brain's /v1/team/chat-channels), each with the events it posts.
export function ChatChannels() {
  const { user } = useSession();
  if (!manages(user.current_team.role)) return <p className="text-ink-soft">Only team owners and admins can manage chat alerts.</p>;
  return <ChatPage />;
}

function ChatPage() {
  // undefined: loading.
  const [channels, setChannels] = useState<ChatChannel[] | Failure | undefined>(undefined);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<ChatChannel | null>(null);
  const main = useAction();
  const load = () => listChannels().then(setChannels);

  useEffect(() => {
    load();
  }, []);

  const list = channels && !isFailure(channels) ? channels : null;
  const replace = (c: ChatChannel) => setChannels((all) => (all && !isFailure(all) ? all.map((x) => (x.id === c.id ? c : x)) : all));
  const addFailed = main.failedKey === "add";
  const removeFailed = main.failedKey === "remove";

  function onAdd(body: Parameters<typeof addChannel>[0]) {
    main.run("add", () => addChannel(body), (c) => {
      setChannels((all) => (all && !isFailure(all) ? [...all, c] : [c]));
      setAdding(false);
      return `Connected ${kindName[c.kind]}. A "SocialReins connected" message was sent to it.`;
    });
  }

  function onRemove(c: ChatChannel) {
    main.run("remove", () => removeChannel(c.id), () => {
      setRemoving(null);
      setChannels((all) => (all && !isFailure(all) ? all.filter((x) => x.id !== c.id) : all));
      return `Removed ${c.name}. Nothing more will be sent to it.`;
    });
  }

  return (
    <>
      <TabIntro
        action={
          list && list.length < MAX && (
            <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
              <Icon name="plus" className="size-4" />
              Add channel
            </button>
          )
        }
      >
        Send short alerts to a Slack, Discord or Telegram channel: failed posts, accounts to reconnect, approvals, client review answers and a daily count of comments waiting for an answer.
      </TabIntro>
      {adding && <AddDialog busy={main.busy === "add"} problem={addFailed ? main.problem : null} onAdd={onAdd} onClose={() => setAdding(false)} />}
      {removing && (
        <ConfirmDialog
          title="Remove channel"
          action={["Yes, remove", "Removing..."]}
          busy={main.busy !== null}
          problem={removeFailed ? main.problem : null}
          overrides={overrides}
          onConfirm={() => onRemove(removing)}
          onClose={() => setRemoving(null)}
        >
          Remove {removing.name}? Alerts stop at once, and messages still waiting for it are dropped.
        </ConfirmDialog>
      )}
      <Status problem={null} done={main.done} overrides={overrides} />
      {channels === undefined ? (
        <SkeletonRows label="Loading channels..." rows={2} tall className="card" />
      ) : isFailure(channels) ? (
        <LoadFailed
          what="channels"
          retry={() => {
            setChannels(undefined);
            load();
          }}
        >
          The channels couldn&apos;t be loaded. {problemText(channels)}
        </LoadFailed>
      ) : channels.length === 0 ? (
        <EmptyState title="No channel yet." className="card p-5">
          Add a Slack, Discord or Telegram channel to hear about problems where your team already talks.
        </EmptyState>
      ) : (
        channels.map((c) => <Channel key={c.id} channel={c} main={main} onChange={replace} onRemove={() => setRemoving(c)} />)
      )}
    </>
  );
}

function Channel({
  channel: c,
  main,
  onChange,
  onRemove,
}: {
  channel: ChatChannel;
  main: ReturnType<typeof useAction>;
  onChange: (c: ChatChannel) => void;
  onRemove: () => void;
}) {
  const id = `chat-${c.id}`;
  const failed = main.failedKey === `change:${c.id}` || main.failedKey === `test:${c.id}`;
  // Brain marks the channel dead on a 404 or 410 (on Telegram also 401 and 403) and alive again on a 2xx: show the same without a reload.
  const onTested = (status: number | null) => {
    if (status !== null && status >= 200 && status < 300 && c.needs_reconnect) onChange({ ...c, needs_reconnect: false });
    if (status === 404 || status === 410 || (c.kind === "telegram" && (status === 401 || status === 403))) onChange({ ...c, needs_reconnect: true });
  };
  const change = (patch: Partial<Pick<ChatChannel, "events" | "snippets">>) =>
    main.run(`change:${c.id}`, () => changeChannel(c.id, patch), (r) => void onChange(r));
  const toggle = (event: string, on: boolean) => change({ events: on ? [...c.events, event] : c.events.filter((e) => e !== event) });
  return (
    <section aria-labelledby={`${id}-name`} className={card}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-[1_1_14rem]">
          <h2 id={`${id}-name`} className="text-base font-semibold">
            {c.name}
          </h2>
          <p className="hint">
            {kindName[c.kind]} · <code className="break-all">{channelAddress(c)}</code> · added {date(c.created_at)}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-secondary btn-sm" disabled={main.busy !== null} onClick={() => main.run(`test:${c.id}`, () => testChannel(c.id), (t) => {
              onTested(t.status);
              return testText(t);
            })}>
            {main.busy === `test:${c.id}` ? "Sending..." : "Send test"}
            <span className="sr-only"> to {c.name}</span>
          </button>
          <button type="button" className="btn btn-quiet btn-danger btn-sm" disabled={main.busy !== null} onClick={onRemove}>
            Remove<span className="sr-only"> {c.name}</span>
          </button>
        </div>
      </div>
      {c.needs_reconnect && (
        <p role="alert" className="waitlist-error">
          Channel needs reconnecting: {c.kind === "telegram" ? "Telegram says the bot's token no longer works or the bot was removed from the chat" : `${kindName[c.kind]} says this webhook no longer exists`}, so nothing is sent. Remove it and add the channel again, or Send test if you restored it.
        </p>
      )}
      {failed && <Status problem={main.problem} done={null} overrides={overrides} />}
      <fieldset className="grid gap-3" disabled={main.busy !== null}>
        <legend className="mb-1 font-medium">Post here when</legend>
        {chatEvents.map((e) => (
          <div key={e.id} className="grid gap-0.5">
            <label className="flex cursor-pointer items-center gap-2 font-medium">
              <input type="checkbox" checked={c.events.includes(e.id)} onChange={(ev) => toggle(e.id, ev.target.checked)} />
              {e.label}
            </label>
            <p className="hint pl-6">{e.hint}</p>
          </div>
        ))}
        <div className="grid gap-0.5 border-t border-[var(--line)] pt-3">
          <label className="flex cursor-pointer items-center gap-2 font-medium">
            <input type="checkbox" checked={c.snippets} onChange={(ev) => change({ snippets: ev.target.checked })} />
            Include a short snippet
          </label>
          <p className="hint pl-6">The first words of a waiting comment and a reviewer&apos;s note. Off, messages carry only counts, names and links.</p>
        </div>
      </fieldset>
    </section>
  );
}

// Connect a channel: which platform, a name for the list, the incoming webhook URL and the events to start with.
function AddDialog({
  busy,
  problem,
  onAdd,
  onClose,
}: {
  busy: boolean;
  problem: Failure | null;
  onAdd: (c: Parameters<typeof addChannel>[0]) => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<ChatKind>("slack");
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [chat, setChat] = useState("");
  const wrong = problem === "invalid_url" || problem === "channel_unreachable" || undefined;
  const [events, setEvents] = useState(() => chatEvents.filter((e) => e.on).map((e) => e.id));
  const [snippets, setSnippets] = useState(false);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onAdd({ kind, name: name.trim(), url: kind === "telegram" ? telegramUrl(token, chat) : url.trim(), events, snippets });
  }

  return (
    <Dialog title="Add channel" onClose={onClose}>
      <form onSubmit={onSubmit} className="grid grid-cols-1 gap-4">
        <fieldset className="grid gap-1.5">
          <legend className="label">Platform</legend>
          <div className="flex gap-4">
            {(["slack", "discord", "telegram"] as const).map((k) => (
              <label key={k} className="flex cursor-pointer items-center gap-2 font-medium">
                <input type="radio" name="chat-kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
                {kindName[k]}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-1.5">
          <label htmlFor="chat-name" className="label">
            Name
          </label>
          <input id="chat-name" className="field" required maxLength={60} autoFocus autoComplete="off" placeholder="#social-alerts" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        {kind === "telegram" ? (
          <>
            <div className="grid gap-1.5">
              <label htmlFor="chat-token" className="label">
                Bot token
              </label>
              <input id="chat-token" className="field" required maxLength={100} autoComplete="off" spellCheck={false} placeholder="123456789:AAE..." value={token} onChange={(e) => setToken(e.target.value)} aria-invalid={wrong} />
              <p className="hint">In Telegram, send /newbot to @BotFather and copy the token it gives you. We keep it sealed: it is never shown again.</p>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="chat-chat" className="label">
                Chat
              </label>
              <input id="chat-chat" className="field" required maxLength={200} autoComplete="off" spellCheck={false} placeholder="@yourgroup or https://t.me/c/123/4" value={chat} onChange={(e) => setChat(e.target.value)} aria-invalid={wrong} />
              <p className="hint">Add the bot to the group or channel first. For a private one, paste the link of any message in it. We send a test message, and saving needs a sign-in from the last 10 minutes.</p>
            </div>
          </>
        ) : (
        <div className="grid gap-1.5">
          <label htmlFor="chat-url" className="label">
            Incoming webhook URL
          </label>
          <input
            id="chat-url"
            className="field"
            type="url"
            required
            maxLength={2000}
            autoComplete="off"
            placeholder={urlExample[kind]}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            aria-invalid={wrong}
          />
          <p className="hint">
            {kind === "slack" ? "In Slack: Apps, Incoming Webhooks, Add to a channel." : "In Discord: channel settings, Integrations, Webhooks, New webhook."} We send a test message first and keep the URL sealed:
            it is never shown again, only its end. Saving needs a sign-in from the last 10 minutes.
          </p>
        </div>
        )}
        <fieldset className="grid gap-2">
          <legend className="label">Post here when</legend>
          {chatEvents.map((ev) => (
            <label key={ev.id} className="flex cursor-pointer items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={events.includes(ev.id)}
                onChange={(e) => setEvents(e.target.checked ? [...events, ev.id] : events.filter((x) => x !== ev.id))}
              />
              {ev.label}
            </label>
          ))}
          <label className="flex cursor-pointer items-center gap-2 border-t border-[var(--line)] pt-2 font-medium">
            <input type="checkbox" checked={snippets} onChange={(e) => setSnippets(e.target.checked)} />
            Include a short snippet
          </label>
        </fieldset>
        <Status problem={problem} done={null} overrides={overrides} />
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            {busy ? "Sending test..." : "Connect and send test"}
          </button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={closeDialog}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}
