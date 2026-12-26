"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Download, FileDown } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { api, type ImportRow, type LabelCount } from "@/lib/api";
import { guideHref } from "@/lib/guide";
import { formatNumber } from "@/lib/utils";
import { canEdit, useReview } from "@/components/app/review-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { LoadError, loadFailed } from "@/components/ui/load-error";
import { MultiSelect } from "@/components/ui/multi-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { useNarrow } from "@/lib/use-narrow";

const STAGES = ["ta", "ft", "extract"] as const;
type Stage = (typeof STAGES)[number];
const STATUSES = ["include", "maybe", "exclude", "conflict", "pending"] as const;
const PDFS = ["available", "missing", "not_retrieved"] as const;
const FORMATS = ["ris", "csv", "xlsx"] as const;
const TABLE_FORMATS = ["csv", "xlsx"] as const;
const NO_REASON = "-";      // exclusions given without a reason (NO_REASON in the API's exports.py)

/** A single-choice select of the export form (stage, extraction status). */
function Choice({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <Field label={label}>{(p) => (
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger {...p}><SelectValue /></SelectTrigger>
        <SelectContent>{options.map(([v, text]) => <SelectItem key={v} value={v}>{text}</SelectItem>)}</SelectContent>
      </Select>
    )}</Field>
  );
}

/** A filter that takes several values (D-41), with its label. */
function Filter({ label, all, value, onChange, options }: { label: string; all: string; value: string[]; onChange: (v: string[]) => void; options: [string, string][] }) {
  const t = useTranslations("review.exports");
  return (
    <div className="space-y-1.5">
      {/* The button names itself: what is ticked is its text, the label its name. */}
      <p aria-hidden className="text-sm font-medium leading-none">{label}</p>
      <MultiSelect ariaLabel={t("filterName", { label, value: value.length ? value.map((v) => options.find(([o]) => o === v)?.[1] ?? v).join(", ") : all })} allLabel={all} value={value} onChange={onChange} options={options.map(([v, text]) => ({ value: v, label: text }))} />
    </div>
  );
}

/** Exports of every stage: the records of a screening stage or the extraction table, filtered
 *  by decision, exclusion reason, PDF, imported file and label, several values at once in each,
 *  with the number of records the file will hold before it is downloaded (D-39, D-41). */
