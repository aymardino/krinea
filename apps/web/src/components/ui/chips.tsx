"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** The choices of a filter laid out as chips, several ticked at once: what MultiSelect does with
 *  a menu, for a phone (D-74). Nothing ticked means no filter, the `allLabel` chip. */
export function Chips({ label, options, value, onChange, allLabel }: {
  label: string; options: { value: string; label: string; count?: number }[]; value: string[]; onChange: (value: string[]) => void; allLabel: string;
}) {
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  const chip = (key: string, text: string, on: boolean, press: () => void, count?: number) => (
    <button key={key} type="button" aria-pressed={on} onClick={press}
            className={cn("inline-flex min-h-9 pointer-coarse:min-h-11 max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-left text-[0.8125rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          on ? "border-brand-600 bg-brand-50 text-brand-800 dark:border-brand-400 dark:bg-brand-950 dark:text-brand-200" : "border-border bg-card text-foreground")}>
      {on && <Check className="size-3.5 shrink-0" aria-hidden />}<span className="min-w-0 break-words">{text}</span>{count !== undefined && <span className="tabular-nums text-muted-foreground">{count}</span>}
    </button>
  );
  // A value ticked before its option went away (a label no record has any more) still filters:
  // it keeps its chip, so that it can be unticked.
  const known = new Set(options.map((o) => o.value));
  const shown = [...options, ...value.filter((v) => !known.has(v)).map((v) => ({ value: v, label: v, count: undefined }))];
  return (
    <div role="group" aria-label={label}>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {chip("", allLabel, !value.length, () => onChange([]))}
        {shown.map((o) => chip(o.value, o.label, value.includes(o.value), () => toggle(o.value), o.count))}
      </div>
    </div>
  );
}
