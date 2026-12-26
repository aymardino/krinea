"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { SettingsSection } from "@/components/app/settings/section";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { api, type Review } from "@/lib/api";
import { useErrorToast } from "@/lib/errors";

/** Putting a review away, and erasing it, which says in numbers what goes. */
export function DangerSection({ review, refresh }: { review: Review; refresh: () => void }) {
  const t = useTranslations("review.settings");
  const router = useRouter();
  const qc = useQueryClient();
  const onError = useErrorToast();
  const ask = useConfirm();
  const [busy, setBusy] = useState(false);
  const { counts } = review;
  const archive = async () => {
    setBusy(true);
    try {
      const r = await api.patch<Review>(`/reviews/${review.id}`, { is_archived: !review.is_archived });
      qc.setQueryData(["review", review.id], r);
      void qc.invalidateQueries({ queryKey: ["reviews"] });
      refresh();
      toast.success(r.is_archived ? t("archived") : t("unarchived"));
    } catch (e) { onError(e); } finally { setBusy(false); }
  };
  const erase = () => ask.open({
    title: t("deleteTitle", { title: review.title }),
    description: t("deleteLoss", {
      members: review.members.length, records: counts.records, pdfs: counts.pdfs.available,
      decisions: [...counts.stages.ta.reviewers, ...counts.stages.ft.reviewers].reduce((n, r) => n + r.done, 0),
      extractions: (counts.extraction.draft ?? 0) + (counts.extraction.verified ?? 0),
    }),
    action: t("deleteReview"), destructive: true, type: { label: t("deleteConfirm"), value: review.title.trim() },
    onConfirm: async () => {
      try {
        await api.delete(`/reviews/${review.id}`);
        void qc.invalidateQueries({ queryKey: ["reviews"] });
        toast.success(t("deleted"));
        router.push("/app");
      } catch (e) { onError(e); }
    },
  });
  return (
    <SettingsSection id="danger" title={t("danger")} className="border-exclude/40">
      <div>
        <p className="max-w-[70ch] text-sm leading-relaxed">{review.is_archived ? t("archivedText") : t("archiveText")}</p>
        <Button variant="outline" className="mt-3" onClick={() => void archive()} disabled={busy}>{review.is_archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}{review.is_archived ? t("unarchive") : t("archive")}</Button>
      </div>
      <div className="border-t border-border pt-5">
        <p className="max-w-[70ch] text-sm leading-relaxed">{t("deleteText")} <Link href={`/app/reviews/${review.id}/exports`} className="font-medium text-primary underline underline-offset-2">{t("deleteExports")}</Link></p>
        <Button variant="destructive" className="mt-3" onClick={erase}><Trash2 aria-hidden />{t("deleteReview")}</Button>
      </div>
      {ask.dialog}
    </SettingsSection>
  );
}
