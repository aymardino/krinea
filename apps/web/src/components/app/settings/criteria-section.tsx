"use client";

import { useTranslations } from "next-intl";
import type { Draft } from "@/components/app/settings/draft";
import { Facts, SettingsSection } from "@/components/app/settings/section";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";

export function CriteriaSection({ value, editable, notice, onChange }: { value: Draft["criteria"]; editable: boolean; notice?: React.ReactNode; onChange: (v: Draft["criteria"]) => void }) {
  const t = useTranslations("review.settings");
  const set = (k: keyof Draft["criteria"]) => (e: React.ChangeEvent<HTMLTextAreaElement>) => onChange({ ...value, [k]: e.target.value });
  if (!editable) {
    return (
      <SettingsSection id="criteria" title={t("criteria")}>
        <Facts rows={[[t("inclusion"), value.inclusion], [t("exclusion"), value.exclusion], [t("reasons"), value.reasons], [t("highlightInclude"), value.include], [t("highlightExclude"), value.exclude]]} />
      </SettingsSection>
    );
  }
  return (
    <SettingsSection id="criteria" title={t("criteria")} hint={t("criteriaHint")}>
      {notice}
      <Field label={t("inclusion")} hint={t("inclusionHint")}>{(p) => <Textarea {...p} className="min-h-32" value={value.inclusion} onChange={set("inclusion")} />}</Field>
      <Field label={t("exclusion")} hint={t("exclusionHint")}>{(p) => <Textarea {...p} className="min-h-32" value={value.exclusion} onChange={set("exclusion")} />}</Field>
      <Field label={t("reasons")} hint={t("reasonsHint")}>{(p) => <Textarea {...p} rows={Math.min(14, value.reasons.split("\n").length + 1)} value={value.reasons} onChange={set("reasons")} />}</Field>
      <Field label={t("highlightInclude")} hint={t("keywordHint")}>{(p) => <Textarea {...p} className="min-h-16" value={value.include} onChange={set("include")} />}</Field>
      <Field label={t("highlightExclude")}>{(p) => <Textarea {...p} className="min-h-16" value={value.exclude} onChange={set("exclude")} />}</Field>
    </SettingsSection>
  );
}
