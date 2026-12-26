"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/* A fictitious article, the one of the sample review (scripts/sample.mjs). Each quote is a part of
   its abstract, word for word, as the extraction asks of the AI. */
const TITLE = "Levelised cost of electricity of 24 solar mini-grids in rural Kenya";
const ABSTRACT = "We report cost and production records of 24 solar PV mini-grids operating in rural Kenya between 2015 and 2018. Over a 20-year life, we find a median LCOE of 0.62 USD/kWh, with a range of 0.41 to 1.15 USD/kWh. Differences between sites are driven mainly by load factor rather than by installed cost.";
const FIELDS = [
  { key: "country", value: "Kenya", quote: "24 solar PV mini-grids operating in rural Kenya" },
  { key: "sites", value: "24", quote: "cost and production records of 24 solar PV mini-grids" },
  { key: "period", value: "2015-2018", quote: "operating in rural Kenya between 2015 and 2018" },
  { key: "lcoe", value: "0.62", quote: "we find a median LCOE of 0.62 USD/kWh" },
] as const;
type Field = (typeof FIELDS)[number]["key"];

/** The extraction, small enough to try: four values filled in by the AI, the sentence behind the
 *  one that is chosen, and the word of the person who checked it. Everything it says is readable
 *  before the first press, and without JavaScript. */
export function ExtractionDemo({ className }: { className?: string }) {
  const t = useTranslations("marketing.demo");
  const id = useId();
  const [chosen, setChosen] = useState<Field>("lcoe");
  const [touched, setTouched] = useState(false);
  const [verified, setVerified] = useState(false);
  const { quote } = FIELDS.find((f) => f.key === chosen)!;
  const [before, after] = ABSTRACT.split(quote);

  return (
    <section aria-label={t("label")} className={cn("overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-[0_24px_48px_-28px_rgb(15_31_58/0.35)]", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-border px-5 py-4">
        <p lang="en" className="min-w-0 flex-1 basis-64 text-base font-semibold leading-snug text-ink-950">{TITLE}</p>
        <p className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium", verified ? "bg-include-bg text-include" : "bg-brand-50 text-brand-800")}>
          {verified && <Check className="size-3.5" aria-hidden="true" />}
          {verified ? t("verified") : t("draft")}
        </p>
      </div>
      <div className="grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="border-b border-border md:border-b-0 md:border-r">
          <h2 className="px-5 pb-2 pt-4 text-sm font-medium text-ink-500">{t("form")}</h2>
          <ul className="grid grid-cols-2 gap-1 px-3 pb-3 md:grid-cols-1">
            {FIELDS.map((f) => {
              const on = f.key === chosen;
              return (
                <li key={f.key}>
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-describedby={on ? id : undefined}
                    onClick={() => { setChosen(f.key); setTouched(true); }}
                    className={cn("flex h-full w-full flex-col justify-between gap-0.5 rounded-lg px-2 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500", on ? "bg-brand-100" : "hover:bg-ink-100")}
                  >
                    <span className={cn("text-sm", on ? "text-brand-800" : "text-ink-500")}>{t(f.key)}</span>
                    <span className="text-lg font-semibold tabular-nums leading-snug text-ink-950">{f.value}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="flex flex-col px-5 pb-5 pt-4">
          <h2 className="text-sm font-medium text-ink-500">{t("article")}</h2>
          <p lang="en" className="mt-2 font-serif text-lg leading-[1.65] text-ink-800">
            {before}<mark key={chosen} id={id} className={cn("quote-mark", touched && "quote-mark-run")}>{quote}</mark>{after}
          </p>
          <div className="no-print mt-5 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2 md:mt-auto md:pt-5">
            {/* The verdict is said again beside the button: on a phone the title is out of sight by then. */}
            <p role="status" className={cn("inline-flex items-center gap-1.5 text-base font-medium text-include", !verified && "sr-only")}>
              {verified && <><Check className="size-4" aria-hidden="true" />{t("verified")}</>}
            </p>
            <Button variant={verified ? "ghost" : "outline"} onClick={() => setVerified((v) => !v)}>
              {verified ? <RotateCcw /> : <Check />}
              {verified ? t("again") : t("save")}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
