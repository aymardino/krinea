"use client";

import { useTranslations } from "next-intl";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { Monitor, Moon, Sun } from "lucide-react";
import { THEMES, setTheme, useTheme } from "@/lib/theme";
import type { Theme } from "@/lib/theme-script";

const ICONS = { light: Sun, dark: Moon, system: Monitor };

/** The theme in the account menu (D-82): three choices side by side. The menu stays open, so
 *  that one sees the page change. */
export function ThemeMenuItems() {
  const t = useTranslations("nav.theme");
  const theme = useTheme();
  return (
    <DropdownMenuPrimitive.RadioGroup value={theme} onValueChange={(v) => setTheme(v as Theme)} aria-label={t("label")} className="grid grid-cols-3 gap-1 p-1">
      {THEMES.map((k) => {
        const Icon = ICONS[k];
        return (
          <DropdownMenuPrimitive.RadioItem key={k} value={k} onSelect={(e) => e.preventDefault()}
            className="flex cursor-default select-none flex-col items-center gap-1 rounded-md border border-transparent px-1 py-1.5 text-xs text-muted-foreground outline-none transition-colors focus:bg-muted data-[state=checked]:border-brand-600 data-[state=checked]:bg-brand-50 data-[state=checked]:font-medium data-[state=checked]:text-brand-800">
            <Icon className="size-4" aria-hidden />{t(k)}
          </DropdownMenuPrimitive.RadioItem>
        );
      })}
    </DropdownMenuPrimitive.RadioGroup>
  );
}

/** The theme on the public pages, beside the language. */
export function ThemeSelect({ className }: { className?: string }) {
  const t = useTranslations("nav.theme");
  const theme = useTheme();
  return (
    <label className={className}>
      <span className="sr-only">{t("label")}</span>
      <select aria-label={t("label")} value={theme} onChange={(e) => setTheme(e.target.value as Theme)} className="h-8 rounded-full border border-border bg-card px-3 text-sm">
        {THEMES.map((k) => <option key={k} value={k}>{t(`long.${k}`)}</option>)}
      </select>
    </label>
  );
}
