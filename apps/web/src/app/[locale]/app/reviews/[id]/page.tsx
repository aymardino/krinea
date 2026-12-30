"use client";

import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Activity as ActivityIcon, Users, Clock } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { api, type Activity } from "@/lib/api";
import { formatDate, formatDuration, formatNumber } from "@/lib/utils";
import { useReview } from "@/components/app/review-context";
import { RowBars, StackedBar, TimeBars } from "@/components/app/charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Stat, StatStrip, Avatar } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";

// The entries of the activity log that have a sentence in the messages (review.overview.kind);
// "search_criteria" is only found in the logs written before D-61.
const KINDS = ["import", "import_deleted", "dedup", "dedup_restored", "ai_screen", "extraction_run", "extraction_verified",
  "bulk_decision", "search_keywords", "search_criteria", "review_created", "review_updated", "invited", "joined", "open_access"] as const;

export default function OverviewPage() {
  const t = useTranslations("review.overview");
  const c = useTranslations("common");
  const locale = useLocale();
  const { review } = useReview();
  const s = review.counts;
  const activity = useQuery<Activity>({ queryKey: ["activity", review.id], queryFn: () => api.get(`/reviews/${review.id}/activity`) });
  const base = `/app/reviews/${review.id}`;
  const stages = ["ta", "ft"] as const;
  const num = (v: number) => formatNumber(v, locale);

  const perDay = (activity.data?.throughput ?? []).map((d) => ({
    label: new Date(`${d.day.slice(0, 10)}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" }), value: Object.entries(d).filter(([k]) => k !== "day").reduce((a, [, v]) => a + Number(v), 0),
  }));

  return (
    <div className="space-y-6">
      <StatStrip>
        <Stat bare label={t("identified")} value={num(s.records)} hint={t("unique", { n: s.unique })} />
        <Stat bare label={t("duplicates")} value={num(s.duplicates)} />
        <Stat bare label={t("toScreen")} value={num(s.stages.ta.my_left)} hint={t("left", { n: s.stages.ta.pending })} tone="brand" />
        <Stat bare label={t("fullTexts")} value={num(s.stages.ft.my_left)} hint={`${num(s.pdfs.available)} PDF`} />
        <Stat bare label={t("included")} value={num(s.stages.ft.include)} tone="include" />
      </StatStrip>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {stages.map((stage) => {
          const st = s.stages[stage];
          return (
            <Card key={stage}>
              <CardHeader className="flex-row items-start justify-between">
                <div><CardTitle>{t(`stage.${stage}`)}</CardTitle><CardDescription>{t("pool", { n: st.pool })} · {t("left", { n: st.my_left })}{st.my_seconds ? ` · ${t("timeSpent", { t: formatDuration(st.my_seconds) })}` : ""}</CardDescription></div>
                <Link href={`${base}/${stage === "ta" ? "screening" : "full-text"}`} className="shrink-0 whitespace-nowrap text-sm text-primary hover:underline">{c("next")} →</Link>
              </CardHeader>
              <CardContent className="space-y-5">
                <StackedBar total={st.pool} segments={[
                  { key: "include", label: c("decision.include"), value: st.include, color: "var(--include)" },
                  { key: "maybe", label: c("decision.maybe"), value: st.maybe, color: "var(--maybe)" },
                  { key: "exclude", label: c("decision.exclude"), value: st.exclude, color: "var(--exclude)" },
                  { key: "conflict", label: c("decision.conflict"), value: st.conflict, color: "var(--conflict)" },
                  { key: "pending", label: c("decision.pending"), value: st.pending, color: "var(--pending)" },
                ]} />
                {st.conflict > 0 && <Badge variant="conflict">{t("conflicts", { n: st.conflict })}</Badge>}
                <div>
                  <p className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground"><Users className="size-3.5" />{t("teamProgress")}</p>
                  <RowBars max={st.pool} rows={st.reviewers.map((r) => ({ label: r.name || r.email, value: r.done, hint: `${r.done}/${st.pool}${r.seconds ? ` · ${formatDuration(r.seconds)}` : ""}` }))} />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Clock className="size-4 text-muted-foreground" />{t("throughput")}</CardTitle></CardHeader>
          <CardContent>{perDay.length ? <TimeBars points={perDay} title={t("throughput")} /> : <p className="text-sm text-muted-foreground">{t("noActivity")}</p>}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><ActivityIcon className="size-4 text-muted-foreground" />{t("activity")}</CardTitle></CardHeader>
          <CardContent>
            {!activity.data?.items.length ? <p className="text-sm text-muted-foreground">{t("noActivity")}</p> : (
              <ul className="divide-y divide-border text-sm">
                {activity.data.items.slice(0, 12).map((a, i) => (
                  <li key={i} className="flex items-center gap-3 py-2">
                    <Avatar name={a.user || "?"} className="size-7" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate"><span className="font-medium">{a.user}</span> <span className="text-muted-foreground">{(KINDS as readonly string[]).includes(a.kind) ? t(`kind.${a.kind}` as "kind.import") : a.kind.replace(/_/g, " ")}</span>{"n" in a.detail && <span className="text-muted-foreground"> · {String(a.detail.n)}</span>}{"filename" in a.detail && <span className="text-muted-foreground"> · {String(a.detail.filename)}</span>}</p>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">{formatDate(a.at, locale)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
