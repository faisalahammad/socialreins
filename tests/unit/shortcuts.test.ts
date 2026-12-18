import { describe, expect, it } from "vitest";
import { actOnKey, defaultShortcuts, fieldToBlur, opensHelp, GO_TO, globalGroups, listGroup, nextRow, resolveShortcuts, shortcutActions, shortcutConflict, shortcutKeyLabel, shortcutKeyProblem, shortcutSettingsGroups, actionLabel } from "@/lib/shortcuts";

const key = (k: string, more: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean }> = {}, target: EventTarget | null = null) => ({ key: k, metaKey: false, ctrlKey: false, altKey: false, target, ...more });

describe("the keys of every page", () => {
  it("G arms, a page letter then goes there, and N and ? act alone", () => {
    expect(actOnKey(key("g"), false)).toEqual({ type: "arm" });
    expect(actOnKey(key("p"), true)).toEqual({ type: "go", href: "/posts" });
    expect(actOnKey(key("P"), true)).toEqual({ type: "go", href: "/posts" });
    expect(actOnKey(key("z"), true)).toBeNull();
    expect(actOnKey(key("p"), false)).toBeNull();
    expect(actOnKey(key("n"), false)).toEqual({ type: "go", href: "/posts/new" });
    expect(actOnKey(key("?"), false)).toEqual({ type: "help" });
  });

  it("C goes to Comments and Calendar has its own letter", () => {
    expect(actOnKey(key("c"), true)).toEqual({ type: "go", href: "/comments" });
    expect(actOnKey(key("d"), true)).toEqual({ type: "go", href: "/calendar" });
  });

  it("Escape in a box lets go of it, but not in a dialog or a menu, nor after the page used the key", () => {
    // closest() answers for the two selectors fieldToBlur asks: the dialog or menu one, and the box one.
    const el = (o: { box?: boolean; dialog?: boolean; editable?: boolean }) => ({ isContentEditable: !!o.editable, closest: (sel: string) => ((sel.startsWith("dialog") ? o.dialog : o.box) ? {} : null) });
    const esc = (target: unknown, more = {}) => ({ key: "Escape", defaultPrevented: false, target: target as EventTarget, ...more });
    const box = el({ box: true });
    expect(fieldToBlur(esc(box))).toBe(box);
    expect(fieldToBlur(esc(box, { key: "a" }))).toBeNull();
    expect(fieldToBlur(esc(box, { defaultPrevented: true }))).toBeNull();
    expect(fieldToBlur(esc(el({ box: true, dialog: true })))).toBeNull();
    const text = el({ editable: true });
    expect(fieldToBlur(esc(text))).toBe(text);
    expect(fieldToBlur(esc(el({})))).toBeNull();
    expect(fieldToBlur(esc(null))).toBeNull();
  });

  it("Ctrl or Cmd with / opens the help, a plain / does not", () => {
    expect(opensHelp(key("/", { ctrlKey: true }))).toBe(true);
    expect(opensHelp(key("/", { metaKey: true }))).toBe(true);
    expect(opensHelp(key("/"))).toBe(false);
    expect(opensHelp(key("/", { ctrlKey: true, altKey: true }))).toBe(false);
    expect(opensHelp(key("k", { ctrlKey: true }))).toBe(false);
  });

  it("leaves Ctrl, Cmd and Alt to the browser and the page", () => {
    for (const more of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }]) {
      expect(actOnKey(key("g", more), false)).toBeNull();
      expect(actOnKey(key("n", more), false)).toBeNull();
    }
  });

  it("gives every page letter once, and the help lists each", () => {
    expect(new Set(GO_TO.map((g) => g.key)).size).toBe(GO_TO.length);
    const rows = globalGroups().flatMap((g) => g.rows.map((r) => r.keys));
    for (const g of GO_TO) expect(rows).toContain(`G then ${g.key.toUpperCase()}`);
    expect(rows).toContain("N");
    expect(rows).toContain("?");
  });

  it("J and K step through rows; / is the palette's, not a list key", () => {
    expect(actOnKey(key("j"), false)).toEqual({ type: "step", by: 1 });
    expect(actOnKey(key("k"), false)).toEqual({ type: "step", by: -1 });
    expect(actOnKey(key("/"), false)).toBeNull();
    expect(actOnKey(key("j"), true)).toBeNull();
    expect(actOnKey(key("j", { ctrlKey: true }), false)).toBeNull();
  });

  it("moves from the row in focus, stopping at the ends, and starts at the first on J and the last on K", () => {
    const r = ["a", "b", "c"];
    expect(nextRow(r, -1, 1)).toBe("a");
    expect(nextRow(r, -1, -1)).toBe("c");
    expect(nextRow(r, 0, 1)).toBe("b");
    expect(nextRow(r, 2, 1)).toBe("c");
    expect(nextRow(r, 0, -1)).toBe("a");
    expect(nextRow([], 0, 1)).toBeUndefined();
  });

  it("lists the row keys", () => {
    expect(listGroup().rows.map((x) => x.keys)).toEqual(["J or K", "Enter"]);
  });
});

