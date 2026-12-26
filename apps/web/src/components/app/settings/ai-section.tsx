"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { PROVIDER_NAMES } from "@/components/app/ai-card";
import type { Draft } from "@/components/app/settings/draft";
import { Facts, SettingsSection } from "@/components/app/settings/section";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { guideHref } from "@/lib/guide";

const PROVIDERS = ["claude", "gemini", "deepseek"];

export function AiSection({ value, editable, onChange }: { value: Draft["ai"]; editable: boolean; onChange: (v: Draft["ai"]) => void }) {
  const t = useTranslations("review.settings");
  if (!editable) {
    return (
      <SettingsSection id="ai" title={t("ai")} hint={t("aiHint")}>
        <Facts rows={[[t("aiProvider"), PROVIDER_NAMES[value.ai_provider] ?? value.ai_provider], [t("aiModelScreening"), value.ai_model_screening || t("aiModelDefault")], [t("aiModelExtraction"), value.ai_model_extraction || t("aiModelDefault")]]} />
      </SettingsSection>
    );
  }
  const link = "font-medium text-primary underline-offset-4 hover:underline";
  return (
    <SettingsSection id="ai" title={t("ai")} hint={t("aiHint")}>
      <Field label={t("aiProvider")}>
        {(p) => (
          <Select value={value.ai_provider} onValueChange={(v) => onChange({ ...value, ai_provider: v })}>
            <SelectTrigger {...p} className="max-w-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{PROVIDERS.map((x) => <SelectItem key={x} value={x}>{PROVIDER_NAMES[x] ?? x}</SelectItem>)}</SelectContent>
          </Select>
        )}
      </Field>
      <Field label={t("aiModelScreening")} hint={t("aiModelHint")}>{(p) => <Input {...p} className="max-w-xs" spellCheck={false} placeholder={t("aiModelDefault")} value={value.ai_model_screening} onChange={(e) => onChange({ ...value, ai_model_screening: e.target.value })} />}</Field>
      <Field label={t("aiModelExtraction")}>{(p) => <Input {...p} className="max-w-xs" spellCheck={false} placeholder={t("aiModelDefault")} value={value.ai_model_extraction} onChange={(e) => onChange({ ...value, ai_model_extraction: e.target.value })} />}</Field>
      <p className="flex flex-wrap gap-x-5 gap-y-2 text-sm"><Link href="/app/settings" className={link}>{t("aiKeys")}</Link><Link href={guideHref("ai")} target="_blank" className={link}>{t("aiGuide")}</Link></p>
    </SettingsSection>
  );
}
