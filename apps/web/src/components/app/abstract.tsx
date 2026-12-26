"use client";

import { Highlight } from "@/components/app/highlight";
import { cn } from "@/lib/utils";

// The parts of a structured abstract, as the databases write them: in capitals, or with one, and
// a colon after. Of the same family, the longer names come first.
const HEADINGS = [
  "MATERIALS? AND METHODS", "METHODS? AND RESULTS", "METHODS? AND FINDINGS", "BACKGROUND AND OBJECTIVES?", "BACKGROUND AND AIMS?",
  "MAIN OUTCOMES? AND MEASURES?", "MAIN OUTCOME MEASURES?", "DATA SOURCES?", "STUDY SELECTION", "DATA EXTRACTION(?: AND SYNTHESIS)?", "DATA SYNTHESIS",
  "BACKGROUND", "INTRODUCTION", "CONTEXT", "OBJECTIVES?", "AIMS?", "PURPOSE", "RATIONALE", "IMPORTANCE", "DESIGN", "SETTING", "PARTICIPANTS", "PATIENTS",
  "INTERVENTIONS?", "METHODS?", "METHODOLOGY", "MEASUREMENTS?", "RESULTS?", "FINDINGS", "MAIN RESULTS", "LIMITATIONS?", "DISCUSSION", "INTERPRETATION", "CONCLUSIONS?(?: AND RELEVANCE)?", "SIGNIFICANCE",
  "FUNDING", "REGISTRATION", "TRIAL REGISTRATION",
  "MATÉRIELS? ET MÉTHODES", "MÉTHODES? ET RÉSULTATS?", "CONTEXTE", "OBJECTIFS?", "BUTS?", "MÉTHODES?", "RÉSULTATS?", "LIMITES?",
];
const capital = (s: string) => s.replace(/\p{L}+/gu, (w) => w[0] + w.slice(1).toLowerCase());
const NAMES = [...HEADINGS, ...HEADINGS.map((h) => h[0] + h.slice(1).toLowerCase()), ...HEADINGS.map(capital)].join("|");
// At the start, or after the end of a sentence, which is kept apart (no lookbehind: Safari learnt
// it late, and a pattern it cannot read stops the whole page).
const PART = new RegExp(`(^\\s*|[.;!?)\\]]\\s*|\\n\\s*)(${NAMES})\\s*[:：]\\s*`, "gu");

type Part = { heading: string; text: string };

/** The paragraphs of an abstract: at each heading of a structured one (two at least, or it is only
 *  a sentence with a colon), else where its lines are left blank. */
export function paragraphs(abstract: string): Part[] {
  const found = [...abstract.matchAll(PART)];
  if (found.length < 2) return abstract.split(/\n\s*\n/).map((text) => ({ heading: "", text: text.trim() })).filter((p) => p.text);
  const parts: Part[] = [];
  const start = (m: RegExpMatchArray) => (m.index ?? 0) + m[1].length;
  const before = abstract.slice(0, start(found[0])).trim();
  if (before) parts.push({ heading: "", text: before });
  found.forEach((m, i) => {
    const text = abstract.slice((m.index ?? 0) + m[0].length, found[i + 1] ? start(found[i + 1]) : abstract.length).trim();
    parts.push({ heading: m[2], text });
  });
  return parts;
}

/** An abstract to be read: lines of about 80 characters (D-27), and the parts of a structured one
 *  apart from each other, with their names. */
export function Abstract({ text, include, exclude, search, className }: { text: string; include?: string[]; exclude?: string[]; search?: string; className?: string }) {
  return (
    <div data-swipe-text="" className={cn("max-w-[66ch] space-y-2.5 text-[0.9375rem] leading-[1.65] lg:text-base lg:leading-[1.65]", className)}>
      {paragraphs(text).map((p, i) => (
        <p key={i} className="whitespace-pre-line">
          {p.heading && <span className="mr-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{p.heading}</span>}
          <Highlight text={p.text} include={include} exclude={exclude} search={search} />
        </p>
      ))}
    </div>
  );
}