describe("configurable single-key shortcuts", () => {
  it("uses a changed key for Go to and turns off an action set to null", () => {
    const keys = resolveShortcuts({ "go-posts": "q", "new-post": null, "go-accounts": null });
    expect(actOnKey(key("g"), false, keys)).toEqual({ type: "arm" });
    expect(actOnKey(key("q"), true, keys)).toEqual({ type: "go", href: "/posts" });
    expect(actOnKey(key("p"), true, keys)).toBeNull();
    expect(actOnKey(key("n"), false, keys)).toBeNull();
    expect(actOnKey(key("a"), true, keys)).toBeNull();
    const rows = globalGroups(keys).flatMap((g) => g.rows.map((r) => r.keys));
    expect(rows).toContain("G then Q");
    expect(rows).not.toContain("G then P");
    expect(rows).not.toContain("G then A");
    expect(rows).not.toContain("N");
  });

  it("keeps the defaults when a stored override is not a usable single key", () => {
    expect(resolveShortcuts({ "go-posts": "1" })["go-posts"]).toBe("p");
    expect(resolveShortcuts({ "go-posts": " " })["go-posts"]).toBe("p");
    expect(resolveShortcuts({ "go-posts": "Q" })["go-posts"]).toBe("q");
    expect(resolveShortcuts({ "go-posts": null })["go-posts"]).toBeNull();
    expect(resolveShortcuts({})["go-posts"]).toBe("p");
  });

  it("checks what can be a key", () => {
    expect(shortcutKeyProblem("q")).toBeNull();
    expect(shortcutKeyProblem("?")).toBeNull();
    expect(shortcutKeyProblem("0")).toBeNull();
    expect(shortcutKeyProblem("g")).toBeNull();
    for (const bad of ["1", "9", " ", "", "ab", "Enter"]) expect(shortcutKeyProblem(bad), bad).not.toBeNull();
  });

  it("finds keys that clash on the same pages and allows the ones that do not", () => {
    expect(shortcutConflict("new-post", "g")).toBe("go-prefix");
    expect(shortcutConflict("go-prefix", "p")).toBe("go-posts");
    expect(shortcutConflict("go-prefix", "x")).toBeNull();
    expect(shortcutConflict("new-post", "g", { "go-prefix": "q" })).toBeNull();
    expect(shortcutConflict("new-post", "e")).toBe("inbox-done");
    expect(shortcutConflict("inbox-done", "n")).toBe("new-post");
    expect(shortcutConflict("help", "e")).toBe("inbox-done");
    expect(shortcutConflict("inbox-reply", "e")).toBe("inbox-done");
    expect(shortcutConflict("calendar-today", "n")).toBe("new-post");
    expect(shortcutConflict("calendar-today", "e")).toBeNull();
    expect(shortcutConflict("go-home", "p")).toBe("go-posts");
    // Go to letters follow G, so they may share a key with a plain action.
    expect(shortcutConflict("go-home", "n")).toBeNull();
    expect(shortcutConflict("inbox-done", "x")).toBeNull();
    expect(shortcutConflict("inbox-done", "x", { "inbox-reply": "x" })).toBe("inbox-reply");
  });

  it("spells keys for the help, including Off", () => {
    expect(shortcutKeyLabel("j")).toBe("J");
    expect(shortcutKeyLabel("?")).toBe("?");
    expect(shortcutKeyLabel("0")).toBe("0");
    expect(shortcutKeyLabel(null)).toBe("Off");
  });

  it("lists every configurable action once in the settings and its help label", () => {
    const listed = shortcutSettingsGroups.flatMap((g) => g.actions);
    expect(listed.sort()).toEqual(shortcutActions.map((a) => a.id).sort());
    expect(new Set(listed).size).toBe(listed.length);
    for (const id of listed) expect(actionLabel(id).length).toBeGreaterThan(0);
    expect(defaultShortcuts.next).toBe("j");
  });

  it("changes the Go to prefix and shows it in the help", () => {
    const keys = resolveShortcuts({ "go-prefix": "q" });
    expect(actOnKey(key("g"), false, keys)).toBeNull();
    expect(actOnKey(key("q"), false, keys)).toEqual({ type: "arm" });
    expect(actOnKey(key("p"), true, keys)).toEqual({ type: "go", href: "/posts" });
    const rows = globalGroups(keys).flatMap((g) => g.rows.map((r) => r.keys));
    expect(rows).toContain("Q then P");
    expect(rows).not.toContain("G then P");
    // The prefix can be turned off; then Go to is left out of the help.
    const off = resolveShortcuts({ "go-prefix": null });
    expect(actOnKey(key("g"), false, off)).toBeNull();
    expect(globalGroups(off).some((g) => g.title === "Go to")).toBe(false);
  });

  it("rewrites list help when the keys change or turn off", () => {
    const keys = resolveShortcuts({ next: "n", previous: null });
    expect(listGroup(keys).rows.map((x) => x.keys)).toEqual(["N", "Enter"]);
    expect(listGroup(keys).rows[0]!.what).toBe("Next row");
    expect(listGroup(resolveShortcuts({ next: null, previous: null })).rows.map((x) => x.keys)).toEqual(["Enter"]);
  });
});
