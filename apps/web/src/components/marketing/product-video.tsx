"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Play, X } from "lucide-react";
import { Button } from "@/components/ui/button";

/** The tour in video (apps/video), without sound, one file per language in public/video. Nothing is
 *  fetched before it is asked for; then it plays in the page, with the controls of the browser.
 *  The link leads to the file itself, for a new tab or a page without JavaScript. */
export function ProductVideo({ className }: { className?: string }) {
  const locale = useLocale();
  const t = useTranslations("marketing.video");
  const [open, setOpen] = useState(false);
  const base = `/video/krinea-tour-${locale === "fr" ? "fr" : "en"}`;

  return (
    <div className={className}>
      {!open && (
        <Button variant="outline" size="lg" className="h-auto min-h-12 whitespace-normal py-2 text-left" asChild>
          <a href={`${base}.mp4`} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); setOpen(true); }}>
            <Play aria-hidden="true" />{t("show")}
          </a>
        </Button>
      )}
      {open && (
        <figure>
          <video
            ref={(el) => el?.focus({ preventScroll: true })}
            className="block aspect-video w-full rounded-xl border border-brand-200 bg-white"
            poster={`${base}-poster.jpg`}
            width={1920}
            height={1080}
            controls
            autoPlay
            muted
            playsInline
            tabIndex={0}
            aria-label={t("aria")}
          >
            {/* H.264 first (every browser, decoded by the machine); VP9 for builds without it. */}
            <source src={`${base}.mp4`} type="video/mp4" />
            <source src={`${base}.webm`} type="video/webm" />
          </video>
          <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm text-ink-700">
            {t("caption")}
            <Button variant="outline" onClick={() => setOpen(false)}><X />{t("hide")}</Button>
          </figcaption>
        </figure>
      )}
    </div>
  );
}
