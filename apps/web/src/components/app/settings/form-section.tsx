"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronDown, Download, FileSpreadsheet, Plus } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { fieldDrafts, newField, type FieldDraft, type FormErrors } from "@/components/app/settings/draft";
import { FieldRow } from "@/components/app/settings/field-row";
import { SettingsSection } from "@/components/app/settings/section";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { api, type Field, type ImportRow, type Review } from "@/lib/api";
import { useErrorToast } from "@/lib/errors";
import { guideHref } from "@/lib/guide";

type Note = { code: "kind_unknown" | "search_unknown"; field: string; value: string };

/** The extraction form: the fields asked of each study, in the order of the page and of the exports. */
export function FormSection({ review, value, editable, errors, notice, onChange }: {
  review: Review; value: FieldDraft[]; editable: boolean; errors: FormErrors; notice?: React.ReactNode; onChange: (update: (form: FieldDraft[]) => FieldDraft[]) => void;
}) {
  const t = useTranslations("review.settings");
  const c = useTranslations("common");
  const e = useTranslations("apiErrors");
  const locale = useLocale();
  const rid = review.id;
  const onError = useErrorToast();
  const imports = useQuery<ImportRow[]>({ queryKey: ["imports", rid], queryFn: () => api.get(`/reviews/${rid}/imports`) });
  const templates = useQuery<{ default: Field[]; energy?: Field[] }>({ queryKey: ["templates", locale], queryFn: () => api.get(`/reviews/templates/extraction?locale=${locale}`), enabled: editable });
  const [opened, setOpened] = useState<{ [uid: string]: boolean }>({});
  const [notes, setNotes] = useState<Note[]>([]);
  const [reading, setReading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const files = useMemo(() => imports.data ?? [], [imports.data]);
  // The field just added gets the focus once it is drawn.
  const added = useRef("");
  useEffect(() => {
    if (!added.current) return;
    document.querySelector<HTMLElement>(`[data-field="${added.current}"]`)?.focus();
    added.current = "";
  }, [value]);

  // The functions given to the rows do not change with the form: typing in a field draws its row only.
  const live = useRef({ value, onChange });
  useEffect(() => { live.current = { value, onChange }; });
  const update = useCallback((uid: string, patch: Partial<FieldDraft>) => live.current.onChange((form) => form.map((f) => (f.uid === uid ? { ...f, ...patch } : f))), []);
  const move = useCallback((uid: string, by: number) => live.current.onChange((form) => {
    const from = form.findIndex((f) => f.uid === uid), to = from + by;
    if (from < 0 || to < 0 || to >= form.length) return form;
    const next = [...form];
    next.splice(to, 0, ...next.splice(from, 1));
    return next;
  }), []);
  const toggle = useCallback((uid: string) => setOpened((o) => ({ ...o, [uid]: !o[uid] })), []);
  const remove = useCallback((uid: string) => {
    const at = live.current.value.findIndex((f) => f.uid === uid);
    const gone = live.current.value[at];
    if (!gone) return;
    live.current.onChange((form) => form.filter((f) => f.uid !== uid));
    toast(t("fieldRemoved", { field: gone.label.trim() || t("unnamed") }), {
      action: { label: t("fieldBack"), onClick: () => live.current.onChange((form) => (form.some((f) => f.uid === uid) ? form : [...form.slice(0, at), gone, ...form.slice(at)])) },
    });
  }, [t]);

  const add = () => {
    const f = newField();
    added.current = f.uid;
    onChange((form) => [...form, f]);
  };
  const replace = (fields: Field[], read: Note[] = []) => {
    const before = value;
    setNotes(read);
    setOpened({});
    onChange(() => fieldDrafts(fields, null));
    toast.success(t("replaced", { n: fields.length }), { duration: 12000, action: { label: t("putBack"), onClick: () => { setNotes([]); live.current.onChange(() => before); } } });
  };
  // A form read from a CSV or Excel file fills the editor; nothing is saved before "Save" (D-51).
  const read = async (chosen: File) => {
    const body = new FormData();
    body.append("file", chosen);
    setReading(true);
    try {
      const r = await api.upload<{ fields: Field[]; notes?: Note[] }>(`/reviews/${rid}/extraction-schema/import`, body);
      replace(r.fields, r.notes);
    } catch (err) { onError(err); } finally { setReading(false); }
  };
  const condition = (f: FieldDraft) => {
    if (!f.when) return "";
    const source = value.find((x) => x.uid === f.when!.source);
    const answers = f.when.values.map((v) => (source?.kind === "yesno" && (v === "yes" || v === "no") ? c(v) : v)).join(", ");
    return t("field.whenText", { field: source?.label.trim() || t("unnamed"), answers });
  };

  const download = <Button variant="ghost" asChild><a href={api.url(`/reviews/${rid}/extraction-schema.xlsx`)} download><Download aria-hidden />{t("exportForm")}</a></Button>;
  return (
    <SettingsSection id="form" title={t("form")} wide
      hint={<>{t("formHint")} <Link href={guideHref("extraction")} target="_blank" className="font-medium text-primary underline underline-offset-2">{t("formGuide")}</Link></>}>
      {notice}
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm font-medium" aria-live="polite">{t("formCount", { n: value.length })}</p>
        {editable && (
          <>
            <input ref={file} type="file" accept=".csv,.xlsx,.xls,text/csv" className="hidden" tabIndex={-1} aria-hidden
                   onChange={(ev) => { const f = ev.target.files?.[0]; ev.target.value = ""; if (f) void read(f); }} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline" disabled={reading} className="h-auto min-h-9 max-w-full whitespace-normal text-left"><FileSpreadsheet aria-hidden />{t("start")}<ChevronDown aria-hidden /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {templates.data && <DropdownMenuItem onSelect={() => replace(templates.data.default)}>{t("templateDefault", { n: templates.data.default.length })}</DropdownMenuItem>}
                {templates.data?.energy && <DropdownMenuItem onSelect={() => replace(templates.data.energy!)}>{t("templateEnergy", { n: templates.data.energy.length })}</DropdownMenuItem>}
                {templates.data && <DropdownMenuSeparator />}
                <DropdownMenuItem onSelect={() => file.current?.click()}>{t("importForm")}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
        {download}
      </div>
      {editable && (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">{t("importHelp")}</summary>
          <div className="mt-2 max-w-[75ch] space-y-2 leading-relaxed text-muted-foreground"><p>{t("importHelpText")}</p><p>{t("importHelpDetails")}</p></div>
        </details>
      )}
      {notes.length > 0 && (
        <div role="status" className="rounded-lg border border-maybe/40 bg-maybe-bg p-4 text-sm">
          <p className="font-semibold text-maybe-ink">{t("importNotes")}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">{notes.map((n, i) => <li key={i} className="[overflow-wrap:anywhere]">{e(n.code, { field: n.field, value: n.value })}</li>)}</ul>
        </div>
      )}
      {!value.length && <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{t("formNone")}</p>}
      {editable && value.length > 0 && (
        <div className="rounded-lg border border-border">
          <div aria-hidden className="hidden gap-x-3 border-b border-border px-3 py-2 text-xs font-medium text-muted-foreground lg:grid lg:grid-cols-[minmax(0,1fr)_10rem_minmax(0,1.3fr)_13rem]">
            <span>{t("field.label")}</span><span>{t("field.kind")}</span><span>{t("field.hint")}</span>
          </div>
          <ol className="divide-y divide-border">
            {value.map((f, i) => {
              const open = opened[f.uid] ?? false;
              // A field to correct shows all of it.
              const shown = open || !!(errors[f.uid] && (errors[f.uid].name || errors[f.uid].options || errors[f.uid].when));
              return <FieldRow key={f.uid} field={f} index={i} last={i === value.length - 1} open={shown} error={errors[f.uid]} imports={files} whenText={condition(f)}
                               form={shown ? value : undefined} onChange={update} onMove={move} onRemove={remove} onToggle={toggle} />;
            })}
          </ol>
        </div>
      )}
      {!editable && value.length > 0 && (
        <ol className="divide-y divide-border rounded-lg border border-border text-sm">
          {value.map((f) => (
            <li key={f.uid} className="p-3">
              <p className="font-medium">{f.label} <span className="font-normal text-muted-foreground">({t(`kinds.${f.kind}` as "kinds.text")})</span></p>
              {(f.hint || f.options) && <p className="mt-1 max-w-[75ch] leading-relaxed text-muted-foreground">{[f.hint, f.options.split("\n").filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</p>}
            </li>
          ))}
        </ol>
      )}
      {editable && <Button variant="outline" onClick={add}><Plus aria-hidden />{t("addField")}</Button>}
    </SettingsSection>
  );
}
