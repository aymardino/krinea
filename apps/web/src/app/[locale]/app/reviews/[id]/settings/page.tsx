"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { canEdit, useReview } from "@/components/app/review-context";
import { SaveBar } from "@/components/app/save-bar";
import { AiSection } from "@/components/app/settings/ai-section";
import { CriteriaSection } from "@/components/app/settings/criteria-section";
import { DangerSection } from "@/components/app/settings/danger-section";
import { DefaultTextsNotice } from "@/components/app/settings/default-texts-notice";
import { changed, draftOf, fieldKey, formErrors, patchOf, roleChanges, SECTIONS, type Draft, type FieldDraft, type Section } from "@/components/app/settings/draft";
import { FormSection } from "@/components/app/settings/form-section";
import { GeneralSection } from "@/components/app/settings/general-section";
import { SourcesSection } from "@/components/app/settings/sources-section";
import { TeamSection } from "@/components/app/settings/team-section";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { PageHeader } from "@/components/ui/misc";
import { api, type Review } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { useDefaultTexts } from "@/lib/default-texts";
import { useErrorToast } from "@/lib/errors";
import { focusFirstError } from "@/lib/focus-first-error";
import { useUnsaved } from "@/lib/use-unsaved";
import { cn } from "@/lib/utils";

// What was typed and not saved, by review, while the application stays open: changing the
// language or going back draws the page again, and what was typed is still there.
const kept = new Map<string, Partial<Draft>>();

const onHash = (changedTo: () => void) => { window.addEventListener("hashchange", changedTo); return () => window.removeEventListener("hashchange", changedTo); };
const useHash = () => useSyncExternalStore(onHash, () => window.location.hash.slice(1), () => "");

