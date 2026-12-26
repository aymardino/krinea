"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { api, ApiError, type Review } from "@/lib/api";
import { useErrorText } from "@/lib/errors";
import { focusFirstError } from "@/lib/focus-first-error";
import { useTitle } from "@/lib/use-title";
import { useUnsaved } from "@/lib/use-unsaved";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader } from "@/components/ui/misc";

const TYPES = ["systematic", "scoping", "rapid", "umbrella", "other"] as const;

export default function NewReviewPage() {
  const t = useTranslations("reviews");
  const c = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const qc = useQueryClient();
  const errorText = useErrorText();
  const ask = useConfirm();
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState({ title: "", question: "", description: "", review_type: "systematic", required_reviewers: 1 });
  const [errors, setErrors] = useState<{ title?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  useTitle(t("createTitle"));
  useUnsaved(!busy && !!(form.title.trim() || form.question.trim() || form.description.trim()), ask.open);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const refuse = (wrong: typeof errors) => { setErrors(wrong); focusFirstError(formRef.current); };
    if (!form.title.trim()) return refuse({ title: t("errorTitle") });
    setBusy(true);
    setErrors({});
    try {
      // The reasons for exclusion and the extraction form it starts with are in this language.
      const r = await api.post<Review>("/reviews", { ...form, title: form.title.trim(), locale });
      void qc.invalidateQueries({ queryKey: ["reviews"] });
      router.push(`/app/reviews/${r.id}/data`);
      if (form.required_reviewers > 1) {
        toast.success(t("createdTwo"), { duration: 15_000, action: { label: t("createdInvite"), onClick: () => router.push(`/app/reviews/${r.id}/settings#team`) } });
      }
    } catch (err) {
      setBusy(false);
      refuse(err instanceof ApiError && err.fields.includes("title") ? { title: errorText(err) } : { form: errorText(err) });
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <PageHeader title={t("createTitle")} description={t("createText")} />
      <form ref={formRef} onSubmit={submit} noValidate className="space-y-6 rounded-lg border border-border bg-card p-4 sm:p-6">
        <Field label={t("fields.title")} hint={t("hints.title")} error={errors.title}>
          {(p) => <Input {...p} maxLength={300} value={form.title} onChange={(e) => { setForm({ ...form, title: e.target.value }); setErrors({}); }} />}
        </Field>
        <Field label={t("fields.question")} hint={t("hints.question")}>
          {(p) => <Textarea {...p} value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} />}
        </Field>
        <Field label={t("fields.type")}>
          {(p) => (
            <Select value={form.review_type} onValueChange={(v) => setForm({ ...form, review_type: v })}>
              <SelectTrigger {...p}><SelectValue /></SelectTrigger>
              <SelectContent>{TYPES.map((k) => <SelectItem key={k} value={k}>{t(`types.${k}`)}</SelectItem>)}</SelectContent>
            </Select>
          )}
        </Field>
        <fieldset aria-describedby="screeners-advice">
          <legend className="text-sm font-medium">{t("screeners.title")}</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {([[1, "one"], [2, "two"]] as const).map(([n, key]) => (
              <label key={n} className={cn("flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm has-focus-visible:ring-2 has-focus-visible:ring-ring", form.required_reviewers === n ? "border-brand-400 bg-brand-50 dark:bg-brand-950" : "border-border hover:border-ink-300")}>
                <input type="radio" name="screeners" checked={form.required_reviewers === n} onChange={() => setForm({ ...form, required_reviewers: n })} className="mt-0.5 size-4 shrink-0 accent-brand-600 outline-none" />
                <span><span className="block font-medium">{t(`screeners.${key}`)}</span><span className="mt-0.5 block leading-relaxed text-muted-foreground">{t(`screeners.${key}Hint`)}</span></span>
              </label>
            ))}
          </div>
          <p id="screeners-advice" className="mt-2 text-xs leading-relaxed text-muted-foreground">{t("screeners.advice")}</p>
        </fieldset>
        <Field label={t("fields.description")} hint={t("hints.description")}>
          {(p) => <Textarea {...p} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />}
        </Field>
        {errors.form && <p role="alert" className="rounded-md border border-exclude/30 bg-exclude-bg px-3 py-2 text-sm font-medium text-exclude">{errors.form}</p>}
        <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="ghost" onClick={() => router.back()} disabled={busy}>{c("cancel")}</Button><Button type="submit" disabled={busy}>{t("create")}</Button></div>
      </form>
      {ask.dialog}
    </div>
  );
}
