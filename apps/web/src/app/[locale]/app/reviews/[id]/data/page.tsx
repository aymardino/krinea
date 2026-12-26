"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { formatNumber } from "@/lib/utils";
import { canEdit, useReview } from "@/components/app/review-context";
import { ImportFiles, ImportList, useDataChanged, useImports } from "@/components/app/data-imports";
import { Duplicates } from "@/components/app/data-duplicates";
import { References } from "@/components/app/data-references";
import { NextStepLine } from "@/components/app/next-step";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const TABS = ["files", "duplicates", "references"] as const;
type Tab = (typeof TABS)[number];

/** The data of a review: the files imported, the duplicates found among them, and every reference.
 *  The part shown is in the address (?tab=), for the links of the other pages. */
export default function DataPage() {
  const t = useTranslations("review.data");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const { review, refresh } = useReview();
  const s = review.counts;
  const asked = useSearchParams().get("tab");
  const tab: Tab = TABS.find((x) => x === asked) ?? "files";
  const imports = useImports(review.id);
  const changed = useDataChanged(review.id, refresh);
  const editable = canEdit(review.my_role);
  const show = (next: Tab) => router.replace(next === "files" ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  // A file dropped beside the box for the imports would replace the page by its content.
  useEffect(() => {
    const stay = (e: DragEvent) => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); };
    window.addEventListener("dragover", stay);
    window.addEventListener("drop", stay);
    return () => { window.removeEventListener("dragover", stay); window.removeEventListener("drop", stay); };
  }, []);
  const counts: { [k in Tab]: number } = { files: imports.data?.length ?? 0, duplicates: s.dedup.pairs, references: s.records };

  return (
    <div className="space-y-5">
      <NextStepLine review={review} />
      <Tabs value={tab} onValueChange={(v) => show(v as Tab)} activationMode="manual">
        <TabsList aria-label={t("tabs.label")} className="h-auto max-w-full flex-wrap justify-start border border-border">
          {TABS.map((x) => (
            <TabsTrigger key={x} value={x} className="gap-1.5 max-sm:px-2.5 pointer-coarse:min-h-11">
              {t(`tabs.${x}`)}
              {counts[x] > 0 && <span className="text-xs font-normal tabular-nums text-muted-foreground">{formatNumber(counts[x], locale)}{x === "duplicates" && <span className="max-sm:sr-only"> {t("tabs.toCheck")}</span>}</span>}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="files" className="space-y-6">
          {editable && imports.data && <ImportFiles rid={review.id} imports={imports.data} onImported={changed} onDetect={() => show("duplicates")} />}
          <ImportList rid={review.id} imports={imports} editable={editable} onChanged={changed} />
        </TabsContent>
        <TabsContent value="duplicates"><Duplicates onChanged={changed} /></TabsContent>
        <TabsContent value="references"><References rid={review.id} imports={imports.data ?? []} total={s.records} /></TabsContent>
      </Tabs>
    </div>
  );
}
