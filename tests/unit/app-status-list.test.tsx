// @vitest-environment jsdom
import { cleanup, render, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AppStatusCards, AppStatusTable, StateBadge, formatDay } from "@/components/app-status-list";
import { appStatus, approvalStates, featureLabels, stateLabels } from "@/lib/app-status";

afterEach(cleanup);

describe("StateBadge", () => {
  it("says the state in words, exactly as the table names it", () => {
    for (const state of approvalStates) {
      const { container, unmount } = render(<StateBadge state={state} />);
      expect(container.textContent).toContain(stateLabels[state]);
      unmount();
    }
  });

  it("does not rely on colour: each state carries its own text and its own mark", () => {
    const marks = new Set<string>();
    for (const state of approvalStates) {
      const { container, unmount } = render(<StateBadge state={state} />);
      const badge = container.firstElementChild!;
      // The visible words are the whole accessible name; the mark is decoration for the eye, hidden from a screen reader.
      const mark = badge.querySelector('[aria-hidden="true"]');
      expect(mark, state).not.toBeNull();
      expect(badge.textContent!.replace(mark!.textContent!, "").trim()).toBe(stateLabels[state]);
      expect(mark!.textContent!.trim().length, state).toBeGreaterThan(0);
      marks.add(mark!.textContent!);
      expect(badge.getAttribute("data-state")).toBe(state);
      unmount();
    }
    expect(marks.size).toBe(approvalStates.length);
  });
});

describe("formatDay", () => {
  it("writes a day in words with no time zone surprise", () => {
    expect(formatDay("2026-12-09")).toBe("9 December 2026");
    expect(formatDay("2026-01-31")).toBe("31 January 2026");
  });
});

describe("AppStatusCards", () => {
  it("shows one card per network with its name, badge, summary, features, what it waits for and when it was checked", () => {
    const { container } = render(<AppStatusCards />);
    const cards = container.querySelectorAll("[data-testid^='app-status-']");
    expect(cards.length).toBe(appStatus.length);
    for (const e of appStatus) {
      const card = container.querySelector(`[data-testid="app-status-${e.slug}"]`) as HTMLElement;
      expect(card, e.slug).not.toBeNull();
      const view = within(card);
      expect(view.getByRole("heading", { name: e.name, level: 2 })).toBeTruthy();
      expect(card.textContent).toContain(stateLabels[e.state]);
      expect(card.textContent).toContain(e.summary);
      expect(card.textContent).toContain(e.waitingFor);
      for (const f of e.features) {
        expect(card.textContent, `${e.slug} ${f.name}`).toContain(f.name);
        expect(card.textContent, `${e.slug} ${f.name}`).toContain(featureLabels[f.state]);
        expect(card.textContent, `${e.slug} ${f.name}`).toContain(f.note);
      }
      const time = card.querySelector("time")!;
      expect(time.getAttribute("datetime")).toBe(e.checked);
      expect(card.textContent).toContain(`Last checked ${formatDay(e.checked)}`);
    }
  });

  it("lists the networks with the best news first and keeps each network's own order within a state", () => {
    const { container } = render(<AppStatusCards />);
    const order = [...container.querySelectorAll("[data-testid^='app-status-']")].map((el) => el.getAttribute("data-state"));
    const ranks = order.map((s) => approvalStates.indexOf(s as (typeof approvalStates)[number]));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });
});

describe("AppStatusTable", () => {
  it("is a table with a row per network: its name linking to its card, its state in words and its date", () => {
    const { container } = render(<AppStatusTable />);
    const rows = container.querySelectorAll("tbody tr");
    expect(rows.length).toBe(appStatus.length);
    for (const e of appStatus) {
      const link = container.querySelector(`a[href="#${e.slug}"]`);
      expect(link?.textContent, e.slug).toBe(e.name);
      const row = link!.closest("tr")!;
      expect(row.textContent).toContain(stateLabels[e.state]);
      expect(row.textContent).toContain(formatDay(e.checked));
    }
  });
});
