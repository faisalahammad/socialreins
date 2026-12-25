"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { flushSync } from "react-dom";
import { TeamLink as Link } from "@/components/team-link";
import type { Failure } from "@/lib/auth";
import { useCurrentSet, useSession } from "@/components/app-shell";
import {
  atHandle,
  attention,
  cancelMetaPick,
  connectBluesky,
  connectTelegram,
  mastodonConnectUrl,
  mastodonServer,
  connectResult,
  connectOf,
  connectResultText,
  connectUrl,
  disconnect,
  endDate,
  getMetaPick,
  listConnections,
  listProviders,
  metaName,
  metaPickPending,
  formProviders,
  LINKEDIN_PAGES,
  oauthProviders,
  offered,
  pickMeta,
  rememberConnect,
  takeConnect,
  providerState,
  safeAvatar,
  telegramChat,
  telegramChatCodes,
  telegramMessages,
  telegramTokenCodes,
  type Connection,
  type MetaChoice,
  type MetaChoices,
  type Provider,
  setPostDefault,
  setXPlan,
  xPlanAsk,
  xPlanSource,
  type XPlan,
} from "@/lib/connections";
import { SocialAppsLink } from "@/components/social-apps-link";
import { joinSet, listSets, setAccountSets, setNames, type SocialSet } from "@/lib/sets";
import { isSelfHostedPage } from "@/lib/edition-client";
import { manages } from "@/lib/teams";
import { PlatformIcon, platformName, platformOf, platforms } from "@/components/platform-icons";
import { getPinterestBoards, setDefaultBoard, type PinterestBoard } from "@/lib/posts";
import { isFailure, planLimit, problemText, Status, useAction } from "@/components/team-ui";
import { EmptyState, Icon, LoadFailed, SkeletonRows } from "@/components/ui";
import { XInboxAsk, XInboxSettings } from "@/components/x-inbox";
import { TelegramInboxSettings } from "@/components/telegram-inbox";
import { YouTubeInboxSettings } from "@/components/youtube-inbox";

const heading = "font-display text-xl font-extrabold tracking-tight";
const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });

const connectMessages: Partial<Record<Failure, string>> = {
  invalid_handle: "That handle wasn't found on Bluesky. Check it, for example alice.bsky.social.",
  invalid_credentials:
    "Bluesky didn't accept that password. Use an app password made in Bluesky settings, not your main Bluesky password.",
  unsupported_pds: "That account is hosted on a server SocialReins can't connect to.",
  bluesky_unreachable: "Bluesky couldn't be reached. Try again in a moment.",
  timeout: "Bluesky is taking a long time to answer. The account may still connect, so close this and check your accounts before trying again.",
  rate_limited: "Too many connection attempts. Wait a while, then try again.",
  forbidden: "Only team owners and admins can connect or disconnect accounts.",
  not_found: "That account was already disconnected.",
};

// The sets an account was put in. The default set holds every account on its own, so it is never listed.
const own = (setIds: string[], sets: SocialSet[]) => setNames(setIds, sets.filter((s) => !s.is_default));

export const accountName = (c: Connection) => c.display_name || (c.handle ? atHandle(c.handle) : c.external_id);

// The network as a pill tinted with its colour: its mark (hidden from screen readers) and its name in words.
export function NetworkChip({ provider }: { provider: string }) {
  const p = platformOf(provider);
  return (
    <span
      data-network-chip
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 align-[0.05em] text-xs font-bold whitespace-nowrap text-ink"
      style={{ backgroundColor: `color-mix(in srgb, ${p?.color ?? "var(--color-ink)"} 14%, transparent)` }}
    >
      {p && (
        <span className="inline-flex" style={{ color: p.color }}>
          <PlatformIcon platform={p} className="size-3.5" />
        </span>
      )}
      {platformName(provider)}
    </span>
  );
}

// Which account a reconnect message means: the network's chip, then the account in bold.
export function NetworkAccount({ connection: c }: { connection: Connection }) {
  return (
    <>
      <NetworkChip provider={c.provider} />{" "}
      <strong className="break-words">{accountName(c)}</strong>
    </>
  );
}

// How to sign the account in again: its network's sign-in page, the bot token form for Telegram, or Connections for the rest.
export function ReconnectAction({ connection: c }: { connection: Connection }) {
  return oauthProviders.has(c.provider) ? (
    <a href={connectUrl(connectOf(c), c.provider === "x")} className="btn btn-secondary btn-sm">
      Reconnect {accountName(c)}
    </a>
  ) : c.provider === "mastodon" ? (
    // Its own server's sign-in again; the server is part of the account.
    <a href={mastodonConnectUrl(mastodonServer(c))} className="btn btn-secondary btn-sm">
      Reconnect {accountName(c)}
    </a>
  ) : c.provider === "telegram" ? (
    // No sign-in page: Accounts opens the bot token form for this chat.
    <Link href={`/connections?reconnect=${encodeURIComponent(c.id)}`} className="btn btn-secondary btn-sm">
      Reconnect {accountName(c)}
    </Link>
  ) : (
    <Link href="/connections" className="btn btn-secondary btn-sm">
      Open Connections
    </Link>
  );
}

// Accounts that need reconnecting or soon will, each with what is wrong and a Reconnect link for owners and admins. Used on Home and in the post editor.
export function ReconnectNotice({ accounts, title, lead, canManage }: { accounts: Connection[]; title: string; lead: string; canManage: boolean }) {
  if (accounts.length === 0) return null;
  return (
    <section aria-label={title} className="card grid gap-2 border-signal/40 p-4">
      <p>
        <strong className="block">{title}</strong>
        <span className="text-ink-soft">{lead}</span>
      </p>
      <ul className="grid gap-2">
        {accounts.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="min-w-0">
              <NetworkAccount connection={c} />{" "}
              <span className="text-ink-soft">{attention(c) === "expiring" ? `stops working on ${endDate(c)}` : "needs reconnecting"}</span>
            </span>
            {canManage && <ReconnectAction connection={c} />}
          </li>
        ))}
      </ul>
      {!canManage && <p className="text-sm text-ink-soft">Ask a team owner or admin to reconnect it.</p>}
    </section>
  );
}

// The account's avatar from Bluesky's CDN, else its initial. Decorative: the name is always next to it.
export function Avatar({ connection: c, size = "size-10" }: { connection: Connection; size?: string }) {
  return <Picture url={c.avatar_url} name={accountName(c)} size={size} />;
}

