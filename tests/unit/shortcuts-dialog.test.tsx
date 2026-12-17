// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => <a href={href} {...rest}>{children}</a> }));
import { ShortcutsDialog } from "@/components/shortcuts-dialog";
import { shortcutGroups } from "@/lib/inbox";
import { globalGroups } from "@/lib/shortcuts";

// jsdom has no <dialog> methods. Here showModal and close do what a browser does for this test: open and
// close the element, and tell the page through the close event. Escape itself is the browser's, covered by
// the Inbox e2e.
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});
afterEach(cleanup);

// The page's side of it: a button opens the dialog, and closing it unmounts it as the Inbox does.
function Harness({ comments = false }: { comments?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Keyboard shortcuts
      </button>
      {open && <ShortcutsDialog groups={[...shortcutGroups(comments), ...globalGroups()]} onClose={() => setOpen(false)} />}
    </>
  );
}

it("opens from its button, lists the keys in groups, and closing puts the focus back", () => {
  render(<Harness />);
  const trigger = screen.getByRole("button", { name: "Keyboard shortcuts" });
  trigger.focus();
  fireEvent.click(trigger);

  const dialog = screen.getByRole("dialog", { name: "Keyboard shortcuts" });
  expect(screen.getByRole("heading", { name: "Moving" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Acting" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Filters" })).toBeTruthy();
  // The keys of the whole app follow the page's.
  expect(screen.getByRole("heading", { name: "Go to" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Everywhere" })).toBeTruthy();
  for (const text of ["Next item", "Mark done and open the next one", "Send the reply", "Next inbox", "Clear every filter"]) expect(screen.getByText(text), text).toBeTruthy();

  // A native close (Escape in a browser, or Close here) fires close; the dialog goes and the focus returns.
  act(() => (dialog as HTMLDialogElement).close());
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it("leaves the inbox steps out on Comments", () => {
  render(<Harness comments />);
  fireEvent.click(screen.getByRole("button", { name: "Keyboard shortcuts" }));
  expect(screen.getByText("Search the comments")).toBeTruthy();
  expect(screen.queryByText("Next inbox")).toBeNull();
  expect(screen.queryByText("Previous inbox")).toBeNull();
});
