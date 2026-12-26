"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CircleAlert, CircleCheck, FileText, Pencil, Trash2, Upload, X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { api, ApiError, type ImportContents, type ImportRow } from "@/lib/api";
import { guessDatabase } from "@/lib/databases";
import { useErrorText, useErrorToast } from "@/lib/errors";
import { guideHref } from "@/lib/guide";
import { cn, formatDate, formatNumber } from "@/lib/utils";
import { useNarrow } from "@/lib/use-narrow";
import { DatabaseField } from "@/components/app/database-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { LoadError, loadFailed } from "@/components/ui/load-error";
import { Skeleton } from "@/components/ui/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

const FORMATS = ".ris,.bib,.txt,.nbib,.csv,.tsv,.xlsx,.xls";

type Waiting = {
  key: string; file: File; source: string; several: string[];
  state: "ready" | "sending" | "done" | "error"; imported?: ImportRow; error?: string;
};

/** Adds files to the review: they are chosen or dropped, each is given its database, then they are
 *  sent one after the other. What became of each file stays on the page until it is closed. */
export function ImportFiles({ rid, imports, onImported, onDetect }: { rid: string; imports: ImportRow[]; onImported: () => void; onDetect: () => void }) {
  const t = useTranslations("review.data");
  const c = useTranslations("common");
  const locale = useLocale();
  const errorText = useErrorText();
  const [rows, setRows] = useState<Waiting[]>([]);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const update = (key: string, patch: Partial<Waiting>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const choose = async (files: File[]) => {
    if (!files.length) return;
    const stamp = Date.now();
    const fresh = await Promise.all(files.map(async (file, i): Promise<Waiting> => {
      const { name, several } = await guessDatabase(file);
      return { key: `${stamp}-${i}`, file, source: name, several, state: "ready" };
    }));
    // The files already imported leave the list when others are chosen; the refused ones stay.
    setRows((rs) => [...rs.filter((r) => r.state !== "done"), ...fresh]);
  };

  const ready = rows.filter((r) => r.state === "ready");
  const send = async () => {
    setBusy(true);
    for (const row of ready) {
      update(row.key, { state: "sending" });
      const form = new FormData();
      form.append("files", row.file);
      form.append("source_db", row.source);
      try {
        const [out] = await api.upload<ImportRow[]>(`/reviews/${rid}/imports`, form);
        // A file that could not be read is an answer like another for the server, not for the reader.
        update(row.key, out.error ? { state: "error", error: errorText(new ApiError(400, out.error, { code: out.code, params: out.params })) } : { state: "done", imported: out });
      } catch (e) {
        update(row.key, { state: "error", error: errorText(e) });
      }
    }
    setBusy(false);
    onImported();
  };
  const imported = rows.filter((r) => r.state === "done").length;

  return (
    <section aria-labelledby="add-files" className="space-y-3">
      <h2 id="add-files" className="sr-only">{t("upload")}</h2>
      <label onDragOver={(e) => { e.preventDefault(); if (!busy) setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
             onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) void choose(Array.from(e.dataTransfer.files)); }}
             className={cn("flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-ink-300 bg-card px-6 text-center transition-colors hover:border-brand-500 hover:bg-brand-50 has-focus-visible:border-brand-500 has-focus-visible:ring-2 has-focus-visible:ring-ring dark:hover:bg-brand-950",
               imports.length || rows.length ? "py-5" : "py-14", over && "border-brand-500 bg-brand-50 dark:bg-brand-950", busy && "pointer-events-none opacity-60")}>
        <input ref={input} type="file" multiple accept={FORMATS} className="sr-only" disabled={busy}
               onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ""; void choose(files); }} />
        <span className="flex items-center gap-2 text-sm font-semibold text-primary"><Upload className="size-4" aria-hidden />{t(imports.length ? "dropMore" : "drop")}</span>
        <span className="text-xs text-muted-foreground">{t("uploadHint")}</span>
      </label>
      {!imports.length && !rows.length && <p className="text-sm text-muted-foreground">{t("uploadHelp")} <Link href={guideHref("import")} className="text-primary underline underline-offset-4">{t("uploadGuide")}</Link></p>}

      {rows.length > 0 && (
        <Card>
          <CardHeader><CardTitle>{t(ready.length || busy ? "chosen" : "results")}</CardTitle>{ready.length > 0 && <CardDescription>{t("chosenText")}</CardDescription>}</CardHeader>
          <CardContent className="space-y-4">
            <ul className="divide-y divide-border border-y border-border" aria-live="polite">
              {rows.map((r) => {
                const again = r.state === "ready" && imports.some((i) => i.filename === r.file.name);
                return (
                  <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-2 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)_auto] sm:gap-x-6">
                    <div className="min-w-0">
                      <p className="flex items-start gap-2 font-medium">
                        {r.state === "done" ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-include" aria-hidden /> : r.state === "error" ? <CircleAlert className="mt-0.5 size-4 shrink-0 text-exclude" aria-hidden /> : <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />}
                        <span className="min-w-0 break-words">{r.file.name}</span>
                      </p>
                      {again && <p className="mt-1 text-xs text-maybe-ink">{t("sameName")}</p>}
                      {r.state === "sending" && <p className="mt-1 text-xs text-muted-foreground">{t("sending")}</p>}
                      {r.imported && <p className="mt-1 text-xs text-muted-foreground">{[t("imported", { n: r.imported.n_records }), !!r.imported.n_skipped && t("skipped", { n: r.imported.n_skipped })].filter(Boolean).join(" · ")}</p>}
                      {r.error && <p role="alert" className="mt-1 max-w-[70ch] text-sm text-exclude">{r.error}</p>}
                    </div>
                    {r.state === "ready" || r.state === "sending" ? (
                      <div className="max-sm:col-span-2">
                        <DatabaseField aria-label={t("databaseOf", { file: r.file.name })} value={r.source} onChange={(source) => update(r.key, { source })} disabled={r.state === "sending"}
                                       none={r.several.length ? t("database.several") : t("database.none")} />
                        {!r.source && <p className="mt-1 text-xs text-maybe-ink">{r.several.length ? t("severalHint", { names: r.several.slice(0, 6).join(", ") }) : t("noneHint")}</p>}
                      </div>
                    ) : r.imported?.source_db && <p className="text-muted-foreground max-sm:col-span-2">{r.imported.source_db}</p>}
                    {!busy && <Button size="icon" variant="ghost" className="col-start-2 row-start-1 sm:col-start-3" aria-label={t("removeFile", { file: r.file.name })} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}><X /></Button>}
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center gap-2">
              {(ready.length > 0 || busy) && <Button onClick={send} disabled={busy || !ready.length}><Upload aria-hidden />{t("import", { n: ready.length })}</Button>}
              {!ready.length && !busy && imported > 0 && <Button onClick={onDetect}>{t("detectNext")}</Button>}
              {!busy && <Button variant="outline" onClick={() => setRows([])}>{ready.length ? c("cancel") : t("closeResults")}</Button>}
              {busy && <span role="status" className="text-sm text-muted-foreground">{t("sendingCount", { done: formatNumber(rows.filter((r) => r.state !== "ready" && r.state !== "sending").length, locale), total: formatNumber(rows.length, locale) })}</span>}
            </div>
          </CardContent>
        </Card>
      )}
    </section>
  );
}

