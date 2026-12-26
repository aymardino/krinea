"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Highlight } from "@/components/app/highlight";
import { cn } from "@/lib/utils";

/** The authors on one line, the first ones named and the others a click away: forty-five names
 *  pushed the abstract off the screen. Keyed by the record, it folds again with the next one. */
export function Authors({ authors, search = "", shown = 3, className }: { authors: string; search?: string; shown?: number; className?: string }) {
  const t = useTranslations("review.screening");
  const [open, setOpen] = useState(false);
  if (!authors) return null;
  const names = authors.split(";").map((a) => a.trim()).filter(Boolean);
  const more = names.length - shown;
  // One more than shown takes no more room than the words that would stand for it. What is searched
  // for among the hidden names shows them.
  const term = search.trim().toLowerCase();
  const hidden = names.slice(shown).join("; ").toLowerCase();
  const all = more <= 1 || open || (term.length >= 2 && hidden.includes(term));
  return (
    <p className={cn("text-sm text-muted-foreground", className)}>
      <Highlight text={(all ? names : names.slice(0, shown)).join("; ")} search={search} />
      {more > 1 && (!all || open) && (
        <>
          {" "}
          <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)}
                  className="rounded font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {open ? t("authorsLess") : t("authorsMore", { n: more })}
          </button>
        </>
      )}
    </p>
  );
}
