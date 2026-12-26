"use client";

import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { Draft, Rule } from "@/components/app/settings/draft";
import { Facts, SettingsSection } from "@/components/app/settings/section";
import { Button } from "@/components/ui/button";
import { LoadError, loadFailed } from "@/components/ui/load-error";
import { api, type ImportRow, type Review, type SourceCount } from "@/lib/api";
import { cn } from "@/lib/utils";

const RULES: Rule[] = ["complete", "file", "database"];

/** An ordered list: arrows to move one step, or type a rank to move straight there. */
function OrderList({ ids, label, detail, onChange }: { ids: string[]; label: (id: string) => string; detail: (id: string) => string; onChange: (next: string[]) => void }) {
  const t = useTranslations("review.settings");
  const moveTo = (from: number, to: number) => {
    if (to < 0 || to >= ids.length || to === from) return;
    const next = [...ids];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    onChange(next);
  };
  return (
    <ol aria-label={t("order")} className="divide-y divide-border rounded-lg border border-border">
      {ids.map((id, i) => {
        const name = label(id);
        return (
          <li key={id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
            <input
              key={`${id}-${i}`}
              type="number" min={1} max={ids.length} defaultValue={i + 1} aria-label={t("rankOf", { name })}
              className="h-8 w-14 rounded-md border border-input bg-card px-1.5 text-center text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11 pointer-coarse:text-base"
              onBlur={(e) => moveTo(i, Number(e.target.value) - 1)}
              onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
            />
            <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{name}<span className="block text-xs font-normal text-muted-foreground">{detail(id)}</span></span>
            <span className="flex shrink-0 gap-1">
              <Button size="xs" variant="ghost" aria-label={t("upOne", { name })} onClick={() => moveTo(i, i - 1)} disabled={i === 0}><ArrowUp aria-hidden /></Button>
              <Button size="xs" variant="ghost" aria-label={t("downOne", { name })} onClick={() => moveTo(i, i + 1)} disabled={i === ids.length - 1}><ArrowDown aria-hidden /></Button>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Which record a review keeps among duplicates: the most complete one (default), or the one
 *  from the first imported file, or from the first database, in an order the team chooses. */
export function SourcesSection({ review, value, editable, onChange }: { review: Review; value: Draft["sources"]; editable: boolean; onChange: (v: Draft["sources"]) => void }) {
  const t = useTranslations("review.settings");
  const rid = review.id;
  const saved = review.settings;
  const imports = useQuery<ImportRow[]>({ queryKey: ["imports", rid], queryFn: () => api.get(`/reviews/${rid}/imports`) });
  const sources = useQuery<SourceCount[]>({ queryKey: ["sources", rid], queryFn: () => api.get(`/reviews/${rid}/sources`) });
  const { rule } = value;

  // Saved orders first, then whatever was imported since, in import order or by frequency.
  const savedFiles = (saved.file_priority ?? []).filter((id) => imports.data?.some((i) => i.id === id));
  const fileOrder = value.files ?? [...savedFiles, ...(imports.data ?? []).map((i) => i.id).filter((id) => !savedFiles.includes(id))];
  const savedDbs = saved.source_priority ?? [];
  const dbOrder = value.dbs ?? [...savedDbs, ...(sources.data ?? []).map((s) => s.source).filter((s) => !savedDbs.some((o) => o.toLowerCase() === s.toLowerCase()))];
  const imp = (id: string) => imports.data?.find((i) => i.id === id);
  const query = rule === "database" ? sources : imports;

  if (!editable) {
    const order = rule === "file" ? fileOrder.map((id) => imp(id)?.filename ?? id) : rule === "database" ? dbOrder : [];
    return (
      <SettingsSection id="sources" title={t("keepTitle")} hint={t("keepNext")}>
        <Facts rows={[[t(`rule.${rule}`), order.length ? order.map((x, i) => `${i + 1}. ${x}`).join("\n") : t(`rule.${rule}Hint`)]]} />
      </SettingsSection>
    );
  }
  // The order goes with the rule that uses it: it is the one on screen that is saved.
  const choose = (r: Rule) => onChange({ rule: r, files: r === "file" && imports.data ? fileOrder : value.files, dbs: r === "database" && sources.data ? dbOrder : value.dbs });
  return (
    <SettingsSection id="sources" title={t("keepTitle")} hint={t("keepHint")}>
      <fieldset className="grid gap-2">
        <legend className="sr-only">{t("keepTitle")}</legend>
        {RULES.map((r) => (
          <label key={r} className={cn("flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm has-focus-visible:ring-2 has-focus-visible:ring-ring", rule === r ? "border-brand-400 bg-brand-50 dark:bg-brand-950" : "border-border hover:border-ink-300")}>
            <input type="radio" name="keeper-rule" value={r} checked={rule === r} onChange={() => choose(r)} className="mt-0.5 size-4 shrink-0 accent-brand-600 outline-none" />
            <span><span className="block font-medium">{t(`rule.${r}`)}</span><span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{t(`rule.${r}Hint`)}</span></span>
          </label>
        ))}
      </fieldset>
      {rule !== "complete" && (loadFailed(query) ? <LoadError query={query} /> : null)}
      {rule === "file" && imports.data && (fileOrder.length
        ? <OrderList ids={fileOrder} label={(id) => imp(id)?.filename ?? id} detail={(id) => [imp(id)?.source_db, t("sourcesCount", { n: imp(id)?.n_records ?? 0 })].filter(Boolean).join(" · ")} onChange={(files) => onChange({ ...value, files })} />
        : <p className="text-sm text-muted-foreground">{t("filesNone")}</p>)}
      {rule === "database" && sources.data && (dbOrder.length
        ? <OrderList ids={dbOrder} label={(s) => s} detail={(s) => t("sourcesCount", { n: sources.data?.find((x) => x.source.toLowerCase() === s.toLowerCase())?.n ?? 0 })} onChange={(dbs) => onChange({ ...value, dbs })} />
        : <p className="text-sm text-muted-foreground">{t("sourcesNone")}</p>)}
      <p className="max-w-[70ch] text-sm leading-relaxed text-muted-foreground">{t("keepNext")}</p>
    </SettingsSection>
  );
}
