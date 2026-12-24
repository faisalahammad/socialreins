"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import type { Failure } from "@/lib/auth";
import { compPlan, endCompPlan, listTeams, listUsers, MAX_STORAGE_BYTES, pageQuery, parsePage, parseStorageBytes, setStorageBudget, type AdminTeam, type AdminUser, type Page } from "@/lib/admin";
import { isFailure, linkButton, problemText, roleName, Status, useAction } from "@/components/team-ui";
import { day, Forbidden, Pager, SearchBox, td, th } from "@/components/admin";
import { ConfirmDialog } from "@/components/dialog";
import { MaskedEmail, MaskedText, useReveal } from "@/components/masked-email";
import { maskEmailsIn } from "@/lib/mask-email";
import { storageText } from "@/lib/uploads";

type Rows<R> = { total: number; rows: R[] };
type Reveal = ReturnType<typeof useReveal>;

const loadUsers = (p: Page) => listUsers(p).then((r) => (isFailure(r) ? r : { total: r.total, rows: r.users }));
const loadTeams = (p: Page) => listTeams(p).then((r) => (isFailure(r) ? r : { total: r.total, rows: r.teams }));

// One searchable, paged admin table. The search and the page live in `?q=&limit=&offset=`, so a reload keeps them.
function AdminList<R extends { id: string }>({
  base,
  noun,
  searchLabel,
  load,
  head,
  row,
}: {
  base: string;
  noun: string;
  searchLabel: string;
  load: (p: Page) => Promise<Rows<R> | Failure>;
  head: string[];
  row: (r: R, reveal: Reveal) => ReactNode;
}) {
  const page = parsePage(useSearchParams());
  const key = pageQuery(page);
  // The answer remembers its page, so a new page shows loading, not the old rows.
  const [loaded, setLoaded] = useState<{ key: string; data: Rows<R> | Failure } | null>(null);
  const { q, limit, offset } = page;
  // Whose address is shown in full on this page of rows: nobody's until an eye is pressed (see `useReveal`).
  const reveal = useReveal(`${base}${key}`);

  useEffect(() => {
    let live = true;
    load({ q, limit, offset }).then((data) => live && setLoaded({ key, data }));
    return () => {
      live = false;
    };
  }, [load, key, q, limit, offset]);

  const data = loaded?.key === key ? loaded.data : null;
  if (data === "forbidden") return <Forbidden />;
  const ok = data !== null && !isFailure(data) ? data : null;

  return (
    <div className="grid gap-4">
      <SearchBox label={searchLabel} q={q} hrefFor={(text) => `${base}${pageQuery({ q: text, limit, offset: 0 })}`} />
      {isFailure(data) ? (
        <p role="alert" className="waitlist-error">
          The {noun} couldn&apos;t be loaded. {problemText(data)}
        </p>
      ) : !ok ? (
        <p role="status" className="text-ink-soft">
          Loading {noun}...
        </p>
      ) : (
        <>
          {ok.rows.length === 0 ? (
            <p className="text-ink-soft">{q ? `No ${noun} match "${q}".` : `No ${noun} here.`}</p>
          ) : (
            // Scrolls sideways on phones rather than squeezing the columns.
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[44rem] border-collapse text-sm">
                <caption className="sr-only">
                  {noun[0].toUpperCase() + noun.slice(1)}, newest first
                </caption>
                <thead>
                  <tr className="text-left text-xs text-ink-soft">
                    {head.map((h) => (
                      <th key={h} scope="col" className={th}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ok.rows.map((r) => (
                    <tr key={r.id} className="border-t border-ink/10 first:border-t-0">
                      {row(r, reveal)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pager page={page} rows={ok.rows.length} total={ok.total} hrefFor={(p) => `${base}${pageQuery(p)}`} />
        </>
      )}
    </div>
  );
}

const role = (r: string) => (r in roleName ? roleName[r as keyof typeof roleName] : r);

export function AdminUsersList() {
  return (
    <AdminList<AdminUser>
      base="/admin/users"
      noun="users"
      searchLabel="Search by name or email"
      load={loadUsers}
      head={["Name", "Email", "Teams", "Joined", "Last sign-in"]}
      row={(u, { isShown, toggle }) => (
        <>
          <th scope="row" className={`${td} text-left font-bold`}>
            <span className="flex flex-wrap items-center gap-2">
              {u.name ? <MaskedText text={u.name} shown={isShown(u.id)} onToggle={() => toggle(u.id)} /> : "No name"}
              {u.is_admin && <span className="badge bg-signal-deep text-paper">Admin</span>}
            </span>
          </th>
          <td className={td}>
            <MaskedEmail email={u.email} shown={isShown(u.id)} onToggle={() => toggle(u.id)} />
          </td>
          <td className={td}>
            {u.teams.length === 0 ? (
              <span className="text-ink-soft">None</span>
            ) : (
              <ul className="grid gap-0.5">
                {u.teams.map((t) => (
                  <li key={t.id}>
                    <MaskedText text={t.name} shown={isShown(u.id)} onToggle={() => toggle(u.id)} /> <span className="text-ink-soft">({role(t.role)})</span>
                  </li>
                ))}
              </ul>
            )}
          </td>
          <td className={`${td} whitespace-nowrap`}>{day(u.created_at)}</td>
          <td className={`${td} whitespace-nowrap`}>{u.last_sign_in_at ? day(u.last_sign_in_at) : <span className="text-ink-soft">Never, or signed out</span>}</td>
        </>
      )}
    />
  );
}

const planNames: Record<string, string> = { scheduler: "Scheduler", automation: "Scheduler and Automation", agency: "Agency" };
const live = (status?: string | null) => status === "trialing" || status === "active" || status === "past_due";

// A team's plan in words, with Comp or End comp. A comp is free (no Stripe, no end); a live paid plan is never replaced here.
// `label` is how the team is named in a label: masked when the name is an address, unless it is shown.
function PlanCell({ team, label }: { team: AdminTeam; label: string }) {
  const [plan, setPlan] = useState({ plan: team.plan ?? null, status: team.plan_status ?? null, provider: team.plan_provider ?? null });
  const [ending, setEnding] = useState(false);
  const action = useAction();
  const comped = plan.provider === "comp" && live(plan.status);
  const paid = plan.provider === "stripe" && live(plan.status);
  const name = plan.plan ? (planNames[plan.plan] ?? plan.plan) : null;
  const overrides = { has_paid_plan: "This team pays for a plan; change it in Stripe.", not_found: "There is no comp to end." };
  async function end() {
    const ok = await action.run("end", () => endCompPlan(team.id), () => {
      setPlan((p) => ({ ...p, status: "canceled" }));
      return "Comp ended.";
    });
    if (ok) setEnding(false);
  }
  const words = !name ? "No plan" : comped ? `${name}, comped` : `${name}, ${plan.status}`;
  return (
    <div className="grid justify-items-start gap-1">
      <span>{words}</span>
      {!paid && (
        <button
          type="button"
          className={linkButton}
          disabled={action.busy !== null}
          aria-label={`${comped ? "End comp for" : "Comp"} ${label}`}
          onClick={() =>
            comped
              ? setEnding(true)
              : action.run("comp", () => compPlan(team.id, "automation"), () => {
                  setPlan({ plan: "automation", status: "active", provider: "comp" });
                  return "Comped Scheduler and Automation.";
                })
          }
        >
          {action.busy ? "Saving..." : comped ? "End comp" : "Comp"}
        </button>
      )}
      <Status problem={action.failedKey === "end" ? null : action.problem} done={action.done} overrides={overrides} />
      {ending && (
        <ConfirmDialog
          title={`End the comp for ${label}?`}
          action={["Yes, end it", "Ending..."]}
          busy={action.busy === "end"}
          problem={action.failedKey === "end" ? action.problem : null}
          overrides={overrides}
          onConfirm={end}
          onClose={() => setEnding(false)}
        >
          The free plan stops at once. If this server charges for plans, the team can&apos;t publish or connect accounts until it has a plan again.
        </ConfirmDialog>
      )}
    </div>
  );
}

// A team's upload storage in words and bytes, with a box and Save for its own budget. Blank means
// no override: brain's TEAM_STORAGE_BYTES applies. The text says what is used of what is allowed.
function StorageCell({ team, label }: { team: AdminTeam; label: string }) {
  const [storage, setStorage] = useState({ used: team.storage_used, budget: team.storage_budget, override: team.storage_budget_override });
  const [text, setText] = useState(team.storage_budget_override === null ? "" : String(team.storage_budget_override));
  const action = useAction();
  const bytes = parseStorageBytes(text);
  const field = "field w-36";
  return (
    <div className="grid justify-items-start gap-1">
      <span>
        Upload storage: {storageText(storage.used)} of {storage.budget === 0 ? "unlimited" : storageText(storage.budget)}
      </span>
      <form
        className="flex flex-wrap items-center gap-1"
        aria-label={`Upload storage budget for ${label} in bytes`}
        onSubmit={(e) => {
          e.preventDefault();
          if (bytes === "invalid") return;
          action.run("storage", () => setStorageBudget(team.id, bytes), (r) => {
            setStorage({ ...r, override: bytes });
            setText(bytes === null ? "" : String(bytes));
            return bytes === null ? "Budget back to the default." : `Upload storage budget saved: ${storageText(r.budget)}.`;
          });
        }}
      >
        <label className="sr-only" htmlFor={`storage-${team.id}`}>
          Upload storage budget in bytes, blank for the default, 0 for unlimited
        </label>
        <input
          id={`storage-${team.id}`}
          className={field}
          inputMode="numeric"
          value={text}
          placeholder={storage.override === null ? "Default" : ""}
          aria-invalid={bytes === "invalid"}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className={linkButton} disabled={action.busy !== null || bytes === "invalid"}>
          {action.busy ? "Saving..." : "Save"}
        </button>
      </form>
      {bytes === "invalid" && (
        <span role="alert" className="text-xs text-danger">
          Whole bytes only, up to {storageText(MAX_STORAGE_BYTES)}; 0 is unlimited.
        </span>
      )}
      {storage.override === null ? (
        <span className="text-xs text-ink-soft">Default budget. Type bytes to set this team&apos;s own.</span>
      ) : (
        <span className="text-xs text-ink-soft">
          Own budget. Clear the box and Save for the default.
        </span>
      )}
      <Status problem={action.problem} done={action.done} overrides={{ not_found: "That team no longer exists." }} />
    </div>
  );
}

export function AdminTeamsList() {
  return (
    <AdminList<AdminTeam>
      base="/admin/teams"
      noun="teams"
      searchLabel="Search by team name"
      load={loadTeams}
      head={["Name", "Owner", "Plan", "Upload storage", "Members", "Accounts", "Posts", "Created"]}
      row={(t, { isShown, toggle }) => (
        <>
          <th scope="row" className={`${td} text-left font-bold`}>
            <MaskedText text={t.name} shown={isShown(t.id)} onToggle={() => toggle(t.id)} />
          </th>
          <td className={td}>
            {t.owner_email ? <MaskedEmail email={t.owner_email} shown={isShown(t.id)} onToggle={() => toggle(t.id)} /> : <span className="text-ink-soft">No owner</span>}
          </td>
          <td className={td}>
            <PlanCell team={t} label={isShown(t.id) ? t.name : maskEmailsIn(t.name)} />
          </td>
          <td className={td}>
            <StorageCell team={t} label={isShown(t.id) ? t.name : maskEmailsIn(t.name)} />
          </td>
          <td className={td}>{t.members.toLocaleString()}</td>
          <td className={td}>{t.accounts.toLocaleString()}</td>
          <td className={td}>{t.posts.toLocaleString()}</td>
          <td className={`${td} whitespace-nowrap`}>{day(t.created_at)}</td>
        </>
      )}
    />
  );
}
