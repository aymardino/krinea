"use client";

import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Under a list longer than what is shown: which part this is, and the pages around it. `page`
 *  counts from 0. */
export function Pager({ page, size, total, onPage, label, text }: {
  page: number; size: number; total: number; onPage: (page: number) => void; label: string; text: (from: number, to: number) => string;
}) {
  const c = useTranslations("common");
  if (!total) return null;
  const last = Math.max(0, Math.ceil(total / size) - 1);
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p role="status" className="text-sm tabular-nums text-muted-foreground">{text(page * size + 1, Math.min(total, (page + 1) * size))}</p>
      {last > 0 && (
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => onPage(page - 1)} disabled={page <= 0}><ChevronLeft />{c("previous")}</Button>
          <Button size="sm" variant="outline" onClick={() => onPage(page + 1)} disabled={page >= last}>{c("next")}<ChevronRight /></Button>
        </div>
      )}
    </nav>
  );
}
