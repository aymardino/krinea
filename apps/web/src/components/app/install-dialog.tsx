"use client";

import type { RefObject } from "react";
import { useTranslations } from "next-intl";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { InstallPlace } from "@/lib/install";

/** How to install Krinea with the browser's own menu (D-74), for a browser that gives the page
 *  no way of opening its dialog. Closed, it gives the focus back to the menu it came from. */
export function InstallDialog({ place, onClose, back }: { place: InstallPlace | null; onClose: () => void; back: RefObject<HTMLElement | null> }) {
  const t = useTranslations("nav.install");
  return (
    <Dialog open={place !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent onCloseAutoFocus={(e) => { e.preventDefault(); back.current?.focus(); }}>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("text")}</DialogDescription>
        </DialogHeader>
        {place && <p className="text-sm leading-relaxed">{t(place)}</p>}
      </DialogContent>
    </Dialog>
  );
}
