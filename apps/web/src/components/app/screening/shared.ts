import type { Decision, StudyRecord, Summary } from "@/lib/api";

export type Stage = "ta" | "ft";
export type Choice = "include" | "maybe" | "exclude";
export const CHOICES: Choice[] = ["include", "maybe", "exclude"];
export const isChoice = (d: string): d is Choice => (CHOICES as string[]).includes(d);

// The views of a list. A blind reviewer has their own only: the others would say what a colleague
// decided (D-76).
const MINE = ["todo", "mine_include", "mine_maybe", "mine_exclude"];
const TEAM = ["conflict", "maybe", "include", "exclude"];
export const viewsOf = (stage: Stage, blind: boolean): string[] => [...MINE, ...(blind ? [] : TEAM), ...(stage === "ft" ? ["no_pdf", "not_retrieved"] : [])];

/** How many records a view holds, where the counts of the review say it. */
export function countOf(view: string, stage: Stage, counts: Summary, me: string | undefined): number | undefined {
  const s = counts.stages[stage];
  const mine = s.reviewers.find((r) => r.user_id === me);
  if (view === "todo") return s.my_left;
  if (view === "mine_include") return mine?.include;
  if (view === "mine_maybe") return mine?.maybe;
  if (view === "mine_exclude") return mine?.exclude;
  if (view === "conflict" || view === "maybe" || view === "include" || view === "exclude") return s[view];
  if (view === "not_retrieved") return s.not_retrieved;
  return undefined;
}

// Orders of the queue (GET /records?sort=...); "import" is the order of the imported files.
// Title/abstract screening also follows your suggestions learned from your decisions (D-54).
const BASE_SORTS = ["import", "recent", "title", "title_desc", "year_desc", "year", "author", "journal", "ai", "ai_exclude"];
export const SORTS: { [k in Stage]: string[] } = { ta: [...BASE_SORTS, "learned", "learned_exclude"], ft: BASE_SORTS };

export const statusOf = (rec: StudyRecord, stage: Stage) => (stage === "ta" ? rec.ta_status : rec.ft_status) || "pending";
export const settlement = (rec: StudyRecord): Decision | undefined => rec.decisions.find((d) => d.reviewer === "consensus");

/** Whether the record stays in the list with this decision. Where that depends on the votes of the
 *  others, it stays until the list is read again. */
export function staysWith(views: string[], rec: StudyRecord, decision: string, consensus: boolean): boolean {
  if (!views.length) return true;
  return views.some((v) => {
    if (v === "todo") return false;
    if (v.startsWith("mine_")) return (consensus ? rec.my_decision?.decision : decision) === v.slice(5);
    if (consensus && (v === "conflict" || v === "maybe" || v === "include" || v === "exclude" || v === "pending")) return v === decision;
    return true;
  });
}

/** The record as it will be once the decision is recorded, for the lists read before that. */
export function withDecision(rec: StudyRecord, d: { decision: string; reason: string; note: string; consensus: boolean }, me: { id: string; name: string } | undefined, stage: Stage, alone: boolean): StudyRecord {
  const given: Decision = { reviewer: d.consensus ? "consensus" : me?.id ?? "", name: d.consensus ? "consensus" : me?.name ?? "", decision: d.decision, reason: d.reason, note: d.note, decided_at: "" };
  const decisions = [given, ...rec.decisions.filter((x) => x.reviewer !== given.reviewer)];
  const status = d.consensus || alone ? d.decision : statusOf(rec, stage);
  return { ...rec, decisions, my_decision: d.consensus ? rec.my_decision : given, ...(stage === "ta" ? { ta_status: status } : { ft_status: status }) };
}
