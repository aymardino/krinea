import type { Field, Review, Settings } from "@/lib/api";
import type { useDefaultTexts } from "@/lib/default-texts";

/** What the settings page holds while it is being changed: each section as its fields show it, raw
 *  text included, and what of it is sent once saved. A section left as it was is not sent. */
export const SECTIONS = ["general", "criteria", "team", "sources", "ai", "form"] as const;
export type Section = (typeof SECTIONS)[number];

export type Rule = "complete" | "file" | "database";
/** A field of the extraction form being edited. `options` is the text typed, one answer per line;
 *  `name` empty means that the key follows the label; `when` names its source by `uid`, which does
 *  not change with the key; `stored` is the field as the review has it. */
export type FieldDraft = { uid: string; name: string; label: string; kind: string; options: string; hint: string; required: boolean; searches: string[];
  when?: { source: string; values: string[] }; stored?: Field };
export type Draft = {
  general: { title: string; question: string; description: string; review_type: string };
  criteria: { inclusion: string; exclusion: string; reasons: string; include: string; exclude: string };
  team: { required_reviewers: number; blind: boolean; roles: { [user: string]: string } };
  sources: { rule: Rule; files: string[] | null; dbs: string[] | null };
  ai: { ai_provider: string; ai_model_screening: string; ai_model_extraction: string };
  form: FieldDraft[];
};
export type Words = ReturnType<typeof useDefaultTexts>;

export const isChoice = (kind: string) => kind === "enum" || kind === "multi";
/** The kinds Krinea fills in itself, and never asks of the AI. */
export const isAuto = (kind: string) => kind === "search" || kind === "doi";

const unique = (l: string[]) => [...new Set(l.map((s) => s.trim()).filter(Boolean))];
export const parseLines = (text: string) => unique(text.split(/[\n|]/));
const parseCommas = (text: string) => unique(text.split(/[,\n]/));
/** The key of a field from its label, as the API makes it, with the accents taken off. */
export const keyOf = (text: string) => {
  const s = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return (/^\d/.test(s) ? `f_${s}` : s).slice(0, 50);
};
export const fieldKey = (f: FieldDraft) => keyOf(f.name || f.label);

let made = 0;
export const newField = (): FieldDraft => ({ uid: `new-${++made}`, name: "", label: "", kind: "text", options: "", hint: "", required: false, searches: [] });

/** The fields of a form, stored, read from a file or from a model, as they are edited. */
export function fieldDrafts(fields: Field[], words: Words | null): FieldDraft[] {
  const ids = new Map(fields.map((f) => [f.name, words ? `stored-${f.name}` : `new-${++made}`]));
  const byName = new Map(fields.map((f) => [f.name, f]));
  const option = (name: string, o: string) => (words && byName.has(name) ? words.option(byName.get(name)!, o) : o);
  return fields.map((f) => ({
    uid: ids.get(f.name)!, name: f.name, label: words ? words.label(f) : f.label, kind: f.kind, options: f.options.map((o) => option(f.name, o)).join("\n"),
    hint: words ? words.hint(f) : f.hint, required: f.required, searches: f.searches ?? [],
    when: f.when ? { source: ids.get(f.when.field) ?? f.when.field, values: f.when.values.map((v) => option(f.when!.field, v)) } : undefined,
    stored: words ? f : undefined,
  }));
}

/** The form as it is saved. A word shown in the reader's language and left as it was goes back to
 *  the one the review has. */
export function fieldsOf(drafts: FieldDraft[], words: Words): Field[] {
  const byId = new Map(drafts.map((f) => [f.uid, f]));
  const answer = (f: FieldDraft | undefined, shown: string) => f?.stored?.options.find((o) => words.option(f.stored!, o) === shown) ?? shown;
  return drafts.map((f) => {
    const s = f.stored;
    const label = s && f.label === words.label(s) ? s.label : f.label.trim();
    const hint = s && f.hint === words.hint(s) ? s.hint : f.hint.trim();
    const options = isChoice(f.kind) || parseLines(f.options).length ? parseLines(f.options).map((o) => answer(f, o)) : [];
    const source = f.when && byId.get(f.when.source);
    return {
      name: fieldKey(f), label, kind: f.kind, options, hint, required: f.required,
      ...(f.searches.length ? { searches: f.searches } : {}),
      ...(f.when ? { when: { field: source ? fieldKey(source) : f.when.source, values: f.when.values.map((v) => answer(source || undefined, v)) } } : {}),
    };
  });
}

export function draftOf(review: Review, words: Words): Draft {
  const { criteria: c, settings: s } = review;
  return {
    general: { title: review.title, question: review.question, description: review.description, review_type: review.review_type },
    criteria: { inclusion: c.inclusion, exclusion: c.exclusion, reasons: c.exclusion_reasons.map(words.reason).join("\n"),
      include: c.highlight_include.join(", "), exclude: c.highlight_exclude.join(", ") },
    team: { required_reviewers: s.required_reviewers, blind: s.blind, roles: {} },
    sources: { rule: s.keeper_rule ?? "complete", files: null, dbs: null },
    ai: { ai_provider: s.ai_provider, ai_model_screening: s.ai_model_screening, ai_model_extraction: s.ai_model_extraction },
    form: fieldDrafts(review.extraction_schema, words),
  };
}

