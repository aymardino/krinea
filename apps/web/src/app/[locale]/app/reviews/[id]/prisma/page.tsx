"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CircleCheck, Download, Expand, Hourglass, Workflow } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { api, type Prisma } from "@/lib/api";
import { guideHref } from "@/lib/guide";
import { downloadPng, svgUrl } from "@/lib/svg";
import { cn, formatNumber } from "@/lib/utils";
import { canEdit, useReview } from "@/components/app/review-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { LoadError, loadFailed } from "@/components/ui/load-error";
import { EmptyState, PageHeader, Skeleton } from "@/components/ui/misc";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

const VARIANTS = ["new_v1", "new_v2", "updated_v1", "updated_v2"] as const;

/** A few lines of what is left or missing, each with where to act. */
function Todo({ base, items }: { base: string; items: { key: string; n: number; path: string }[] }) {
  const t = useTranslations("review.prisma.todo");
  return (
    <ul className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm pointer-coarse:gap-y-0">
      {items.map((x) => <li key={x.key}><Link href={`${base}${x.path}`} className="inline-flex min-h-6 items-center font-medium text-maybe-ink underline underline-offset-4 pointer-coarse:min-h-11">{t(x.key as "taPending", { n: x.n })}</Link></li>)}
    </ul>
  );
}

