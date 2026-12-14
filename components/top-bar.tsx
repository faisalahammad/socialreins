"use client";

import { Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { TeamLink as Link, usePagePath } from "@/components/team-link";
import type { Failure, Team } from "@/lib/auth";
import { listSets, type SocialSet } from "@/lib/sets";
import { createTeam, listTeams, switchTeam } from "@/lib/teams";
import { isActive, useCurrentSet, useSession, useTeamBilling, type NavItem } from "@/components/app-shell";
import { canUpgrade, planLabel } from "@/lib/billing";
import { UpgradeDialog } from "@/components/upgrade-dialog";
import { Icon } from "@/components/ui";
import { isFailure, problemText, roleName, Status, useAction } from "@/components/team-ui";
import { SlugField, slugOk, useSlugCheck } from "@/components/slug-field";
import { teamSegment } from "@/lib/team-path";
import { CommandPalette, useStatusUrl } from "@/components/command-palette";
import { AttentionBadge } from "@/components/attention";
import { useShortcuts } from "@/components/shortcuts";

const crumb = "flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1 font-bold hover:bg-ink/[0.045]";
const tool = "hidden size-8 place-items-center rounded-md text-ink-soft hover:bg-ink/[0.045] hover:text-ink sm:grid";
const item = "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-ink/[0.045]";

// Above every app page: the sidebar toggle, the team switcher, then where you are as Set / page. On the right: Search,
// then Docs, Help and (when STATUS_URL is set) System status, which on a phone are in the account menu instead.
// The set is a filter, so it shows only on the pages it filters.
export function TopBar({ session, admin, pages, collapsed, onToggle, titleRef }: { session: boolean; admin: boolean; pages: NavItem[]; collapsed: boolean; onToggle: () => void; titleRef: (el: HTMLElement | null) => void }) {
  const status = useStatusUrl();
  return (
    <header className="flex h-12 items-center gap-1 border-b border-[var(--line)] bg-paper px-3 text-sm sm:px-6 md:sticky md:top-[var(--admin-bar,0px)] md:z-[5]">
      <button
        type="button"
        className="mr-1 hidden size-8 place-items-center rounded-md text-ink-soft hover:bg-ink/[0.045] hover:text-ink md:grid"
        aria-expanded={!collapsed}
        aria-controls="app-menu"
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        onClick={onToggle}
      >
        <Icon name="sidebar" className="size-4" />
      </button>
      {session && !admin && (
        <>
          <TeamMenu />
          <span aria-hidden="true" className="text-[var(--line)]">/</span>
        </>
      )}
      {session && (
        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="flex min-w-0 items-center gap-0.5">
            {admin ? (
              <>
                <li className="min-w-0">
                  <Link href="/admin" className={crumb}>
                    Admin console
                  </Link>
                </li>
                <li aria-hidden="true" className="text-[var(--line)]">/</li>
              </>
            ) : (
              <Suspense fallback={null}>
                <TeamSets pages={pages} />
              </Suspense>
            )}
            {/* The page puts its own title here (PageTitle), so the bar names the page and the page does not repeat it. */}
            <li ref={titleRef} className="flex min-w-0 items-center gap-0.5" />
          </ol>
        </nav>
      )}
      {session && (
        <div className="ml-auto flex shrink-0 items-center gap-0.5 pl-1">
          {!admin && <AttentionBadge />}
          <CommandPalette pages={pages} admin={admin} />
          <KeyboardButton />
          <a href="/docs" target="_blank" rel="noopener" aria-label="Docs" title="Docs" className={tool}>
            <Icon name="book" className="size-4" />
          </a>
          <a href="/contact" target="_blank" rel="noopener" aria-label="Help" title="Help" className={tool}>
            <Icon name="help" className="size-4" />
          </a>
          {status && (
            <a href={status} target="_blank" rel="noopener" aria-label="System status" title="System status" className={tool}>
              <Icon name="pulse" className="size-4" />
            </a>
          )}
        </div>
      )}
    </header>
  );
}

// A button that opens a small panel under it (a native popover: Escape and clicking outside close it).
function Menu({ id, label, trigger, onOpen, children, className = crumb }: { id: string; label?: string; trigger: ReactNode; onOpen?: () => void; children: ReactNode; className?: string }) {
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  return (
    <>
      <button ref={button} type="button" popoverTarget={id} aria-label={label} className={className}>
        {trigger}
        <Icon name="down" className="size-3.5 shrink-0 text-[var(--faint)]" />
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        // Placed before it shows, so it never paints in the wrong spot.
        onBeforeToggle={(e) => {
          if ((e.nativeEvent as ToggleEvent).newState !== "open") return;
          const r = button.current!.getBoundingClientRect();
          panel.current!.style.top = `${r.bottom + 4}px`;
          panel.current!.style.left = `${Math.max(8, Math.min(r.left, innerWidth - 296))}px`;
          onOpen?.();
        }}
        className="app-root fixed m-0 w-72 max-w-[calc(100vw-1rem)] rounded-lg bg-paper p-1.5 text-sm shadow-[0_0_0_1px_var(--line),0_10px_30px_rgb(0_0_0/0.12)] [inset:auto]"
      >
        {children}
      </div>
    </>
  );
}

const hide = (id: string) => (document.getElementById(id) as HTMLElement | null)?.hidePopover();

// The team switcher, first in the top bar: the team's avatar and name. On a narrow screen the name is cut short
// before the set or the page title is (shrink-[99]), and the avatar always stays (min-w-16).
function TeamMenu() {
  const { user, setTeam } = useSession();
  const current = user.current_team;
  const billing = useTeamBilling();
  const [teams, setTeams] = useState<Team[] | Failure | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const slugState = useSlugCheck(slug);
  const nameRef = useRef<HTMLInputElement>(null);
  const newRef = useRef<HTMLButtonElement>(null);
  const { busy, problem, done, run } = useAction();

  // Focus follows the form: into the name field when it opens, back to "New team" when it closes.
  function openCreate(open: boolean) {
    flushSync(() => setCreating(open));
    (open ? nameRef : newRef).current?.focus();
  }

  function onSwitch(t: Team) {
    run("switch", () => switchTeam(t.id), (team) => {
      setTeam(team);
      return `Switched to ${team.name}.`;
    });
  }

  async function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await run("create", () => createTeam(name, slug), (team) => {
      setTeam(team);
      setTeams((ts) => (Array.isArray(ts) ? [...ts, team] : [team]));
      setCreating(false);
      setName("");
      setSlug("");
      return `Created ${team.name}. It is now your current team.`;
    });
  }

  return (
    <div className="flex min-w-0 shrink-[99] items-center gap-1">
      <Menu
        id="team-menu"
        className="flex min-w-16 items-center gap-2 rounded-md px-2 py-0.5 font-bold hover:bg-ink/[0.045]"
        onOpen={() => listTeams().then(setTeams)}
        trigger={
          <>
            {/* The team's mark stands beside both lines: the name, and the plan under it. */}
            <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-md bg-signal-deep text-xs font-bold text-paper sm:size-8 sm:text-sm">
              {current.name.charAt(0).toUpperCase()}
            </span>
            <span className="flex min-w-0 flex-col items-start text-left">
              {/* Named "Team: Acme" by its own text, so the name read out starts with what is on screen. */}
              <span className="max-w-40 min-w-0 truncate leading-5" title={current.name}>
                <span className="sr-only">Team: </span>
                {current.name}
              </span>
              <PlanLine />
            </span>
          </>
        }
      >
        <p className="px-2 pt-1 pb-1.5 text-xs text-ink-soft">
          Your teams
        </p>
        {isFailure(teams) && (
          <p role="alert" className="waitlist-error px-2">
            Your teams couldn&apos;t be loaded. {problemText(teams)}
          </p>
        )}
        {teams === null && <div className="mx-2 h-8 rounded-md bg-ink/5 motion-safe:animate-pulse" />}
        {Array.isArray(teams) && (
          <ul className="grid">
            {teams.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  className={item}
                  aria-current={t.id === current.id || undefined}
                  disabled={busy !== null || t.id === current.id}
                  onClick={() => onSwitch(t)}
                >
                  <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded bg-ink/10 text-[0.6875rem] font-bold">
                    {t.name.charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {t.name}
                    <span className="block truncate text-xs text-ink-soft">/t/{teamSegment(t)}</span>
                  </span>
                  <span className="text-xs text-ink-soft">{roleName[t.role]}</span>
                  {t.id === current.id && <Icon name="check" className="size-4 text-signal-deep" />}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="my-1.5 border-t border-[var(--line)]" />
        {creating ? (
          <form onSubmit={onCreate} className="grid gap-1.5 px-2 pb-1">
            <label htmlFor="new-team-name" className="label">
              New team name
            </label>
            <input
              ref={nameRef}
              id="new-team-name"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={problem === "invalid_name" || undefined}
              className="field"
            />
            <SlugField
              id="new-team-slug"
              label="Address (optional)"
              value={slug}
              onChange={setSlug}
              state={slugState}
              prefix="/t/"
              placeholder="automatic"
              suggestFrom={name}
              help="Left empty, the team gets a short code. You can pick or change it later."
            />
            <div className="flex gap-2">
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy !== null || (!!slug && !slugOk(slugState))}>
                {busy === "create" ? "Creating..." : "Create team"}
              </button>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => openCreate(false)}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button ref={newRef} type="button" className={item} onClick={() => openCreate(true)}>
            <Icon name="plus" className="size-4 text-ink-soft" />
            New team
          </button>
        )}
        <Link href="/team" className={item} onClick={() => hide("team-menu")}>
          <Icon name="team" className="size-4 text-ink-soft" />
          Manage team
        </Link>
        <div className="px-2">
          <Status problem={problem} done={done} />
        </div>
        {/* The plan, with the way to change it: nothing at all when billing is off, since there is no plan to buy. */}
        {planLabel(billing) !== null && (
          <p className="mt-1.5 flex items-center gap-1.5 border-t border-[var(--line)] px-2 pt-2 pb-1 text-xs text-ink-soft">
            {planLabel(billing)}
            {canUpgrade(billing, current.role) && (
              <>
                <span aria-hidden="true">·</span>
                <Link href="/billing" className="font-semibold text-signal-deep hover:underline" onClick={() => hide("team-menu")}>
                  Upgrade
                </Link>
              </>
            )}
          </p>
        )}
      </Menu>
      <TeamPlan />
    </div>
  );
}

// Under the team's name, inside the team button and level with the name, the team's mark spanning both lines. A phone has
// no room for it (the name truncates first), so the account menu says the plan there instead.
function PlanLine() {
  const label = planLabel(useTeamBilling());
  if (!label) return null;
  return (
    <span data-plan="" className="hidden max-w-40 truncate text-[0.6875rem] leading-4 font-normal text-ink-soft sm:block">
      {label}
    </span>
  );
}

// Beside the team button, for an owner who can buy a plan: a small Upgrade that opens the plan picker (a button cannot sit
// inside the team button).
function TeamPlan() {
  const { user } = useSession();
  const billing = useTeamBilling();
  const [open, setOpen] = useState(false);
  const upgrade = canUpgrade(billing, user.current_team.role);
  if (!upgrade && !open) return null;
  return (
    <div className="hidden min-w-0 items-center pr-1 text-xs leading-none sm:flex">
      {upgrade && (
        <button type="button" className="shrink-0 rounded font-semibold text-signal-deep hover:underline" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          Upgrade
        </button>
      )}
      {open && <UpgradeDialog onClose={() => setOpen(false)} />}
    </div>
  );
}

// Shown only on the pages the picked set filters (`set` in the shell's nav). Elsewhere it stays mounted but hidden,
// so the loaded sets and the current pick are ready when such a page opens.
// Keyed by team, so a team switch starts the set menu fresh instead of checking the new team's set against the old team's sets.
function TeamSets({ pages }: { pages: NavItem[] }) {
  const team = useSession().user.current_team.id;
  const path = usePagePath();
  const hidden = pages.find((p) => isActive(path, p.href))?.set ? "" : "hidden";
  return (
    <>
      <li className={`min-w-0 ${hidden}`}>
        <SetMenu key={team} path={path} />
      </li>
      <li aria-hidden="true" className={`text-[var(--line)] ${hidden}`}>/</li>
    </>
  );
}

function SetMenu({ path }: { path: string }) {
  const [current, setCurrent] = useCurrentSet();
  const [sets, setSets] = useState<SocialSet[] | Failure | null>(null);

  // One set at a time, like one team. Loaded again on each page change, so a set deleted on the Sets page drops out.
  useEffect(() => {
    let live = true;
    listSets().then((r) => live && setSets(r));
    return () => {
      live = false;
    };
  }, [path]);
  // No pick yet, or a set deleted elsewhere: the Default set.
  useEffect(() => {
    const fallback = Array.isArray(sets) && !sets.some((s) => s.id === current) && sets.find((s) => s.is_default);
    if (fallback) setCurrent(fallback.id);
  }, [current, sets, setCurrent]);

  const name = (Array.isArray(sets) && sets.find((s) => s.id === current)?.name) || "All sets";
  const pick = (id: string) => {
    setCurrent(id);
    hide("set-menu");
  };
  const option = (id: string, label: string) => (
    <li key={id}>
      <button type="button" className={item} aria-current={id === current || undefined} onClick={() => pick(id)}>
        <Icon name="sets" className="size-4 text-ink-soft" />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {id === current && <Icon name="check" className="size-4 text-signal-deep" />}
      </button>
    </li>
  );

  return (
    <Menu id="set-menu" label={`Set: ${name}`} onOpen={() => listSets().then(setSets)} trigger={<span className="max-w-24 truncate sm:max-w-48" title={name}>{name}</span>}>
      <p className="px-2 pt-1 pb-1.5 text-xs text-ink-soft">Work in one set at a time.</p>
      {isFailure(sets) && (
        <p role="alert" className="waitlist-error px-2">
          Sets couldn&apos;t be loaded. {problemText(sets)}
        </p>
      )}
      <ul className="grid">
        {Array.isArray(sets) && sets.map((s) => option(s.id, s.name))}
      </ul>
      <div className="my-1.5 border-t border-[var(--line)]" />
      <Link href="/sets" className={item} onClick={() => hide("set-menu")}>
        <Icon name="edit" className="size-4 text-ink-soft" />
        Manage sets
      </Link>
    </Menu>
  );
}

// Opens the keyboard help of the page on screen: its keys, then the ones that work everywhere. The ? key does the same.
function KeyboardButton() {
  const { show } = useShortcuts();
  return (
    <button type="button" aria-haspopup="dialog" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)" className={tool} onClick={(e) => { e.currentTarget.focus(); show(); }}>
      <Icon name="keyboard" className="size-4" />
    </button>
  );
}
