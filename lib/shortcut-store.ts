"use client";

import { useSyncExternalStore } from "react";
import { normalizeShortcutKey, shortcutActions, shortcutKeyProblem, type ShortcutId, type ShortcutOverrides } from "@/lib/shortcuts";

// The single-key shortcuts a person changed, kept in this browser under `sr-shortcuts`: { "<action id>": "<key>" | null }.
// A missing action uses its default; null turns that shortcut off. Keys with Ctrl or Cmd, and Enter, Escape, Space and
// the arrows, stay fixed and are not stored here.
const KEY = "sr-shortcuts";
const CHANGE = "sr-shortcuts-change";
const EMPTY: ShortcutOverrides = {};

// While the settings page is waiting for a key to assign, the app's own shortcut listener stays quiet.
let capturing = false;
export const setShortcutCapture = (on: boolean) => {
  capturing = on;
};
export const shortcutCaptureActive = () => capturing;

function parse(raw: string | null): ShortcutOverrides {
  if (!raw) return EMPTY;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return EMPTY;
    const out: ShortcutOverrides = {};
    for (const action of shortcutActions) {
      if (!Object.prototype.hasOwnProperty.call(value, action.id)) continue;
      const item = (value as Record<string, unknown>)[action.id];
      if (item === null) out[action.id] = null;
      else if (typeof item === "string") {
        const key = normalizeShortcutKey(item);
        if (!shortcutKeyProblem(key)) out[action.id] = key;
      }
    }
    return out;
  } catch {
    return EMPTY;
  }
}

let cachedRaw: string | null | undefined;
let cached: ShortcutOverrides = EMPTY;
function snapshot(): ShortcutOverrides {
  if (typeof window === "undefined") return EMPTY;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    raw = null;
  }
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  cached = parse(raw);
  return cached;
}

function subscribe(callback: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE, callback);
  };
}

export function useShortcutOverrides(): ShortcutOverrides {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

function write(next: ShortcutOverrides) {
  try {
    if (Object.keys(next).length === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  cachedRaw = undefined;
  window.dispatchEvent(new Event(CHANGE));
}

export function setShortcutKey(id: ShortcutId, key: string | null) {
  const next = { ...snapshot() };
  next[id] = key === null ? null : normalizeShortcutKey(key);
  write(next);
}

export function resetShortcutKey(id: ShortcutId) {
  const next = { ...snapshot() };
  delete next[id];
  write(next);
}

export function resetAllShortcuts() {
  write({});
}