export default function SettingsPage() {
  const t = useTranslations("review.settings");
  const bar = useTranslations("common.unsavedBar");
  const qc = useQueryClient();
  const { review, refresh } = useReview();
  const { data: me } = useMe();
  const words = useDefaultTexts();
  const onError = useErrorToast();
  const ask = useConfirm();
  const rid = review.id;
  const editable = canEdit(review.my_role);

  const [edits, setEdits] = useState<Partial<Draft>>(() => kept.get(rid) ?? {});
  useEffect(() => { if (Object.keys(edits).length) kept.set(rid, edits); else kept.delete(rid); }, [edits, rid]);
  const saved = useMemo(() => draftOf(review, words), [review, words]);
  const draft: Draft = { ...saved, ...edits };
  const set = <S extends Section>(section: S) => (value: Draft[S]) => setEdits((e) => ({ ...e, [section]: value }));
  const setForm = (update: (form: FieldDraft[]) => FieldDraft[]) => setEdits((e) => ({ ...e, form: update(e.form ?? saved.form) }));
  const dirty = editable ? SECTIONS.filter((s) => s in edits && changed(s, draft, saved, review, words)) : [];
  const [busy, setBusy] = useState(false);
  useUnsaved(dirty.length > 0, ask.open);

  // One section at a time, named in the address: other pages link to them (settings#form).
  const names: [string, string][] = [["general", t("general")], ["criteria", t("criteria")], ["team", t("team")], ["sources", t("navDuplicates")], ["ai", t("ai")], ["form", t("form")]];
  if (review.my_role === "owner") names.push(["danger", t("danger")]);
  const hash = useHash();
  const here = names.some(([id]) => id === hash) ? hash : "general";
  const nameOf = (id: string) => names.find(([x]) => x === id)?.[1] ?? "";
  const body = useRef<HTMLDivElement>(null);
  // Another section starts at its top; the one with something to correct, at the field.
  const correct = useRef(false);
  useEffect(() => {
    if (correct.current) focusFirstError(body.current); else window.scrollTo(0, 0);
    correct.current = false;
  }, [here]);
  const toErrorIn = (id: Section) => {
    if (here === id) return focusFirstError(body.current);
    correct.current = true;
    return document.querySelector<HTMLAnchorElement>(`nav a[href="#${id}"]`)?.click();
  };

  // The errors show from the first attempt to save, and follow what is typed after it.
  const [tried, setTried] = useState(false);
  const say: Parameters<typeof formErrors>[1] = (key, params) => t(`errors.${key}` as "errors.label", params);
  const titleError = tried && !draft.general.title.trim() ? t("errorTitle") : undefined;
  const wrong = tried && dirty.includes("form") ? formErrors(draft.form, say) : {};

  const store = async () => {
    setBusy(true);
    const roles = roleChanges(draft, review).sort(([a], [b]) => Number(a === me?.id) - Number(b === me?.id));    // one's own last: it may end the right to change the others
    const what = dirty.map(nameOf).join(", ");
    try {
      const patch = patchOf(dirty, draft, saved, review, words);
      if (patch) {
        qc.setQueryData(["review", rid], await api.patch<Review>(`/reviews/${rid}`, patch));
        setEdits((e) => (e.team && Object.keys(e.team.roles).length ? { team: e.team } : {}));
      }
      for (const [id, role] of roles) await api.patch(`/reviews/${rid}/members/${id}`, { role });
      setEdits({});
      setTried(false);
      toast.success(t("savedWhat", { what }));
    } catch (e) { onError(e); } finally { setBusy(false); refresh(); }
  };
  const save = () => {
    setTried(true);
    if (!draft.general.title.trim()) return toErrorIn("general");
    if (dirty.includes("form")) {
      const n = Object.keys(formErrors(draft.form, say)).length;
      if (n || !draft.form.length) {
        toast.error(n ? t("errors.count", { n }) : t("errors.empty"));
        return toErrorIn("form");
      }
      // Answers are kept under the key of their field: without it nobody sees them any more.
      const keys = new Set(draft.form.map(fieldKey));
      const lost = review.extraction_schema.filter((f) => !keys.has(f.name)).map((f) => words.label(f));
      const { draft: drafts = 0, verified = 0 } = review.counts.extraction;
      if (lost.length && drafts + verified) {
        ask.open({ title: t("lossTitle", { n: lost.length, fields: lost.join(", ") }), description: t("lossText", { studies: drafts + verified, fields: lost.join(", ") }), action: t("lossAction"), destructive: true, onConfirm: store });
        return undefined;
      }
    }
    return void store();
  };
  const cancel = () => {
    const before = edits;
    setEdits({});
    setTried(false);
    toast(bar("cancelled"), { duration: 10_000, action: { label: bar("restore"), onClick: () => setEdits(before) } });
  };

  const notice = editable && words.foreign(review)
    ? <DefaultTextsNotice rid={rid} waiting={dirty.includes("criteria") || dirty.includes("form")} refresh={refresh} /> : undefined;
  return (
    // Room under the last section, so that the bar hides nothing of it.
    <div className={cn("space-y-6", dirty.length > 0 && "pb-24")}>
      <div>
        <PageHeader title={t("title")} className="mb-0" />
        {!editable && <p className="mt-1 text-sm text-muted-foreground">{t("readOnly")}</p>}
      </div>
      <nav aria-label={t("navLabel")} className="border-b border-border">
        <ul className="-ml-2.5 flex flex-wrap gap-1 pb-2 text-sm">
          {names.map(([id, label]) => {
            const active = here === id, touched = (dirty as string[]).includes(id);
            return (
              <li key={id}>
                <a href={`#${id}`} aria-current={active ? "true" : undefined}
                   className={cn("flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 font-medium transition-colors pointer-coarse:py-2.5", active ? "bg-brand-50 text-brand-800 dark:bg-brand-950 dark:text-brand-200" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                  {label}
                  {touched && <><span aria-hidden className="size-1.5 rounded-full bg-maybe" /><span className="sr-only">({t("modified")})</span></>}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
      <div ref={body}>
        {here === "general" && <GeneralSection value={draft.general} editable={editable} error={titleError} onChange={set("general")} />}
        {here === "criteria" && <CriteriaSection value={draft.criteria} editable={editable} notice={notice} onChange={set("criteria")} />}
        {here === "team" && <TeamSection review={review} value={draft.team} editable={editable} onChange={set("team")} refresh={refresh} />}
        {here === "sources" && <SourcesSection review={review} value={draft.sources} editable={editable} onChange={set("sources")} />}
        {here === "ai" && <AiSection value={draft.ai} editable={editable} onChange={set("ai")} />}
        {here === "form" && <FormSection review={review} value={draft.form} editable={editable} errors={wrong} notice={notice} onChange={setForm} />}
        {here === "danger" && <DangerSection review={review} refresh={refresh} />}
      </div>
      <SaveBar dirty={dirty.length > 0} busy={busy} where={dirty.map(nameOf).join(", ")} onSave={save} onCancel={cancel} className="bottom-[calc(3.5rem+env(safe-area-inset-bottom))] lg:bottom-0" />
      {ask.dialog}
    </div>
  );
}
