"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** The one way a page of settings is saved: a bar at the foot of the window as soon as something
 *  has changed, gone once it is saved or put back. `where` names what has changed. */
export function SaveBar({ dirty, busy, where, onSave, onCancel, className }: {
  dirty: boolean; busy: boolean; where?: string; onSave: () => void; onCancel: () => void; className?: string;
}) {
  const t = useTranslations("common.unsavedBar");
  // The messages at the foot of the window (sonner) stay above the bar.
  useEffect(() => {
    if (!dirty) return undefined;
    const root = document.documentElement;
    const before = root.style.getPropertyValue("--toast-bottom");
    const phone = !!document.querySelector("[data-bottom-nav]") && !window.matchMedia("(min-width: 64rem)").matches;
    root.style.setProperty("--toast-bottom", phone ? "calc(8.5rem + env(safe-area-inset-bottom))" : "5rem");
    // So does the field that has the focus.
    root.style.scrollPaddingBottom = phone ? "calc(10rem + env(safe-area-inset-bottom))" : "6rem";
    return () => {
      if (before) root.style.setProperty("--toast-bottom", before); else root.style.removeProperty("--toast-bottom");
      root.style.scrollPaddingBottom = "";
    };
  }, [dirty]);
  if (!dirty) return null;               // always so on the server: nothing has changed yet
  // In the shell of the application and not in the page, so that it is stuck to the window.
  return createPortal(
    <div role="region" aria-label={t("text")} data-save-bar=""
         className={cn("fixed inset-x-0 z-40 border-t border-border bg-card shadow-[0_-4px_16px_-8px_rgb(15_31_58/0.25)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]", className)}>
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6 lg:px-8">
        <p role="status" className="mr-auto min-w-0 text-sm font-medium">{where ? t("in", { where }) : t("text")}</p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onCancel} disabled={busy}>{t("cancel")}</Button>
          <Button onClick={onSave} disabled={busy}>{busy ? t("saving") : t("save")}</Button>
        </div>
      </div>
    </div>, document.querySelector(".app-ui") ?? document.body);
}
