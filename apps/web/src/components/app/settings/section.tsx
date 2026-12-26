"use client";

import { useTranslations } from "next-intl";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** A section of the settings: its card, no wider than a form needs unless `wide`. */
export function SettingsSection({ id, title, hint, wide, className, children }: { id: string; title: string; hint?: React.ReactNode; wide?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <Card id={id} className={cn("scroll-mt-20", !wide && "max-w-3xl", className)}>
      <CardHeader><CardTitle>{title}</CardTitle>{hint && <CardDescription className="max-w-[70ch] leading-relaxed">{hint}</CardDescription>}</CardHeader>
      <CardContent className="space-y-6 pt-2">{children}</CardContent>
    </Card>
  );
}

/** What a section says to somebody who cannot change it: text, and not fields greyed out. */
export function Facts({ rows }: { rows: [label: string, value: React.ReactNode][] }) {
  const t = useTranslations("review.settings");
  return (
    <dl className="space-y-4 text-sm">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="font-medium">{label}</dt>
          <dd className="mt-1 max-w-[75ch] whitespace-pre-wrap leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{value || t("empty")}</dd>
        </div>
      ))}
    </dl>
  );
}
