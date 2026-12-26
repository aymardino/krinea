"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import type { Confirm } from "@/components/ui/confirm-dialog";

/** Asks before leaving a page with changes that are not saved: closing or reloading it (the
 *  browser's own question) and following a link of the application (ours). `open` comes from
 *  useConfirm. */
export function useUnsaved(dirty: boolean, open: (q: Confirm) => void) {
  const t = useTranslations("common.unsaved");
  const live = useRef(dirty);
  useEffect(() => { live.current = dirty; }, [dirty]);
  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => { if (live.current) e.preventDefault(); };
    // Before Next's own handler of the link (capture): the page is only left once agreed.
    const onClick = (e: MouseEvent) => {
      if (!live.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.origin !== window.location.origin) return;
      if (a.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      const go = () => { live.current = false; window.location.assign(a.href); };
      open({ title: t("title"), description: t("text"), action: t("leave"), cancel: t("stay"), destructive: true, onConfirm: go });
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => { window.removeEventListener("beforeunload", onUnload); document.removeEventListener("click", onClick, true); };
  }, [open, t]);
}
