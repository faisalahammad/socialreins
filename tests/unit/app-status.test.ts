import { describe, expect, it } from "vitest";
import { platforms } from "@/components/platform-icons";
import {
  appStatus,
  appStatusPage,
  approvalStates,
  featureStates,
  stateCounts,
  stateLabels,
  summaryLine,
  type ApprovalState,
} from "@/lib/app-status";
import { networks } from "@/lib/networks";

// lib/app-status.ts is the one table behind /app-status. Updating a network's status is a one line edit there, so
// these tests hold the table to its own rules: nothing missing, nothing invented, dates real, counts honest.

const emDash = String.fromCharCode(0x2014);
const dateOnly = /^\d{4}-\d{2}-\d{2}$/;
const today = () => new Date().toISOString().slice(0, 10);

function everyText(): string[] {
  return appStatus.flatMap((e) => [e.name, e.summary, e.waitingFor, ...e.features.flatMap((f) => [f.name, f.note])]);
}

describe("the app status table", () => {
  it("has an entry for every network that has a page in lib/networks.ts", () => {
    for (const n of networks) {
      const entry = appStatus.find((e) => e.slug === n.slug);
      expect(entry, n.slug).toBeDefined();
      expect(entry!.name).toBe(n.name);
    }
  });

  it("has an entry for every network the app connects, and no network it does not have", () => {
    expect(appStatus.map((e) => e.slug).sort()).toEqual(platforms.map((p) => p.id).sort());
    for (const e of appStatus) expect(platforms.find((p) => p.id === e.slug)?.name, e.slug).toBe(e.name);
  });

  it("has one entry per network", () => {
    const slugs = appStatus.map((e) => e.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("uses only the allowed approval states", () => {
    expect([...approvalStates]).toEqual(["full", "partial", "none", "not-needed"]);
    for (const e of appStatus) expect(approvalStates, e.slug).toContain(e.state);
  });

  it("names the four states in plain words", () => {
    expect(stateLabels).toEqual({
      full: "Fully approved",
      partial: "Partly approved",
      none: "Not approved",
      "not-needed": "No approval needed",
    });
  });

  it("gives every date as a real calendar day that is not in the future", () => {
    for (const e of appStatus) {
      expect(e.checked, e.slug).toMatch(dateOnly);
      const parsed = new Date(`${e.checked}T00:00:00Z`);
      expect(Number.isNaN(parsed.getTime()), e.slug).toBe(false);
      expect(parsed.toISOString().slice(0, 10), `${e.slug} is a real day`).toBe(e.checked);
      expect(e.checked <= today(), `${e.slug} is not in the future`).toBe(true);
    }
  });

  it("describes each network with a summary, at least one feature and what it waits for", () => {
    for (const e of appStatus) {
      expect(e.summary.trim().length, e.slug).toBeGreaterThan(20);
      expect(e.features.length, e.slug).toBeGreaterThan(0);
      expect(e.waitingFor.trim().length, e.slug).toBeGreaterThan(0);
      for (const f of e.features) {
        expect(featureStates, `${e.slug} ${f.name}`).toContain(f.state);
        expect(f.name.trim().length).toBeGreaterThan(0);
        expect(f.note.trim().length, `${e.slug} ${f.name}`).toBeGreaterThan(0);
      }
    }
  });

  it("does not claim a full approval while a feature still waits for one", () => {
    for (const e of appStatus.filter((x) => x.state === "full")) {
      expect(e.features.filter((f) => f.state === "waiting"), e.slug).toEqual([]);
    }
  });

  it("does not call a network that waits for approval anything better than partly approved", () => {
    for (const e of appStatus.filter((x) => x.features.some((f) => f.state === "waiting"))) {
      expect(["partial", "none"], e.slug).toContain(e.state);
    }
  });

  it("keeps a network that needs no approval free of features waiting for one", () => {
    for (const e of appStatus.filter((x) => x.state === "not-needed")) {
      expect(e.features.filter((f) => f.state === "waiting"), e.slug).toEqual([]);
    }
  });

  it("keeps every text free of em dashes", () => {
    for (const text of everyText()) expect(text).not.toContain(emDash);
  });
});

describe("the summary", () => {
  it("counts the states the same way as counting them by hand", () => {
    const counts = stateCounts();
    for (const state of approvalStates) expect(counts[state], state).toBe(appStatus.filter((e) => e.state === state).length);
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(appStatus.length);
  });

  it("counts a given list, not only the real one", () => {
    const sample = [
      { ...appStatus[0], state: "full" as ApprovalState },
      { ...appStatus[1], state: "full" as ApprovalState },
      { ...appStatus[2], state: "none" as ApprovalState },
    ];
    expect(stateCounts(sample)).toEqual({ full: 2, partial: 0, none: 1, "not-needed": 0 });
  });

  it("writes one line with each non-empty count and the total", () => {
    expect(summaryLine({ full: 3, partial: 2, none: 1, "not-needed": 0 })).toBe("3 fully approved, 2 partly approved, 1 not approved.");
    expect(summaryLine({ full: 1, partial: 0, none: 0, "not-needed": 2 })).toBe("1 fully approved, 2 need no approval.");
  });

  it("matches the table for the real counts", () => {
    const counts = stateCounts();
    const line = summaryLine(counts);
    if (counts.full) expect(line).toContain(`${counts.full} fully approved`);
    if (counts.partial) expect(line).toContain(`${counts.partial} partly approved`);
    if (counts.none) expect(line).toContain(`${counts.none} not approved`);
    if (counts["not-needed"]) expect(line).toMatch(new RegExp(`${counts["not-needed"]} need(s)? no approval`));
    expect(line.endsWith(".")).toBe(true);
  });
});

describe("the page's search entry", () => {
  it("keeps to the rules of the public page table: a short title and a description of 110 to 160 characters", () => {
    expect(appStatusPage.path).toBe("/app-status");
    expect(appStatusPage.title.length).toBeLessThanOrEqual(60);
    expect(appStatusPage.description.length).toBeGreaterThanOrEqual(110);
    expect(appStatusPage.description.length).toBeLessThanOrEqual(160);
    expect(appStatusPage.keywords.length).toBeGreaterThanOrEqual(2);
    expect(appStatusPage.keywords.length).toBeLessThanOrEqual(6);
    for (const text of [appStatusPage.title, appStatusPage.description, ...appStatusPage.keywords]) expect(text).not.toContain(emDash);
  });
});
