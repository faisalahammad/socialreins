// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { shortcutFor, shortcutGroups, type Shortcut } from "@/lib/inbox";
import { resolveShortcuts, type ShortcutKeys } from "@/lib/shortcuts";

afterEach(() => document.body.replaceChildren());

// The shortcut a real key press on `target` gives, as a document listener sees it.
function press(target: Element, key: string, mods: KeyboardEventInit = {}, keys?: ShortcutKeys) {
  let got: Shortcut | null = null;
  const onKey = (e: KeyboardEvent) => (got = shortcutFor(e, keys));
  document.addEventListener("keydown", onKey);
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...mods }));
  document.removeEventListener("keydown", onKey);
  return got;
}
const add = (html: string) => {
  document.body.innerHTML = html;
  return document.body.querySelector("[data-t]")!;
};

it("maps each key, in either case", () => {
  const keys = { j: "next", k: "previous", e: "done", r: "reply", a: "assign", "/": "search", "?": "help", "[": "previousInbox", "]": "nextInbox" };
  for (const [key, name] of Object.entries(keys)) expect(press(document.body, key)).toBe(name);
  expect(press(document.body, "J")).toBe("next");
  expect(press(document.body, "?", { shiftKey: true })).toBe("help");
  expect(press(add("<a href='#' data-t>row</a>"), "e")).toBe("done");
  // Saved views and Clear: 1 to 9, 0 and Escape.
  for (const n of "123456789") expect(press(document.body, n)).toBe(`view${n}`);
  expect(press(document.body, "0")).toBe("clear");
  expect(press(document.body, "Escape")).toBe("clear");
  expect(press(add("<input data-t>"), "1")).toBeNull();
  // A ticked box is not typing: the view keys work right after a filter is ticked.
  expect(press(add("<input type='checkbox' data-t>"), "0")).toBe("clear");
  expect(press(add("<input type='radio' data-t>"), "2")).toBe("view2");
  expect(press(add("<input data-t>"), "Escape")).toBeNull();
  expect(press(document.body, "x")).toBeNull();
  expect(press(document.body, "Enter")).toBeNull();
});

it("never fires while typing", () => {
  for (const html of [
    "<input data-t>",
    "<input type='search' data-t>",
    "<textarea data-t></textarea>",
    "<select data-t><option>a</option></select>",
    "<div contenteditable data-t></div>",
    "<div contenteditable='true'><b data-t>deep</b></div>",
  ])
    for (const key of ["j", "k", "e", "z", "r", "a", "/", "?", "[", "]"]) expect(press(add(html), key), `${key} in ${html}`).toBeNull();
});

it("never fires with a modifier key, in a dialog or in a menu", () => {
  expect(press(document.body, "r", { metaKey: true })).toBeNull();
  expect(press(document.body, "r", { ctrlKey: true })).toBeNull();
  expect(press(document.body, "a", { altKey: true })).toBeNull();
  expect(press(add("<dialog open><button data-t>Close</button></dialog>"), "e")).toBeNull();
  expect(press(add("<div role='menu'><button data-t>Item</button></div>"), "j")).toBeNull();
});

it("Undo is Z, Cmd+Z or Ctrl+Z, and only those", () => {
  expect(press(document.body, "z")).toBe("undo");
  expect(press(document.body, "Z")).toBe("undo");
  expect(press(document.body, "z", { metaKey: true })).toBe("undo");
  expect(press(document.body, "z", { ctrlKey: true })).toBe("undo");
  // Caps Lock gives a capital Z: still the same key.
  expect(press(document.body, "Z", { metaKey: true })).toBe("undo");
  expect(press(add("<a href='#' data-t>row</a>"), "z", { metaKey: true })).toBe("undo");
  // Shift+Cmd+Z is redo elsewhere, and Alt+Z is another key: neither undoes.
  expect(press(document.body, "z", { metaKey: true, shiftKey: true })).toBeNull();
  expect(press(document.body, "Z", { metaKey: true, shiftKey: true })).toBeNull();
  expect(press(document.body, "z", { ctrlKey: true, shiftKey: true })).toBeNull();
  expect(press(document.body, "z", { altKey: true })).toBeNull();
  expect(press(document.body, "z", { metaKey: true, altKey: true })).toBeNull();
  expect(press(document.body, "z", { ctrlKey: true, altKey: true })).toBeNull();
  // Another key with Cmd or Ctrl stays the browser's.
  for (const key of ["j", "e", "a", "r", "1", "/", "y"]) {
    expect(press(document.body, key, { metaKey: true }), `Cmd+${key}`).toBeNull();
    expect(press(document.body, key, { ctrlKey: true }), `Ctrl+${key}`).toBeNull();
  }
});

