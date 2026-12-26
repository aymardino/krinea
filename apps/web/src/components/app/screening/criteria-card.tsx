"use client";

import { useTranslations } from "next-intl";
import { ChevronDown, ListChecks } from "lucide-react";
import { Link } from "@/i18n/navigation";
import type { Review } from "@/lib/api";
import { canEdit } from "@/components/app/review-context";
import { cn } from "@/lib/utils";
import { useStored } from "@/lib/use-stored";

/** One criterion a line, without the dash or the bullet typed in front of it. */
const lines = (text: string) => text.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-–—•*]|\d+[.)])\s+/, "").trim()).filter(Boolean);

function Criteria({ title, text, tone }: { title: string; text: string; tone: string }) {
  const items = lines(text);
  if (!items.length) return null;
  return (
    <div>
      <h3 className={cn("text-xs font-semibold", tone)}>{title}</h3>
      <ul className="mt-1 list-disc space-y-1 pl-4 marker:text-ink-300">{items.map((l, i) => <li key={i} className="break-words">{l}</li>)}</ul>
    </div>
  );
}

/** The question of the review and what decides of a record: the same for every reviewer (D-61),
 *  where they decide and not in the settings alone. */
export function CriteriaText({ review }: { review: Review }) {
  const t = useTranslations("review.screening");
  const admin = canEdit(review.my_role);
  const { inclusion, exclusion } = review.criteria;
  const question = (review.criteria.question || review.question).trim();
  const settings = `/app/reviews/${review.id}/settings`;
  const owner = review.members.find((m) => m.role === "owner")?.name;
  return (
    <div className="space-y-3 text-[0.8125rem] leading-relaxed">
      {question && <p className="break-words font-medium">{question}</p>}
      <Criteria title={t("criteria.include")} text={inclusion} tone="text-include" />
      <Criteria title={t("criteria.exclude")} text={exclusion} tone="text-exclude" />
      {!inclusion.trim() && !exclusion.trim() && (
        <p className="text-muted-foreground">{t("criteria.empty")}{!admin && owner && <> {t("criteria.ask", { name: owner })}</>}</p>
      )}
      {admin && <Link href={settings} className="inline-flex min-h-6 items-center text-xs font-medium text-primary underline-offset-2 hover:underline">{t(inclusion.trim() || exclusion.trim() ? "criteria.edit" : "criteria.write")}</Link>}
    </div>
  );
}

/** The criteria in the rail, first of its cards, open until the reader folds them. */
export function CriteriaCard({ review }: { review: Review }) {
  const t = useTranslations("review.screening");
  const [open, setOpen] = useStored<"yes" | "no">("criteria", "yes");
  return (
    <section className="rounded-lg border border-border bg-card" aria-labelledby="criteria-title">
      <h2 id="criteria-title">
        <button type="button" aria-expanded={open === "yes"} aria-controls="criteria-text" onClick={() => setOpen(open === "yes" ? "no" : "yes")}
                className="flex w-full items-center gap-2 rounded-lg p-4 text-left text-[0.8125rem] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <ListChecks className="size-3.5 shrink-0 text-muted-foreground" aria-hidden /><span className="min-w-0 flex-1">{t("criteria.title")}</span>
          <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open === "yes" && "rotate-180")} aria-hidden />
        </button>
      </h2>
      <div id="criteria-text" hidden={open !== "yes"} tabIndex={0} role="group" aria-labelledby="criteria-title"
           className="scrollbar-thin max-h-[40vh] overflow-y-auto px-4 pb-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        <CriteriaText review={review} />
      </div>
    </section>
  );
}
