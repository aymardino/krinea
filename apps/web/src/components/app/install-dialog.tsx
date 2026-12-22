"use client";

import { useTranslations } from "next-intl";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { InstallPlace } from "@/lib/install";

/** How to install Krinea with the browser's own menu (D-74), for a browser that gives the page
 *  no way of opening its dialog. */
export function InstallDialog({ place, onClose }: { place: InstallPlace | null; onClose: () => void }) {
  const t = useTranslations("nav.install");
  return (
    <Dialog open={place !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("text")}</DialogDescription>
        </DialogHeader>
        {place && <p className="text-sm leading-relaxed">{t(place)}</p>}
      </DialogContent>
    </Dialog>
  );
}
