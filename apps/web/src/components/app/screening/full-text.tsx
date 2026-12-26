"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { FileText, Search, Upload, XCircle } from "lucide-react";
import { api, type StudyRecord } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/** The paper of a record at full-text screening: the document takes the height left in the window,
 *  without the thumbnails of the browser's viewer and as wide as its frame. On a phone, whose
 *  browsers do not show a document inside a page, a button opens it. */
export function FullText({ rec, src, editable, busy, onUpload, onFetch, onRemove, onNotRetrieved, onFocusChange }: {
  rec: StudyRecord; src: string; editable: boolean; busy: { upload: boolean; fetch: boolean; remove: boolean; flag: boolean };
  onUpload: (file: File) => void; onFetch: () => void; onRemove: () => void; onNotRetrieved: () => void;
  /** Whether the keys go to the document rather than to the page. */
  onFocusChange: (inside: boolean) => void;
}) {
  const t = useTranslations("review.screening");
  const input = useRef<HTMLInputElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [dropping, setDropping] = useState(false);
  // A click in the document gives it the keyboard: the shortcuts of the page stop answering. The
  // page takes it back as soon as the pointer leaves the document.
  useEffect(() => {
    const inside = () => document.activeElement === frame.current && !!frame.current;
    const onBlur = () => window.setTimeout(() => onFocusChange(inside()), 0);
    const onFocus = () => onFocusChange(false);
    const onPointer = () => { if (inside()) { frame.current?.blur(); window.focus(); onFocusChange(false); } };
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("pointerover", onPointer);
    return () => { window.removeEventListener("blur", onBlur); window.removeEventListener("focus", onFocus); document.removeEventListener("pointerover", onPointer); };
  }, [onFocusChange]);
  const gone = rec.pdf_status === "not_retrieved";
  const pick = () => input.current?.click();
  return (
    <div className={cn("flex flex-1 flex-col border-t border-border bg-muted/30 px-4 py-3", dropping && "bg-brand-50")}
         onDragOver={(e) => { if (editable && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDropping(true); } }}
         onDragLeave={() => setDropping(false)}
         onDrop={(e) => { setDropping(false); if (!editable) return; e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) onUpload(f); }}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-1 text-sm font-semibold">{t("fullText")}</h3>
        <input ref={input} type="file" accept="application/pdf" className="hidden" tabIndex={-1} aria-hidden
               onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onUpload(f); }} />
        {rec.has_pdf ? (
          <>
            <Button size="sm" variant="outline" asChild><a href={src} target="_blank" rel="noreferrer"><FileText aria-hidden />{t("openPdf")}</a></Button>
            {editable && <Button size="sm" variant="ghost" onClick={pick} disabled={busy.upload}><Upload aria-hidden />{t("replacePdf")}</Button>}
            {editable && <Button size="sm" variant="ghost" onClick={onRemove} disabled={busy.remove}><XCircle aria-hidden />{t("removePdf")}</Button>}
          </>
        ) : editable && (
          <>
            <Button size="sm" variant="outline" onClick={pick} disabled={busy.upload}><Upload aria-hidden />{t("uploadPdf")}</Button>
            {rec.doi && !gone && <Button size="sm" variant="outline" onClick={onFetch} disabled={busy.fetch}><Search aria-hidden />{t(busy.fetch ? "fetchingPdf" : "fetchPdf")}</Button>}
            <Button size="sm" variant={gone ? "secondary" : "ghost"} aria-pressed={gone} onClick={onNotRetrieved} disabled={busy.flag}><XCircle aria-hidden />{t(gone ? "notRetrievedOn" : "notRetrieved")}</Button>
          </>
        )}
      </div>
      {rec.has_pdf
        ? <iframe ref={frame} title={t("pdfTitle", { title: rec.title || t("untitled") })} src={`${src}#navpanes=0&view=FitH`} className="mt-3 min-h-[20rem] w-full flex-1 rounded-lg border border-border bg-white pointer-coarse:max-lg:hidden" />
        : <p className="mt-2 max-w-[66ch] text-sm text-muted-foreground">{t(gone ? "notRetrievedText" : editable ? "noPdf" : "noPdfYet")}</p>}
    </div>
  );
}

export const pdfUrl = (rid: string, id: number, version = 0) => api.url(`/reviews/${rid}/records/${id}/pdf${version ? `?v=${version}` : ""}`);
