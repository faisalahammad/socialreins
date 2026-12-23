"use client";

import { createContext, Suspense, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { TeamCode, TeamLink as Link, usePagePath } from "@/components/team-link";
import { usePathname, useRouter } from "next/navigation";
import { getMe, getTabTeam, setTabTeam, termsGate, type Failure, type MeResult, type Team, type User } from "@/lib/auth";
import { takeInvitation } from "@/lib/pending-invite";
import { loadBilling, type Billing } from "@/lib/billing";
import { tabAt, teamMenus, visibleTabs, type TeamMenuId } from "@/lib/team-menus";
import { isTeamSegment, MY_TEAM, splitTeamPath, teamPath, teamSegment } from "@/lib/team-path";
import { Account } from "@/components/account";
import { LogoMark } from "@/components/logo";
import { TitleSlot } from "@/components/page-title";
import { PasskeyPrompt } from "@/components/passkey-prompt";
import { InstallApp } from "@/components/install-item";
import { SidebarLinks } from "@/components/sidebar-links";
import { NoticeHost } from "@/components/notices";
import { TopBar } from "@/components/top-bar";
import { ShortcutsProvider } from "@/components/shortcuts";
import { AttentionProvider, useAttention } from "@/components/attention";
import { commentsWaiting, messagesWaiting } from "@/lib/attention";
import { Icon, type IconName } from "@/components/ui";
import { SetupBanner } from "@/components/admin-setup";
import { AdminBar } from "@/components/admin-bar";

type Session = { user: User; setUser: (u: User) => void; setTeam: (t: Team) => void; refresh: () => Promise<void> };
const SessionContext = createContext<Session | null>(null);

// The signed-in user, checked once by the shell. Only for components rendered inside the shell.
export function useSession() {
  const s = useContext(SessionContext);
  if (!s) throw new Error("useSession needs AppShell");
  return s;
}

// The current team's billing, read once by the shell for the top bar's plan line, the account menu and the Billing
// page. `null` until it arrives, and while another team is being switched to.
type TeamBilling = Billing | Failure;
const BillingContext = createContext<{ team: string; value: TeamBilling } | null>(null);
export function useTeamBilling(): TeamBilling | null {
  const read = useContext(BillingContext);
  const team = useSession().user.current_team.id;
  return read && read.team === team ? read.value : null;
}

// Whether this server charges for plans. True until brain says billing is off, and when it cannot be read, so a paying team never
// loses the way to its plan.
export function useCharges(): boolean {
  const billing = useTeamBilling();
  return !(billing !== null && typeof billing === "object" && billing.enabled === false);
}

// set: the set picked in the top bar changes what this page shows, so the top bar offers the switcher there.
// manage: only owners and admins see the link.
// count: the number of comments waiting shows on the entry, unless the team switched counts off.
// also: other pages the item holds as its own (Testimonials is a tab of Comments).
// menu: one of the team's menus (lib/team-menus.ts). The item holds every page of that menu, links to the first one the role sees,
// and is left out when the role sees none.
// keywords: other names the search box finds the page by.
export type NavItem = { href: string; label: string; icon: IconName; set?: true; manage?: true; count?: "comments" | "messages"; also?: string[]; exact?: true; menu?: TeamMenuId; keywords?: string };
type NavGroup = { label: string; items: NavItem[] };
// A team menu's entry: its name and keywords come from the menu, so the sidebar and the search box say the same.
const menuItem = (id: TeamMenuId, icon: IconName): NavItem => ({ href: teamMenus[id].tabs[0].href, label: teamMenus[id].label, icon, menu: id, keywords: teamMenus[id].keywords });
const nav: NavGroup[] = [
  { label: "", items: [{ href: "/home", label: "Home", icon: "home", set: true }] },
  {
    label: "Publish",
    items: [
      { href: "/posts", label: "Posts", icon: "compose", set: true },
      { href: "/connections", label: "Accounts", icon: "accounts", set: true, keywords: "connections networks profiles connect" },
      // Time slots (the queue) is a tab of Calendar, Feeds one of Library (components/page-tabs.tsx).
      { href: "/calendar", label: "Calendar", icon: "posts", set: true },
      { href: "/lists", label: "Lists", icon: "lists", set: true },
      { href: "/library", label: "Library", icon: "library" },
      { href: "/analytics", label: "Analytics", icon: "chart", set: true },
    ],
  },
  {
    label: "Engage",
    items: [
      { href: "/inbox", label: "Inbox", icon: "inbox", set: true, count: "messages" },
      { href: "/automations", label: "Automations", icon: "automations", set: true },
      { href: "/comments", label: "Comments", icon: "comment", set: true, count: "comments", also: ["/testimonials"] },
    ],
  },
  {
    label: "Workspace",
    items: [
      { href: "/sets", label: "Sets", icon: "sets" },
      // Each menu has its own sub-menu of its own pages (components/team-tabs.tsx). Accounts, above, has none.
      menuItem("team", "team"),
      menuItem("publishing", "sliders"),
      menuItem("developers", "terminal"),
    ],
  },
  // The pages used less often, at the bottom of the sidebar under their own heading, so they need no menu.
  {
    label: "More",
    items: [
      { href: "/tasks", label: "Tasks", icon: "check" },
      { href: "/bio", label: "Link in bio", icon: "share", set: true },
      { href: "/contacts", label: "Contacts", icon: "user", set: true },
      { href: "/broadcasts", label: "Broadcasts", icon: "send" },
      { href: "/newsletters", label: "Newsletters", icon: "mention", manage: true },
    ],
  },
];
// The admin console at /admin, for site admins only; it has its own nav and colours.
// Every item has its own icon, so the sidebar and the command palette tell the pages apart (tests/unit/admin-shell.test.tsx).
export const adminNav: NavGroup[] = [
  {
    label: "",
    items: [
      { href: "/admin", label: "Overview", icon: "home" },
      { href: "/admin/users", label: "Users", icon: "user" },
      { href: "/admin/teams", label: "Teams", icon: "team" },
      { href: "/admin/failed-posts", label: "Failed posts", icon: "posts" },
      { href: "/admin/waitlist", label: "Waitlist", icon: "clock" },
      { href: "/admin/reports", label: "Page reports", icon: "flag" },
      // Social apps lives under /admin/settings too, so this one is active on its own address only.
      { href: "/admin/settings", label: "Sign-up settings", icon: "follower", exact: true },
      { href: "/admin/settings/apps", label: "Social apps", icon: "accounts" },
      { href: "/admin/settings/email", label: "Email", icon: "mail" },
      { href: "/admin/settings/storage", label: "Media storage", icon: "database" },
      { href: "/admin/settings/ai", label: "AI", icon: "sparkle" },
      { href: "/admin/settings/billing", label: "Billing", icon: "card" },
      { href: "/admin/settings/site", label: "Spam protection", icon: "admin" },
      { href: "/admin/settings/server", label: "Server", icon: "sliders", keywords: "terms privacy policy tos legal retention inbox keep delete storage upload size video limit" },
      { href: "/admin/settings/monitoring", label: "Error tracking and updates", icon: "warning", keywords: "sentry dsn errors crashes monitoring updates release version" },
      { href: "/admin/settings/diagnostics", label: "Check my setup", icon: "pulse", keywords: "diagnostics health check test setup problems troubleshoot webhook clock backup scheduler database" },
      { href: "/admin/admins", label: "Admins", icon: "key" },
    ],
  },
];

// Sidebar preferences in localStorage. The server snapshot is null, so hydration matches and the stored value applies right after.
const listeners = new Set<() => void>();
function subscribe(f: () => void) {
  listeners.add(f);
  window.addEventListener("storage", f);
  return () => {
    listeners.delete(f);
    window.removeEventListener("storage", f);
  };
}
export function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function useStored(key: string) {
  return useSyncExternalStore(subscribe, () => read(key), () => null);
}
export function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
  listeners.forEach((f) => f());
}