it("Cmd+Z and Ctrl+Z leave the browser's own undo alone while typing, in a dialog or in a menu", () => {
  for (const html of [
    "<input data-t>",
    "<input type='search' data-t>",
    "<textarea data-t></textarea>",
    "<select data-t><option>a</option></select>",
    "<div contenteditable data-t></div>",
    "<div contenteditable='true'><b data-t>deep</b></div>",
    "<dialog open><button data-t>Close</button></dialog>",
    "<div role='menu'><button data-t>Item</button></div>",
  ])
    for (const mods of [{ metaKey: true }, { ctrlKey: true }, {}]) expect(press(add(html), "z", mods), `${JSON.stringify(mods)} in ${html}`).toBeNull();
});

it("the help names both keys for Undo", () => {
  const undo = shortcutGroups(false).flatMap((g) => g.rows).find((r) => r.acts.includes("undo"))!;
  expect(undo.keys).toBe("Z or Ctrl or Cmd + Z");
  expect(undo.what).toBe("Undo the last Mark done");
});

// Every Shortcut a key press gives the page: the handlers' own list, which the help must name.
const handled = new Set(
  ["j", "k", "e", "z", "r", "a", "/", "?", "[", "]", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "Escape"]
    .map((key) => press(document.body, key))
    .filter((s) => s !== null) as Shortcut[],
);

it("the help lists every key the handlers accept, under moving, acting and filters", () => {
  for (const comments of [false, true]) {
    const groups = shortcutGroups(comments);
    expect(groups.map((g) => g.title)).toEqual(["Moving", "Acting", "Filters"]);
    const listed = new Set(groups.flatMap((g) => g.rows.flatMap((r) => r.acts)));
    // The Comments page has no inboxes: its help leaves out the two steps through them.
    const expected = new Set([...handled].filter((s) => !(comments && (s === "previousInbox" || s === "nextInbox"))));
    expect([...listed].sort(), comments ? "Comments" : "Inbox").toEqual([...expected].sort());
    const keys = groups.flatMap((g) => g.rows.map((r) => r.keys));
    expect(keys).toEqual(expect.arrayContaining(["J", "K", "E", "R", "A", "/", "?", "1 to 9", "0 or Esc", "Ctrl or Cmd + Enter"]));
    expect(keys.includes("[")).toBe(!comments);
  }
});

it("types ? in the reply box instead of opening the help", () => {
  const box = add("<textarea data-t aria-label='Reply'></textarea>");
  const e = new KeyboardEvent("keydown", { key: "?", shiftKey: true, bubbles: true, cancelable: true });
  box.dispatchEvent(e);
  // No handler answers the key and nothing stops it, so the browser puts the character in the box.
  expect(shortcutFor(e)).toBeNull();
  expect(e.defaultPrevented).toBe(false);
});

it("uses changed keys and leaves a key turned off quiet, while Escape and Cmd+Z stay", () => {
  const keys = resolveShortcuts({ next: "n", "inbox-done": "x", "inbox-undo": null, "inbox-clear": null, "inbox-search": ";" });
  expect(press(document.body, "n", {}, keys)).toBe("next");
  expect(press(document.body, "j", {}, keys)).toBeNull();
  expect(press(document.body, "x", {}, keys)).toBe("done");
  expect(press(document.body, "e", {}, keys)).toBeNull();
  expect(press(document.body, "z", {}, keys)).toBeNull();
  expect(press(document.body, "z", { metaKey: true }, keys)).toBe("undo");
  expect(press(document.body, "0", {}, keys)).toBeNull();
  expect(press(document.body, "Escape", {}, keys)).toBe("clear");
  expect(press(document.body, ";", {}, keys)).toBe("search");
  expect(press(document.body, "/", {}, keys)).toBeNull();
  // Saved views stay on 1 to 9.
  expect(press(document.body, "3", {}, keys)).toBe("view3");
});

it("the help shows the changed keys and hides the turned-off ones", () => {
  const keys = resolveShortcuts({ next: "n", "inbox-done": null, "inbox-undo": null, "inbox-reply": "t", "inbox-clear": null, help: null });
  const groups = shortcutGroups(false, keys);
  const rows = groups.flatMap((g) => g.rows);
  expect(rows.map((r) => r.keys)).toEqual(expect.arrayContaining(["N", "K", "T", "Ctrl or Cmd + Z", "Esc"]));
  expect(rows.map((r) => r.keys)).not.toContain("E");
  expect(rows.map((r) => r.keys)).not.toContain("R");
  expect(rows.map((r) => r.keys)).not.toContain("?");
  expect(rows.some((r) => r.keys === "0 or Esc")).toBe(false);
  // The help lists only the page's keys that can still be pressed (plus Undo's fixed modifier and Escape).
  const listed = new Set(rows.flatMap((r) => r.acts));
  expect(listed.has("done" as Shortcut)).toBe(false);
  expect(listed.has("undo" as Shortcut)).toBe(true);
  expect(listed.has("clear" as Shortcut)).toBe(true);
});
