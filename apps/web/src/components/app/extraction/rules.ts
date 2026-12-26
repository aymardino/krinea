import type { Extraction, Field, StudyRecord } from "@/lib/api";

export type Values = { [k: string]: string };
export type Status = "none" | "draft" | "verified" | "failed";

// Kinds that Krinea fills in itself (extraction_schema.AUTO_KINDS): nothing to type nor to check.
const AUTO = ["search", "doi"];
export const isTyped = (f: Field) => !AUTO.includes(f.kind);

export const blank = (v: string | undefined) => !String(v ?? "").trim();

// A value compared loosely with the options, as Krinea does (D-53): case, accents, spaces,
// hyphens and underscores aside.
export const looseKey = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[\s_-]+/g, " ").trim();
export const asOption = (options: string[], v: string) => options.find((o) => looseKey(o) === looseKey(v)) ?? v;

/** The answers of a multiple choice, which are stored separated by commas. */
export const choices = (raw: string, options: string[]) =>
  [...new Set(raw.split(/[,;]/).map((s) => s.trim()).filter(Boolean).map((x) => asOption(options, x)))];

// Whether a field applies given the answers on screen (D-62): it has no condition, or the
// choice field it depends on, among those of the study, has one of the answers named,
// compared as the server compares choices.
const applies = (f: Field, ofStudy: Field[], values: Values) => {
  const when = f.when;
  if (!when) return true;
  const source = ofStudy.find((x) => x.name === when.field);
  if (!source) return false;
  const raw = values[source.name] ?? "";
  const given = (source.kind === "multi" ? raw.split(/[,;]/) : [raw]).map(looseKey).filter(Boolean);
  const wanted = when.values.map(looseKey);
  return given.some((g) => wanted.includes(g));
};

/** The fields of a study: those of every study and those of the search it belongs to (D-48), and
 *  among them those whose condition is met by the answers on screen (D-62). The others keep what
 *  was extracted for them, and come back when the answer changes. */
export function fieldsOf(fields: Field[], record: StudyRecord, values: Values): { shown: Field[]; hidden: number } {
  const ofStudy = fields.filter((f) => !f.searches?.length || f.searches.some((id) => (record.found_in ?? []).includes(id)));
  const shown = ofStudy.filter((f) => applies(f, ofStudy, values));
  return { shown, hidden: ofStudy.length - shown.length };
}

/** The first web address of the link of a citation, read as the server reads it (biblio.web_link). */
export const webLink = (url: string) => (url.match(/https?:\/\/[^\s"'<>]+/i)?.[0] ?? "").replace(/[.,;]+$/, "");

export const statusOf = (ex: Extraction | null | undefined): Status => (ex?.status as Status | undefined) ?? "none";

/** What the form shows for an extraction, before what is being typed: a correction under way goes
 *  over the verified values. */
export const valuesOf = (ex: Extraction | null | undefined): Values => ({ ...(ex?.values ?? {}), ...(ex?.pending ?? {}) });

/** A draft of the AI that nobody corrected: asking for another one loses nothing. */
export const untouched = (ex: Extraction | null | undefined) => !ex || (ex.status !== "verified" && ex.typed.length === 0);

/** The next study to verify after `from`, in the order of the list and from its start again at the
 *  end; null when there is none. */
export function nextToVerify(order: number[], from: number, status: (id: number) => Status): number | null {
  const at = order.indexOf(from);
  const turn = at < 0 ? order : [...order.slice(at + 1), ...order.slice(0, at)];
  return turn.find((id) => id !== from && status(id) === "draft") ?? null;
}

/** A date and an hour as the reader's language writes them; the API gives UTC without saying so. */
export function formatMoment(iso: string | null | undefined, locale: string): string {
  if (!iso) return "";
  const d = new Date(/(Z|[+-]\d\d:?\d\d)$/.test(iso) ? iso : `${iso}Z`);
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(d);
}

export const formatHour = (d: Date, locale: string) => new Intl.DateTimeFormat(locale, { timeStyle: "short" }).format(d);
