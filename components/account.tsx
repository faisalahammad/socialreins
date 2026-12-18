"use client";

import { useId, useRef, useState } from "react";
import { TeamLink as Link } from "@/components/team-link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "@/lib/auth";
import { useSession, useTeamBilling } from "@/components/app-shell";
import { planLabel } from "@/lib/billing";
import { teamRole } from "@/lib/teams";
import { useStatusUrl } from "@/components/command-palette";
import { Icon, type IconName } from "@/components/ui";
import { ThemeSwitch } from "@/components/theme";
import { AttentionLines } from "@/components/attention";
import { useShortcuts } from "@/components/shortcuts";

const item = "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-ink/[0.045]";

// The signed-in user at the foot of the sidebar: avatar, name and role in the current team. A click (or Enter, Space or an arrow key) opens the menu
// with the profile pages, keyboard shortcuts, the theme and Sign out (a native popover: Escape and clicking outside close it). The admin console
// link lives once in the sidebar foot, above this menu, not here.
export function Account({ collapsed }: { collapsed: boolean }) {
  const router = useRouter();
  const { user } = useSession();
  const { show: showShortcuts } = useShortcuts();
  const inAdmin = usePathname().startsWith("/admin");
  const [signOutFailed, setSignOutFailed] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // Next keeps a left layout mounted but hidden, so the admin and app shells can both be in the page.
  const id = useId();
  const name = user.name || user.email;
  const status = useStatusUrl();
  // A phone has no room for the plan beside the team's name in the top bar, so it is said here instead.
  const plan = planLabel(useTeamBilling());

  // Only what is personal: the team's plan is under Team, Plans.
  const links: { href: string; label: string; icon: IconName }[] = [
    { href: "/profile", label: "Profile", icon: "user" },
    { href: "/security", label: "Sign-in and security", icon: "security" },
    { href: "/security#passkeys", label: "Passkeys", icon: "fingerprint" },
  ];

  return (
    <div
      className="border-t border-[var(--line)] pt-2"
      // Escape closes only this menu, not the mobile menu around it.
      onKeyDown={(e) => open && e.key === "Escape" && e.stopPropagation()}
    >
      <button
        ref={button}
        type="button"
        data-account
        aria-expanded={open}
        aria-controls={id}
        aria-label={collapsed ? `Account: ${name}` : undefined}
        title={collapsed ? name : undefined}
        className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-ink/[0.045] ${collapsed ? "md:justify-center md:px-0" : ""}`}
        // The browser toggles the menu on a click, Enter or Space, never on hover. An arrow key opens it on the first item.
        popoverTarget={id}
        onKeyDown={(e) => {
          if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
          e.preventDefault();
          panel.current?.showPopover();
          panel.current?.querySelector("a")?.focus();
        }}
      >
        <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-signal-deep text-xs font-semibold text-paper">
          {[...name][0].toUpperCase()}
        </span>
        <span className={`grid min-w-0 flex-1 leading-tight ${collapsed ? "md:sr-only" : ""}`}>
          <span className="truncate font-medium">{name}</span>
          <span className="truncate text-xs text-[var(--faint)]">{teamRole(user.current_team.role)}</span>
        </span>
        <Icon name="down" className={`size-3.5 rotate-180 text-[var(--faint)] ${collapsed ? "md:hidden" : ""}`} />
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        // Placed before it shows: above the button, or beside it on the icon rail.
        onBeforeToggle={(e) => {
          const opening = (e.nativeEvent as ToggleEvent).newState === "open";
          setOpen(opening);
          // Closing with focus inside (Escape) hands focus back to the button.
          if (!opening) return void (panel.current!.contains(document.activeElement) && button.current?.focus());
          const r = button.current!.getBoundingClientRect();
          const rail = r.width < 80;
          const s = panel.current!.style;
          s.bottom = `${innerHeight - (rail ? r.bottom : r.top - 4)}px`;
          s.left = `${Math.max(8, Math.min(rail ? r.right + 8 : r.left, innerWidth - 248))}px`;
        }}
        onClick={(e) => (e.target as Element).closest("a") && panel.current?.hidePopover()}
        className="account-menu app-root fixed m-0 w-60 max-w-[calc(100vw-1rem)] rounded-lg bg-paper p-1.5 text-sm shadow-[0_0_0_1px_var(--line),0_10px_30px_rgb(0_0_0/0.12)] [inset:auto]"
      >
        <p className="px-2 pt-1 pb-1.5 text-xs text-ink-soft">
          Signed in as{" "}
          <strong className="block truncate font-medium text-ink" title={user.email}>
            {user.email}
          </strong>
        </p>
        <ul className="grid">
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className={item}>
                <Icon name={l.icon} className="size-4 text-[var(--faint)]" />
                {l.label}
              </Link>
            </li>
          ))}
          <li>
            <button
              type="button"
              className={item}
              onClick={() => {
                panel.current?.hidePopover();
                showShortcuts();
              }}
            >
              <Icon name="keyboard" className="size-4 text-[var(--faint)]" />
              <span className="flex-1 text-left">Keyboard shortcuts</span>
              <kbd aria-hidden="true" className="rounded border border-[var(--line)] px-1.5 py-0.5 font-mono text-xs font-bold text-ink-soft">
                ?
              </kbd>
            </button>
          </li>
        </ul>
        {/* On a phone the top bar has no room for these three, so they are here. */}
        {/* A phone has no room for the plan beside the team's name in the top bar, so it is said here instead. */}
        {plan && (
          <p className="px-2 pb-1.5 text-xs text-ink-soft sm:hidden">
            Plan: <strong className="font-semibold text-ink">{plan}</strong>
          </p>
        )}
        {/* A phone hides the header's attention badge, so the same two lines live here. */}
        {!inAdmin && <AttentionLines className="sm:hidden" linkClassName={item} />}
        <ul className="grid sm:hidden">
          {[
            { href: "/docs", label: "Docs", icon: "book" as const },
            { href: "/contact", label: "Help", icon: "help" as const },
            ...(status ? [{ href: status, label: "System status", icon: "pulse" as const }] : []),
          ].map((l) => (
            <li key={l.label}>
              <a href={l.href} target="_blank" rel="noopener" className={item}>
                <Icon name={l.icon} className="size-4 text-[var(--faint)]" />
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-between gap-2 px-2 py-1">
          <span className="flex items-center gap-2.5">
            <Icon name="sun" className="size-4 text-[var(--faint)]" />
            Theme
          </span>
          <ThemeSwitch />
        </div>
        <div className="my-1.5 border-t border-[var(--line)]" />
        <button
          type="button"
          disabled={signingOut}
          className={item}
          onClick={async () => {
            setSigningOut(true);
            setSignOutFailed(false);
            if (await signOut()) return router.push("/");
            setSignOutFailed(true);
            setSigningOut(false);
          }}
        >
          <Icon name="out" className="size-4 text-[var(--faint)]" />
          Sign out
        </button>
        {signOutFailed && (
          <p role="alert" className="waitlist-error px-2 text-sm">
            Sign out didn&apos;t go through. Try again in a moment.
          </p>
        )}
      </div>
    </div>
  );
}
