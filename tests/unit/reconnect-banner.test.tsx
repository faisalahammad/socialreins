// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReconnectBanner } from "@/components/reconnect-banner";
import type { Connection } from "@/lib/connections";

const accounts = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `c${i}`, provider: "facebook", external_id: `${i}`, handle: null, display_name: `Page ${i}`, set_ids: [], status: "reconnect" }) as unknown as Connection);
const show = (n: number) => render(<ReconnectBanner accounts={accounts(n)} canManage onReconnect={vi.fn()} />);

afterEach(cleanup);

describe("the reconnect banner", () => {
  it("lists up to three accounts in full", () => {
    show(3);
    expect(screen.getAllByRole("button", { name: /^Reconnect Page/ })).toHaveLength(3);
    expect(document.querySelector("details")).toBeNull();
  });

  it("folds the rest of four or more under one line, so the inbox stays on the screen", () => {
    show(8);
    const fold = document.querySelector("details")!;
    expect(fold.open).toBe(false);
    expect(fold.querySelector("summary")!.textContent).toBe("6 more accounts to reconnect");
    expect(fold.querySelectorAll("button")).toHaveLength(6);
  });
});