export default function ExportsPage() {
  const t = useTranslations("review.exports");
  const locale = useLocale();
  const { review } = useReview();
  const rid = review.id;
  const s = review.counts;
  const base = `/app/reviews/${rid}`;
  const [stage, setStage] = useState<Stage>("ta");
  const [status, setStatus] = useState<string[]>([]);
  const [reason, setReason] = useState<string[]>([]);
  const [pdf, setPdf] = useState<string[]>([]);
  const [extraction, setExtraction] = useState("verified");
  const [file, setFile] = useState<string[]>([]);
  const [label, setLabel] = useState<string[]>([]);
  const [otherFiles, setOtherFiles] = useState<string[]>([]);
  const imports = useQuery<ImportRow[]>({ queryKey: ["imports", rid], queryFn: () => api.get(`/reviews/${rid}/imports`) });
  const labels = useQuery<LabelCount[]>({ queryKey: ["labels", rid], queryFn: () => api.get(`/reviews/${rid}/labels`) });

  // Only the filters shown for the stage are sent, each value as a repeated parameter. The
  // reason filter shows when the exclusions are part of the export.
  const withReasons = stage !== "extract" && (!status.length || status.includes("exclude"));
  const params = new URLSearchParams({ stage });
  const add = (key: string, values: string[]) => values.forEach((v) => params.append(key, v));
  if (stage === "extract") params.set("status", extraction);
  else {
    add("status", status);
    if (withReasons) add("reason", reason);
    if (stage === "ft") add("pdf", pdf);
  }
  add("import_id", file);
  add("label", label);
  const qs = params.toString();
  const count = useQuery<{ n: number }>({ queryKey: ["export-count", rid, qs], queryFn: () => api.get(`/reviews/${rid}/export/count?${qs}`), enabled: s.records > 0 });
  const n = count.data?.n;
  const href = (fmt: string) => api.url(`/reviews/${rid}/export/${stage === "extract" ? "extractions" : "screening"}.${fmt}?${qs}`);
  const reasons: [string, string][] = [...review.criteria.exclusion_reasons.map((r): [string, string] => [r, r]), [NO_REASON, t("noReason")]];
  const fileOptions = (imports.data ?? []).map((i): [string, string] => [i.id, i.filename]);
  // The other exports cover every stage: only the file filter applies to them, PRISMA then
  // counting the searches of the files chosen alone (D-57).
  const otherParams = new URLSearchParams();
  otherFiles.forEach((f) => otherParams.append("import_id", f));
  const otherQs = otherFiles.length ? `?${otherParams}` : "";
  // On a phone (D-74) the filters are folded: an export of a whole stage needs none. The line
  // that opens them says how many hold.
  const narrow = useNarrow();
  const held = [stage === "extract" ? [] : status, withReasons ? reason : [], stage === "ft" ? pdf : [], file, label].filter((v) => v.length).length;
  const fold = (n: number, content: React.ReactNode) => (narrow ? (
    <details className="group rounded-md border border-border">
      <summary className="flex h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <span className="flex-1">{t("filter")}{n > 0 && <span className="ml-2 rounded-full bg-brand-600 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-white">{n}</span>}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="grid gap-4 border-t border-border p-3 sm:grid-cols-2">{content}</div>
    </details>
  ) : content);
  const left = useTranslations("review.overview.left");
  const others: [string, string][] = [[t("decisions"), "decisions"], [t("prismaCounts"), "prisma"], [t("allRecords"), "records"]];
  // What an earlier stage still holds back from the file of a later one, and what PRISMA misses.
  const { ta, ft } = s.stages;
  const unsettled = { conflictTa: ta.conflict, maybeTa: ta.maybe, ...(stage === "extract" ? { conflictFt: ft.conflict, maybeFt: ft.maybe } : {}) };
  const provisional = ta.pending + ta.conflict + ta.maybe + ft.pending + ft.conflict + ft.maybe + s.dedup.pairs + s.dedup.not_compared > 0;
  const clear = () => { setStatus([]); setReason([]); setPdf([]); setFile([]); setLabel([]); };

  if (!s.records) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("title")} description={t("text")} />
        <EmptyState icon={<FileDown aria-hidden />} title={t("empty")} description={t(canEdit(review.my_role) ? "emptyText" : "emptyWait")}
                    action={canEdit(review.my_role) && <Button asChild><Link href={`${base}/data`}>{t("emptyAction")}</Link></Button>} />
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={<>{t("text")} <Link href={guideHref("exports")} className="text-primary underline underline-offset-4">{t("guide")}</Link></>} />
      {loadFailed(imports) && <LoadError query={imports} title={t("filtersFailed")} className="py-6" />}
      <Card>
        <CardHeader><CardTitle>{t("records")}</CardTitle><CardDescription className="max-w-[75ch]">{t(`stageText.${stage}`)}</CardDescription></CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Choice label={t("stage")} value={stage} onChange={(v) => setStage(v as Stage)} options={STAGES.map((s): [string, string] => [s, t(`stages.${s}`)])} />
            {/* Out of the fold: it holds from the start ("verified" alone). */}
            {stage === "extract" && <Choice label={t("extraction")} value={extraction} onChange={setExtraction} options={[["verified", t("extractionVerified")], ["all", t("extractionAll")]]} />}
            {fold(held, (
              <>
                {stage !== "extract" && <Filter label={t("decision")} all={t("allDecisions")} value={status} onChange={setStatus} options={STATUSES.map((s): [string, string] => [s, t(`statuses.${s}`)])} />}
                {withReasons && <Filter label={t("reason")} all={t("allReasons")} value={reason} onChange={setReason} options={reasons} />}
                {stage === "ft" && <Filter label={t("pdf")} all={t("allPdfs")} value={pdf} onChange={setPdf} options={PDFS.map((p): [string, string] => [p, t(`pdfs.${p}`)])} />}
                <Filter label={t("file")} all={t("allFiles")} value={file} onChange={setFile} options={fileOptions} />
                <Filter label={t("label")} all={t("allLabels")} value={label} onChange={setLabel} options={(labels.data ?? []).map((l): [string, string] => [l.label, `${l.label} (${l.n})`])} />
              </>
            ))}
          </div>
          {stage === "extract" && s.extraction.pool > 0 && <p className="text-sm">{t("verifiedOf", { n: s.extraction.pool - s.extraction.todo - s.extraction.to_verify, total: s.extraction.pool })}</p>}
          {stage !== "ta" && Object.values(unsettled).some(Boolean) && (
            <div className="rounded-md border border-maybe/40 bg-maybe-bg px-4 py-3 text-sm">
              <p className="max-w-[75ch]">{t(stage === "ft" ? "heldBackFt" : "heldBackExtract")}</p>
              <ul className="mt-1 flex flex-wrap gap-x-5 gap-y-1 pointer-coarse:gap-y-0">
                {(Object.entries(unsettled) as [keyof typeof unsettled, number][]).filter(([, k]) => k > 0).map(([key, k]) => (
                  <li key={key}><Link href={`${base}/${key.endsWith("Ft") ? "full-text" : "screening"}?view=${key.startsWith("maybe") ? "maybe" : "conflict"}`} className="inline-flex min-h-6 items-center font-medium text-maybe-ink underline underline-offset-4 pointer-coarse:min-h-11">{left(key, { n: k })}</Link></li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            <div className="mr-auto flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1">
              <p className="text-sm text-muted-foreground" role="status">{loadFailed(count) ? t("countFailed") : n === undefined ? "…" : t(stage === "extract" ? "countStudies" : held ? "countRecords" : "countAll", { n })}</p>
              {loadFailed(count) && <Button variant="outline" size="sm" onClick={() => void count.refetch()}>{t("retry")}</Button>}
              {held > 0 && <Button variant="ghost" size="sm" onClick={clear}>{t("clear")}</Button>}
            </div>
            <div className="flex flex-wrap gap-2 max-sm:w-full">
              {FORMATS.map((fmt) => n ? (
                <Button key={fmt} variant="outline" className="max-sm:flex-1" asChild><a href={href(fmt)}><Download />{t(`formats.${fmt}`)}</a></Button>
              ) : (
                <Button key={fmt} variant="outline" className="max-sm:flex-1" disabled><Download />{t(`formats.${fmt}`)}</Button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>{t("other")}</CardTitle><CardDescription className="max-w-[75ch]">{t("otherText")}</CardDescription></CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {fold(otherFiles.length ? 1 : 0, <Filter label={t("file")} all={t("allFiles")} value={otherFiles} onChange={setOtherFiles} options={fileOptions} />)}
          </div>
          <ul className="divide-y divide-border border-t border-border">
            {others.map(([text, name]) => (
              <li key={name} className="flex flex-wrap items-center gap-2 py-2.5">
                <span className="mr-auto text-sm">{text}{name === "prisma" && provisional && <Link href={`${base}/prisma`} className="ml-2 text-xs font-medium text-maybe-ink underline underline-offset-4">{t("provisional")}</Link>}{name === "records" && <span className="ml-2 text-xs tabular-nums text-muted-foreground">{formatNumber(s.records, locale)}</span>}</span>
                <span className="flex gap-2">{TABLE_FORMATS.map((fmt) => (
                  <Button key={fmt} variant="outline" size="sm" asChild>
                    <a href={api.url(`/reviews/${rid}/export/${name}.${fmt}${otherQs}`)} aria-label={`${text}, ${t(`formats.${fmt}`)}`}><Download />{t(`formats.${fmt}`)}</a>
                  </Button>
                ))}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