// The avatar with its network's mark on the corner, so one name on two networks reads as two accounts.
export function NetworkAvatar({ connection: c, small = false }: { connection: Connection; small?: boolean }) {
  const platform = platformOf(c.provider);
  return (
    <span className="relative shrink-0">
      <Avatar connection={c} size={small ? "size-8" : "size-12"} />
      {platform && (
        <span
          className={`absolute -right-1 -bottom-1 grid ${small ? "size-4" : "size-5"} place-items-center rounded-full bg-paper ring-2 ring-paper`}
          style={{ color: platform.color }}
        >
          <PlatformIcon platform={platform} className={small ? "size-2.5" : "size-3.5"} />
        </span>
      )}
    </span>
  );
}

// A remote picture, else the name's initial on the neutral fill the badges use (canvas vanished on white paper): also when it fails to load, as Meta's signed CDN links expire.
function Picture({ url, name, size, bg = "bg-ink/[0.06]" }: { url: string | null; name: string; size: string; bg?: string }) {
  const [broken, setBroken] = useState(false);
  const picture = broken ? null : safeAvatar(url);
  return picture ? (
    // eslint-disable-next-line @next/next/no-img-element -- a remote avatar, no Next image loader configured
    <img
      src={picture}
      alt=""
      width={40}
      height={40}
      // An account list can be long, and its pictures are not what the reader came for.
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className={`${size} rounded-full`}
      onError={() => setBroken(true)}
    />
  ) : (
    <span aria-hidden="true" className={`grid ${size} place-items-center rounded-full ${bg} font-bold`}>
      {name.replace(/^@/, "").charAt(0).toUpperCase()}
    </span>
  );
}

// Accounts under their network, in the order the networks are listed everywhere else.
function byNetwork(list: Connection[]) {
  const known = platforms.map((p) => ({ id: p.id, name: p.name, items: list.filter((c) => c.provider === p.id) }));
  const other = list.filter((c) => !platformOf(c.provider));
  return [...known, ...(other.length ? [{ id: "other", name: "Other", items: other }] : [])].filter((g) => g.items.length > 0);
}

export function Connections() {
  const { user } = useSession();
  return <ConnectionsPage canManage={manages(user.current_team.role)} team={user.current_team.name} isAdmin={user.is_admin === true} />;
}

// The accounts a connect just added: the ones that were not in `known`, the ids listed before it. Without that list
// (it failed to load, or the browser kept no note of an OAuth connect), the accounts of `network` that brain made in
// the last 15 minutes. A Meta login adds Facebook Pages and Instagram accounts together.
function arrived(list: Connection[], network: string, known: string[] | null) {
  if (known) return list.filter((c) => !known.includes(c.id));
  const meta = network === "meta" || network === "facebook";
  return list.filter((c) => (meta ? c.provider === "facebook" || c.provider === "instagram" : connectOf(c) === network) && Date.now() - Date.parse(c.created_at) < 15 * 60_000);
}

