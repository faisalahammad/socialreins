// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/home", useSearchParams: () => new URLSearchParams() }));
import { ShortcutsProvider, useShortcuts } from "@/components/shortcuts";

const change = (value: string | null) =>
  act(() => {
    if (value) localStorage.setItem("sr-shortcuts", value);
    else localStorage.removeItem("sr-shortcuts");
    window.dispatchEvent(new Event("sr-shortcuts-change"));
  });
afterEach(() => {
  cleanup();
  change(null);
});

function Home() {
  return <output>{useShortcuts().keys["go-home"]}</output>;
}

it("gives the pages a changed shortcut at once, without a reload", () => {
  render(
    <ShortcutsProvider>
      <Home />
    </ShortcutsProvider>,
  );
  expect(screen.getByRole("status").textContent).not.toBe("q");
  change('{"go-home":"q"}');
  expect(screen.getByRole("status").textContent).toBe("q");
});
