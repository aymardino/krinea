"use client";

import { memo } from "react";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, ChevronDown, Trash2 } from "lucide-react";
import { isAuto, isChoice, keyOf, parseLines, type FieldDraft, type FieldErrors } from "@/components/app/settings/draft";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { MultiSelect } from "@/components/ui/multi-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ImportRow } from "@/lib/api";
import { cn } from "@/lib/utils";

// "search" and "doi" are filled in by Krinea, never by the AI: the study's search (imported file,
// D-49) and the link of the DOI of its citation (D-52) or, without a DOI, its link (D-60).
export const KINDS = ["text", "sentences", "number", "year", "yesno", "enum", "multi", "list", "search", "doi"] as const;

export type RowProps = {
  field: FieldDraft; index: number; last: boolean; open: boolean; error?: FieldErrors; imports: ImportRow[];
  /** Its condition in words, empty without one. */
  whenText: string;
  /** The whole form, for the choices of the condition: only given to a row that is open. */
  form?: FieldDraft[];
  onChange: (uid: string, patch: Partial<FieldDraft>) => void;
  onMove: (uid: string, by: number) => void;
  onRemove: (uid: string) => void;
  onToggle: (uid: string) => void;
};

/** A field of the extraction form: its label, its type and the instruction for the AI on a line,
 *  what is set beside them in words, and the rest under "Details". */
export const FieldRow = memo(function FieldRow({ field: f, index, last, open, error, imports, whenText, form, onChange, onMove, onRemove, onToggle }: RowProps) {
  const t = useTranslations("review.settings");
  const name = f.label.trim() || t("unnamed");
  const set = (patch: Partial<FieldDraft>) => onChange(f.uid, patch);
  const options = parseLines(f.options);
  const files = imports.filter((i) => f.searches.includes(i.id)).map((i) => i.filename);
  const kinds = KINDS.includes(f.kind as "text") ? KINDS : [...KINDS, f.kind];
  const facts = [
    isChoice(f.kind) && options.join(", "),
    f.required && t("field.requiredShort"),
    whenText,
    files.length > 0 && (files.length === 1 ? files[0] : t("field.nSearches", { n: files.length })),
  ].filter(Boolean);
  // On a screen wide enough the columns are named once, above the first field.
  const column = (label: string) => <span className="lg:sr-only">{label}</span>;
  const panel = `field-${f.uid}`;
  return (
    <li className={cn("p-3 lg:pt-1.5", error && "bg-exclude-bg/40")}>
      <div className="grid items-start gap-x-3 gap-y-2.5 lg:grid-cols-[minmax(0,1fr)_10rem_minmax(0,1.3fr)_13rem]">
        <Field label={column(t("field.label"))} error={error?.label}>
          {(p) => <Input {...p} data-field={f.uid} value={f.label} onChange={(e) => set({ label: e.target.value })} />}
        </Field>
        <Field label={column(t("field.kind"))}>
          {(p) => (
            <Select value={f.kind} onValueChange={(kind) => { set({ kind }); if (isChoice(kind) && !open) onToggle(f.uid); }}>
              <SelectTrigger {...p}><SelectValue /></SelectTrigger>
              <SelectContent>{kinds.map((k) => <SelectItem key={k} value={k}>{KINDS.includes(k as "text") ? t(`kinds.${k}` as "kinds.text") : k}</SelectItem>)}</SelectContent>
            </Select>
          )}
        </Field>
        {isAuto(f.kind) ? <p className="self-center text-xs leading-relaxed text-muted-foreground">{t(`auto.${f.kind}` as "auto.doi")}</p>
          : open ? <span className="hidden lg:block" />
          : <Field label={column(t("field.hint"))} className="max-lg:hidden">{(p) => <Input {...p} value={f.hint} title={f.hint.length > 50 ? f.hint : undefined} onChange={(e) => set({ hint: e.target.value })} />}</Field>}
        <div className="flex items-center gap-0.5 lg:mt-2">
          <Button size="sm" variant="ghost" aria-expanded={open} aria-controls={panel} aria-label={t("detailsOf", { field: name })} onClick={() => onToggle(f.uid)} className="mr-auto max-lg:-ml-2">
            {t("details")}<ChevronDown aria-hidden className={cn("transition-transform motion-reduce:transition-none", open && "rotate-180")} />
          </Button>
          <Button size="xs" variant="ghost" className="w-7 px-0 pointer-coarse:w-10" aria-label={t("upField", { field: name })} disabled={index === 0} onClick={() => onMove(f.uid, -1)}><ArrowUp aria-hidden /></Button>
          <Button size="xs" variant="ghost" className="w-7 px-0 pointer-coarse:w-10" aria-label={t("downField", { field: name })} disabled={last} onClick={() => onMove(f.uid, 1)}><ArrowDown aria-hidden /></Button>
          <Button size="xs" variant="ghost" className="w-7 px-0 pointer-coarse:w-10" aria-label={t("removeField", { field: name })} onClick={() => onRemove(f.uid)}><Trash2 aria-hidden /></Button>
        </div>
      </div>
      {!open && facts.length > 0 && <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{facts.join(" · ")}</p>}
      <div id={panel} hidden={!open}>
        {open && (
          <div className="mt-4 grid max-w-4xl gap-x-6 gap-y-5 border-t border-border pt-4 md:grid-cols-2">
            {!isAuto(f.kind) && <Field label={t("field.hint")}>{(p) => <Textarea {...p} value={f.hint} onChange={(e) => set({ hint: e.target.value })} />}</Field>}
            {(isChoice(f.kind) || error?.options) && (
              <Field label={t("field.options")} error={error?.options}>
                {(p) => <Textarea {...p} rows={Math.min(12, Math.max(3, f.options.split("\n").length + 1))} value={f.options} onChange={(e) => set({ options: e.target.value })} />}
              </Field>
            )}
            <Condition field={f} form={form ?? []} text={whenText || t("field.always")} error={error?.when} onChange={(when) => set({ when })} />
            <div className="space-y-1.5">
              <p id={`${panel}-searches`} className="text-sm font-medium leading-none">{t("field.searches")}</p>
              <MultiSelect ariaLabel={`${t("field.searches")}: ${files.join(", ") || t("field.allSearches")}`} allLabel={t("field.allSearches")} value={f.searches} onChange={(searches) => set({ searches })} options={imports.map((i) => ({ value: i.id, label: i.filename }))} />
              <p className="text-xs leading-relaxed text-muted-foreground">{t("field.searchesHint")}</p>
            </div>
            {!isAuto(f.kind) && (
              <Field label={t("field.required")} hint={t("field.requiredHint")}>
                {(p) => <div className="py-1"><Switch {...p} checked={f.required} onCheckedChange={(required) => set({ required })} /></div>}
              </Field>
            )}
            <Field label={t("field.name")} hint={t("field.nameHint")} error={error?.name}>
              {(p) => <Input {...p} className="font-mono text-xs" autoCapitalize="none" spellCheck={false} placeholder={keyOf(f.label)} value={f.name} onChange={(e) => set({ name: e.target.value })} />}
            </Field>
          </div>
        )}
      </div>
    </li>
  );
});