// `isAdmin`: a site admin, who can set up the networks this server has no app for (Social apps in the admin console).
function ConnectionsPage({ canManage, team, isAdmin }: { canManage: boolean; team: string; isAdmin: boolean }) {
  const [list, setList] = useState<Connection[] | Failure | null>(null);
  const [sets, setSets] = useState<SocialSet[] | Failure | null>(null);
  // The Add account dialog: open on the list of networks, or (`chat`) on Telegram's form to connect that chat again.
  const [adding, setAdding] = useState<{ chat?: string } | null>(null);
  const [settingsId, setSettingsId] = useState<string | null>(null);
  // A new X account is asked whether its inbox may be read, with what that costs, before anything else opens (`then`: the settings to open after).
  const [xAsk, setXAsk] = useState<{ id: string; then: string | null } | null>(null);
  const [currentSet] = useCurrentSet();
  const { busy, problem, done, run } = useAction();
  const headingRef = useRef<HTMLHeadingElement>(null);
  // How an OAuth connect went, from brain's redirect back here. The shell renders this page in the browser only.
  const [returned] = useState(() => connectResult(window.location.search));
  // brain sent the browser back from a Meta login with Pages and Instagram accounts to pick.
  const [picking] = useState(() => canManage && metaPickPending(window.location.search));
  // brain names Facebook and Instagram together as "meta"; their tabs start at Facebook.
  const [tab, setTab] = useState<string | null>(() => (returned?.error === null ? (returned.provider === "meta" ? "facebook" : returned.provider) : null));

  // Accounts that arrived while this page was open. They show whatever set is picked, so one that could not join it is not lost.
  const [fresh, setFresh] = useState<string[]>([]);
  // An account connected on this page: load it and open its network's tab, so it is on screen.
  const connectedTo = (network: string) => {
    setTab(network);
    const known = Array.isArray(list) ? list.map((c) => c.id) : null;
    listConnections().then((l) => {
      if (Array.isArray(l)) setFresh((f) => [...f, ...arrived(l, network, known).map((c) => c.id)]);
      setList(l);
    });
  };
  useEffect(() => {
    const search = window.location.search;
    const reconnect = new URLSearchParams(search).get("reconnect");
    const before = takeConnect();
    listConnections().then(async (l) => {
      // Back from a connect that worked: the account that wasn't here before joins the set picked when it started.
      const back = connectResult(search);
      let added: Connection[] = [];
      if (back?.error === null && Array.isArray(l)) {
        added = arrived(l, back.provider, before?.ids ?? null);
        setFresh(added.map((c) => c.id));
        const joined = before ? await joinSet(before.set, added) : [];
        if (joined.length) l = await listConnections();
      }
      // Back from X: its plan decides how long a post can be, so an account not on a paid plan is asked which plan it is on.
      if (back?.error === null && back.provider === "x" && Array.isArray(l)) {
        const ask = l.filter((c) => c.provider === "x" && xPlanAsk(c));
        // Only an account that just arrived: a reconnect keeps the plan its owner chose.
        const target = ask.find((c) => added.some((a) => a.id === c.id));
        // The inbox question comes first: reading X costs money, so it is never on without a yes.
        const fresh = l.find((c) => c.provider === "x" && added.some((a) => a.id === c.id));
        if (fresh && canManage) setXAsk({ id: fresh.id, then: target?.id ?? null });
        else if (target) setSettingsId(target.id);
      }
      // Back from Pinterest: a pin goes to the account's default board when its post names none, so a new account is asked for one.
      if (back?.error === null && back.provider === "pinterest" && Array.isArray(l)) {
        const target = l.find((c) => c.provider === "pinterest" && !c.default_board_id && added.some((a) => a.id === c.id));
        if (target) setSettingsId(target.id);
      }
      // A Reconnect link for a Telegram chat (Home, the post editor): its form opens with the chat filled in.
      const again = Array.isArray(l) ? l.find((c) => c.id === reconnect && c.provider === "telegram") : undefined;
      if (again) setAdding({ chat: telegramChat(again) });
      setList(l);
    });
    // Drop the flags so a reload doesn't show the message again.
    if (connectResult(search) || metaPickPending(search) || reconnect) window.history.replaceState(null, "", window.location.pathname);
  }, []);
  // Loaded again on each pick, like the top bar's menu, so a set made or renamed elsewhere is known here too.
  useEffect(() => {
    listSets().then(setSets);
  }, [currentSet]);

  // What a closed dialog did, shown (and focused) on the page behind it.
  const announce = (text: string) => run("notice", async () => "ok" as const, () => text);
  const onDefault = (c: Connection, on: boolean) =>
    run("default", () => setPostDefault(c.id, on), (updated) => {
      setList((l) => (Array.isArray(l) ? l.map((x) => (x.id === updated.id ? updated : x)) : l));
      return on ? `${accountName(updated)} is ticked for new posts.` : `${accountName(updated)} is not ticked for new posts.`;
    });
  const opened = Array.isArray(list) ? list.find((c) => c.id === settingsId) : undefined;
  // One network at a time, as tabs. The first one, or the one just connected, until a tab is picked.
  // Only the accounts of the set picked in the top bar. The default set holds every account, so it shows
  // them all; until the sets load, or if the picked one is gone, nothing is filtered.
  const picked = Array.isArray(sets) ? sets.find((s) => s.id === currentSet) : undefined;
  // The default set under the name the team gave it, for the hints on how to see every account.
  const everything = Array.isArray(sets) ? sets.find((s) => s.is_default)?.name : undefined;
  const shown = Array.isArray(list) ? (picked && !picked.is_default ? list.filter((c) => c.set_ids.includes(picked.id) || fresh.includes(c.id)) : list) : [];
  const groups = byNetwork(shown);
  const group = groups.find((g) => g.id === tab) ?? groups[0];
  function onTabKey(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    const next = groups[(groups.indexOf(group) + step + groups.length) % groups.length];
    flushSync(() => setTab(next.id));
    document.getElementById(`network-tab-${next.id}`)?.focus();
  }
  // On a narrow screen the tabs scroll in one row: keep the picked one in view.
  const groupId = group?.id;
  useEffect(() => {
    if (groupId) document.getElementById(`network-tab-${groupId}`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [groupId]);

  return (
    <section aria-labelledby="accounts-heading" className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="accounts-heading" ref={headingRef} tabIndex={-1} className={heading}>
            Connected accounts
          </h2>
          <p className="text-ink-soft">
            {picked && !picked.is_default
              ? `Accounts in the ${picked.name} set.${everything ? ` Pick ${everything} at the top to see every account in ${team}.` : ""}`
              : `Accounts connected to ${team}.`}
          </p>
        </div>
        {canManage && (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setAdding({})}>
            Add account
          </button>
        )}
      </div>
      {returned && (
        <p role={returned.error ? "alert" : "status"} className={returned.error ? "waitlist-error" : "waitlist-done"}>
          {returned.error === "plan_limit"
            ? planLimit("accounts")
            : connectResultText(
                returned,
                returned.provider === "meta" ? metaName : returned.provider === LINKEDIN_PAGES ? "LinkedIn Pages" : (platformOf(returned.provider)?.name ?? returned.provider),
                isAdmin,
              )}
          {returned.error === "not_configured" && isAdmin && (
            <>
              {" "}
              <SocialAppsLink className="font-bold underline decoration-2 underline-offset-4">
                Open Social apps
              </SocialAppsLink>
            </>
          )}
        </p>
      )}
      {picking && <MetaPicker team={team} onConnected={() => connectedTo("facebook")} />}
      <Status problem={problem} done={done} overrides={connectMessages} />
      {list === null ? (
        <SkeletonRows label="Loading accounts..." rows={3} tall />
      ) : isFailure(list) ? (
        <LoadFailed
          what="accounts"
          retry={() => {
            setList(null);
            listConnections().then(setList);
          }}
        >
          Accounts couldn&apos;t be loaded. {problemText(list)}
        </LoadFailed>
      ) : list.length === 0 ? (
        <EmptyState
          title="No accounts connected yet."
          action={
            canManage && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAdding({})}>
                Connect an account
              </button>
            )
          }
        >
          {canManage ? "Posts go out through the accounts you connect here." : "A team owner or admin can connect one."}
        </EmptyState>
      ) : !group ? (
        <p className="card p-5 text-ink-soft">
          No accounts in the {picked?.name} set yet.
          {canManage ? ` Use Add account to connect one to it${everything ? `, or pick ${everything} at the top and add an existing account from the account's settings` : ""}.` : ""}
        </p>
      ) : (
        <div className="enter grid gap-4">
          <div role="tablist" aria-label="Networks" className="flex gap-0.5 overflow-x-auto border-b border-[var(--line)]" onKeyDown={onTabKey}>
            {groups.map((g) => {
              const platform = platformOf(g.id);
              const on = g.id === group.id;
              return (
                <button
                  key={g.id}
                  id={`network-tab-${g.id}`}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  aria-controls="network-panel"
                  // Arrow keys move between tabs, so only the picked one is a Tab stop.
                  tabIndex={on ? 0 : -1}
                  className={`flex shrink-0 items-center gap-1.5 border-b-2 px-2.5 py-2 font-bold focus-visible:-outline-offset-2 ${on ? "border-ink" : "border-transparent text-ink-soft hover:text-ink"}`}
                  onClick={() => setTab(g.id)}
                >
                  {platform && (
                    <span style={{ color: platform.color }}>
                      <PlatformIcon platform={platform} className="size-4" />
                    </span>
                  )}
                  {g.name}
                  <span className="text-sm font-normal text-ink-soft">{g.items.length}</span>
                </button>
              );
            })}
          </div>
          <div id="network-panel" role="tabpanel" aria-labelledby={`network-tab-${group.id}`}>
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {group.items.map((c) => {
                const platform = platformOf(c.provider);
                const name = accountName(c);
                return (
                  <li key={c.id} className="card relative flex items-start gap-3 p-4">
                    <NetworkAvatar connection={c} />
                    <div className="grid min-w-0 flex-1 gap-1.5 pr-8">
                      <p className="truncate font-bold">{name}</p>
                      <p className="text-sm text-ink-soft">
                        <span className="block truncate">
                          {platform?.name ?? c.provider}
                          {c.handle && c.display_name ? `, ${atHandle(c.handle)}` : ""}.
                        </span>{" "}
                        <span className="block">Connected {date(c.created_at)}.</span>
                      </p>
                      {attention(c) && (
                        <span className="badge tone justify-self-start" data-status={attention(c) === "reconnect" ? "failed" : "scheduled"}>
                          {attention(c) === "reconnect" ? "Reconnect needed" : `Ends ${endDate(c)}`}
                        </span>
                      )}
                      {(c.provider === "threads" || c.provider === "mastodon") && c.replies_denied && !attention(c) && (
                        <span className="badge tone justify-self-start" data-status="scheduled">
                          Reconnect to enable replies
                        </span>
                      )}
                      {canManage ? (
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={c.post_by_default !== false}
                            disabled={busy !== null}
                            onChange={(e) => onDefault(c, e.target.checked)}
                          />
                          Ticked for new posts
                          <span className="sr-only"> on {name}</span>
                        </label>
                      ) : (
                        c.post_by_default === false && <span className="badge tone justify-self-start">Not ticked for new posts</span>
                      )}
                      {Array.isArray(sets) && own(c.set_ids, sets).length > 0 && (
                        <ul aria-label={`Sets for ${name}`} className="flex flex-wrap gap-1">
                          {own(c.set_ids, sets).map((n) => (
                            <li key={n} className="badge tone">
                              {n}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <button
                      type="button"
                      className="icon-btn absolute top-3 right-3 size-7 text-ink-soft hover:text-ink"
                      aria-label={`Settings for ${name}`}
                      onClick={() => setSettingsId(c.id)}
                    >
                      <Icon name="settings" className="size-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
      {!canManage && <p className="text-ink-soft">Only team owners and admins can connect or disconnect accounts.</p>}
      {xAsk && (
        <XInboxAsk
          id={xAsk.id}
          onClose={() => {
            if (xAsk.then) setSettingsId(xAsk.then);
            setXAsk(null);
          }}
        />
      )}
      {opened && (
        <AccountSettings
          key={opened.id}
          connection={opened}
          sets={Array.isArray(sets) ? sets : []}
          canManage={canManage}
          onClose={() => setSettingsId(null)}
          onReconnect={(c) => {
            setSettingsId(null);
            setAdding({ chat: telegramChat(c) });
          }}
          onStale={() => listSets().then(setSets)}
          onSaved={(updated, what) => {
            setList((l) => (Array.isArray(l) ? l.map((x) => (x.id === updated.id ? updated : x)) : l));
            if (what === "plan") return announce(`X plan saved for ${accountName(updated)}.`);
            if (what === "board") return announce(`Default board saved for ${accountName(updated)}.`);
            if (what === "inbox") return announce(`Inbox ${updated.telegram_inbox ? "on" : "off"} for ${accountName(updated)}.`);
            // Its sets were chosen by hand now, so it follows the picked set like any other account.
            setFresh((f) => f.filter((id) => id !== updated.id));
            announce(`Sets saved for ${accountName(updated)}.`);
          }}
          onGone={(c, already) => {
            setList((l) => (Array.isArray(l) ? l.filter((x) => x.id !== c.id) : l));
            if (already) {
              run("notice", async () => "not_found" as const, () => {});
              headingRef.current?.focus();
            } else announce(`${accountName(c)} was disconnected.`);
          }}
        />
      )}
      {adding && canManage && (
        <AddAccount
          connected={Array.isArray(list) ? list : []}
          loaded={Array.isArray(list)}
          chat={adding.chat}
          isAdmin={isAdmin}
          onClose={() => setAdding(null)}
          onConnected={connectedTo}
          announce={announce}
        />
      )}
    </section>
  );
}

// A modal with a title and a close button. `dialogRef` lets the caller close it after an action.
function Modal({
  title,
  dialogRef,
  busy,
  onClose,
  children,
}: {
  title: string;
  dialogRef: RefObject<HTMLDialogElement | null>;
  // While a request runs the modal stays open, so its failure has somewhere to show.
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  useEffect(() => {
    dialogRef.current?.showModal();
  }, [dialogRef]);
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => busy && e.preventDefault()}
      onClose={onClose}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl bg-paper p-0 text-ink shadow-2xl backdrop:bg-ink/40"
    >
      <div className="grid gap-5 p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="min-w-0 truncate font-display text-xl font-extrabold tracking-tight">
            {title}
          </h2>
          <button type="button" className="icon-btn shrink-0" aria-label="Close" disabled={busy} onClick={() => dialogRef.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

// Everything about one account: its sets, renewing its sign-in, and disconnecting it.
function AccountSettings({
  connection: c,
  sets,
  canManage,
  onClose,
  onReconnect,
  onStale,
  onSaved,
  onGone,
}: {
  connection: Connection;
  sets: SocialSet[];
  canManage: boolean;
  onClose: () => void;
  // Telegram: open its connect form for this chat in place of these settings.
  onReconnect: (c: Connection) => void;
  onStale: () => void;
  onSaved: (c: Connection, what?: "plan" | "board" | "inbox") => void;
  onGone: (c: Connection, already: boolean) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [checked, setChecked] = useState<string[]>(c.set_ids);
  const [confirming, setConfirming] = useState(false);
  const [plan, setPlan] = useState<XPlan | "detect">(c.plan ?? "detect");
  const [board, setBoard] = useState(c.default_board_id ?? "");
  const [boards, setBoards] = useState<PinterestBoard[] | Failure | null>(null);
  const disconnectRef = useRef<HTMLButtonElement>(null);
  const { busy, problem, done, run } = useAction();
  const name = accountName(c);
  const platform = platformOf(c.provider)?.name ?? c.provider;
  const state = attention(c);
  const oauth = oauthProviders.has(c.provider);

  function closeConfirm() {
    flushSync(() => setConfirming(false));
    disconnectRef.current?.focus();
  }

  async function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const ids = sets.filter((s) => s.is_default || checked.includes(s.id)).map((s) => s.id);
    const call = async () => {
      const r = await setAccountSets(c.id, ids);
      // A set was deleted meanwhile: reload them so the checkboxes match what is left.
      if (r === "invalid_sets") onStale();
      return r;
    };
    await run("sets", call, (updated) => {
      onSaved(updated);
      ref.current?.close();
    });
  }

  async function onSavePlan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await run("plan", () => setXPlan(c.id, plan === "detect" ? null : plan), (updated) => onSaved(updated, "plan"));
  }

  useEffect(() => {
    if (c.provider !== "pinterest") return;
    let live = true;
    getPinterestBoards(c.id).then((r) => live && setBoards(isFailure(r) ? r : r.boards));
    return () => {
      live = false;
    };
  }, [c.id, c.provider]);

  async function onSaveBoard(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const chosen = Array.isArray(boards) ? boards.find((b) => b.id === board) : undefined;
    await run("board", () => setDefaultBoard(c.id, board || null), (r) =>
      onSaved({ ...c, default_board_id: r.default_board_id ?? undefined, default_board_name: r.default_board_name ?? chosen?.name }, "board"),
    );
  }

  async function onDisconnect() {
    let gone = false;
    const call = async () => {
      const r = await disconnect(c.id);
      gone = r === "not_found";
      return r;
    };
    const ok = await run("disconnect", call, () => {
      ref.current?.close();
      onGone(c, false);
    });
    if (gone) {
      ref.current?.close();
      onGone(c, true);
    } else if (!ok) closeConfirm();
  }

  return (
    <Modal title={`Settings for ${name}`} dialogRef={ref} busy={busy !== null} onClose={onClose}>
      <p className="text-ink-soft">
        {platform}
        {c.handle && c.display_name ? `, ${atHandle(c.handle)}` : ""}. Connected {date(c.created_at)}.
      </p>
      {c.provider === "bluesky" && c.dm_access === false && (
        <p className="rounded-xl bg-canvas p-3 text-sm">
          <strong>DMs off.</strong>{" "}
          <span className="text-ink-soft">
            Comments and mentions still reach the inbox, but DMs can&apos;t be read or sent. Make a new app password with &quot;Allow
            access to your direct messages&quot; ticked, then connect @{c.handle ?? name} again with Add account.
          </span>
        </p>
      )}
      {c.provider === "x" && (
        <form onSubmit={onSavePlan} className="grid gap-3">
          <fieldset className="grid gap-1.5" disabled={!canManage}>
            <legend className="mb-1 font-bold">X plan</legend>
            <p className="text-sm text-ink-soft">Which X plan is this account on? It decides how long a post can be.</p>
            {(
              [
                ["detect", "Detect from X"],
                ["free", "Free (280 characters)"],
                ["paid", "Paid plan: Premium, Premium+ or Basic (25,000 characters)"],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex items-center gap-2">
                <input type="radio" name="x-plan" checked={plan === value} onChange={() => setPlan(value)} />
                {label}
              </label>
            ))}
            <p className="text-sm" aria-live="polite">
              {xPlanSource(c) === "you"
                ? `Using your setting: ${c.long_posts ? "25,000" : "280"} characters.`
                : xPlanSource(c) === "x"
                  ? c.detected_long_posts
                    ? "Detected from X: 25,000 characters."
                    : "X reports a free account, so 280 characters apply."
                  : "X did not say, so 280 characters apply."}
            </p>
          </fieldset>
          {canManage && (
            <button type="submit" className="btn btn-primary btn-sm justify-self-start" disabled={busy !== null}>
              {busy === "plan" ? "Saving..." : "Save plan"}
            </button>
          )}
        </form>
      )}
      {c.provider === "x" && <XInboxSettings id={c.id} canManage={canManage} />}
      {c.provider === "youtube" && <YouTubeInboxSettings id={c.id} canManage={canManage} />}
      {c.provider === "telegram" && c.telegram_inbox !== undefined && <TelegramInboxSettings connection={c} canManage={canManage} onSaved={(updated) => onSaved(updated, "inbox")} />}
      {c.provider === "pinterest" && (
        <form onSubmit={onSaveBoard} className="grid gap-3">
          <fieldset className="grid gap-1.5" disabled={!canManage}>
            <legend className="mb-1 font-bold">Default board</legend>
            <p className="text-sm text-ink-soft">A pin goes to this board when its post doesn&apos;t name another one. Secret boards aren&apos;t listed.</p>
            {boards !== null && isFailure(boards) ? (
              <p role="alert" className="waitlist-error">
                The boards couldn&apos;t be read. {boards === "reconnect_required" ? "Reconnect this account first." : problemText(boards)}
              </p>
            ) : (
              <select id="pinterest-default-board" aria-label="Default board" className="field justify-self-start" value={board} onChange={(e) => setBoard(e.target.value)}>
                <option value="">{boards === null ? "Loading the boards..." : "No default board"}</option>
                {(boards ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
                {board && !(boards ?? []).some((b) => b.id === board) && boards !== null && <option value={board}>{c.default_board_name ?? board}</option>}
              </select>
            )}
          </fieldset>
          {canManage && (
            <button type="submit" className="btn btn-primary btn-sm justify-self-start" disabled={busy !== null}>
              {busy === "board" ? "Saving..." : "Save default board"}
            </button>
          )}
        </form>
      )}
      <form onSubmit={onSave} className="grid gap-3">
        <fieldset className="grid gap-1.5">
          <legend className="mb-1 font-bold">Sets</legend>
          {sets.filter((s) => !s.is_default).map((s) => (
            <label key={s.id} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={checked.includes(s.id)}
                disabled={!canManage}
                onChange={(e) => setChecked((ids) => (e.target.checked ? [...ids, s.id] : ids.filter((id) => id !== s.id)))}
              />
              {s.name}
            </label>
          ))}
          <Link href="/sets" className="justify-self-start text-sm underline decoration-2 underline-offset-4">
            Manage sets
          </Link>
        </fieldset>
        {canManage && sets.length > 1 && (
          <button type="submit" className="btn btn-primary btn-sm justify-self-start" disabled={busy !== null}>
            {busy === "sets" ? "Saving..." : "Save sets"}
          </button>
        )}
      </form>
      <div className="grid gap-2">
        <p className="font-bold">Connection</p>
        {state && (
          <p className="rounded-xl bg-canvas p-3 text-sm">
            <NetworkAccount connection={c} />: <strong>{state === "reconnect" ? "Reconnect needed." : "Reconnect soon."}</strong>{" "}
            <span className="text-ink-soft">
              {state === "reconnect" && c.provider === "telegram"
                ? "Telegram no longer lets the bot post to this chat, so posts to it fail until it is connected again. Check that the bot is still in the chat and may post there, or use a new bot token."
                : state === "reconnect"
                ? `${platform} no longer accepts this account's sign-in, so posts to it fail until it is connected again.`
                : `${platform} gives no way to extend this account's sign-in. It ends on ${endDate(c)}, and posts to it fail after that unless it is connected again.`}
            </span>
          </p>
        )}
        {c.provider === "threads" && c.replies_denied && !state && (
          <p className="rounded-xl bg-canvas p-3 text-sm">
            <NetworkAccount connection={c} />: <strong>Reconnect to enable replies.</strong>{" "}
            <span className="text-ink-soft">This account was connected before SocialReins could read and send Threads replies. Connect it again and accept the new permissions (replies and mentions) and they reach the inbox. Until Meta approves them, only the app&apos;s testers can.</span>
          </p>
        )}
        {c.provider === "mastodon" && c.replies_denied && !state && (
          <p className="rounded-xl bg-canvas p-3 text-sm">
            <NetworkAccount connection={c} />: <strong>Reconnect to enable replies.</strong>{" "}
            <span className="text-ink-soft">This account was connected before SocialReins could read Mastodon replies. Connect it again and allow the new permission, and replies and mentions reach Comments. Posts and stats go on either way.</span>
          </p>
        )}
        {c.provider === "threads" && (
          <p className="text-sm text-ink-soft">
            The Threads inbox is in testing: replies to your posts and posts that mention you arrive, and you can reply and hide a reply. Until Meta approves the reply and mention permissions, only the app&apos;s testers can use it (see the <a href="/app-status" className="underline">app status page</a>). Threads has no DMs, and an app cannot like, repost or follow there.
          </p>
        )}
        {!canManage ? (
          (state || c.replies_denied) && <p className="text-sm text-ink-soft">Ask a team owner or admin to reconnect it.</p>
        ) : oauth ? (
          <a href={connectUrl(connectOf(c), c.provider === "x")} className={`btn btn-sm justify-self-start ${state || c.replies_denied ? "btn-primary" : "btn-secondary"}`}>
            Reconnect {name}
          </a>
        ) : c.provider === "mastodon" ? (
          <a href={mastodonConnectUrl(mastodonServer(c))} className={`btn btn-sm justify-self-start ${state || c.replies_denied ? "btn-primary" : "btn-secondary"}`}>
            Reconnect {name}
          </a>
        ) : c.provider === "telegram" ? (
          <button type="button" className={`btn btn-sm justify-self-start ${state ? "btn-primary" : "btn-secondary"}`} onClick={() => onReconnect(c)}>
            Reconnect {name}
          </button>
        ) : (
          <p className="text-sm text-ink-soft">To renew it, connect it again with a new app password through Add account.</p>
        )}
      </div>
      {canManage &&
        (confirming ? (
          <div className="grid gap-2 rounded-xl bg-canvas p-3">
            <p id="confirm-disconnect" className="text-sm">
              Disconnect {name}? SocialReins will forget its stored {c.provider === "bluesky" ? "password" : c.provider === "telegram" ? "bot token" : "sign-in"}.{" "}
              {c.provider === "youtube"
                ? "Its comments and stats are deleted, and SocialReins loses its access at Google."
                : c.provider === "linkedin"
                  ? "Its comments and stats are deleted."
                  : "Its inbox history and its place in sets and inboxes are kept for 30 days and come back if you connect the same account again."}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                autoFocus
                type="button"
                className="btn btn-primary btn-sm"
                aria-describedby="confirm-disconnect"
                disabled={busy !== null}
                onClick={onDisconnect}
              >
                {busy === "disconnect" ? "Disconnecting..." : "Yes, disconnect"}
              </button>
              <button type="button" className="btn btn-quiet btn-sm" disabled={busy !== null} onClick={closeConfirm}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button ref={disconnectRef} type="button" className="btn btn-quiet btn-danger btn-sm justify-self-start" disabled={busy !== null} onClick={() => setConfirming(true)}>
            Disconnect
          </button>
        ))}
      <Status problem={problem} done={done} overrides={connectMessages} />
    </Modal>
  );
}

const pickMessages: Partial<Record<Failure, string>> = {
  not_found: `That Facebook sign-in expired. Connect ${metaName} again.`,
  invalid_pick: `Those accounts are no longer offered. Connect ${metaName} again.`,
  forbidden: "Only team owners and admins can connect or disconnect accounts.",
};

// The Pages and Instagram accounts a Meta login shared that the team doesn't have yet. brain holds their tokens.
function MetaPicker({ team, onConnected }: { team: string; onConnected: () => void }) {
  const [choices, setChoices] = useState<MetaChoices | Failure | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  // open: the form; stale: brain no longer holds the pick, so only the error stays; finished: only the outcome stays.
  const [stage, setStage] = useState<"open" | "stale" | "finished">("open");
  const [currentSet] = useCurrentSet();
  const { busy, problem, done, run } = useAction();

  useEffect(() => {
    getMetaPick().then((r) => {
      setChoices(r);
      // Everything starts picked: connecting what Facebook just shared is the usual intent.
      if (!isFailure(r)) setChecked([...r.facebook.map((c) => `facebook:${c.id}`), ...r.instagram.map((c) => `instagram:${c.id}`)]);
    });
  }, []);

  const ids = (platform: string) => checked.filter((k) => k.startsWith(`${platform}:`)).map((k) => k.slice(platform.length + 1));

  async function onPick(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const call = async () => {
      const r = await pickMeta(ids("facebook"), ids("instagram"));
      if (r === "not_found" || r === "invalid_pick") setStage("stale");
      // The picker only offers accounts the team doesn't have, so every one saved is new.
      if (Array.isArray(r)) await joinSet(currentSet, r);
      return r;
    };
    await run("pick", call, (saved) => {
      setStage("finished");
      onConnected();
      return saved.length === 1 ? "Connected 1 account." : `Connected ${saved.length} accounts.`;
    });
  }

  async function onCancel() {
    await run("cancel", cancelMetaPick, () => {
      setStage("finished");
      return "Nothing was connected.";
    });
  }

  const group = (platform: "facebook" | "instagram", legend: string, list: MetaChoice[]) => {
    const p = platformOf(platform);
    return (
      list.length > 0 && (
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-bold">{legend}</legend>
          {list.map((c) => {
            const key = `${platform}:${c.id}`;
            return (
              <label key={key} className="flex items-center gap-3 rounded-xl bg-canvas px-3 py-2">
                <input
                  type="checkbox"
                  checked={checked.includes(key)}
                  onChange={(e) => setChecked((ks) => (e.target.checked ? [...ks, key] : ks.filter((k) => k !== key)))}
                />
                <span className="relative shrink-0">
                  <Picture url={c.picture_url} name={c.name} size="size-8" bg="bg-paper" />
                  {p && (
                    <span className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-paper" style={{ color: p.color }}>
                      <PlatformIcon platform={p} className="size-3" />
                    </span>
                  )}
                </span>
                <span className="truncate font-bold">{c.name}</span>
              </label>
            );
          })}
        </fieldset>
      )
    );
  };

  const status = <Status problem={problem} done={done} overrides={pickMessages} />;
  if (stage === "finished") return status;
  return (
    <section aria-labelledby="meta-pick-heading" className="card grid gap-4 p-5">
      <div>
        <h3 id="meta-pick-heading" className="font-display text-lg font-extrabold tracking-tight">
          Pick accounts to connect
        </h3>
        <p className="text-ink-soft">Facebook shared these with SocialReins. Pick the ones {team} should post to.</p>
      </div>
      {stage === "open" &&
        (choices === null ? (
          <div role="status" className="h-24 rounded-2xl bg-ink/5 motion-safe:animate-pulse">
            <span className="sr-only">Loading Pages...</span>
          </div>
        ) : isFailure(choices) ? (
          <p role="alert" className="waitlist-error">
            {problemText(choices, pickMessages)}
          </p>
        ) : choices.facebook.length + choices.instagram.length === 0 ? (
          <p className="text-ink-soft">Every Page and Instagram account from that sign-in is already connected.</p>
        ) : (
          <form onSubmit={onPick} className="grid gap-4">
            {group("facebook", "Facebook Pages", choices.facebook)}
            {group("instagram", "Instagram accounts", choices.instagram)}
            <p className="hint">Instagram accounts post through the Facebook Page they are linked to.</p>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy !== null || checked.length === 0}>
                {busy === "pick" ? "Connecting..." : "Connect selected"}
              </button>
              <button type="button" className="btn btn-quiet btn-sm" disabled={busy !== null} onClick={onCancel}>
                Cancel
              </button>
            </div>
          </form>
        ))}
      {status}
    </section>
  );
}

const stateText = { coming_soon: "Coming soon", not_configured: "Not set up" };
const tile = "flex items-center gap-3 rounded-xl border border-ink/15 px-3 py-3 font-bold";

// Pick a network, then follow what it needs: a sign-in on the network, Bluesky's app password, or Telegram's bot token and chat.
type Step = "choose" | "bluesky" | "telegram" | "mastodon";
function AddAccount({
  connected,
  loaded,
  chat: startChat,
  isAdmin,
  onClose,
  onConnected,
  announce,
}: {
  connected: Connection[];
  // False while the list is loading or failed: then `connected` can't tell a new account from an old one.
  loaded: boolean;
  // A Telegram chat to connect again: the dialog opens on Telegram's form with it filled in.
  chat?: string;
  // A site admin can set up a network this server has no app for; anyone else is told to ask.
  isAdmin: boolean;
  onClose: () => void;
  // The network an account was connected on, so its tab opens.
  onConnected: (network: string) => void;
  announce: (text: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [providers, setProviders] = useState<Provider[] | Failure | null>(null);
  const [step, setStep] = useState<Step>(startChat ? "telegram" : "choose");
  const [handle, setHandle] = useState("");
  const [appPassword, setAppPassword] = useState("");
  const [botToken, setBotToken] = useState("");
  const [chat, setChat] = useState(startChat ?? "");
  const [server, setServer] = useState("");
  const { busy, problem, done, run } = useAction();
  // The tile of each form network, to take focus back when its form is left.
  const tiles = useRef<Record<string, HTMLButtonElement | null>>({});
  const handleRef = useRef<HTMLInputElement>(null);
  const tokenRef = useRef<HTMLInputElement>(null);
  const serverRef = useRef<HTMLInputElement>(null);
  const [currentSet] = useCurrentSet();

  useEffect(() => {
    listProviders().then((p) => {
      flushSync(() => setProviders(p));
      // Opened to connect a chat again: the form is on screen now, and the token is what is asked for.
      if (startChat) tokenRef.current?.focus();
    });
  }, [startChat]);

  // The button pressed goes away with its step, so focus moves with it.
  function go(next: Step) {
    const from = step;
    flushSync(() => setStep(next));
    (next === "bluesky" ? handleRef.current : next === "telegram" ? tokenRef.current : next === "mastodon" ? serverRef.current : tiles.current[from])?.focus();
  }

  async function onConnect(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = appPassword;
    // The app password is only kept for the request: cleared before the answer arrives.
    setAppPassword("");
    const call = async () => {
      const r = await connectBluesky(handle.trim(), password);
      // brain may finish after the browser stops waiting, so the list could hold the account.
      if (r === "timeout") onConnected("bluesky");
      else if (loaded && !isFailure(r) && !connected.some((x) => x.id === r.id)) await joinSet(currentSet, [r]);
      return r;
    };
    await run("connect", call, (c) => {
      onConnected("bluesky");
      const known = connected.some((x) => x.id === c.id);
      announce(known ? `Updated the app password for @${c.handle}.` : `Connected @${c.handle}.`);
      ref.current?.close();
    });
  }

  // Mastodon has no password to hand over: the person types the server and goes to its own sign-in, then comes back to
  // Accounts, where brain says it connected or why it could not (`connectResultText`). Like every sign-in, the picked set
  // and the accounts already here wait in the tab to find the new one on the way back.
  function onConnectMastodon(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!server.trim()) return;
    if (loaded) rememberConnect(currentSet, connected.map((c) => c.id));
    window.location.assign(mastodonConnectUrl(server));
  }

  // The bot token stays in its box when Telegram refuses the chat, so only the chat needs fixing. It is gone with the dialog.
  async function onConnectTelegram(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const call = async () => {
      const r = await connectTelegram(botToken.trim(), chat.trim());
      // brain may finish after the browser stops waiting, so the list could hold the chat.
      if (r === "timeout") onConnected("telegram");
      else if (loaded && !isFailure(r) && !connected.some((x) => x.id === r.id)) await joinSet(currentSet, [r]);
      return r;
    };
    await run("connect", call, (c) => {
      onConnected("telegram");
      const known = connected.some((x) => x.id === c.id);
      announce(known ? `Updated the bot token for ${accountName(c)}.` : `Connected ${accountName(c)}.`);
      ref.current?.close();
    });
  }

  const known = Array.isArray(providers) ? providers : [];
  // LinkedIn Pages are a choice of their own once LinkedIn approved this server's app for them.
  const pages = providerState(LINKEDIN_PAGES, known) === "available";
  const choices = platforms
    .filter((p) => offered(p.id, known))
    .flatMap((p) => (p.id === "linkedin" && pages ? [p, { ...p, id: LINKEDIN_PAGES, name: "LinkedIn Pages" }] : [p]));
  // Some network on the list has no app on this server.
  const missing = platforms.some((p) => offered(p.id, known) && providerState(p.id, known) === "not_configured");
  return (
    <Modal title={step === "bluesky" ? "Connect Bluesky" : step === "telegram" ? "Connect Telegram" : step === "mastodon" ? "Connect Mastodon" : "Add account"} dialogRef={ref} busy={busy !== null} onClose={onClose}>
      {providers === null ? (
        <div role="status" className="h-40 rounded-2xl bg-ink/5 motion-safe:animate-pulse">
          <span className="sr-only">Loading platforms...</span>
        </div>
      ) : isFailure(providers) ? (
        <p role="alert" className="waitlist-error">
          Platforms couldn&apos;t be loaded. {problemText(providers)}
        </p>
      ) : step === "choose" ? (
        <>
          <ul className="grid gap-2 sm:grid-cols-2">
            {choices.map((p) => {
              const state = providerState(p.id, known);
              const icon = <PlatformIcon platform={p} className="size-6" />;
              return (
                <li key={p.id}>
                  {state === "not_configured" && isAdmin ? (
                    <SocialAppsLink className={`${tile} border-dashed text-ink-soft hover:border-ink`}>
                      <span className="opacity-60">{icon}</span>
                      {p.name}
                      <span className="ml-auto text-xs font-bold underline decoration-2 underline-offset-4">Set up</span>
                    </SocialAppsLink>
                  ) : state !== "available" ? (
                    <span className={`${tile} border-dashed text-ink-soft`}>
                      <span className="opacity-60">{icon}</span>
                      {p.name}
                      <span className="ml-auto text-xs font-normal">{isSelfHostedPage() ? stateText[state] : stateText.coming_soon}</span>
                    </span>
                  ) : formProviders.has(p.id) ? (
                    <button
                      ref={(el) => {
                        tiles.current[p.id] = el;
                      }}
                      type="button"
                      className={`${tile} w-full hover:border-ink`}
                      onClick={() => go(p.id as Step)}
                    >
                      <span style={{ color: p.color }}>{icon}</span>
                      {p.name}
                    </button>
                  ) : (
                    <a
                      href={connectUrl(p.id)}
                      className={`${tile} hover:border-ink`}
                      onClick={() => loaded && rememberConnect(currentSet, connected.map((c) => c.id))}
                    >
                      <span style={{ color: p.color }}>{icon}</span>
                      {p.name}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
          {missing && (isAdmin || isSelfHostedPage()) && (
            <p className="hint" data-testid="not-set-up">
              {isAdmin ? (
                <>
                  A network marked Set up needs an app of your own first: create it on that network and paste its credentials under{" "}
                  <SocialAppsLink className="font-bold underline decoration-2 underline-offset-4">
                    Social apps
                  </SocialAppsLink>
                  .
                </>
              ) : (
                "A network marked Not set up needs an app first. Ask the administrator of this server to set it up (Admin console, Social apps)."
              )}
            </p>
          )}
          <p className="hint">
            Facebook and Instagram connect together: you sign in with Facebook, then pick your Pages and linked Instagram professional
            accounts. Connecting an account again renews its sign-in and keeps its posts and sets.
          </p>
          <p className="hint">
            X charges for reading mentions, replies and DMs, so its inbox stays off until you allow it, with a monthly limit you set, once the account is connected.
          </p>
        </>
      ) : step === "mastodon" ? (
        <form onSubmit={onConnectMastodon} className="grid gap-4">
          <div className="grid gap-1.5">
            <label htmlFor="mastodon-server" className="label">
              Your Mastodon server
            </label>
            <input
              ref={serverRef}
              id="mastodon-server"
              required
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="mastodon.social"
              className="field"
              value={server}
              onChange={(e) => setServer(e.target.value)}
              aria-describedby="mastodon-note"
            />
          </div>
          <p id="mastodon-note" className="hint">
            Type the server your account is on, like mastodon.social. You sign in there and allow SocialReins to post for you. Your password
            never comes here. Mastodon accounts on other servers can be added the same way.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn btn-primary btn-sm">
              Continue to Mastodon
            </button>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => go("choose")}>
              Back
            </button>
          </div>
        </form>
      ) : step === "telegram" ? (
        <form onSubmit={onConnectTelegram} className="grid gap-4">
          <p id="telegram-note" className="hint">
            Telegram posts go out through your own bot. Make a bot with @BotFather in Telegram (
            <a href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer" className="underline decoration-2 underline-offset-4">
              open @BotFather
            </a>
            ) and copy its token. Add the bot to your channel as an administrator that can post messages. Then paste the token and the
            channel&apos;s @username or numeric id here.
          </p>
          <div className="grid gap-1.5">
            <label htmlFor="telegram-bot-token" className="label">
              Bot token
            </label>
            <input
              ref={tokenRef}
              id="telegram-bot-token"
              type="password"
              required
              autoComplete="off"
              className="field"
              value={botToken}
              onChange={(e) => setBotToken(e.target.value)}
              aria-invalid={(problem !== null && telegramTokenCodes.includes(problem)) || undefined}
              aria-describedby="telegram-note"
            />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="telegram-chat" className="label">
              Channel or group
            </label>
            <input
              id="telegram-chat"
              required
              autoComplete="off"
              spellCheck={false}
              placeholder="@mychannel or -1001234567890"
              className="field"
              value={chat}
              onChange={(e) => setChat(e.target.value)}
              aria-invalid={(problem !== null && telegramChatCodes.includes(problem)) || undefined}
              aria-describedby="telegram-chat-note"
            />
          </div>
          <p id="telegram-chat-note" className="hint">
            A private channel or group has no @username, so use its numeric id. Connecting a chat again with a new token keeps its posts and
            sets.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy !== null}>
              {busy ? "Connecting..." : "Connect Telegram"}
            </button>
            <button type="button" className="btn btn-quiet btn-sm" disabled={busy !== null} onClick={() => go("choose")}>
              Back
            </button>
          </div>
          <Status problem={problem} done={done} overrides={{ ...connectMessages, ...telegramMessages }} />
        </form>
      ) : (
        <form onSubmit={onConnect} className="grid gap-4">
          <div className="grid gap-1.5">
            <label htmlFor="bluesky-handle" className="label">
              Bluesky handle
            </label>
            <input
              ref={handleRef}
              id="bluesky-handle"
              required
              autoComplete="off"
              spellCheck={false}
              placeholder="alice.bsky.social"
              className="field"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              aria-invalid={problem === "invalid_handle" || undefined}
            />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="bluesky-app-password" className="label">
              App password
            </label>
            <input
              id="bluesky-app-password"
              type="password"
              required
              autoComplete="off"
              className="field"
              value={appPassword}
              onChange={(e) => setAppPassword(e.target.value)}
              aria-invalid={problem === "invalid_credentials" || undefined}
              aria-describedby="bluesky-app-password-note"
            />
          </div>
          <p id="bluesky-app-password-note" className="hint">
            Use an app password, not your main one:{" "}
            <a href="https://bsky.app/settings/app-passwords" target="_blank" rel="noopener noreferrer" className="underline decoration-2 underline-offset-4">
              make one in Bluesky
            </a>
            . Tick &quot;Allow access to your direct messages&quot; so the inbox can read and send DMs.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy !== null}>
              {busy ? "Connecting..." : "Connect Bluesky"}
            </button>
            <button type="button" className="btn btn-quiet btn-sm" disabled={busy !== null} onClick={() => go("choose")}>
              Back
            </button>
          </div>
          <Status problem={problem} done={done} overrides={connectMessages} />
        </form>
      )}
    </Modal>
  );
}
