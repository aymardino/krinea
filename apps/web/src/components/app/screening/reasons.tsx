"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Kbd } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

/** The reasons to exclude, numbered as the keys that choose them. "Without a reason" is the last
 *  one (D-39). */
export function Reasons({ reasons, big, onPick }: { reasons: string[]; big?: boolean; onPick: (reason: string) => void }) {
  const t = useTranslations("review.screening");
  const row = cn("flex w-full items-center gap-2 rounded-md border border-border bg-card px-3 text-left text-sm transition-colors hover:border-exclude/40 hover:bg-exclude-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11",
                 big ? "min-h-11 py-2.5" : "min-h-9 py-1.5");
  return (
    <ul className={cn("grid gap-2", !big && "sm:grid-cols-2")}>
      {reasons.map((r, i) => (
        <li key={r}><button type="button" className={row} onClick={() => onPick(r)}>{!big && i < 9 && <Kbd>{i + 1}</Kbd>}<span className="min-w-0 break-words">{r}</span></button></li>
      ))}
      <li><button type="button" className={cn(row, "border-dashed text-muted-foreground")} onClick={() => onPick("")}>{!big && <Kbd>0</Kbd>}<span>{t("why.none")}</span></button></li>
    </ul>
  );
}

/** Asked above the decision bar when a full text is excluded without a reason: PRISMA counts the
 *  full texts excluded by reason. The digits answer, Escape goes back to the record. */
export function ReasonPanel({ reasons, onPick, onClose }: { reasons: string[]; onPick: (reason: string) => void; onClose: () => void }) {
  const t = useTranslations("review.screening");
  const c = useTranslations("common");
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(onClose);
  useEffect(() => { latest.current = onClose; });
  useEffect(() => { box.current?.querySelector("button")?.focus(); }, []);
  return (
    <div ref={box} role="dialog" aria-labelledby="why-title" className="space-y-3 rounded-lg border border-exclude/30 bg-card p-3 shadow-pop"
         onKeyDown={(e) => {
           if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
           const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("ul button")];
           const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
           const to = e.key === "ArrowDown" || e.key === "ArrowRight" ? at + 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? at - 1 : null;
           if (to !== null) { buttons[(to + buttons.length) % buttons.length]?.focus(); e.preventDefault(); return; }
           if (/^\d$/.test(e.key) && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
             const n = Number(e.key);
             if (n === 0) onPick("");
             else if (reasons[n - 1]) onPick(reasons[n - 1]);
             e.preventDefault();
           }
         }}>
      <div className="flex items-center justify-between gap-3">
        <p id="why-title" className="text-sm font-semibold">{t("why.title")}</p>
        <button type="button" onClick={onClose} className="flex items-center gap-1.5 rounded text-xs text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{c("cancel")}<Kbd>{t("keys.escape")}</Kbd></button>
      </div>
      <Reasons reasons={reasons} onPick={onPick} />
    </div>
  );
}