/** The PRISMA diagram of the review, with what is left before it is final. */
export default function PrismaPage() {
  const t = useTranslations("review.prisma");
  const locale = useLocale();
  const { review } = useReview();
  const rid = review.id;
  const base = `/app/reviews/${rid}`;
  const s = review.counts;
  const [variant, setVariant] = useState<(typeof VARIANTS)[number]>("new_v1");
  const [drawing, setDrawing] = useState(false);
  const counts = useQuery<Prisma>({ queryKey: ["prisma", rid, locale], queryFn: () => api.get(`/reviews/${rid}/prisma?lang=${locale}`), enabled: s.records > 0 });
  const path = `/reviews/${rid}/prisma.svg?variant=${variant}&lang=${locale}`;
  // The figure is read as text: the page knows whether it came, and draws the PNG from it.
  const svg = useQuery<string>({ queryKey: ["prisma-svg", rid, variant, locale], queryFn: () => api.get(path), enabled: s.records > 0, placeholderData: keepPreviousData });
  const c = counts.data;
  const num = (n: number) => formatNumber(n, locale);

  if (!s.records) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("title")} />
        <EmptyState icon={<Workflow aria-hidden />} title={t("empty")} description={t(canEdit(review.my_role) ? "emptyText" : "emptyWait")}
                    action={canEdit(review.my_role) && <Button asChild><Link href={`${base}/data`}>{t("emptyAction")}</Link></Button>} />
      </div>
    );
  }

  const left = !c ? [] : [
    { key: "notCompared", n: s.dedup.not_compared, path: "/data?tab=duplicates" }, { key: "pairs", n: s.dedup.pairs, path: "/data?tab=duplicates" },
    { key: "taPending", n: c.ta_pending, path: "/screening?view=pending" }, { key: "taConflict", n: c.ta_conflict, path: "/screening?view=conflict" }, { key: "taMaybe", n: c.ta_maybe, path: "/screening?view=maybe" },
    { key: "ftPending", n: c.ft_pending, path: "/full-text?view=pending" }, { key: "ftConflict", n: c.ft_conflict, path: "/full-text?view=conflict" }, { key: "ftMaybe", n: c.ft_maybe, path: "/full-text?view=maybe" },
  ].filter((x) => x.n > 0);
  const gaps = !c ? [] : [
    { key: "unnamed", n: c.n_unnamed, path: "/data" }, { key: "noReason", n: c.n_no_reason, path: "/full-text?view=exclude" },
  ].filter((x) => x.n > 0);
  const png = async () => {
    if (!svg.data) return;
    setDrawing(true);
    try { await downloadPng(svg.data, "prisma-2020.png", 3); } catch { toast.error(t("pngFailed"), { duration: 10_000 }); } finally { setDrawing(false); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={<>{t("text")} <Link href={guideHref("prisma")} className="text-primary underline underline-offset-4">{t("guide")}</Link></>} />

      {c && (left.length > 0 ? (
        <section aria-labelledby="provisional" className="rounded-lg border border-maybe/40 bg-maybe-bg px-5 py-4">
          <h2 id="provisional" className="flex items-center gap-2 text-sm font-semibold"><Hourglass className="size-4 shrink-0 text-maybe-ink" aria-hidden />{t("provisional")}</h2>
          <p className="mt-1 max-w-[75ch] text-sm">{t("provisionalText")}</p>
          <Todo base={base} items={left} />
        </section>
      ) : (
        <p className="flex items-center gap-2 text-sm font-medium"><CircleCheck className="size-4 shrink-0 text-include" aria-hidden />{t("complete")}</p>
      ))}
      {gaps.length > 0 && (
        <section aria-labelledby="gaps" className="rounded-lg border border-border bg-card px-5 py-4">
          <h2 id="gaps" className="text-sm font-semibold">{t("gaps")}</h2>
          <Todo base={base} items={gaps} />
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <Card>
          <CardHeader className="flex-row flex-wrap items-end justify-between gap-3">
            <Field label={t("variant")} className="w-full sm:w-80">{(p) => (
              <Select value={variant} onValueChange={(v) => setVariant(v as typeof variant)}>
                <SelectTrigger {...p}><SelectValue /></SelectTrigger>
                <SelectContent>{VARIANTS.map((v) => <SelectItem key={v} value={v}>{t(`variants.${v}`)}</SelectItem>)}</SelectContent>
              </Select>
            )}</Field>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              {svg.data ? <Button asChild className="flex-1"><a href={api.url(`${path}&download=1`)} download><Download aria-hidden />{t("downloadSvg")}</a></Button> : <Button disabled className="flex-1"><Download aria-hidden />{t("downloadSvg")}</Button>}
              <Button variant="outline" className="flex-1" onClick={png} disabled={!svg.data || svg.isPlaceholderData || drawing}><Download aria-hidden />{t("downloadPng")}</Button>
            </div>
            <p className="w-full max-w-[75ch] text-xs leading-relaxed text-muted-foreground">{t("formats")}{variant !== "new_v1" && <> {t(variant === "new_v2" ? "byHandOther" : "byHandUpdated")}</>}</p>
          </CardHeader>
          <CardContent className="space-y-3">
            {loadFailed(svg) ? <LoadError query={svg} title={t("figureFailed")} /> : !svg.data ? <Skeleton className="h-[32rem]" /> : (
              <>
                {/* Under the width of the figure, it keeps its size and scrolls: reduced to a phone, its text could not be read. */}
                <div tabIndex={0} role="region" aria-label={t("alt")} className={cn("overflow-x-auto rounded-md border border-border bg-white p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", svg.isPlaceholderData && "opacity-60")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={svgUrl(svg.data)} alt={c ? t("altText", { identified: num(c.identified), duplicates: num(c.duplicates_removed), screened: num(c.screened), excluded: num(c.ta_excluded), sought: num(c.sought), assessed: num(c.assessed), included: num(c.included) }) : t("alt")} className="mx-auto max-w-none lg:max-w-full" />
                </div>
                <Button variant="outline" size="sm" asChild className="lg:hidden"><a href={api.url(path)} target="_blank" rel="noopener"><Expand aria-hidden />{t("openLarge")}</a></Button>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>{t("bySource")}</CardTitle><CardDescription>{t("bySourceText")}</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            {loadFailed(counts) ? <LoadError query={counts} title={t("countsFailed")} className="px-3 py-6" /> : !c ? <Skeleton className="h-32" /> : (
              <>
                <Table>
                  <THead><TR><TH>{t("source")}</TH><TH className="text-right">{t("records")}</TH></TR></THead>
                  <TBody>{Object.entries(c.by_source).map(([k, v]) => <TR key={k}><TD className="break-words">{k}</TD><TD className="text-right tabular-nums">{num(v)}</TD></TR>)}</TBody>
                </Table>
                {Object.keys(c.ft_excluded_reasons).length > 0 && (
                  <div>
                    <h3 className="mb-2 text-sm font-semibold">{t("reasons")}</h3>
                    <Table>
                      <THead><TR><TH>{t("reason")}</TH><TH className="text-right">{t("reports")}</TH></TR></THead>
                      <TBody>{Object.entries(c.ft_excluded_reasons).map(([k, v]) => <TR key={k}><TD className="break-words">{k}</TD><TD className="text-right tabular-nums">{num(v)}</TD></TR>)}</TBody>
                    </Table>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
