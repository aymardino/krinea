"use client";

import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { api, type Review } from "@/lib/api";
import { useErrorToast } from "@/lib/errors";

/** A review whose starting reasons and form are stored in the other language: they are read
 *  translated here, and one button translates them for the whole team and for the exports. */
export function DefaultTextsNotice({ rid, waiting, refresh }: { rid: string; waiting: boolean; refresh: () => void }) {
  const t = useTranslations("review.settings.foreign");
  const locale = useLocale();
  const qc = useQueryClient();
  const onError = useErrorToast();
  const ask = useConfirm();
  const run = () => ask.open({
    title: t("title"), description: t("description"), action: t("action"),
    onConfirm: async () => {
      try {
        qc.setQueryData(["review", rid], await api.post<Review>(`/reviews/${rid}/default-texts`, { locale }));
        refresh();
        toast.success(t("done"));
      } catch (e) { onError(e); }
    },
  });
  return (
    <div className="flex flex-wrap items-start gap-x-4 gap-y-3 rounded-lg border border-border bg-muted/60 p-4 text-sm leading-relaxed">
      <Languages className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1 basis-64">
        <p className="max-w-[70ch]">{t("text")}</p>
        {waiting && <p className="mt-1 text-muted-foreground">{t("saveFirst")}</p>}
      </div>
      <Button variant="outline" onClick={run} disabled={waiting}>{t("action")}</Button>
      {ask.dialog}
    </div>
  );
}
