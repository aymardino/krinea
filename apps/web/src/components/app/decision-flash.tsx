"use client";

import { useEffect, useState } from "react";
import { Check, Undo2, X } from "lucide-react";
import { cn } from "@/lib/utils";

/** What the page has just recorded: `n` tells two messages apart, `decision` is the decision
 *  taken ("undone" once it has been taken back), `label` says it in words and `title` is the
 *  title of the record. */
export type Flash = { n: number; decision: string; label: string; title: string };
/** The way back from the decision shown (D-71): the words of its button, the hint that names
 *  its key, whether the decision is being taken back, and what takes it back. */
export type FlashUndo = { label: string; hint: string; busy: boolean; run: () => void };

// White text on each: the green and the red of the decisions, an amber darker than that of
// "maybe", on which white would be hard to read, and a dark grey for a decision taken back.
const LOOK: { [k: string]: string } = { include: "bg-include-solid", maybe: "bg-[#b45309]", exclude: "bg-exclude-solid", undone: "bg-[#334155]" };
// How long a message stays before it fades (globals.css, .decision-flash-out): the time to
// reach its Undo when it has one (D-71), a moment otherwise.
const SHOWN_MS = 1300;
const SHOWN_UNDO_MS = 6000;
const FADE_MS = 300;

/** What the reviewer has just decided, shown under the header (D-67): the decision in its colour
 *  and the title of the record, which by then has given way to the next one. On a phone it lies
 *  over the strip above the card, and leaves the card free (D-74). It comes once the
 *  server has recorded the decision and holds nothing up; a new decision replaces it. With
 *  `undo` it stays six seconds and carries a button that takes the decision back (D-71): a
 *  pointer over it or the focus in it keeps it there. Screen readers are told the same words. */
export function DecisionFlash({ flash, onDone, undo }: { flash: Flash | null; onDone: () => void; undo?: FlashUndo }) {
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[4.75rem] z-40 flex justify-center px-4 max-lg:top-[3.875rem]">
      {flash && <Pill key={flash.n} flash={flash} onDone={onDone} undo={undo} />}
    </div>
  );
}

// One message. It is keyed by `n` above, so that each one starts its own stay.
function Pill({ flash, onDone, undo }: { flash: Flash; onDone: () => void; undo?: FlashUndo }) {
  const [held, setHeld] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const stay = undo ? SHOWN_UNDO_MS : SHOWN_MS;
  const busy = !!undo?.busy;
  useEffect(() => {
    if (held || busy) return undefined;
    const fade = window.setTimeout(() => setLeaving(true), stay);
    const done = window.setTimeout(onDone, stay + FADE_MS);
    return () => { window.clearTimeout(fade); window.clearTimeout(done); };
  }, [held, busy, stay, onDone]);
  const hold = () => { setHeld(true); setLeaving(false); };
  const release = () => setHeld(false);
  return (
    // A tap on it, beside its button, sends it away: on a phone it lies over the strip (D-74).
    <div onClick={(e) => { if ((e.nativeEvent as PointerEvent).pointerType === "touch" && !(e.target as Element).closest("button")) onDone(); }}
         onPointerEnter={hold} onPointerLeave={release} onFocus={hold} onBlur={release}
         className={cn("decision-flash flex min-w-0 max-w-xl items-center gap-2 rounded-full py-1.5 pl-1.5 text-sm font-semibold text-white shadow-lg",
                       undo ? "pointer-events-auto pr-1.5" : "pr-4", leaving && "decision-flash-out", LOOK[flash.decision] ?? "bg-[#334155]")}>
      <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white/20">
        {flash.decision === "include" ? <Check className="size-3.5" strokeWidth={3} />
          : flash.decision === "exclude" ? <X className="size-3.5" strokeWidth={3} />
          : flash.decision === "maybe" ? "?" : <Undo2 className="size-3.5" strokeWidth={3} />}
      </span>
      <span className="shrink-0">{flash.label}</span>
      <span className="min-w-0 truncate font-normal text-white/85">{flash.title}</span>
      {undo && (
        <button type="button" onClick={undo.run} disabled={undo.busy} title={undo.hint}
                className="ml-1 flex shrink-0 items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold transition-colors hover:bg-white/35 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white disabled:opacity-60">
          <Undo2 className="size-3.5" aria-hidden />
          {undo.label}
          <kbd aria-hidden className="hidden rounded bg-white/25 px-1 font-sans text-[10px] leading-4 md:inline">Z</kbd>
        </button>
      )}
    </div>
  );
}