// The set picked in the top bar, per team on this device; "" only until the top bar picks the Default set.
export function useCurrentSet(): [string, (id: string) => void] {
  const team = useSession().user.current_team.id;
  const key = `current-set:${team}`;
  return [useStored(key) ?? "", (id) => store(key, id)];
}

// Marks <html> while an app shell is showing, so the dark page background stays off the landing and sign-in pages.
// Counted, since Next can keep the app and admin shells both mounted; hiding one runs its cleanup.
let shells = 0;
function useAppMark() {
  useEffect(() => {
    shells++;
    document.documentElement.dataset.app = "";
    return () => {
      if (--shells === 0) delete document.documentElement.dataset.app;
    };
  }, []);
}

// The session cookie is on the API host, invisible to Next server code, so the check runs here, once for every app page.
export function AppShell({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const router = useRouter();
  const [me, setMe] = useState<MeResult | null>(null);
  const [open, setOpen] = useState(false);
  const [titleSlot, setTitleSlot] = useState<HTMLElement | null>(null);
  // The plan of the team in the session, for the top bar. One read a session, and a new one when the team changes.
  const [billing, setBilling] = useState<{ team: string; value: TeamBilling } | null>(null);
  const billingTeam = typeof me === "object" && me ? me.user.current_team.id : null;
  useEffect(() => {
    if (!billingTeam) return;
    let live = true;
    loadBilling().then((value) => live && setBilling({ team: billingTeam, value }));
    return () => {
      live = false;
    };
  }, [billingTeam]);
  const menuRef = useRef<HTMLButtonElement>(null);
  // The icon rail applies from md up; small screens keep the menu button.
  const collapsed = useStored("sidebar-collapsed") === "1";
  useAppMark();

  // The team in the address (its slug or its code): undefined until read, null on a page outside /t/ (profile, /admin).
  const [urlTeam, setUrlTeam] = useState<string | null | undefined>(undefined);
  // The address the team had until a moment ago, while the address bar catches up with a new one.
  const [oldSegment, setOldSegment] = useState<string | null>(null);
  // The team whose session is loaded, for the effect below; kept in step after every render.
  const loaded = useRef<Team | null>(null);
  useEffect(() => {
    loaded.current = typeof me === "object" && me ? me.user.current_team : null;
  }, [me]);

  useEffect(() => {
    if (urlTeam === undefined) return;
    let live = true;
    // The address names the team and every call carries it. A page outside /t/ (profile, /admin) keeps the team this tab
    // is on. "_" names none: brain answers with the account's current team.
    // This also runs when Next shows a kept shell again (Back), so the tab's team and the sign-in are checked afresh.
    // Calls carry the permanent code once the team is known, so a new slug mid-session can't break them.
    const known = loaded.current;
    if (urlTeam === null) setTabTeam(known?.code ?? getTabTeam());
    else setTabTeam(urlTeam === MY_TEAM ? null : known && isTeamSegment(known, urlTeam) ? known.code : urlTeam);
    getMe().then((r) => {
      if (!live) return;
      if (r === "signed_out") return router.replace("/login");
      if (typeof r !== "object") return setMe(r);
      // The Terms come before the app: whoever has not accepted them is sent to /welcome/terms, which
      // brings them back to the page they asked for. This is the one gate, so every app page has it;
      // the marketing pages, docs and /p/ are outside this shell and stay open.
      const gate = termsGate(r.user, location.pathname + location.search + location.hash);
      if (gate) return router.replace(gate);
      // brain refuses admin calls from anyone else; this only spares them a page of errors.
      if (admin && !r.user.is_admin) return router.replace(teamPath(MY_TEAM, "/home"));
      // Where every sign-in ends: whoever came from a team invitation goes back to it.
      const invitation = urlTeam === MY_TEAM && splitTeamPath(location.pathname)[1] === "/home" ? takeInvitation() : null;
      if (invitation) return router.replace(invitation);
      const team = r.user.current_team;
      setTabTeam(team.code);
      setMe(r);
      setOldSegment(null);
      const address = teamPath(teamSegment(team), splitTeamPath(location.pathname)[1]) + location.search + location.hash;
      // An old address (/posts, sent here as /t/_/posts): show the team's real one, keeping the query and the hash.
      if (urlTeam === MY_TEAM) router.replace(address);
      // The code of a team that has its own address: the same page, so only the address bar changes.
      else if (urlTeam === team.code && team.slug) window.history.replaceState(null, "", address);
    });
    return () => {
      live = false;
    };
  }, [urlTeam, router, admin]);

  const user = typeof me === "object" && me ? me.user : null;
  // The set picked in the top bar (see useCurrentSet): what the header and sidebar count follows it.
  const pickedSet = useStored(`current-set:${user?.current_team.id ?? ""}`) ?? "";
  const member = !user || user.current_team.role === "member";
  const allowed = (i: NavItem) => !i.manage || !member;
  const role = user?.current_team.role ?? "member";
  // A team menu links to its first page the role can open, and is left out when there is none.
  const forRole = (i: NavItem): NavItem[] => {
    if (!i.menu) return [i];
    const first = visibleTabs(teamMenus[i.menu], role)[0];
    return first ? [{ ...i, href: first.href }] : [];
  };
  const groups = admin ? adminNav : nav.map((g) => ({ ...g, items: g.items.filter(allowed).flatMap(forRole) }));
  const session: Session | null = user && {
    user,
    setUser: (u) => setMe({ user: u }),
    // After a switch, a new team, a rename or a new address. A new team's address replaces the old one, on the
    // same section: the rest of the address (a post id) belongs to the team being left.
    setTeam: (t) => {
      setTabTeam(t.code);
      setMe({ user: { ...user, current_team: t } });
      const part = teamSegment(t);
      if (!urlTeam || urlTeam === part) return;
      if (t.id !== user.current_team.id) return router.push(teamPath(part, `/${location.pathname.split("/")[3] ?? "home"}`));
      // The same team under a new address: the page stays, the address bar moves.
      setOldSegment(urlTeam);
      window.history.replaceState(null, "", teamPath(part, splitTeamPath(location.pathname)[1]) + location.search + location.hash);
    },
    refresh: async () => {
      const r = await getMe();
      if (r === "signed_out") router.replace("/login");
      else setMe(r);
    },
  };

  function closeMenu() {
    flushSync(() => setOpen(false));
    menuRef.current?.focus();
  }

  const waiting = (
      <div aria-busy="true" className="grid gap-6">
        <p role="status" className="sr-only">
          Loading...
        </p>
        <div className="h-64 rounded-2xl bg-ink/5 motion-safe:animate-pulse" />
        <div className="h-24 rounded-2xl bg-ink/5 motion-safe:animate-pulse" />
      </div>
  );

  const content =
    me === "error" ? (
      <p role="alert" className="waitlist-error">
        Sign-in couldn&apos;t be checked. Reload to try again.
      </p>
    ) : me === "not_found" ? (
      // A team the user is not in and a code no team has look the same, here and in brain.
      <div className="grid gap-3">
        <h1 className="font-display text-3xl font-bold tracking-tight">Page not found</h1>
        <p className="text-ink-soft">This address doesn&apos;t lead to a team you belong to.</p>
        <Link href="/home" className="btn btn-primary justify-self-start">
          Go to your team
        </Link>
      </div>
    ) : session ? (
      // A new current team remounts the page, so it loads that team's data.
      <Suspense fallback={waiting}>
        <OnTeam key={session.user.current_team.id} team={session.user.current_team} old={oldSegment} fallback={waiting}>
          {children}
        </OnTeam>
      </Suspense>
    ) : (
      waiting
    );

  return (
    <SessionContext.Provider value={session}>
      <BillingContext.Provider value={billing}>
      <AttentionProvider team={user && !admin ? user.current_team.id : null} setId={pickedSet || undefined}>
      <TeamCode.Provider value={user ? teamSegment(user.current_team) : MY_TEAM}>
      <ShortcutsProvider>
      <Suspense fallback={null}>
        <TeamInAddress onCode={setUrlTeam} />
      </Suspense>
      {/* The admin console's warning bar sits above the sidebar and the page; --admin-bar is its height (0 in the app). */}
      {admin && <AdminBar />}
      <div className={`app-root ${admin ? "admin-root" : ""} min-h-dvh pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] md:grid ${collapsed ? "md:grid-cols-[4rem_minmax(0,1fr)]" : "md:grid-cols-[15rem_minmax(0,1fr)]"}`}>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-40 focus:rounded-full focus:bg-paper focus:px-4 focus:py-2 focus:font-bold">
          Skip to content
        </a>
        <aside
          className="sticky top-[var(--admin-bar,0px)] z-10 max-h-[calc(100dvh-var(--admin-bar,0px))] border-b pt-[env(safe-area-inset-top)] border-[var(--line)] bg-[var(--side)] md:h-[calc(100dvh-var(--admin-bar,0px))] md:border-r md:border-b-0"
          onKeyDown={(e) => {
            if (e.key === "Escape" && open) closeMenu();
          }}
        >
          <div className="flex h-full max-h-[calc(100dvh-var(--admin-bar,0px))] flex-col">
            <div
              className={`flex items-center justify-between gap-3 px-2.5 py-2 md:min-h-12 md:pt-3 md:pb-1 ${collapsed ? "md:justify-center md:px-0" : ""}`}
            >
              {/* The logo: mark and name, or only the mark on the icon rail. The team switcher is in the top bar. */}
              <Link
                href={admin ? "/admin" : "/home"}
                className="flex items-center gap-2 px-1.5 font-display text-base font-bold tracking-tight"
                onClick={() => setOpen(false)}
              >
                <LogoMark className="size-7" />
                <span className={collapsed ? "md:sr-only" : ""}>SocialReins</span>
                {admin && <span className={`badge bg-signal-deep text-paper ${collapsed ? "md:sr-only" : ""}`}>Admin</span>}
              </Link>
              <button
                ref={menuRef}
                type="button"
                className="icon-btn md:hidden"
                aria-expanded={open}
                aria-controls="app-menu"
                aria-label="Menu"
                onClick={() => setOpen(!open)}
              >
                <Icon name={open ? "close" : "menu"} />
              </button>
            </div>
            <div
              id="app-menu"
              // Following a link (the nav or the account menu) closes the menu on small screens.
              onClick={(e) => (e.target as Element).closest("a") && setOpen(false)}
              className={`${open ? "flex" : "hidden"} min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-2.5 pb-3 md:pt-3 md:flex`}
            >
              <nav aria-label="App">
                <Suspense fallback={<NavGroups path="" groups={groups} collapsed={collapsed} />}>
                  <CurrentNavGroups groups={groups} collapsed={collapsed} />
                </Suspense>
              </nav>
              {/* minmax(0,1fr): a long name or email truncates instead of widening the sidebar. */}
              {/* Sticky: the install offer, the two links and the account stay in reach when the nav is taller than a phone's screen. */}
              <div className="sticky bottom-0 -mb-3 mt-auto grid grid-cols-[minmax(0,1fr)] gap-2 bg-[var(--side)] pt-2 pb-3">
                <InstallApp collapsed={collapsed} />
                {/* Under Install app, above the account: the admin console (or the way back to the app) for an admin, and the landing page. */}
                <SidebarLinks collapsed={collapsed} admin={admin} isAdmin={user?.is_admin === true} />
                {session ? <Account collapsed={collapsed} /> : <div className="h-10 rounded-md bg-ink/5 motion-safe:animate-pulse" />}
              </div>
            </div>
          </div>
        </aside>
        {/* The passkey prompt belongs to the app; admins see it there. */}
        {session && !admin && (
          <Suspense fallback={null}>
            <PasskeyPrompt />
          </Suspense>
        )}
        <div className="flex min-w-0 flex-col">
          <TopBar
            session={session !== null}
            admin={admin}
            pages={groups.flatMap((g) => g.items)}
            collapsed={collapsed}
            onToggle={() => store("sidebar-collapsed", collapsed ? "0" : "1")}
            titleRef={setTitleSlot}
          />
          <main id="main" tabIndex={-1} className="app-main mx-auto w-full max-w-7xl px-4 py-6 focus:outline-none sm:px-8 md:py-8">
            {typeof me === "object" && me?.user.is_admin === true && !admin && <SetupBanner />}
            <TitleSlot.Provider value={titleSlot}>{content}</TitleSlot.Provider>
          </main>
        </div>
        <NoticeHost />
      </div>
      </ShortcutsProvider>
      </TeamCode.Provider>
      </AttentionProvider>
      </BillingContext.Provider>
    </SessionContext.Provider>
  );
}

// The page, once the address and the loaded team agree. Read from the address in the same render as the page,
// so a page never mounts under another team (mid-switch, or Back to another team); it waits for its own.
function OnTeam({ team, old, fallback, children }: { team: Team; old: string | null; fallback: ReactNode; children: ReactNode }) {
  const inAddress = splitTeamPath(usePathname())[0];
  return inAddress === null || inAddress === old || isTeamSegment(team, inAddress) ? <div>{children}</div> : fallback;
}

// Reads the team (slug or code) from the address. On its own under Suspense: usePathname waits for the request on /t/[team] pages.
function TeamInAddress({ onCode }: { onCode: (code: string | null) => void }) {
  const code = splitTeamPath(usePathname())[0];
  useEffect(() => onCode(code), [code, onCode]);
  return null;
}

function CurrentNavGroups(props: { groups: NavGroup[]; collapsed: boolean }) {
  return <NavGroups path={usePagePath()} {...props} />;
}

function NavGroups({ path, groups, collapsed }: { path: string; groups: NavGroup[]; collapsed: boolean }) {
  return (
    <div className={`grid gap-4 ${collapsed ? "md:gap-2" : ""}`}>
      {groups.map((group, i) => (
        <NavSection key={group.label || group.items[0].label} path={path} group={group} collapsed={collapsed} first={i === 0} />
      ))}
    </div>
  );
}

// Hash links point into a page another link already marks as current.
// Home (/home) and the admin Overview (/admin) match only themselves, or they would hold every page.
export const isActive = (path: string, href: string) =>
  !href.includes("#") && (path === href || (href !== "/home" && href !== "/admin" && path.startsWith(`${href}/`)));

function NavSection({ path, group, collapsed, first }: { path: string; group: NavGroup; collapsed: boolean; first: boolean }) {
  const key = `sidebar-group:${group.label}`;
  const chosen = useStored(key);
  // The group holding the current page always stays open.
  const holdsPage = group.items.some((item) => current(path, item));
  // A labelled group starts closed until the person opens it, and their choice is remembered; the group with the
  // page in it stays open while they are there. A group without a label (Home) has no heading and is always open.
  const open = holdsPage || chosen === "open" || !group.label;
  const id = `nav-${(group.label || group.items[0].label).toLowerCase().replaceAll(" ", "-")}`;
  // The comments waiting, from the shell's one read, unless the team switched the counts off. Nothing shows while it is on its way or failed.
  const attention = useAttention();
  // The prerendered menu has no session yet, so this reads it without insisting on one.
  const countsOn = useContext(SessionContext)?.user.current_team.nav_counts !== false;

  return (
    <div className={collapsed && !first ? "md:border-t md:border-[var(--line)] md:pt-2" : ""}>
      {group.label && (
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-disabled={holdsPage || undefined}
        className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1 text-xs font-semibold tracking-wide text-[var(--faint)] ${
          holdsPage ? "cursor-default" : "hover:text-ink"
        } ${collapsed ? "md:hidden" : ""}`}
        onClick={() => !holdsPage && store(key, open ? "closed" : "open")}
      >
        {group.label}
        {!holdsPage && <Icon name="down" className={`size-3.5 transition-transform ${open ? "" : "-rotate-90"}`} />}
      </button>
      )}
      {/* The rail shows every group, since its headings are hidden. */}
      <ul id={id} className={`mt-1 gap-0.5 ${open ? "grid" : "hidden"} ${collapsed ? "md:mt-0 md:grid" : ""}`}>
        {group.items.map((item) => {
          const active = current(path, item);
          const waiting = item.count && countsOn && attention ? attention[item.count] : 0;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                aria-describedby={waiting > 0 ? `${id}-${item.count}` : undefined}
                data-tip={collapsed ? item.label : undefined}
                className={`app-nav-link flex h-8 items-center gap-2.5 rounded-md px-2.5 font-medium ${collapsed ? "md:justify-center" : ""} ${
                  active ? "" : "text-[var(--nav)] hover:bg-ink/[0.05] hover:text-ink"
                }`}
              >
                <span className="relative grid">
                  <Icon name={item.icon} className={`size-[1.125rem] ${active ? "" : "text-[var(--faint)]"}`} />
                  {/* The rail has no room for a number: a dot on the icon says there is something. */}
                  {waiting > 0 && collapsed && <span aria-hidden="true" className="absolute -right-1 -top-1 hidden size-2 rounded-full bg-signal md:block" />}
                </span>
                <span className={collapsed ? "md:sr-only" : ""}>{item.label}</span>
                {waiting > 0 && (
                  <span aria-hidden="true" className={`ml-auto min-w-5 rounded-full bg-ink/10 px-1.5 text-center text-xs font-semibold tabular-nums ${collapsed ? "md:hidden" : ""}`}>
                    {waiting > 99 ? "99+" : waiting}
                  </span>
                )}
              </Link>
              {/* The link's description, outside it so the name stays "Comments". */}
              {waiting > 0 && (
                <span id={`${id}-${item.count}`} className="sr-only">
                  {item.count === "messages" ? messagesWaiting(waiting) : commentsWaiting(waiting)}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// A sidebar item is current when its page is.
const current = (path: string, item: NavItem) =>
  item.menu ? tabAt(path)?.menu.id === item.menu : item.exact ? path === item.href : isActive(path, item.href) || !!item.also?.some((href) => isActive(path, href));

function MoreMenu({ item, menu, path, active, collapsed }: { item: NavItem; menu: NavItem[]; path: string; active: boolean; collapsed: boolean }) {
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = "more-menu";
  return (
    <li>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        data-tip={collapsed ? item.label : undefined}
        className={`app-nav-link flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 font-medium ${collapsed ? "md:justify-center" : ""} ${
          active ? "" : "text-[var(--nav)] hover:bg-ink/[0.05] hover:text-ink"
        }`}
        // Marked like a current link while one of its pages is open.
        data-current={active || undefined}
      >
        <Icon name={item.icon} className={`size-[1.125rem] ${active ? "" : "text-[var(--faint)]"}`} />
        <span className={collapsed ? "md:sr-only" : ""}>{item.label}</span>
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        onToggle={(e) => {
          if ((e.nativeEvent as ToggleEvent).newState !== "open") return;
          const r = button.current!.getBoundingClientRect();
          const p = panel.current!;
          const wide = innerWidth >= 768;
          // Beside the sidebar from md up, kept on screen; under the button on a phone.
          p.style.left = `${wide ? r.right + 6 : Math.max(8, r.left)}px`;
          p.style.top = `${Math.max(8, Math.min(wide ? r.top : r.bottom + 4, innerHeight - p.offsetHeight - 8))}px`;
        }}
        // Following a link closes the menu.
        onClick={(e) => (e.target as Element).closest("a") && panel.current?.hidePopover()}
        className="app-root fixed m-0 w-56 max-w-[calc(100vw-1rem)] rounded-lg bg-paper p-1.5 text-sm shadow-[0_0_0_1px_var(--line),0_10px_30px_rgb(0_0_0/0.12)] [inset:auto]"
      >
        <ul aria-label={item.label} className="grid gap-0.5">
          {menu.map((m) => {
            const on = isActive(path, m.href);
            return (
              <li key={m.href}>
                <Link
                  href={m.href}
                  aria-current={on ? "page" : undefined}
                  className={`flex h-9 items-center gap-2.5 rounded-md px-2.5 font-medium hover:bg-ink/[0.05] ${on ? "text-ink" : "text-[var(--nav)]"}`}
                >
                  <Icon name={m.icon} className="size-4 text-[var(--faint)]" />
                  {m.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </li>
  );
}