type Patch = { title?: string; question?: string; description?: string; review_type?: string; criteria?: { [k: string]: unknown }; settings?: Partial<Settings>; extraction_schema?: Field[] };

/** What is sent for a section, in the words of the API. */
function sent(section: Section, draft: Draft, review: Review, words: Words): Patch {
  if (section === "general") return { ...draft.general, title: draft.general.title.trim() };
  if (section === "criteria") {
    const c = draft.criteria;
    const reason = (shown: string) => review.criteria.exclusion_reasons.find((r) => words.reason(r) === shown) ?? shown;
    return { criteria: { inclusion: c.inclusion, exclusion: c.exclusion, exclusion_reasons: unique(c.reasons.split("\n")).map(reason),
      highlight_include: parseCommas(c.include), highlight_exclude: parseCommas(c.exclude) } };
  }
  if (section === "team") return { settings: { required_reviewers: draft.team.required_reviewers, blind: draft.team.blind } };
  if (section === "sources") {
    const { rule, files, dbs } = draft.sources;
    const other = (order: string[] | null, had?: string[]) => !!order && JSON.stringify(order) !== JSON.stringify(had ?? []);
    return { settings: { keeper_rule: rule, ...(rule === "file" && other(files, review.settings.file_priority) ? { file_priority: files! } : {}),
      ...(rule === "database" && other(dbs, review.settings.source_priority) ? { source_priority: dbs! } : {}) } };
  }
  if (section === "ai") return { settings: { ai_provider: draft.ai.ai_provider, ai_model_screening: draft.ai.ai_model_screening.trim(), ai_model_extraction: draft.ai.ai_model_extraction.trim() } };
  return { extraction_schema: fieldsOf(draft.form, words) };
}

/** The changes of roles still to be saved. */
export const roleChanges = (draft: Draft, review: Review) =>
  Object.entries(draft.team.roles).filter(([id, role]) => review.members.some((m) => m.user_id === id && m.role !== role));

/** Whether a section differs from what the review has. */
export function changed(section: Section, draft: Draft, saved: Draft, review: Review, words: Words): boolean {
  if (section === "team" && roleChanges(draft, review).length) return true;
  return JSON.stringify(sent(section, draft, review, words)) !== JSON.stringify(sent(section, saved, review, words));
}

/** One request for all the sections changed; nothing when only roles were. */
export function patchOf(sections: Section[], draft: Draft, saved: Draft, review: Review, words: Words): Patch | null {
  const out: Patch = {};
  for (const section of sections) {
    const now = sent(section, draft, review, words), before = sent(section, saved, review, words);
    if (JSON.stringify(now) === JSON.stringify(before)) continue;
    const { criteria, settings, ...rest } = now;
    Object.assign(out, rest);
    // Only what changed, so that what somebody else has just saved in the same section stays.
    const differ = (a: object, b: object | undefined) => Object.fromEntries(Object.entries(a).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify((b as { [k: string]: unknown } | undefined)?.[k])));
    if (criteria) out.criteria = differ(criteria, before.criteria);
    if (settings) out.settings = { ...out.settings, ...(section === "sources" ? settings : differ(settings, before.settings)) };
  }
  return Object.keys(out).length ? out : null;
}

export type FieldErrors = { label?: string; name?: string; options?: string; when?: string };
export type FormErrors = { [uid: string]: FieldErrors };
type Say = (key: "label" | "keyTwice" | "keyEmpty" | "options" | "comma" | "whenSource" | "whenChain" | "whenAnswer", params?: { [k: string]: string }) => string;

/** What keeps a form from being saved, field by field: the rules of the API (validate_schema). */
export function formErrors(form: FieldDraft[], say: Say): FormErrors {
  const out: FormErrors = {};
  const add = (f: FieldDraft, what: FieldErrors) => { out[f.uid] = { ...out[f.uid], ...what }; };
  const seen = new Set<string>();
  const byId = new Map(form.map((f) => [f.uid, f]));
  for (const f of form) {
    const key = fieldKey(f);
    if (!f.label.trim()) add(f, { label: say("label") });
    else if (!key) add(f, { name: say("keyEmpty") });
    else if (seen.has(key)) add(f, { name: say("keyTwice", { key }) });
    if (key) seen.add(key);
    const options = parseLines(f.options);
    if (isChoice(f.kind) && options.length < 2) add(f, { options: say("options") });
    const comma = f.kind === "multi" && options.find((o) => /[,;]/.test(o));
    if (comma) add(f, { options: say("comma", { answer: comma }) });
    if (!f.when) continue;
    const source = byId.get(f.when.source);
    if (!source || !(isChoice(source.kind) || source.kind === "yesno")) { add(f, { when: say("whenSource") }); continue; }
    if (source.when) { add(f, { when: say("whenChain", { field: source.label }) }); continue; }
    const answers = source.kind === "yesno" ? ["yes", "no"] : parseLines(source.options);
    const unknown = f.when.values.filter((v) => !answers.some((o) => o.toLowerCase() === v.toLowerCase()));
    if (unknown.length) add(f, { when: say("whenAnswer", { answer: unknown.join(", "), field: source.label }) });
  }
  return out;
}
