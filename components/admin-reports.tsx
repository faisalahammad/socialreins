"use client";

import { useEffect, useState } from "react";
import { hideWall, listPageReports, takeDownPage, type PageReport } from "@/lib/admin";
import { isFailure, linkButton, problemText, Status, useAction } from "@/components/team-ui";
import { day, Forbidden, td, th } from "@/components/admin";
import { MaskedText, useReveal } from "@/components/masked-email";

// Reports of public pages and walls, newest first. A target with several reports shows the same
// state on each row.
export function AdminReports() {
  const [rows, setRows] = useState<PageReport[] | null | "forbidden" | "error">(null);
  const { run, busy, problem, done } = useAction();
  // Whose contact line or message is shown in full, by report: an address in them is masked until an eye is pressed.
  const reveal = useReveal("reports");

  useEffect(() => {
    listPageReports().then((r) => setRows(r === "forbidden" ? r : isFailure(r) ? "error" : r.reports));
  }, []);

  if (rows === "forbidden") return <Forbidden />;
  if (rows === "error")
    return (
      <p role="alert" className="waitlist-error">
        The reports couldn&apos;t be loaded. {problemText("error")}
      </p>
    );
  if (rows === null)
    return (
      <p role="status" className="text-ink-soft">
        Loading the reports...
      </p>
    );
  if (rows.length === 0) return <p className="text-ink-soft">No page or wall has been reported.</p>;

  function toggle(report: PageReport, down: boolean) {
    const { kind, target } = report;
    const call = kind === "wall" ? hideWall(target, down) : takeDownPage(target, down);
    const said = kind === "wall" ? "wall" : "page";
    run(`${kind}-${target}`, () => call, () => {
      setRows((all) => (Array.isArray(all) ? all.map((r) => (r.kind === kind && r.target === target ? { ...r, taken_down: down } : r)) : all));
      return down ? `The ${said} ${target} is down.` : `The ${said} ${target} is back.`;
    });
  }

  return (
    <div className="grid gap-4">
      <Status problem={problem} done={done} />
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Reported pages and walls, newest first</caption>
          <thead>
            <tr>
              {["Page or wall", "Team", "Reason", "Message", "From", "When", "Reports", "Action"].map((h) => (
                <th key={h} scope="col" className={th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-ink/10 align-top last:border-0">
                <td className={td}>
                  <a href={r.kind === "wall" ? `/wall/${r.target}` : `/p/${r.target}`} target="_blank" rel="noopener noreferrer" className={linkButton}>
                    {r.target}
                  </a>
                  <span className="ml-2 text-xs text-ink-soft">{r.kind}</span>
                  {r.taken_down && <span className="ml-2 font-bold text-signal-deep">down</span>}
                </td>
                <td className={td}>{r.team && <MaskedText text={r.team} shown={reveal.isShown(`${r.id}:team`)} onToggle={() => reveal.toggle(`${r.id}:team`)} />}</td>
                <td className={td}>{r.reason}</td>
                <td className={`${td} max-w-xs whitespace-pre-wrap break-words`}>{r.message ? <MaskedText text={r.message} shown={reveal.isShown(`${r.id}:message`)} onToggle={() => reveal.toggle(`${r.id}:message`)} /> : <span className="text-ink-soft">None</span>}</td>
                <td className={td}>{r.contact ? <MaskedText text={r.contact} shown={reveal.isShown(`${r.id}:contact`)} onToggle={() => reveal.toggle(`${r.id}:contact`)} /> : <span className="text-ink-soft">Not given</span>}</td>
                <td className={`${td} whitespace-nowrap`}>{day(r.created_at)}</td>
                <td className={td}>{r.reports}</td>
                <td className={td}>
                  <button
                    type="button"
                    className={linkButton}
                    disabled={busy !== null}
                    aria-label={`${r.taken_down ? "Bring back" : "Take down"} the ${r.kind} ${r.target}`}
                    onClick={() => toggle(r, !r.taken_down)}
                  >
                    {r.taken_down ? "Bring back" : "Take down"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
