"use client";

import { memo, useEffect, useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ArrowLeft, ExternalLink, FileText, FileX2 } from "lucide-react";
import { api, type StudyRecord } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { LoadError } from "@/components/ui/load-error";
import { Skeleton } from "@/components/ui/misc";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PdfButton } from "./failure";
import type { Found } from "./quotes";

/** The quote to show in the text: of which field, and where it was found. A new object each time
 *  it is asked for, so that the same one can be asked for twice. */
export type Target = { field: string; label: string; found: Found };
export type PaperTab = "pdf" | "text";
export type PaperText = { text: string | undefined; error: unknown; isFetching: boolean; refetch: () => unknown };

/** The text of the paper as Krinea reads it, with the passage asked for in yellow. */
const TextView = memo(function TextView({ text, target, onBack, className }: { text: string; target: Target | null; onBack: () => void; className?: string }) {
  const t = useTranslations("review.extraction");
  const mark = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!target) return;
    mark.current?.scrollIntoView({ block: "center" });
    mark.current?.focus({ preventScroll: true });
  }, [target]);
  const nodes: ReactNode[] = [];
  let from = 0;
  (target?.found.parts ?? []).forEach((p, i) => {
    nodes.push(text.slice(from, p.start), (
      <mark key={p.start} ref={i === 0 ? mark : undefined} tabIndex={i === 0 ? -1 : undefined}
            className="kw-search focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{text.slice(p.start, p.end)}</mark>
    ));
    from = p.end;
  });
  nodes.push(text.slice(from));
  return (
    // Escape goes back to the field from anywhere in the text.
    <div className={className} onKeyDown={(e) => { if (e.key === "Escape" && target) { e.stopPropagation(); e.preventDefault(); onBack(); } }}>
      {target && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pb-2.5">
          <p role="status" className="min-w-0 flex-1 text-sm">{t(target.found.exact ? "passageOf" : "passageNear", { field: target.label })}</p>
          <Button size="sm" variant="outline" onClick={onBack}><ArrowLeft aria-hidden />{t("backToField")}</Button>
        </div>
      )}
      <div tabIndex={0} role="region" aria-label={t("textTab")} className="min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words rounded-md bg-muted px-4 py-3 text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {nodes}
      </div>
    </div>
  );
});

function PaperBody({ paper, target, onBack, className }: { paper: PaperText; target: Target | null; onBack: () => void; className: string }) {
  const t = useTranslations("review.extraction");
  if (paper.text === undefined) return paper.error ? <LoadError query={{ ...paper, data: undefined }} title={t("textFailed")} /> : <Skeleton className={className} aria-label={t("textLoading")} />;
  if (!paper.text.trim()) return <p className="p-4 text-sm text-muted-foreground">{t("textEmpty")}</p>;
  return <TextView text={paper.text} target={target} onBack={onBack} className={`flex flex-col ${className}`} />;
}

function NoPdf({ record, editable }: { record: StudyRecord; editable: boolean }) {
  const t = useTranslations("review.extraction");
  return (
    <div className="flex flex-col items-center gap-1 px-4 py-10 text-center">
      <FileX2 className="mb-2 size-7 text-muted-foreground" aria-hidden />
      <p className="text-sm font-semibold">{t("noPdf")}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{t("noPdfText")}</p>
      {editable && <div className="mt-4"><PdfButton record={record} label={t("addPdf")} /></div>}
    </div>
  );
}

/** The paper beside the form, on a screen that has room for both: its PDF, and its text where the
 *  quotes are found. It stays in view under the header of the application while the form scrolls. */
export function PaperPanel({ rid, record, revision, editable, paper, tab, onTab, target, onBack }: {
  rid: string; record: StudyRecord; revision: number; editable: boolean; paper: PaperText; tab: PaperTab; onTab: (t: PaperTab) => void; target: Target | null; onBack: () => void;
}) {
  const t = useTranslations("review.extraction");
  const frame = useRef<HTMLIFrameElement>(null);
  const url = api.url(`/reviews/${rid}/records/${record.id}/pdf${revision ? `?v=${revision}` : ""}`);     // another file in place of the first
  // A click in the PDF takes the keyboard with it, and no key reaches the page any more: the form
  // gets it back as soon as the pointer is over the page again.
  useEffect(() => {
    const over = () => { if (frame.current && document.activeElement === frame.current) frame.current.blur(); };
    document.addEventListener("mouseover", over);
    return () => document.removeEventListener("mouseover", over);
  }, []);
  const height = "h-[calc(100vh-10.25rem)] min-h-80";
  return (
    <section aria-label={t("paper")} className="rounded-lg border border-border bg-card p-3 lg:sticky lg:top-[4.5rem] lg:self-start">
      {!record.has_pdf && !paper.text ? <NoPdf record={record} editable={editable} /> : (
        <Tabs value={record.has_pdf ? tab : "text"} onValueChange={(v) => onTab(v as PaperTab)}>
          <div className="flex items-center justify-between gap-2">
            <TabsList>
              {record.has_pdf && <TabsTrigger value="pdf">{t("pdf")}</TabsTrigger>}
              <TabsTrigger value="text">{t("textTab")}</TabsTrigger>
            </TabsList>
            {record.has_pdf && <Button size="sm" variant="ghost" asChild><a href={url} target="_blank" rel="noreferrer"><ExternalLink aria-hidden />{t("openPdf")}<span className="sr-only"> ({t("newTab")})</span></a></Button>}
          </div>
          {/* Both stay in the page: the PDF keeps its place while its text is read. */}
          {record.has_pdf && (
            <TabsContent value="pdf" forceMount className="data-[state=inactive]:hidden">
              <iframe ref={frame} title={t("pdfOf", { title: record.title })} src={`${url}#navpanes=0&view=FitH`} className={`w-full rounded-md border border-border bg-white ${height}`} />
            </TabsContent>
          )}
          <TabsContent value="text"><PaperBody paper={paper} target={target} onBack={onBack} className={height} /></TabsContent>
        </Tabs>
      )}
    </section>
  );
}

/** The paper on a phone: a PDF opens better in the browser's own reader than inside a page, and the
 *  text comes up over the form, at the passage asked for. */
export function PaperBar({ rid, record, editable, paper, open, onOpen, target, onBack }: {
  rid: string; record: StudyRecord; editable: boolean; paper: PaperText; open: boolean; onOpen: (open: boolean) => void; target: Target | null; onBack: () => void;
}) {
  const t = useTranslations("review.extraction");
  const c = useTranslations("common");
  return (
    <>
      {!record.has_pdf && !paper.text ? <div className="rounded-lg border border-border bg-card"><NoPdf record={record} editable={editable} /></div> : (
        <div className="flex flex-wrap gap-2">
          {record.has_pdf && <Button variant="outline" className="flex-1" asChild><a href={api.url(`/reviews/${rid}/records/${record.id}/pdf`)} target="_blank" rel="noreferrer"><ExternalLink aria-hidden />{t("readPdf")}<span className="sr-only"> ({t("newTab")})</span></a></Button>}
          <Button variant="outline" className="flex-1" onClick={() => onOpen(true)}><FileText aria-hidden />{t("textTab")}</Button>
        </div>
      )}
      <Sheet open={open} onOpenChange={(o) => { if (o) onOpen(true); else if (target) onBack(); else onOpen(false); }}>
        <SheetContent title={t("textTab")} closeLabel={c("close")} className="h-[85dvh]">
          <PaperBody paper={paper} target={target} onBack={onBack} className="h-full" />
        </SheetContent>
      </Sheet>
    </>
  );
}
