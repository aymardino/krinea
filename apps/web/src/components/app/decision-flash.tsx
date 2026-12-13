"use client";

import { useEffect } from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

/** A decision the server has just recorded: `n` tells two decisions apart, `label` is the
 *  decision in words and `title` the title of the record decided. */
export type Flash = { n: number; decision: string; label: string; title: string };

// White text on each: the green and the red of the decisions, and an amber darker than that of
// "maybe", on which white would be hard to read.
const LOOK: { [k: string]: string } = { include: "bg-include", maybe: "bg-[#b45309]", exclude: "bg-exclude" };
// A little longer than the animation (globals.css, .decision-flash), which ends invisible.
const SHOWN_MS = 1600;

/** What the reviewer has just decided, shown for a moment under the header (D-67): the decision
 *  in its colour and the title of the record, which by then has given way to the next one. It
 *  comes once the server has recorded the decision, takes no click and holds nothing up; a new
 *  decision replaces it. Screen readers are told the same words. */
export function DecisionFlash({ flash, onDone }: { flash: Flash | null; onDone: () => void }) {
  const n = flash?.n;
  useEffect(() => {
    if (n === undefined) return;
    const id = window.setTimeout(onDone, SHOWN_MS);
    return () => window.clearTimeout(id);
  }, [n, onDone]);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[4.75rem] z-40 flex justify-center px-4">
      {flash && (
        <p key={flash.n} className={cn("decision-flash flex min-w-0 max-w-xl items-center gap-2 rounded-full py-1.5 pl-1.5 pr-4 text-sm font-semibold text-white shadow-lg", LOOK[flash.decision] ?? "bg-foreground")}>
          <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white/20">
            {flash.decision === "include" ? <Check className="size-3.5" strokeWidth={3} /> : flash.decision === "exclude" ? <X className="size-3.5" strokeWidth={3} /> : "?"}
          </span>
          <span className="shrink-0">{flash.label}</span>
          <span className="min-w-0 truncate font-normal text-white/85">{flash.title}</span>
        </p>
      )}
    </div>
  );
}
