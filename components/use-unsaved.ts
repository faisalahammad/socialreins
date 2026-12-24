"use client";

import { useEffect } from "react";

// Asks before a reload or a closed tab while something typed is not saved. `still` (it must not change between renders) is
// asked at that moment, for text kept outside React state.
export function useUnsavedWarning(unsaved: boolean, still?: () => boolean) {
  useEffect(() => {
    if (!unsaved) return;
    const ask = (e: BeforeUnloadEvent) => {
      if (!still || still()) e.preventDefault();
    };
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [unsaved, still]);
}
