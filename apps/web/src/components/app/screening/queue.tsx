"use client";

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Bot, ChevronLeft, ChevronRight, FileText, Lightbulb, PencilLine } from "lucide-react";
import type { StudyRecord } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Highlight } from "@/components/app/highlight";
import { DecisionIcon } from "@/components/app/screening/decision-bar";
import { Button } from "@/components/ui/button";

const INK: { [d: string]: string } = { include: "text-include", maybe: "text-maybe-ink", exclude: "text-exclude" };

/** The list of the records, beside the one on screen: as tall as the window allows and never less
 *  than about five records, the page scrolling instead when the window is short. One stop of the
 *  Tab key: the arrows go up and down in it. Not on a phone, where it stood between the filters and
 *  the record to decide (D-74). */
export function Queue({ items, total, offset, pageSize, currentId, index, search, stale, loading, head, empty, drafted, onOpen, onPage, onStep }: {
  items: StudyRecord[]; total: number; offset: number; pageSize: number; currentId: number | undefined; index: number; search: string;
  stale: boolean; loading: boolean; head: ReactNode; empty: string;
  /** Whether a note has been typed for this record and not sent. */
  drafted: (id: number) => boolean;
  onOpen: (index: number) => void; onPage: (offset: number, last?: boolean) => void; onStep: (delta: number) => void;
}) {
  const t = useTranslations("review.screening");
  const c = useTranslations("common");
  const word = (d: string) => c(`decision.${d}` as "decision.include");
  const list = useRef<HTMLOListElement>(null);
  // The row of the record on screen stays in sight in the list; the page itself does not move.
  useEffect(() => {
    const box = list.current;
    const row = box?.querySelector<HTMLElement>("[aria-current]");
    if (!box || !row) return;
    const [top, bottom] = [row.offsetTop - box.offsetTop, row.offsetTop - box.offsetTop + row.offsetHeight];
    if (top < box.scrollTop + 40) box.scrollTop = Math.max(0, top - 40);
    else if (bottom > box.scrollTop + box.clientHeight - 40) box.scrollTop = bottom - box.clientHeight + 40;
  }, [currentId]);
  const onKeyDown = (e: KeyboardEvent<HTMLOListElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey || !(e.target as HTMLElement).matches("[data-row]")) return;
    const to = e.key === "ArrowDown" ? index + 1 : e.key === "ArrowUp" ? index - 1 : e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    e.stopPropagation();
    const at = Math.min(items.length - 1, Math.max(0, to));
    if (!items[at]) return;
    onOpen(at);
    list.current?.querySelector<HTMLElement>(`[data-row="${items[at].id}"]`)?.focus({ preventScroll: true });
  };
  const more = "w-full rounded-lg px-2.5 py-2 text-left text-xs font-medium text-primary hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
  return (
    <aside aria-label={t("listTitle")} className="flex max-h-[max(calc(100vh_-_12rem),28rem)] flex-col rounded-lg border border-border bg-card lg:self-start lg:[@media(min-height:34rem)]:sticky lg:[@media(min-height:34rem)]:top-[4.5rem]">
      <div className="space-y-2 border-b border-border p-3">{head}</div>
      {/* relative: the texts for screen readers on the marks (absolutely positioned) scroll with the
          list. Without it they keep their place in the full list, outside its scrolling box, and the
          page scrolls far below its content. */}
      <ol ref={list} onKeyDown={onKeyDown} className={cn("scrollbar-thin relative flex-1 overflow-y-auto p-1.5 transition-opacity", stale && "opacity-60")}>
        {offset > 0 && <li><button type="button" onClick={() => onPage(Math.max(0, offset - pageSize), true)} className={more}>{t("pagePrev", { n: Math.min(pageSize, offset) })}</button></li>}
        {items.map((r, i) => {
          const on = r.id === currentId;
          return (
            <li key={r.id}>
              <button type="button" data-row={r.id} tabIndex={on ? 0 : -1} aria-current={on ? "true" : undefined} onClick={() => onOpen(i)}
                      className={cn("w-full rounded-lg px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring", on ? "bg-brand-50 shadow-[inset_3px_0_0_var(--brand-500)]" : "hover:bg-muted")}>
                <span className={cn("line-clamp-2 text-xs leading-snug", on ? "font-semibold" : "font-medium")}>{r.title ? <Highlight text={r.title} search={search} /> : t("untitled")}</span>
                <span className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="tabular-nums">{offset + i + 1}</span>{r.year && <span>· {r.year}</span>}
                  {r.ai && <Mark decision={r.ai.decision} text={t("aiListMark", { decision: word(r.ai.decision) })}><Bot className="size-3.5" aria-hidden /></Mark>}
                  {r.learned && !r.my_decision && <Mark decision={r.learned.decision} text={t("learnedListMark", { decision: word(r.learned.decision) })}><Lightbulb className="size-3.5" aria-hidden /></Mark>}
                  {r.has_pdf && <span title="PDF" className="inline-flex"><FileText className="size-3.5" aria-hidden /><span className="sr-only">PDF</span></span>}
                  {drafted(r.id) && <span title={t("unsent")} className="inline-flex text-foreground"><PencilLine className="size-3.5" aria-hidden /><span className="sr-only">{t("unsent")}</span></span>}
                  {r.my_decision && <Mark decision={r.my_decision.decision} text={t("myDecisionMark", { decision: word(r.my_decision.decision) })} className="ml-auto"><DecisionIcon decision={r.my_decision.decision} className="size-3.5 [stroke-width:3]" /></Mark>}
                </span>
              </button>
            </li>
          );
        })}
        {offset + items.length < total && <li><button type="button" onClick={() => onPage(offset + pageSize)} className={more}>{t("pageNext", { n: Math.min(pageSize, total - offset - items.length) })}</button></li>}
        {loading && <li className="p-3 text-xs text-muted-foreground">{c("loading")}</li>}
        {!loading && !items.length && <li className="p-3 text-xs text-muted-foreground">{empty}</li>}
      </ol>
      <div className="flex items-center justify-between border-t border-border p-2 text-xs text-muted-foreground">
        <Button size="xs" variant="ghost" onClick={() => onStep(-1)} disabled={offset + index <= 0}><ChevronLeft aria-hidden />{c("previous")}</Button>
        <span className="tabular-nums">{items.length ? `${offset + index + 1} / ${total || items.length}` : "0"}</span>
        <Button size="xs" variant="ghost" onClick={() => onStep(1)} disabled={offset + index >= total - 1}>{c("next")}<ChevronRight aria-hidden /></Button>
      </div>
    </aside>
  );
}

function Mark({ decision, text, className, children }: { decision: string; text: string; className?: string; children: ReactNode }) {
  return <span title={text} className={cn("inline-flex", INK[decision], className)}>{children}<span className="sr-only">{text}</span></span>;
}
