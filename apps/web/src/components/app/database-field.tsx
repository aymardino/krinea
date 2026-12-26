"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { DATABASES } from "@/lib/databases";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

// A select item cannot have an empty value.
const NONE = "none", OTHER = "other";

/** The database a file comes from: one of the usual ones, or a name typed. */
export function DatabaseField({ value, onChange, none, disabled, className, ...control }: {
  value: string; onChange: (v: string) => void;
  /** What an empty name means here; without it the list has no such choice. */
  none?: string;
  disabled?: boolean; className?: string; id?: string; "aria-label"?: string; "aria-describedby"?: string; "aria-invalid"?: true;
}) {
  const t = useTranslations("review.data");
  const known = (DATABASES as readonly string[]).includes(value);
  const [typing, setTyping] = useState(false);
  const other = typing || (!!value && !known);
  return (
    <div className={cn("space-y-1.5", className)}>
      <Select value={other ? OTHER : value || (none ? NONE : "")} disabled={disabled}
              onValueChange={(v) => { setTyping(v === OTHER); onChange(v === OTHER || v === NONE ? "" : v); }}>
        <SelectTrigger {...control} className={cn(!value && !other && "text-muted-foreground")}><SelectValue placeholder={t("database.choose")} /></SelectTrigger>
        <SelectContent>
          {none && <SelectItem value={NONE}>{none}</SelectItem>}
          {DATABASES.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
          <SelectItem value={OTHER}>{t("database.other")}</SelectItem>
        </SelectContent>
      </Select>
      {other && <Input autoFocus={typing} aria-label={t("database.name")} placeholder={t("database.name")} maxLength={120} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}
