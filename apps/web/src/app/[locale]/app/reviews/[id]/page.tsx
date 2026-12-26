"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@/i18n/navigation";
import { api, type Activity } from "@/lib/api";
import { cn, formatDate, formatDuration, formatNumber } from "@/lib/utils";
import { canReview, useReview } from "@/components/app/review-context";
import { NextStep } from "@/components/app/next-step";
import { RowBars, StackedBar, TimeBars, type Segment } from "@/components/app/charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, Skeleton } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { LoadError, loadFailed } from "@/components/ui/load-error";

const STAGES = ["ta", "ft"] as const;
const STATUSES = ["include", "maybe", "exclude", "conflict", "pending"] as const;
const DAY = 24 * 3600 * 1000;
// The entries of the activity shown at first.
const FIRST = 8;

/** One stage of the review: its name, how many references it holds, where it stands. */
function StageRow({ href, name, value, hint, children }: { href: string; name: string; value: string; hint: string; children?: React.ReactNode }) {
  return (
    <li className="grid gap-x-8 gap-y-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] md:items-start">
      <div>
        <h3 className="text-sm font-semibold"><Link href={href} className="underline-offset-4 hover:underline">{name}</Link></h3>
        <p className="mt-0.5 text-sm">{value}</p>
        {hint && <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </li>
  );
}

/** Every day from the first to the last with a decision, those without any included. */
function everyDay(throughput: Activity["throughput"]): { day: number; value: number }[] {
  const by = new Map(throughput.map((d) => [Date.parse(`${d.day.slice(0, 10)}T00:00:00Z`),
    Object.entries(d).filter(([k]) => k !== "day").reduce((a, [, v]) => a + Number(v), 0)]));
  const days = [...by.keys()].sort((a, b) => a - b);
  if (!days.length) return [];
  return Array.from({ length: Math.round((days[days.length - 1] - days[0]) / DAY) + 1 }, (_, i) => days[0] + i * DAY)
    .map((day) => ({ day, value: by.get(day) ?? 0 }));
}

export default function OverviewPage() {
  const t = useTranslations("review.overview");
  const locale = useLocale();
  const { review } = useReview();
  const s = review.counts;
  const [all, setAll] = useState(false);
  const activity = useQuery<Activity>({ queryKey: ["activity", review.id], queryFn: () => api.get(`/reviews/${review.id}/activity`) });
  const base = `/app/reviews/${review.id}`;
  const num = (v: number) => formatNumber(v, locale);
  const parts = (...x: (string | false | 0)[]) => x.filter(Boolean).join(" · ");
  const reviews = canReview(review.my_role);
  const reviewers = s.stages.ta.reviewers.filter((r) => canReview(r.role));

  const days = everyDay(activity.data?.throughput ?? []);
  const dayName = (day: number) => new Date(day).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const decisions = days.reduce((a, d) => a + d.value, 0);
  const total = !decisions ? "" : days.length === 1 ? t("throughputDay", { n: decisions, day: dayName(days[0].day) })
    : t("throughputText", { n: decisions, from: dayName(days[0].day), to: dayName(days[days.length - 1].day) });
  const items = activity.data?.items ?? [];
  const sentence = (a: Activity["items"][number]) => {
    const key = `kind.${a.kind}` as "kind.import";
    const known = t.has(key);
    // An entry written before one of these values was recorded still has its sentence.
    return t(known ? key : "kind.other", { n: 0, removed: 0, possible: 0, filename: "", source: "", ...a.detail } as never);
  };

  const bars: { [k in "ta" | "ft"]: Segment[] } = Object.fromEntries(STAGES.map((stage) => [stage, STATUSES.map((k) => (
    { key: k, label: t(`status.${k}`), value: s.stages[stage][k], color: `var(--${k})`, rest: k === "pending" }))])) as never;

  return (
    <div className="space-y-6">
      {review.question && <p className="max-w-[75ch] text-sm leading-relaxed"><span className="font-medium">{t("question")}</span> {review.question}</p>}
      <NextStep review={review} />

      {/* Before the first import there is nothing to follow: the next step says it all. */}
      {s.records > 0 && <Card>
        <CardHeader><CardTitle>{t("stages")}</CardTitle></CardHeader>
        <CardContent>
          <ul className="divide-y divide-border">
            <StageRow href={`${base}/data`} name={t("stage.data")} value={t("records", { n: s.records })}
                      hint={s.records ? parts(t("setAside", { n: s.duplicates }), t("unique", { n: s.unique }), !!s.dedup.not_compared && t("notCompared", { n: s.dedup.not_compared })) : ""} />
            {STAGES.map((stage) => {
              const st = s.stages[stage];
              return (
                <StageRow key={stage} href={`${base}/${stage === "ta" ? "screening" : "full-text"}`} name={t(`stage.${stage}`)}
                          value={t(stage === "ta" ? "poolTa" : "poolFt", { n: st.pool })}
                          hint={parts(reviews && !!st.pool && t("yours", { n: st.my_needed }), reviewers.length > 1 && !!st.pending && t("forTeam", { n: st.pending }), !!st.my_seconds && t("timeSpent", { t: formatDuration(st.my_seconds, locale) }),
                            stage === "ft" && !!s.pdfs.missing && t("pdfsMissing", { n: s.pdfs.missing }), stage === "ft" && !!st.not_retrieved && t("notRetrieved", { n: st.not_retrieved }))}>
                  {st.pool ? <StackedBar label={t(`stage.${stage}`)} segments={bars[stage]} />
                    : stage === "ft" && <p className="text-sm text-muted-foreground">{t("emptyFt")}</p>}
                </StageRow>
              );
            })}
            <StageRow href={`${base}/extraction`} name={t("stage.extract")} value={t("poolExtract", { n: s.extraction.pool })} hint="">
              {s.extraction.pool ? <StackedBar label={t("stage.extract")} segments={[
                { key: "verified", label: t("status.verified"), value: Math.max(0, s.extraction.pool - s.extraction.todo - s.extraction.to_verify), color: "var(--include)" },
                { key: "draft", label: t("status.draft"), value: s.extraction.to_verify, color: "var(--maybe)" },
                { key: "todo", label: t("status.todo"), value: s.extraction.todo, color: "var(--pending)", rest: true },
              ]} /> : <p className="text-sm text-muted-foreground">{t("emptyExtract")}</p>}
            </StageRow>
          </ul>
        </CardContent>
      </Card>}

      {reviewers.length > 1 && !!s.stages.ta.pool && (
        <Card>
          <CardHeader><CardTitle>{t("teamProgress")}</CardTitle><CardDescription>{t("teamText", { n: s.required_reviewers })}</CardDescription></CardHeader>
          <CardContent className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
            {STAGES.filter((stage) => s.stages[stage].pool > 0).map((stage) => {
              const st = s.stages[stage];
              return (
                <div key={stage}>
                  <h3 className="mb-2 text-sm font-medium">{t(`stage.${stage}`)}</h3>
                  <RowBars max={st.pool} rows={st.reviewers.filter((r) => canReview(r.role)).map((r) => ({ key: r.user_id, label: r.name || r.email, value: r.done,
                    hint: parts(t("done", { n: num(r.done), of: num(st.pool) }), !!r.seconds && formatDuration(r.seconds, locale)) }))} />
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {loadFailed(activity) ? <LoadError query={activity} title={t("activityFailed")} /> : (
        <div className={cn("grid grid-cols-1 gap-6", s.records > 0 && "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start")}>
          {s.records > 0 && <Card>
            <CardHeader><CardTitle>{t("throughput")}</CardTitle>{decisions > 0 && <CardDescription>{total}</CardDescription>}</CardHeader>
            <CardContent>
              {activity.isLoading ? <Skeleton className="h-[120px]" /> : decisions
                ? <TimeBars points={days.map((d) => ({ label: dayName(d.day), value: d.value }))} summary={total} />
                : <p className="text-sm text-muted-foreground">{t("noDecision")}</p>}
            </CardContent>
          </Card>}
          <Card>
            <CardHeader><CardTitle>{t("activity")}</CardTitle></CardHeader>
            <CardContent>
              {activity.isLoading ? <div className="space-y-3"><Skeleton className="h-6" /><Skeleton className="h-6" /><Skeleton className="h-6" /></div> : !items.length ? <p className="text-sm text-muted-foreground">{t("noActivity")}</p> : (
                <>
                  <ul className="divide-y divide-border text-sm">
                    {items.slice(0, all ? items.length : FIRST).map((a, i) => (
                      <li key={`${a.at}-${i}`} className="flex items-start gap-3 py-2">
                        <Avatar name={a.user || "?"} className="size-7" />
                        <p className="min-w-0 flex-1 break-words pt-1"><span className="font-medium">{a.user || t("someone")}</span> <span className="text-ink-700">{sentence(a)}</span></p>
                        <span className="shrink-0 pt-1.5 text-xs text-muted-foreground">{formatDate(a.at, locale)}</span>
                      </li>
                    ))}
                  </ul>
                  {items.length > FIRST && !all && <Button variant="outline" size="sm" className="mt-3" onClick={() => setAll(true)}>{t("moreActivity", { n: items.length - FIRST })}</Button>}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
