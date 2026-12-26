"use client";

import { useEffect, useRef } from "react";

/** While a sheet is open, the Back of the phone closes it rather than leave the page: opening it
 *  adds a step to the history, at the same address, which closing it takes back. */
export function useBackCloses(open: boolean, close: () => void) {
  const latest = useRef(close);
  useEffect(() => { latest.current = close; });
  useEffect(() => {
    if (!open) return undefined;
    let pushed = false;
    let popped = false;
    // A moment later: an effect that React runs twice (development) adds one step, not two.
    const timer = window.setTimeout(() => {
      window.history.pushState({ ...window.history.state, sheet: true }, "");
      pushed = true;
    }, 0);
    const onPop = () => { popped = true; latest.current(); };
    window.addEventListener("popstate", onPop);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("popstate", onPop);
      // Left through a link of the sheet, the step on top is that of the page reached: it stays.
      if (pushed && !popped && window.history.state?.sheet) window.history.back();
    };
  }, [open]);
}
