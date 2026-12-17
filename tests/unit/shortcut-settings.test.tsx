// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { ShortcutSettings } from "@/components/shortcut-settings";

beforeEach(() => {
  localStorage.clear();
  window.dispatchEvent(new Event("sr-shortcuts-change"));
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  window.dispatchEvent(new Event("sr-shortcuts-change"));
});

it("changes a shortcut with the next key, rejects a clash, and turns one off with Backspace", () => {
  render(<ShortcutSettings />);
  const changeHome = screen.getByRole("button", { name: "Change shortcut for Home" });
  act(() => changeHome.click());
  expect(screen.getByRole("status").textContent).toContain("Press the key for Home");
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "q", bubbles: true, cancelable: true }));
  });
  expect(localStorage.getItem("sr-shortcuts")).toBe('{"go-home":"q"}');
  expect(screen.getByRole("status").textContent).toContain("Home is now Q");
  expect(screen.getByRole("button", { name: "Change shortcut for Home" }).textContent).toContain("Q");

  // Posts already uses H when Home is back to its default? Here Home is Q, so P is still free; test a clash with new post N from Inbox.
  const changePosts = screen.getByRole("button", { name: "Change shortcut for Posts" });
  act(() => changePosts.click());
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "q", bubbles: true, cancelable: true }));
  });
  expect(screen.getByRole("alert").textContent).toContain("Already used by Home");
  expect(localStorage.getItem("sr-shortcuts")).toBe('{"go-home":"q"}');

  // Backspace turns it off.
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Backspace", bubbles: true, cancelable: true }));
  });
  expect(localStorage.getItem("sr-shortcuts")).toBe('{"go-home":"q","go-posts":null}');
  expect(screen.getByRole("status").textContent).toContain("Posts is off.");
  expect(screen.getByRole("button", { name: "Change shortcut for Posts" }).textContent).toContain("Off");
});

it("resets one shortcut and all shortcuts to their defaults", () => {
  render(<ShortcutSettings />);
  const changeHelp = screen.getByRole("button", { name: "Change shortcut for Open keyboard shortcuts" });
  act(() => changeHelp.click());
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: ";", bubbles: true, cancelable: true }));
  });
  expect(localStorage.getItem("sr-shortcuts")).toBe('{"help":";"}');
  fireEvent.click(screen.getByRole("button", { name: "Reset shortcut for Open keyboard shortcuts to default" }));
  expect(localStorage.getItem("sr-shortcuts")).toBeNull();

  act(() => screen.getByRole("button", { name: "Change shortcut for Home" }).click());
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "q", bubbles: true, cancelable: true }));
  });
  expect(screen.getByRole("button", { name: "Reset all shortcuts" }).hasAttribute("disabled")).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Reset all shortcuts" }));
  expect(localStorage.getItem("sr-shortcuts")).toBeNull();
  expect(screen.getByRole("status").textContent).toContain("All shortcuts are back to their default keys.");
});
