"use client";

import { useMemo } from "react";
import { useLocale } from "next-intl";
import type { Field, Review } from "@/lib/api";
import words from "@/lib/default-texts.json";

type Lang = "en" | "fr";
type FieldWords = { label: string; hint: string; options: string[] };
const REASONS: { [l in Lang]: string[] } = words.reasons;
const FIELDS: { [l in Lang]: { [name: string]: FieldWords } } = words.fields;
const lang = (locale: string): Lang => (locale === "fr" ? "fr" : "en");
const other = (l: Lang): Lang => (l === "fr" ? "en" : "fr");

/** A word of the lists a review starts with, in the language of the reader; any other as it is. */
const read = (text: string, from: string[], to: string[]) => { const i = text ? from.indexOf(text) : -1; return i < 0 ? text : to[i]; };

/** A review keeps its exclusion reasons and the labels of its extraction form in the language it
 *  was created in, English for those made before they were translated. Where nobody changed them,
 *  they are shown in the language of the reader; what is stored, sent and exported is not touched
 *  (the settings can put the review itself in French: POST /reviews/{id}/default-texts).
 *
 *  `const words = useDefaultTexts(); words.reason(r); words.label(f); words.option(f, answer)`.
 *  The words are those of krinea_core, copied in default-texts.json (a test compares them). */
export function useDefaultTexts() {
  const locale = useLocale();
  return useMemo(() => {
    const to = lang(locale), from = other(to);
    const field = (name: string) => ({ a: FIELDS[from][name], b: FIELDS[to][name] });
    return {
      reason: (text: string) => read(text, REASONS[from], REASONS[to]),
      label: (f: Pick<Field, "name" | "label">) => { const { a, b } = field(f.name); return a && f.label === a.label ? b.label : f.label; },
      hint: (f: Pick<Field, "name" | "hint">) => { const { a, b } = field(f.name); return a && f.hint && f.hint === a.hint ? b.hint : f.hint; },
      option: (f: Pick<Field, "name">, answer: string) => { const { a, b } = field(f.name); return a ? read(answer, a.options, b.options) : answer; },
      /** Whether some words of the review are stored in the other language than the reader's. */
      foreign: (review: Review) => review.criteria.exclusion_reasons.some((r) => REASONS[from].includes(r) && !REASONS[to].includes(r))
        || review.extraction_schema.some((f) => { const { a, b } = field(f.name); return !!a && a.label !== b.label && f.label === a.label; }),
    };
  }, [locale]);
}
