"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowLeft, ArrowRight, Bot, Check, ChevronLeft, ChevronRight, History } from "lucide-react";
import { api, ApiError, type Extraction, type Field, type StudyRecord } from "@/lib/api";
import { useErrorText, useErrorToast } from "@/lib/errors";
import { useNarrow } from "@/lib/use-narrow";
import { useUnsaved } from "@/lib/use-unsaved";
import { useReview } from "@/components/app/review-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm, type Confirm } from "@/components/ui/confirm-dialog";
import { FailureDetail, FailureLink, Notice, PdfButton, kindOf, onPaper, useFailureText } from "./failure";
import { DoiValue, FieldRow, SearchValue, controlId, useDisplay } from "./field-row";
import { PaperBar, PaperPanel, type PaperTab, type Target } from "./paper";
import { locate, type Found } from "./quotes";
import { blank, fieldsOf, formatHour, formatMoment, isTyped, statusOf, valuesOf, webLink, type Status } from "./rules";
import { extractionKey, useAccept, useDraft } from "./use-draft";

const BADGE = { none: "pending", draft: "maybe", verified: "include", failed: "exclude" } as const;

export function StatusBadge({ status }: { status: Status }) {
  const t = useTranslations("review.extraction.status");
  return <Badge variant={BADGE[status]} className="shrink-0 whitespace-nowrap">{t(status)}</Badge>;
}

/** Fields and their values, as a question or a notice lists them: "Country: Kenya". */
function ValueList({ rows, more }: { rows: { name: string; label: string; text: React.ReactNode }[]; more: (n: number) => string }) {
  const MAX = 6;
  return (
    <ul className="mt-1.5 space-y-1">
      {rows.slice(0, MAX).map((r) => <li key={r.name} className="break-words"><span className="font-medium text-foreground">{r.label}</span> {r.text}</li>)}
      {rows.length > MAX && <li>{more(rows.length - MAX)}</li>}
    </ul>
  );
}

