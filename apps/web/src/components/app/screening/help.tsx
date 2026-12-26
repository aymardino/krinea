"use client";

import { useTranslations } from "next-intl";
import type { Stage } from "@/components/app/screening/shared";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/misc";
import { Switch } from "@/components/ui/checkbox";
import { useStored } from "@/lib/use-stored";

/** Whether a single letter or digit acts on the record. Some cannot do with it: who dictates, or
 *  whose hand touches keys on the way (WCAG 2.1.4). */
export const useOneKey = () => useStored<"on" | "off">("one-key", "on");

/** The keys and the gestures of a screening page, and the switch of the single-key ones. */
export function ShortcutsDialog({ open, onOpenChange, stage }: { open: boolean; onOpenChange: (open: boolean) => void; stage: Stage }) {
  const t = useTranslations("review.screening");
  const [oneKey, setOneKey] = useOneKey();
  const rows: [string[], string][] = [
    [["I"], t("help.include")], [["M"], t("help.maybe")], [["E"], t(stage === "ft" ? "help.excludeAsk" : "help.exclude")],
    [["1", "9"], t("help.reason")], [["A"], t("help.accept")], [["Z"], t("help.undo")],
    [["←", "→"], t("help.move")], ...(stage === "ft" ? [[["P"], t("help.pdf")] as [string[], string]] : []), [["?"], t("help.this")],
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("help.title")}</DialogTitle>
          <DialogDescription>{t("swipeList")}</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 text-sm">
          {rows.map(([keys, text]) => (
            <div key={text} className="contents">
              <dt className="flex items-center gap-1">{keys.map((k, i) => <span key={k} className="flex items-center gap-1">{i > 0 && <span className="text-xs text-muted-foreground">{keys[0] === "1" ? "–" : ""}</span>}<Kbd>{k}</Kbd></span>)}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        <label className="flex items-start justify-between gap-4 border-t border-border pt-4 text-sm">
          <span><span className="font-medium">{t("help.oneKey")}</span><span className="mt-0.5 block text-xs text-muted-foreground">{t("help.oneKeyText")}</span></span>
          <Switch checked={oneKey === "on"} onCheckedChange={(on) => setOneKey(on ? "on" : "off")} aria-label={t("help.oneKey")} />
        </label>
      </DialogContent>
    </Dialog>
  );
}
