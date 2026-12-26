"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { FileText, Plus, Search } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { PendingInvitations } from "@/components/app/pending-invitations";
import { ReviewCard, waiting } from "@/components/app/review-card";
import { api, type ReviewSummary } from "@/lib/api";
import { guideHref } from "@/lib/guide";
import { useTitle } from "@/lib/use-title";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadError, loadFailed } from "@/components/ui/load-error";
import { EmptyState, PageHeader, Skeleton } from "@/components/ui/misc";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// From this many reviews on, the list can be searched and sorted.
const MANY = 8;
type Sort = "updated" | "title" | "waits";
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export default function ReviewsPage() {
  const t = useTranslations("reviews");
  const query = useQuery<ReviewSummary[]>({ queryKey: ["reviews"], queryFn: () => api.get("/reviews") });
  const { data } = query;
  const [archived, setArchived] = useState(false);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("updated");
  useTitle(t("title"));

  const all = data ?? [];
  const shelves = { active: all.filter((r) => !r.is_archived), archived: all.filter((r) => r.is_archived) };
  const shelf = archived ? shelves.archived : shelves.active;
  const shown = shelf.filter((r) => plain(r.title).includes(plain(q.trim())));
  if (sort === "title") shown.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === "waits") shown.sort((a, b) => waiting(b) - waiting(a));
  const create = <Button asChild><Link href="/app/reviews/new"><Plus aria-hidden />{t("new")}</Link></Button>;
  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader title={t("title")} actions={create} />
      <PendingInvitations />
      {loadFailed(query) ? <LoadError query={query} /> : !data ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40" />)}</div>
      ) : !data.length ? (
        <EmptyState icon={<FileText aria-hidden />} title={t("empty")} description={t("emptyText")}
                    action={<div className="flex flex-wrap justify-center gap-2">{create}<Button variant="outline" asChild><Link href={guideHref("start")} target="_blank">{t("emptyGuide")}</Link></Button></div>} />
      ) : (
        <>
          {(shelves.archived.length > 0 || all.length >= MANY) && (
            <div className="mb-4 flex flex-wrap items-center gap-3">
              {shelves.archived.length > 0 && (
                <div role="group" aria-label={t("show")} className="inline-flex rounded-md border border-border bg-card p-0.5">
                  {([false, true] as const).map((a) => (
                    <button key={String(a)} type="button" aria-pressed={archived === a} onClick={() => setArchived(a)}
                            className={cn("rounded px-3 py-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-10", archived === a ? "bg-brand-100 text-brand-900 dark:bg-brand-900 dark:text-brand-100" : "text-muted-foreground hover:text-foreground")}>
                      {a ? t("showArchived", { n: shelves.archived.length }) : t("showActive", { n: shelves.active.length })}
                    </button>
                  ))}
                </div>
              )}
              {all.length >= MANY && (
                <>
                  <div className="relative min-w-0 flex-1 basis-60 sm:max-w-sm">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Input type="search" aria-label={t("search")} placeholder={t("search")} className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
                  </div>
                  <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
                    <SelectTrigger aria-label={t("sort")} className="w-auto min-w-48"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="updated">{t("sortUpdated")}</SelectItem>
                      <SelectItem value="title">{t("sortTitle")}</SelectItem>
                      <SelectItem value="waits">{t("sortWaits")}</SelectItem>
                    </SelectContent>
                  </Select>
                </>
              )}
            </div>
          )}
          {shown.length ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">{shown.map((r) => <ReviewCard key={r.id} review={r} />)}</div>
          ) : q.trim() ? (
            <EmptyState title={t("searchNone", { q: q.trim() })} action={<Button variant="outline" onClick={() => setQ("")}>{t("searchClear")}</Button>} />
          ) : (
            <EmptyState title={t("noneActive")} action={create} />
          )}
        </>
      )}
    </div>
  );
}
