"use client";

import { useEffect, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { useTranslations } from "next-intl";
import { Check, CircleHelp, Keyboard, Pencil, Undo2, X } from "lucide-react";
import type { Decision } from "@/lib/api";
import { useBackCloses } from "@/lib/use-back-closes";
import { useStored } from "@/lib/use-stored";
import { cn } from "@/lib/utils";
import { ReasonPanel, Reasons } from "@/components/app/screening/reasons";
import type { Choice } from "@/components/app/screening/shared";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Kbd } from "@/components/ui/misc";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetClose, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

// The "No reason" choice of the exclusion reason (a select item cannot have an empty value).
const NO_REASON = "__none__";
const KEY: { [c in Choice]: string } = { include: "I", maybe: "M", exclude: "E" };
const FILLED: { [c in Choice]: string } = {
  include: "border-include bg-include text-white hover:bg-include",
  maybe: "border-maybe-ink bg-maybe-ink text-white hover:bg-maybe-ink",
  exclude: "border-exclude bg-exclude text-white hover:bg-exclude",
};
const CHIP: { [d: string]: string } = {
  include: "bg-include-bg text-include", exclude: "bg-exclude-bg text-exclude", maybe: "bg-maybe-bg text-maybe-ink",
};

/** The mark of a decision, the same everywhere: its shape says it without its colour (D-20). */
export function DecisionIcon({ decision, className }: { decision: string; className?: string }) {
  const Icon = decision === "include" ? Check : decision === "exclude" ? X : CircleHelp;
  return <Icon className={className} aria-hidden />;
}

