// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

// A made-up data file: the Cloud summary must follow it, so it cannot go stale when lib/app-status.ts changes.
vi.mock("@/lib/app-status", async (orig) => {
  const real = await orig<typeof import("@/lib/app-status")>();
  const appStatus: (typeof real.appStatus)[number][] = [
    { slug: "alpha", name: "Alpha", state: "full", summary: "s", features: [], waitingFor: "w", checked: "2030-01-02" },
    { slug: "beta", name: "Beta", state: "none", summary: "s", features: [], waitingFor: "w", checked: "2030-03-04" },
    { slug: "gamma", name: "Gamma", state: "partial", summary: "s", features: [], waitingFor: "w", checked: "2030-02-03" },
  ];
  return { ...real, appStatus };
});

import { CloudAppStatus } from "@/components/app-status-list";
import { stateLabels } from "@/lib/app-status";

afterEach(cleanup);

describe("the Cloud approval table", () => {
  it("lists the networks of the data file and nothing else, each with its label and a link to its card", () => {
    render(<CloudAppStatus />);
    const table = screen.getByRole("table", { name: /approval status/i });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((r) => within(r).getByRole("rowheader").textContent)).toEqual(["Alpha", "Gamma", "Beta"]);
    expect(rows[0].textContent).toContain(stateLabels.full);
    expect(rows[1].textContent).toContain(stateLabels.partial);
    expect(rows[2].textContent).toContain(stateLabels.none);
    expect(rows.map((r) => r.querySelector("a")!.getAttribute("href"))).toEqual(["/app-status#alpha", "/app-status#gamma", "/app-status#beta"]);
  });

  it("says when the newest entry was checked", () => {
    render(<CloudAppStatus />);
    expect(screen.getByText("Last checked 4 March 2030.")).toBeTruthy();
  });
});
