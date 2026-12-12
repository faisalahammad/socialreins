"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { Failure } from "@/lib/auth";

// null while loading.
export type Load<T> = T | Failure | null;

// One call to brain per section, so a slow or failed one never holds the others back. A new `key` or a retry loads again.
// With `enabled` false nothing is asked and the answer stays null (a section that is not showing, like a range nobody picked).
export function useLoad<T>(fn: () => Promise<T | Failure>, key: string, enabled = true): [Load<T>, () => void] {
  const [got, setGot] = useState<{ key: string; value: T | Failure } | null>(null);
  const [tries, setTries] = useState(0);
  const run = useEffectEvent(fn);
  const k = `${key} ${tries}`;
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    run().then((value) => live && setGot({ key: k, value }));
    return () => {
      live = false;
    };
  }, [k, enabled]);
  return [enabled && got?.key === k ? got.value : null, () => setTries((t) => t + 1)];
}