/** The databases of an import, as PRISMA counts them, with what is missing. */
function Databases({ row, onEdit }: { row: ImportRow; onEdit?: () => void }) {
  const t = useTranslations("review.data");
  const missing = row.n_unnamed > 0;
  const text = [...row.databases, ...(missing && row.databases.length ? [t("unnamedSome", { n: row.n_unnamed })] : [])].join(", ");
  if (!onEdit) return <span className={cn(missing && "text-maybe-ink")}>{text || t("unnamed")}</span>;
  return (
    <button type="button" onClick={onEdit} aria-label={t("renameOf", { file: row.filename, name: text || t("unnamed") })}
            className={cn("inline-flex max-w-full items-center gap-1.5 rounded text-left underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11", missing && "font-medium text-maybe-ink")}>
      <span className="min-w-0 break-words">{text || t("nameIt")}</span><Pencil className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
    </button>
  );
}

function RenameDialog({ rid, row, onClose, onDone }: { rid: string; row: ImportRow; onClose: () => void; onDone: () => void }) {
  const t = useTranslations("review.data");
  const c = useTranslations("common");
  const [name, setName] = useState(row.databases.length === 1 ? row.databases[0] : row.source_db);
  const errorText = useErrorText();
  const save = useMutation({
    mutationFn: () => api.patch<{ source_db: string }>(`/reviews/${rid}/imports/${row.id}`, { source_db: name }),
    onSuccess: (r) => { toast.success(t("renamed", { file: row.filename, name: r.source_db })); onDone(); onClose(); },
  });
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !save.isPending) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle className="break-words">{t("renameTitle", { file: row.filename })}</DialogTitle><DialogDescription>{t("renameText")}</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (name.trim()) save.mutate(); }}>
          <Field label={t("columns.database")} hint={row.databases.length > 1 ? t("renameSeveral", { names: row.databases.join(", ") }) : undefined} error={save.error ? errorText(save.error) : undefined}>
            {(p) => <DatabaseField {...p} value={name} onChange={setName} />}
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>{c("cancel")}</Button>
            <Button type="submit" disabled={!name.trim() || save.isPending}>{t("renameAction")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The files imported: their database, which can be corrected, and what each brought. Deleting one
 *  says first how many references go, and whose decisions. */
export function ImportList({ rid, imports, editable, onChanged }: { rid: string; imports: ReturnType<typeof useImports>; editable: boolean; onChanged: () => void }) {
  const t = useTranslations("review.data");
  const c = useTranslations("common");
  const locale = useLocale();
  const narrow = useNarrow();
  const onError = useErrorToast();
  const ask = useConfirm();
  const [renaming, setRenaming] = useState<ImportRow | null>(null);
  const num = (n: number) => formatNumber(n, locale);

  const remove = useMutation({
    mutationFn: (row: ImportRow) => api.delete<{ deleted: number }>(`/reviews/${rid}/imports/${row.id}`),
    onSuccess: (r, row) => { toast.success(t("deleted", { file: row.filename, n: r.deleted })); onChanged(); },
    onError,
  });
  // What would go is asked just before, never taken from what the page showed earlier.
  const before = useMutation({
    mutationFn: (row: ImportRow) => api.get<ImportContents>(`/reviews/${rid}/imports/${row.id}/contents`),
    onError,
    onSuccess: (x, row) => ask.open({
      title: t("deleteTitle", { file: row.filename }),
      description: (
        <div className="space-y-3">
          <p>{t("deleteText")}</p>
          <ul className="list-disc space-y-1 pl-5 text-foreground">
            <li>{t("goes.records", { n: x.records })}</li>
            {x.reviewers.map((r) => <li key={r.name}>{t("goes.decisions", { n: r.n, name: r.name })}</li>)}
            {x.consensus > 0 && <li>{t("goes.consensus", { n: x.consensus })}</li>}
            {x.pdfs > 0 && <li>{t("goes.pdfs", { n: x.pdfs })}</li>}
            {x.extractions > 0 && <li>{t("goes.extractions", { n: x.extractions })}</li>}
          </ul>
          {x.returning > 0 && <p>{t("goes.returning", { n: x.returning })}</p>}
          {x.decisions > 0 && <p>{t("deleteFirst")} <a href={api.url(`/reviews/${rid}/export/decisions.csv?import_id=${row.id}`)} download className="font-medium text-primary underline underline-offset-4">{t("deleteLog")}</a></p>}
        </div>
      ),
      action: t("deleteAction", { n: x.records }),
      destructive: true,
      type: x.decisions + x.extractions > 0 ? { label: t("deleteType", { word: t("deleteWord") }), value: t("deleteWord") } : undefined,
      onConfirm: () => remove.mutateAsync(row).catch(() => undefined),
    }),
  });

  if (loadFailed(imports)) return <LoadError query={imports} title={t("importsFailed")} />;
  if (!imports.data) return <Skeleton className="h-32" />;
  if (!imports.data.length) return editable ? null : <p className="rounded-lg border border-border bg-card px-5 py-8 text-center text-sm text-muted-foreground">{t("noImport")}</p>;
  const removeButton = (i: ImportRow, size: "icon" | "sm") => editable && (
    <Button size={size} variant="ghost" className="shrink-0" aria-label={t("deleteOf", { file: i.filename })} disabled={before.isPending || remove.isPending} onClick={() => before.mutate(i)}><Trash2 />{size === "sm" && c("delete")}</Button>
  );
  const edit = (i: ImportRow) => (editable ? () => setRenaming(i) : undefined);
  return (
    <section>
      <h2 className="mb-3 text-base font-semibold">{t("imports")}</h2>
      {narrow ? (
        // On a phone (D-74), a line or two for each file instead of a table wider than the screen.
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {imports.data.map((i) => (
            <li key={i.id} className="flex items-start gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-medium">{i.filename}</p>
                <div className="mt-0.5 text-sm"><Databases row={i} onEdit={edit(i)} /></div>
                <p className="mt-0.5 text-xs text-muted-foreground">{[t("references", { n: i.n_records }), !!i.n_skipped && t("skipped", { n: i.n_skipped }), !!i.n_duplicates && t("setAside", { n: i.n_duplicates }), formatDate(i.created_at, locale)].filter(Boolean).join(" · ")}</p>
              </div>
              {removeButton(i, "icon")}
            </li>
          ))}
        </ul>
      ) : (
        <Table>
          <THead><TR><TH>{t("columns.file")}</TH><TH>{t("columns.database")}</TH><TH>{t("columns.format")}</TH><TH className="text-right">{t("columns.records")}</TH><TH className="text-right">{t("columns.duplicates")}</TH><TH>{t("columns.date")}</TH>{editable && <TH><span className="sr-only">{t("columns.actions")}</span></TH>}</TR></THead>
          <TBody>
            {imports.data.map((i) => (
              <TR key={i.id}>
                <TD className="break-words font-medium">{i.filename}</TD>
                <TD><Databases row={i} onEdit={edit(i)} /></TD>
                <TD className="text-muted-foreground">{t.has(`format.${i.format}` as "format.ris") ? t(`format.${i.format}` as "format.ris") : i.format}</TD>
                <TD className="text-right tabular-nums">{num(i.n_records)}{i.n_skipped ? <span className="block text-xs text-muted-foreground">{t("skipped", { n: i.n_skipped })}</span> : null}</TD>
                <TD className="text-right tabular-nums">{num(i.n_duplicates)}</TD><TD className="whitespace-nowrap text-muted-foreground">{formatDate(i.created_at, locale)}</TD>
                {editable && <TD className="text-right">{removeButton(i, "sm")}</TD>}
              </TR>
            ))}
          </TBody>
        </Table>
      )}
      {renaming && <RenameDialog rid={rid} row={renaming} onClose={() => setRenaming(null)} onDone={onChanged} />}
      {ask.dialog}
    </section>
  );
}

export function useImports(rid: string) {
  return useQuery<ImportRow[]>({ queryKey: ["imports", rid], queryFn: () => api.get(`/reviews/${rid}/imports`) });
}

/** What changes in the caches when files come or go, or are renamed. */
export function useDataChanged(rid: string, refresh: () => void) {
  const qc = useQueryClient();
  return () => {
    ["imports", "candidates", "duplicates", "sources", "prisma", "prisma-svg", "activity", "labels"].forEach((k) => qc.invalidateQueries({ queryKey: [k, rid] }));
    refresh();
  };
}
