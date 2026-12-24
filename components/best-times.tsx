"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { getBestTimes, hasStats, nextSlot, slotName, type BestTimes } from "@/lib/analytics";
import type { Failure } from "@/lib/auth";
import type { Platform } from "@/lib/counts";
import { toZoneInput } from "@/lib/posts";
import { platformName } from "@/components/platform-icons";
import { isFailure } from "@/components/team-ui";

// brain's from and to are days in the picker's zone already: read them as plain dates, not as instants.
const day = (iso: string) => new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const whenText = (iso: string, zone: string) => new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: zone }).format(new Date(iso));

// Whether the schedule row shows on its own at this width (Tailwind's sm); below it the row opens on a tap.
const SM = "(min-width: 640px)";
function useWide() {
  const subscribe = (on: () => void) => {
    const m = window.matchMedia?.(SM);
    m?.addEventListener("change", on);
    return () => m?.removeEventListener("change", on);
  };
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(SM).matches ?? false, () => false);
}

// Under the schedule picker: the days and hours this set's own past posts on each picked network did well at, in the picker's
// time zone. Nothing is suggested without enough posts, and every line says how many it rests on. Picking one fills Publish at.
// `accountFor` names the one account picked on a network, whose own posts are then read instead of the whole set's.
// `open` is whether the row shows on a phone; nothing is read while it is hidden. `at` is the picker's value (ISO).
export function BestTimeSuggestions({ setId, zone, platforms, accountFor, open, at, onPick }: { setId: string; zone: string; platforms: Platform[]; accountFor?: (p: Platform) => string | undefined; open: boolean; at: string; onPick: (iso: string, wanted: string) => void }) {
  const known = platforms.filter(hasStats);
  const without = platforms.filter((p) => !hasStats(p));
  const key = `${setId} ${zone} ${known.map((p) => `${p}:${accountFor?.(p) ?? ""}`).join()}`;
  const active = useWide() || open;
  // Kept with what was asked, so an answer for another set, zone or network never shows.
  const [got, setGot] = useState<{ key: string; list: (BestTimes | Failure)[] } | null>(null);
  // The chip last used, with the set and zone it was for, the time it set and the hour it asked for: it shows pressed only while the picker still says that, for that set and zone.
  const [chosen, setChosen] = useState<{ id: string; key: string; iso: string; wanted: string } | null>(null);
  useEffect(() => {
    if (!active || known.length === 0) return;
    let live = true;
    Promise.all(known.map((p) => getBestTimes(p, zone, setId, accountFor?.(p)))).then((list) => live && setGot({ key, list }));
    return () => {
      live = false;
    };
    // `known` and its accounts are in the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, active]);
  if (platforms.length === 0 || !active) return null;
  const loading = known.length > 0 && got?.key !== key;
  const list = got?.key === key ? got.list : [];
  const set = chosen && chosen.iso === at && chosen.key === key ? chosen : null;
  const actual = set ? toZoneInput(set.iso, zone).slice(11) : "";
  // A wall time the clocks repeat (fall back): the first of the two is picked.
  const twice = set && actual === set.wanted && toZoneInput(new Date(Date.parse(set.iso) + 3_600_000).toISOString(), zone).slice(11) === set.wanted;
  return (
    <div role="group" className="basis-full space-y-1 text-xs" aria-label="Best times to post">
      {loading && <p className="hint">Reading your past posts...</p>}
      {list.map((r, i) => {
        const name = platformName(known[i]!);
        // An answer that is not a read (or a failed one) must never take the composer down with it.
        if (isFailure(r) || !Array.isArray(r.suggestions)) return <p key={name} className="hint">{name}: best times could not be read.</p>;
        const basis = `${r.posts} of your posts${r.from && r.to ? `, ${day(r.from)} to ${day(r.to)}` : ""}`;
        if (r.reason === "too_few_posts") return <p key={name} className="hint">{name}: no suggestion yet. It needs {r.min_posts} of your posts with numbers, and there {r.posts === 1 ? "is 1" : `are ${r.posts}`}.</p>;
        if (r.reason === "no_clear_time") return <p key={name} className="hint">{name}: no day and hour stands out in {basis}.</p>;
        return (
          <div key={name} className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-bold">{name}</span>
            {r.suggestions.map((s) => {
              const id = `${name} ${s.weekday} ${s.hour}`;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={set?.id === id}
                  onClick={() => {
                    // Worked out now, not at render: the 5 minute lead is from the click.
                    const iso = nextSlot(s.weekday, s.hour, zone);
                    if (!iso) return;
                    const wanted = `${String(s.hour).padStart(2, "0")}:00`;
                    setChosen({ id, key, iso, wanted });
                    onPick(iso, wanted);
                  }}
                  className="rounded-full border border-ink/15 px-2.5 py-0.5 font-bold hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper"
                >
                  {slotName(s)}
                  <span className="font-normal">, {s.posts} posts, median {s.median}</span>
                </button>
              );
            })}
            <span className="hint">Based on {basis}: posts at these times got more likes, comments and shares than the typical post. Past results, not a promise.</span>
          </div>
        );
      })}
      {!loading && without.length > 0 && <p className="hint">No suggestion for {new Intl.ListFormat("en-GB").format(without.map(platformName))}: {without.length === 1 ? "it gives" : "they give"} no post numbers yet.</p>}
      {twice && <p className="hint">{set.wanted} happens twice that day (the clocks go back): the first one is picked.</p>}
      {/* Only this note is live: a set, zone or network change must not read the whole list out. It is always here, so a change in it is announced. */}
      <p className="sr-only" aria-live="polite">
        {set && `Publish at set to ${whenText(set.iso, zone)}.${actual !== set.wanted ? ` ${set.wanted} does not exist that day, so it is ${actual}.` : ""}${twice ? ` ${set.wanted} happens twice that day, so the first one is picked.` : ""}`}
      </p>
    </div>
  );
}