/** The votes on a record, each in the colour of its decision with its reason and its note. */
export function Votes({ votes, me }: { votes: Decision[]; me?: string }) {
  const t = useTranslations("review.screening");
  const c = useTranslations("common");
  return (
    <ul className="flex flex-wrap gap-1.5">
      {votes.map((d) => (
        <li key={d.reviewer} className={cn("inline-flex min-w-0 max-w-full items-start gap-1.5 rounded-md px-2 py-1 text-xs leading-snug", CHIP[d.decision] ?? "bg-muted")}>
          <DecisionIcon decision={d.decision} className="mt-px size-3.5 shrink-0" />
          <span className="min-w-0 break-words">
            {t("settle.vote", { name: d.reviewer === me ? t("settle.you") : d.name || "?", decision: c(`decision.${d.decision}` as "decision.include") })}
            {d.reason && <span className="font-normal text-foreground"> · {d.reason}</span>}
            {d.note && <span className="font-normal text-foreground"> · {t("quoted", { text: d.note })}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

export type BarProps = {
  barRef: RefObject<HTMLDivElement | null>;
  narrow: boolean;
  /** The decision there is already, whose button is filled. */
  current: string | undefined;
  onDecide: (choice: Choice) => void;
  /** Set when the decision settles the record for the team, with the votes it settles. */
  settle: { votes: Decision[]; settled?: Decision; me?: string; onOwn?: () => void; onClear: () => void } | null;
  /** Set when an admin has asked to change their own vote on a record to settle. */
  onBackToSettle?: () => void;
  reasons: string[];
  fields: { reason: string; note: string; labels: string };
  onField: (patch: { reason?: string; note?: string; labels?: string }) => void;
  onLabelsDone: () => void;
  /** After a reason is chosen, the focus goes to the record: the letters decide again. */
  onReasonDone: () => void;
  /** Asking why a full text is excluded. */
  asking: boolean;
  onAnswer: (reason: string) => void;
  onStopAsking: () => void;
  undo: { label: string; busy: boolean; run: () => void } | null;
  onHelp: () => void;
  notice?: ReactNode;
  hint?: ReactNode;
};

/** What decides of the record on screen (D-74 on a phone): the three buttons on one row, always at
 *  the same place at the foot of the window; what goes with the decision, folded beside them; the
 *  last decision to take back. On a record where the votes differ, the same buttons settle it for
 *  the team, with the votes above them (D-77). */
export function DecisionBar(p: BarProps) {
  const t = useTranslations("review.screening");
  const c = useTranslations("common");
  const word = (d: Choice) => c(`decision.${d}` as "decision.include");
  // Settling is choosing: "maybe" would leave the record where it is.
  const choices: Choice[] = p.settle ? ["include", "exclude"] : ["include", "maybe", "exclude"];
  const order = p.narrow ? [...choices].reverse() : choices;
  const button = (d: Choice) => {
    const on = p.current === d;
    return (
      <Button key={d} variant={d} aria-pressed={on} className={cn(p.narrow ? "h-auto min-h-12 min-w-0 px-1 short:min-h-11 short:text-[0.8125rem] @max-[21rem]:[&_svg]:hidden short:@max-[24rem]:[&_svg]:hidden" : "pointer-coarse:h-12", on && FILLED[d])}
              onKeyDown={(e: KeyboardEvent) => { if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault(); }}
              onClick={() => p.onDecide(d)}>
        {p.narrow ? <DecisionIcon decision={d} /> : on && <DecisionIcon decision={d} />}{word(d)}
        {!p.narrow && <Kbd className={cn(on && "border-white/40 bg-white/20 text-inherit")}>{KEY[d]}</Kbd>}
      </Button>
    );
  };
  const typed = [p.fields.reason && t("reasonShort", { reason: p.fields.reason }), p.fields.labels.trim(), p.fields.note.trim() && t("quoted", { text: p.fields.note.trim() })].filter(Boolean).join(" · ");
  const settling = p.settle && (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-sm font-semibold">{p.settle.settled ? t("settle.current", { decision: word(p.settle.settled.decision as Choice) }) : t("settle.title")}</p>
        {p.settle.settled && <Button variant="link" size="xs" className="h-auto min-h-6 px-0 pointer-coarse:min-h-9" onClick={p.settle.onClear}>{t("settle.clear")}</Button>}
        {p.settle.onOwn && <Button variant="link" size="xs" className="h-auto min-h-6 px-0 whitespace-normal text-left text-muted-foreground pointer-coarse:min-h-9" onClick={p.settle.onOwn}>{t("settle.own")}</Button>}
      </div>
      <Votes votes={p.settle.votes} me={p.settle.me} />
    </div>
  );
  const own = p.onBackToSettle && (
    <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
      {t("settle.ownNow")}<Button variant="link" size="xs" className="h-auto min-h-6 px-0 pointer-coarse:min-h-9" onClick={p.onBackToSettle}>{t("settle.back")}</Button>
    </p>
  );
  const undo = p.undo && (
    <Button variant="ghost" size="sm" className={cn("shrink-0", p.narrow && "min-h-11 px-2 text-[0.8125rem] short:min-w-11 short:@max-[18rem]:hidden")} onClick={p.undo.run} aria-disabled={p.undo.busy} title={t("undoHint")}>
      <Undo2 aria-hidden /><span className={cn("min-w-0 truncate", p.narrow && "short:sr-only")}>{t("undoLast", { decision: p.undo.label })}</span>
    </Button>
  );
  const Bar = p.narrow ? PhoneBar : DesktopBar;
  return <Bar {...p} typed={typed} settling={settling} own={own} undoButton={undo} buttons={order.map(button)} />;
}

type Laid = BarProps & { typed: string; settling: ReactNode; own: ReactNode; undoButton: ReactNode; buttons: ReactNode };

function DesktopBar({ barRef, ...p }: Laid) {
  const t = useTranslations("review.screening");
  const [open, setOpen] = useStored<"yes" | "no">("details", "no");
  return (
    <div ref={barRef} data-decision-bar="" className="sticky bottom-0 z-10 mt-auto space-y-3 rounded-b-lg border-t border-border bg-card px-4 py-3">
      {p.notice}
      {p.asking && <ReasonPanel reasons={p.reasons} onPick={p.onAnswer} onClose={p.onStopAsking} />}
      {p.settling}
      {p.own}
      {open === "yes" && <div id="decision-details"><Details {...p} /></div>}
      <div className="flex items-center gap-2">
        {p.buttons}
        <button type="button" aria-expanded={open === "yes"} aria-controls="decision-details" onClick={() => setOpen(open === "yes" ? "no" : "yes")}
                className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-[0.8125rem] text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-12">
          <Pencil className="size-3.5 shrink-0" aria-hidden /><span className={cn("min-w-0 truncate", p.typed && open === "no" && "text-foreground")}>{(open === "no" && p.typed) || t("details")}</span>
        </button>
        {p.undoButton}
        <Tooltip>
          <TooltipTrigger asChild><Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground" aria-label={t("help.title")} onClick={p.onHelp}><Keyboard aria-hidden /></Button></TooltipTrigger>
          <TooltipContent>{t("help.title")}</TooltipContent>
        </Tooltip>
      </div>
      {p.hint}
    </div>
  );
}

function PhoneBar({ barRef, ...p }: Laid) {
  const t = useTranslations("review.screening");
  const c = useTranslations("common");
  const [open, setOpen] = useState(false);
  const close = () => { p.onLabelsDone(); setOpen(false); };
  useBackCloses(open, close);
  useBackCloses(p.asking, p.onStopAsking);
  // The bar holds to the bottom as long as it leaves the window to the record: with a very large text,
  // it stands after it instead of hiding it.
  const [tall, setTall] = useState(false);
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return undefined;
    const watch = new ResizeObserver(() => setTall(bar.offsetHeight > window.innerHeight * 0.55));
    watch.observe(bar);
    return () => watch.disconnect();
  }, [barRef]);
  return (
    // In a window with little height (a small phone, or one on its side), everything is on one row.
    <div ref={barRef} data-decision-bar=""
         className={cn("@container z-10 mt-auto flex flex-col gap-2 rounded-b-lg border-t border-border bg-card p-3 short:gap-1.5 short:py-1.5", !tall && "sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))]")}>
      {p.notice}
      {p.hint}
      {p.settling}
      {p.own}
      <div className="flex flex-col gap-2 short:flex-row short:items-center short:gap-1">
        <div className="flex min-w-0 items-center gap-2 short:gap-0">
          <Sheet open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
            <SheetTrigger className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md text-left text-[0.8125rem] text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring short:min-w-11 short:justify-center">
              <Pencil className="size-4 shrink-0" aria-hidden /><span className={cn("min-w-0 truncate short:sr-only", p.typed && "text-foreground")}>{p.typed || t("details")}</span>
            </SheetTrigger>
            <SheetContent title={t("details")} closeLabel={c("close")} footer={<SheetClose asChild><Button className="h-11 flex-1">{t("detailsDone")}</Button></SheetClose>}>
              <Details {...p} big />
            </SheetContent>
          </Sheet>
          {p.undoButton}
        </div>
        <div className="grid auto-cols-fr grid-flow-col gap-2 short:flex-1 short:gap-1.5 @max-[13rem]:grid-flow-row">{p.buttons}</div>
      </div>
      <Sheet open={p.asking} onOpenChange={(o) => { if (!o) p.onStopAsking(); }}>
        <SheetContent title={t("why.title")} closeLabel={c("close")}><Reasons big reasons={p.reasons} onPick={p.onAnswer} /></SheetContent>
      </Sheet>
    </div>
  );
}

/** What goes with a decision: its reason, a note, and the labels of the record. */
function Details({ reasons, fields, onField, onLabelsDone, onReasonDone, big, settle }: Omit<BarProps, "barRef"> & { big?: boolean }) {
  const t = useTranslations("review.screening");
  const tall = big ? "h-11 text-base" : "";
  return (
    <div className="space-y-2">
      <div className={cn("grid gap-3", !big && "md:grid-cols-3")}>
        <div className="min-w-0 space-y-1">
          <Label htmlFor="decision-reason" className="text-xs text-muted-foreground">{t("reason")}</Label>
          {/* "No reason" empties the field, so an exclusion can go without one (D-39), even when a
              suggestion had proposed one. */}
          <Select value={fields.reason || NO_REASON} onValueChange={(v) => onField({ reason: v === NO_REASON ? "" : v })}>
            <SelectTrigger id="decision-reason" className={tall}><SelectValue /></SelectTrigger>
            <SelectContent onCloseAutoFocus={big ? undefined : (e) => { e.preventDefault(); onReasonDone(); }}>
              <SelectItem value={NO_REASON} className="text-muted-foreground">{t("noReason")}</SelectItem>
              {/* A reason since renamed or removed from the review's list is still the one that would
                  be saved: the field shows it rather than nothing. */}
              {[...new Set([...reasons, fields.reason].filter(Boolean))].map((r, i) => <SelectItem key={r} value={r}>{!big && i < 9 ? `${i + 1} · ${r}` : r}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0 space-y-1">
          <Label htmlFor="decision-labels" className="text-xs text-muted-foreground">{t("labels")}</Label>
          <Input id="decision-labels" className={tall} placeholder={t("labelsHint")} value={fields.labels} onChange={(e) => onField({ labels: e.target.value })} onBlur={onLabelsDone} />
        </div>
        <div className="min-w-0 space-y-1">
          <Label htmlFor="decision-note" className="text-xs text-muted-foreground">{t(settle ? "settle.note" : "note")}</Label>
          <Textarea id="decision-note" className={big ? "text-base" : "min-h-9 md:h-9"} placeholder={t("addNote")} value={fields.note} onChange={(e) => onField({ note: e.target.value })} />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t("detailsHint")}</p>
    </div>
  );
}