/** Who wrote the study: a long list is cut, so that it does not push the form down the page. */
function Authors({ record }: { record: StudyRecord }) {
  const t = useTranslations("review.extraction");
  const [all, setAll] = useState(false);
  const names = record.authors.split(";").map((x) => x.trim()).filter(Boolean);
  const cut = names.length > 6 && !all;
  return (
    <p className="max-w-4xl text-sm text-muted-foreground">
      {(cut ? names.slice(0, 4) : names).join("; ")}
      {cut && <> <button type="button" className="rounded underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setAll(true)}>{t("moreAuthors", { n: names.length - 4 })}</button></>}
      {[record.year, record.journal].filter(Boolean).map((x) => `${names.length ? " · " : ""}${x}`).join("")}
    </p>
  );
}

/** One study: its form beside its paper. What is typed is saved as it is typed (useDraft); nothing
 *  counts as verified until a person says so, and verified values are only replaced after a question
 *  that names them. To be given a `key` of its own for each study. */
export function StudyForm({ record, extraction, fields, userId, searchName, editable, aiReady, place, total, previous, next, nextDraft, running, progress, onOpen, onClose, onRun, onVerified }: {
  record: StudyRecord; extraction: Extraction | null; fields: Field[]; userId: string; searchName: string; editable: boolean; aiReady: boolean;
  place: number; total: number; previous: number | null; next: number | null; nextDraft: number | null;
  running: boolean; progress: React.ReactNode;
  onOpen: (id: number) => void; onClose: () => void; onRun: (id: number) => void; onVerified: (id: number) => void;
}) {
  const t = useTranslations("review.extraction");
  const locale = useLocale();
  const qc = useQueryClient();
  const { review } = useReview();
  const rid = review.id;
  const narrow = useNarrow();
  const errorText = useErrorText();
  const errorToast = useErrorToast();
  const failureText = useFailureText();
  const display = useDisplay();
  const accept = useAccept(rid);
  const ask = useConfirm();
  const openQuestion = ask.open;
  const url = `/reviews/${rid}/extraction/${record.id}`;
  const status = statusOf(extraction);

  const byName = useMemo(() => new Map(fields.map((f) => [f.name, f])), [fields]);
  const label = (name: string) => byName.get(name)?.label ?? name;
  const show = (name: string, v: string) => (blank(v) ? t("emptyValue") : t("valueQuoted", { value: display(byName.get(name), v) }));

  const draft = useDraft({
    rid, id: record.id, userId, extraction, editable,
    onLeftUnsaved: (names) => toast.warning(t("leftUnsaved", { n: names.length, title: record.title }), {
      id: `unsaved-${record.id}`, description: t("leftUnsavedText"), duration: Infinity, action: { label: t("reopen"), onClick: () => onOpen(record.id) },
    }),
  });
  const { values, unsaved, flush, safe, settle, hush } = draft;
  const { shown, hidden } = fieldsOf(fields, record, values);
  const pending = status === "verified" ? [...new Set([...Object.keys(extraction?.pending ?? {}), ...unsaved])] : [];
  const correcting = pending.length > 0;

  // ── The checks of the server, less those of the fields being typed: they come back with the save.
  const checkOf = (name: string) => (unsaved.includes(name) ? undefined : extraction?.checks[name]);
  const points = shown.filter((f) => isTyped(f) && checkOf(f.name));
  const lastPoint = useRef<string | null>(null);
  const focusField = useCallback((name: string) => {
    const el = document.getElementById(controlId(name)) ?? document.getElementById(`${controlId(name)}-row`)?.querySelector<HTMLElement>("button, a[href], input");
    el?.scrollIntoView({ block: "center" });
    el?.focus({ preventScroll: true });
  }, []);
  const nextPoint = () => {
    if (!points.length) return;
    const at = points.findIndex((f) => f.name === lastPoint.current);
    const f = points[(at + 1) % points.length];
    lastPoint.current = f.name;
    focusField(f.name);
  };

  // ── The paper, and the quotes found in its text ─────────────────────────────────
  const [tab, setTab] = useState<PaperTab>(record.has_pdf ? "pdf" : "text");
  const [sheet, setSheet] = useState(false);
  const [revision, setRevision] = useState(0);
  const [target, setTarget] = useState<Target | null>(null);
  const quotes = extraction?.quotes;
  const stored = extraction?.text_extracted ?? "";
  const hasQuotes = Object.values(quotes ?? {}).some((q) => !blank(q));
  const read = useQuery<{ text: string }>({
    queryKey: ["paper", rid, record.id], queryFn: () => api.get(`/reviews/${rid}/records/${record.id}/text`),
    enabled: !stored && record.has_pdf && (hasQuotes || tab === "text" || sheet), staleTime: Infinity,
  });
  const text = stored || read.data?.text;
  const paper = { text, error: read.error, isFetching: read.isFetching, refetch: read.refetch };
  const found = useMemo(() => {
    const out: { [field: string]: Found | null } = {};
    if (text) for (const [name, q] of Object.entries(quotes ?? {})) if (!blank(q)) out[name] = locate(text, q);
    return out;
  }, [text, quotes]);
  const showPassage = (f: Field) => {
    const at = found[f.name];
    if (!at) return;
    setTarget({ field: f.name, label: f.label, found: at });
    if (narrow) setSheet(true); else setTab("text");
  };
  const from = target?.field;
  const backToField = useCallback(() => {
    setSheet(false);
    setTarget(null);
    if (from) window.setTimeout(() => focusField(from), 0);       // after the sheet has given the focus back
  }, [from, focusField]);

  // ── The DOI or the link of the citation, saved apart: it belongs to the reference ───────
  const [link, setLink] = useState<string | null>(null);
  const linkTyped = link !== null && !blank(link) && link.trim() !== (record.doi || webLink(record.url));
  // Typed over a DOI, a link takes its place (D-52, D-60): the server tells one from the other.
  const saveLink = useMutation({
    mutationFn: () => api.patch<StudyRecord>(`/reviews/${rid}/records/${record.id}`, record.doi ? { doi: "", link } : { link }),
    // The list is read again before the box closes, so the field shows what was saved.
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["records", rid] }); setLink(null); toast.success(t("linkSaved")); },
    onError: errorToast,
  });

  // ── Leaving ─────────────────────────────────────────────────────────────────────
  const names = unsaved.map(label).join(", ");
  const leaveQuestion = useCallback((q: Pick<Confirm, "onConfirm">): Confirm => (linkTyped
    ? { title: t("leaveLinkTitle"), description: t("leaveLinkText", { link: link ?? "" }), action: t("leaveLink"), cancel: t("stay"), destructive: true, ...q }
    : { title: t("leaveTitle"), description: t(draft.keeps ? "leaveKept" : "leaveLost", { n: unsaved.length, fields: names }), action: t("leave"), cancel: t("stay"), destructive: !draft.keeps, ...q }),
  [t, linkTyped, link, draft.keeps, unsaved.length, names]);
  const atRisk = linkTyped || (!safe && unsaved.length > 0);
  useUnsaved(atRisk, useCallback((q: Confirm) => openQuestion(leaveQuestion(q)), [openQuestion, leaveQuestion]));
  const leave = async (go: () => void) => {
    if (!atRisk) return go();
    if (!linkTyped) { try { await flush(); return go(); } catch { /* asked below */ } }
    openQuestion(leaveQuestion({ onConfirm: go }));
  };

  // ── Verifying ───────────────────────────────────────────────────────────────────
  const [busy, setBusy] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const store = async (latest: Extraction | null) => {
    try {
      const done = await api.put<Extraction>(url, { values: valuesOf(latest), version: latest?.version ?? 0 });
      hush();
      accept(done);
      settle();
      onVerified(record.id);
    } catch (e) {
      errorToast(e);
      // Changed by somebody else: the form shows what changed.
      if (e instanceof ApiError && e.code === "extraction_changed") await qc.invalidateQueries({ queryKey: extractionKey(rid, record.id) });
    }
  };
  const verify = async () => {
    if (!editable || busy) return;
    if (status === "verified" && !correcting) return nextDraft ? leave(() => onOpen(nextDraft)) : leave(onClose);
    if (linkTyped) { focusField(shown.find((f) => f.kind === "doi")?.name ?? ""); toast.error(t("linkFirst"), { duration: 10_000 }); return; }
    setBusy(true);
    try {
      let latest: Extraction | null, foreign: boolean;
      try { ({ extraction: latest, foreign } = await flush()); } catch (e) { errorToast(e); return; }
      // Values that nobody has seen here are not verified along with the others.
      if (foreign || Object.keys(draft.clash).length) { top.current?.scrollIntoView({ block: "start" }); return; }
      const now = valuesOf(latest);
      const asked = fieldsOf(fields, record, now).shown.filter(isTyped);
      const wrong = asked.filter((f) => (latest ? latest.checks[f.name]?.severity === "error" : f.required && blank(now[f.name])));
      if (latest?.status === "verified") {
        const rows = Object.keys(latest.pending).map((n) => ({ name: n, label: label(n), text: t("fromTo", { before: show(n, latest.values[n] ?? ""), after: show(n, latest.pending[n]) }) }));
        openQuestion({
          title: t("replaceTitle", { n: rows.length }),
          description: <><p>{t("replaceText", { who: latest.verified_by || t("somebody"), when: formatMoment(latest.verified_at, locale) })}</p><ValueList rows={rows} more={(n) => t("andMore", { n })} />{wrong.length > 0 && <p className="mt-2 font-medium text-exclude">{t("wrongFields", { n: wrong.length, fields: wrong.map((f) => f.label).join(", ") })}</p>}</>,
          action: t("saveCorrection"), cancel: t("keepEditing"), onConfirm: () => store(latest),
        });
      } else if (asked.every((f) => blank(now[f.name]))) {
        openQuestion({ title: t("emptyTitle"), description: t("emptyText"), action: t("verifyAnyway"), cancel: t("keepEditing"), onConfirm: () => store(latest) });
      } else if (wrong.length) {
        openQuestion({
          title: t("wrongTitle", { n: wrong.length }),
          description: <><p>{t("wrongText")}</p><ValueList rows={wrong.map((f) => ({ name: f.name, label: f.label, text: latest?.checks[f.name] ? t(`checks.${latest.checks[f.name].code}` as "checks.required", { value: latest.checks[f.name].value ?? "", options: latest.checks[f.name].options ?? "" }) : t("checks.required") }))} more={(n) => t("andMore", { n })} /></>,
          action: t("verifyAnyway"), cancel: t("keepEditing"), onConfirm: () => store(latest),
        });
      } else await store(latest);
    } finally {
      setBusy(false);
    }
  };
  // Ctrl + Enter (or Cmd + Enter) from anywhere in the form, but not behind a question or a menu.
  const onKey = useRef(verify);
  useEffect(() => { onKey.current = verify; });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || e.repeat || e.isComposing) return;
      if (document.querySelector("[role=dialog], [role=alertdialog], [role=listbox], [role=menu]")) return;
      e.preventDefault();
      void onKey.current();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  // ── The other actions ───────────────────────────────────────────────────────────
  const act = useMutation({
    mutationFn: (call: () => Promise<Extraction>) => call(),
    onSuccess: (now) => { hush(); accept(now); settle(); },
    onError: errorToast,
  });
  const giveUp = () => openQuestion({
    title: t("dropTitle", { n: pending.length }),
    description: <><p>{t("dropText")}</p><ValueList rows={pending.map((n) => ({ name: n, label: label(n), text: show(n, values[n] ?? "") }))} more={(n) => t("andMore", { n })} /></>,
    action: t("drop", { n: pending.length }), cancel: t("keepEditing"), destructive: true,
    onConfirm: () => (Object.keys(extraction?.pending ?? {}).length ? act.mutateAsync(() => api.delete<Extraction>(`${url}/pending`)).catch(() => {}) : settle()),
  });
  const restore = (v: Extraction["versions"][number]) => openQuestion({
    title: t(v.status === "verified" ? "restoreVerified" : "restoreDraft", { who: v.saved_by || t("somebody"), when: formatMoment(v.saved_at, locale) }),
    description: t("restoreText"), action: t("restoreAction"),
    onConfirm: () => act.mutateAsync(() => api.post<Extraction>(`${url}/restore`, { version_id: v.id, version: extraction?.version })).catch(() => {}),
  });
  // A new draft of the AI: over the work of a person, only after a question that says what it is.
  const askRun = async () => {
    let latest: Extraction | null;
    try { ({ extraction: latest } = await flush()); } catch (e) { errorToast(e); return; }
    if (latest?.status === "verified") {
      const n = Object.values(latest.values).filter((v) => !blank(v)).length;
      openQuestion({
        title: t("rerunVerifiedTitle"),
        description: <div className="space-y-2"><p>{t("rerunVerifiedText", { n, who: latest.verified_by || t("somebody"), when: formatMoment(latest.verified_at, locale) })}</p>{Object.keys(latest.pending).length > 0 && <p>{t("rerunPending", { fields: Object.keys(latest.pending).map(label).join(", ") })}</p>}<p>{t("rerunKept")}</p></div>,
        action: t("rerunAction"), cancel: t("rerunKeepVerified"), onConfirm: () => onRun(record.id),
      });
    } else if (latest?.typed.length) {
      openQuestion({
        title: t("rerunTypedTitle", { n: latest.typed.length }),
        description: <><p>{t("rerunTypedText")}</p><ValueList rows={latest.typed.map((n) => ({ name: n, label: label(n), text: show(n, latest.values[n] ?? "") }))} more={(n) => t("andMore", { n })} /><p className="mt-2">{t("rerunKept")}</p></>,
        action: t("rerunAction"), cancel: t("rerunKeepTyped"), onConfirm: () => onRun(record.id),
      });
    } else onRun(record.id);
  };

  // Each study starts at its title, for the eye as for the keyboard.
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
    toast.dismiss(`unsaved-${record.id}`);                 // what it asks for is done
  }, [record.id]);

  const failure = extraction?.failure ?? null;
  // An answer with holes is only worth a word while they are there.
  const holes = failure?.kind === "incomplete" ? (failure.fields ?? []).filter((n) => shown.some((f) => f.name === n) && blank(values[n])) : [];
  const said = failure && (failure.kind !== "incomplete" ? failure : holes.length ? { ...failure, fields: holes } : null);
  const edited = extraction?.edited_at ? { who: extraction.edited_by || t("somebody"), when: formatMoment(extraction.edited_at, locale) } : null;
  const sentence = status === "verified"
    ? t("verifiedBy", { who: extraction?.verified_by || t("somebody"), when: formatMoment(extraction?.verified_at, locale) })
    : status === "failed" ? "" : status === "none" ? t(!record.has_pdf ? "noneNoPdf" : aiReady ? "noneText" : "noneNoKey")
      : edited && extraction?.typed.length ? t("draftEdited", edited) : extraction?.model === "manual" ? t("draftManual") : t("draftAi", { when: formatMoment(extraction?.created_at, locale) });
  const mainLabel = status === "verified" && !correcting ? (nextDraft ? t("openNextDraft") : t("backToList"))
    : correcting ? t("saveCorrection") : nextDraft ? t("verifyNext") : t("verifyLast");
  const saveText = draft.error ? null
    : draft.state === "waiting" || draft.state === "saving" ? t("saving")
      : draft.state === "saved" && draft.savedAt ? t(status === "verified" ? "correctionSavedAt" : "savedAt", { time: formatHour(draft.savedAt, locale) })
        : correcting ? t("correctionWaits") : status === "verified" ? "" : t("autosave");
  const clash = Object.entries(draft.clash);

  return (
    <div className="space-y-4">
      {/* Where one is in the list, and the ways out of the study. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => leave(onClose)}><ArrowLeft aria-hidden />{t("backToList")}</Button>
        <div className="flex items-center gap-1 text-sm text-muted-foreground">
          <Button variant="ghost" size="icon" aria-label={t("previousStudy")} title={t("previousStudy")} disabled={previous === null} onClick={() => previous !== null && leave(() => onOpen(previous))}><ChevronLeft aria-hidden /></Button>
          <span className="whitespace-nowrap tabular-nums">{t("place", { n: place, total })}</span>
          <Button variant="ghost" size="icon" aria-label={t("nextStudy")} title={t("nextStudy")} disabled={next === null} onClick={() => next !== null && leave(() => onOpen(next))}><ChevronRight aria-hidden /></Button>
        </div>
        {editable && record.has_pdf && aiReady && status !== "failed" && (
          <Button variant="outline" size="sm" className="ml-auto" onClick={askRun} disabled={running}><Bot aria-hidden />{t(status === "none" ? "draftWithAi" : "runAgain")}</Button>
        )}
      </div>

      <header className="space-y-2">
        <h1 ref={title} tabIndex={-1} className="font-display max-w-4xl text-xl font-semibold leading-snug tracking-tight outline-none">{record.title}</h1>
        <Authors record={record} />
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm">
          <StatusBadge status={status} />
          {sentence && <p>{sentence}</p>}
        </div>
      </header>

      <div ref={top} className="space-y-3 empty:hidden">
        {running && <div className="max-w-xl space-y-1.5">{progress}<p className="text-xs text-muted-foreground">{t("typeOn")}</p></div>}
        {said && !running && (
          <Notice tone={said.kind === "incomplete" ? "warn" : "bad"} title={said.kind === "incomplete" ? undefined : t(status === "failed" ? "failedTitle" : "failedAgain")}
                  actions={editable && <>
                    {onPaper(kindOf(said)) && <PdfButton record={record} label={t(record.has_pdf ? "replacePdf" : "addPdf")} onDone={() => setRevision((n) => n + 1)} />}
                    <FailureLink kind={kindOf(said)} />
                    {record.has_pdf && aiReady && said.kind !== "incomplete" && <Button size="sm" variant="outline" onClick={askRun}><Bot aria-hidden />{t("runAgain")}</Button>}
                  </>}>
            <p>{failureText(said, label)}</p>
            <FailureDetail detail={said.detail} />
          </Notice>
        )}
        {correcting && (
          <Notice tone="warn" title={t("correctionTitle", { n: pending.length })} actions={editable && <Button size="sm" variant="outline" onClick={giveUp} disabled={act.isPending || draft.state === "saving"}>{t("dropAction")}</Button>}>
            <p>{t("correctionText")}</p>
          </Notice>
        )}
        {clash.length > 0 && (
          <Notice tone="warn" role="alert" title={t("clashTitle", { n: clash.length })}
                  actions={<><Button size="sm" variant="outline" onClick={() => draft.answerClash(true)}>{t("clashMine")}</Button><Button size="sm" variant="outline" onClick={() => draft.answerClash(false)}>{t("clashTheirs")}</Button></>}>
            <p>{t("clashText", { n: clash.length })}</p>
            <ValueList rows={clash.map(([n, x]) => ({ name: n, label: label(n), text: t("mineTheirs", { mine: show(n, x.value), theirs: show(n, values[n] ?? "") }) }))} more={(n) => t("andMore", { n })} />
          </Notice>
        )}
        {draft.back.length > 0 && <Notice><p>{t("backAgain", { n: draft.back.length, fields: draft.back.map(label).join(", ") })}</p></Notice>}
        {draft.changes && (
          <Notice role="status" title={draft.changes.ai ? t("changedByAi", { n: draft.changes.fields.length }) : t("changedBy", { who: draft.changes.by || t("somebody"), n: draft.changes.fields.length })}
                  actions={<Button size="sm" variant="outline" onClick={draft.dismissChanges}>{t("changesSeen")}</Button>}>
            <ValueList rows={draft.changes.fields.map((x) => ({ name: x.name, label: label(x.name), text: t("fromTo", { before: show(x.name, x.before), after: show(x.name, x.after) }) }))} more={(n) => t("andMore", { n })} />
          </Notice>
        )}
      </div>

      {narrow && <PaperBar rid={rid} record={record} editable={editable} paper={paper} open={sheet} onOpen={setSheet} target={target} onBack={backToField} />}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <section aria-label={t("form")} className="rounded-lg border border-border bg-card">
          {/* What takes the focus stops above the bar at the foot of the form. */}
          <div className="space-y-6 p-4 sm:p-5 [&_:is(a,button,input,textarea)]:scroll-mb-32 [&_:is(a,button,input,textarea)]:scroll-mt-20">
            {shown.some((f) => f.required) && <p className="text-xs text-muted-foreground"><span aria-hidden className="text-exclude">* </span>{t("requiredNote")}</p>}
            {shown.map((f) => (
              <FieldRow key={f.name} f={f} value={values[f.name] ?? ""} onChange={(v) => draft.edit(f.name, v)} readOnly={!editable} check={checkOf(f.name)}
                        quote={quotes?.[f.name] ?? ""} found={text ? found[f.name] ?? null : undefined} proposed={extraction?.ai_values[f.name] ?? ""} verified={pending.includes(f.name) ? extraction?.values[f.name] ?? "" : undefined} onShow={() => showPassage(f)}
                        auto={f.kind === "search" ? <SearchValue name={searchName} />
                          : f.kind === "doi" ? <DoiValue field={f.name} doi={record.doi} url={record.url} typed={link} onType={setLink} onSave={() => { if (!blank(link ?? "")) saveLink.mutate(); }} pending={saveLink.isPending} readOnly={!editable} /> : undefined} />
            ))}
            {hidden > 0 && <p className="text-xs leading-relaxed text-muted-foreground">{t("hiddenFields", { n: hidden })}</p>}
            {!!extraction?.versions.length && (
              <details className="border-t border-border pt-4 text-sm">
                <summary className="flex w-fit cursor-pointer select-none items-center gap-2 rounded font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><History className="size-4 text-muted-foreground" aria-hidden />{t("versions", { n: extraction.versions.length })}</summary>
                <ul className="mt-2 divide-y divide-border">
                  {extraction.versions.map((v) => (
                    <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="min-w-0">{t(v.status === "verified" ? "versionVerified" : "versionDraft", { who: v.saved_by || t("somebody"), when: formatMoment(v.saved_at, locale) })}<span className="block text-xs text-muted-foreground">{t("versionReplaced", { when: formatMoment(v.replaced_at, locale) })}</span></span>
                      {editable && <Button size="sm" variant="outline" onClick={() => restore(v)} disabled={act.isPending || running}>{t("restoreAction")}</Button>}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>

          {editable && (
            <div data-decision-bar="" className="z-10 space-y-2 rounded-b-lg border-t border-border bg-card p-3 [@media(min-height:36rem)]:sticky [@media(min-height:36rem)]:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] lg:sticky lg:!bottom-0">
              <div className="flex min-h-5 flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {draft.error ? (
                  <p role="alert" className="min-w-0 flex-1 font-medium text-exclude">{t("notSaved")} {errorText(draft.error)} <button type="button" className="rounded underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => { flush().catch(() => {}); }}>{t("saveAgain")}</button></p>
                ) : <p className="min-w-0 flex-1">{saveText}</p>}
                {points.length > 0 && <Button type="button" size="xs" variant="ghost" className="font-medium text-maybe-ink" onClick={nextPoint}><ArrowDown aria-hidden />{t("points", { n: points.length })}</Button>}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <Button className="h-auto min-h-11 flex-1 whitespace-normal py-2 text-center lg:min-h-10" onClick={() => void verify()} disabled={busy} aria-keyshortcuts="Control+Enter Meta+Enter">
                  {status === "verified" && !correcting ? <ArrowRight aria-hidden /> : <Check aria-hidden />}{busy ? t("saving") : mainLabel}
                </Button>
                <span className="hidden whitespace-nowrap text-xs text-muted-foreground lg:pointer-fine:inline">{t("shortcut")}</span>
              </div>
            </div>
          )}
        </section>
        {!narrow && <PaperPanel rid={rid} record={record} revision={revision} editable={editable} paper={paper} tab={tab} onTab={setTab} target={target} onBack={backToField} />}
      </div>
      {ask.dialog}
      <p className="sr-only" role="status">{draft.state === "saved" && saveText ? saveText : ""}</p>
    </div>
  );
}