/** The answer a field depends on (D-62): none ticked, the field is always asked for; else it is
 *  shown, checked and exported only for the studies where the choice ticked, placed before it in
 *  the form, has one of the answers ticked. */
function Condition({ field: f, form, text, error, onChange }: {
  field: FieldDraft; form: FieldDraft[]; text: string; error?: string; onChange: (when: FieldDraft["when"]) => void;
}) {
  const t = useTranslations("review.settings");
  const c = useTranslations("common");
  const before = form.slice(0, form.findIndex((x) => x.uid === f.uid));
  const sources = before.filter((s) => (isChoice(s.kind) || s.kind === "yesno") && !s.when);
  const tick = (source: string, value: string) => {
    const had = f.when?.source === source ? f.when.values : [];
    const values = had.includes(value) ? had.filter((v) => v !== value) : [...had, value];
    onChange(values.length ? { source, values } : undefined);
  };
  return (
    <Field label={t("field.when")} hint={sources.length || f.when ? t("field.whenHint") : t("field.whenNone")} error={error}>
      {({ id, ...p }) => (
        <DropdownMenu>
          <DropdownMenuTrigger id={id} aria-describedby={p["aria-describedby"]} data-invalid={p["aria-invalid"] ? "" : undefined} disabled={!sources.length && !f.when} title={text}
                               aria-label={`${t("field.when")}: ${text}`}
                               className={cn("flex h-9 w-full items-center justify-between gap-2 rounded-md border bg-card px-3 text-left text-sm pointer-coarse:min-h-11 focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50", error ? "border-exclude" : "border-input")}>
            <span className="min-w-0 truncate">{text}</span><ChevronDown className="size-4 shrink-0 opacity-50" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-80 max-w-[min(26rem,90vw)] overflow-y-auto">
            <DropdownMenuCheckboxItem checked={!f.when} onSelect={(e) => e.preventDefault()} onCheckedChange={() => onChange(undefined)}>{t("field.always")}</DropdownMenuCheckboxItem>
            {sources.map((s) => (
              <DropdownMenuGroup key={s.uid}>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>{s.label || t("unnamed")}</DropdownMenuLabel>
                {(s.kind === "yesno" ? ["yes", "no"] : parseLines(s.options)).map((o) => (
                  <DropdownMenuCheckboxItem key={o} checked={f.when?.source === s.uid && f.when.values.includes(o)} onSelect={(e) => e.preventDefault()} onCheckedChange={() => tick(s.uid, o)}>{s.kind === "yesno" ? c(o as "yes") : o}</DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </Field>
  );
}
