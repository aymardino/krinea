"use client";

import { useTranslations } from "next-intl";
import type { Draft } from "@/components/app/settings/draft";
import { Facts, SettingsSection } from "@/components/app/settings/section";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const TYPES = ["systematic", "scoping", "rapid", "umbrella", "other"];

export function GeneralSection({ value, editable, error, onChange }: { value: Draft["general"]; editable: boolean; error?: string; onChange: (v: Draft["general"]) => void }) {
  const t = useTranslations("review.settings");
  const r = useTranslations("reviews");
  const type = (k: string) => (TYPES.includes(k) ? r(`types.${k}` as "types.other") : k);
  if (!editable) {
    return (
      <SettingsSection id="general" title={t("general")}>
        <Facts rows={[[r("fields.title"), value.title], [r("fields.question"), value.question], [r("fields.type"), type(value.review_type)], [r("fields.description"), value.description]]} />
      </SettingsSection>
    );
  }
  return (
    <SettingsSection id="general" title={t("general")} hint={t("generalHint")}>
      <Field label={r("fields.title")} error={error}>{(p) => <Input {...p} maxLength={300} value={value.title} onChange={(e) => onChange({ ...value, title: e.target.value })} />}</Field>
      <Field label={r("fields.question")}>{(p) => <Textarea {...p} value={value.question} onChange={(e) => onChange({ ...value, question: e.target.value })} />}</Field>
      <Field label={r("fields.type")}>
        {(p) => (
          <Select value={value.review_type} onValueChange={(v) => onChange({ ...value, review_type: v })}>
            <SelectTrigger {...p} className="max-w-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{(TYPES.includes(value.review_type) ? TYPES : [...TYPES, value.review_type]).map((k) => <SelectItem key={k} value={k}>{type(k)}</SelectItem>)}</SelectContent>
          </Select>
        )}
      </Field>
      <Field label={r("fields.description")} hint={r("hints.description")}>{(p) => <Textarea {...p} value={value.description} onChange={(e) => onChange({ ...value, description: e.target.value })} />}</Field>
    </SettingsSection>
  );
}
