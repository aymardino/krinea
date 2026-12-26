"use client";

import { useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { TriangleAlert, Upload } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { api, type ExtractionFailure, type StudyRecord } from "@/lib/api";
import { useErrorToast } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { PROVIDER_NAMES } from "@/components/app/ai-card";
import { canEdit, useReview } from "@/components/app/review-context";
import { Button, type ButtonProps } from "@/components/ui/button";

// The kinds the server gives (services/extractions.py), each with its sentence and its short name.
const KINDS = ["nokey", "key", "model", "quota", "credit", "network", "output", "nopdf", "pdflost", "unreadable", "scan", "incomplete", "other"] as const;
type Kind = (typeof KINDS)[number];
export const kindOf = (f: ExtractionFailure): Kind => ((KINDS as readonly string[]).includes(f.kind) ? (f.kind as Kind) : "other");

/** What to do about a failure is on the paper of the study: another try would fail the same way. */
export const onPaper = (kind: Kind) => ["nopdf", "pdflost", "unreadable", "scan"].includes(kind);

/** The sentence of a failure: what happened, and what to do about it. */
export function useFailureText() {
  const t = useTranslations("review.extraction.failure");
  return (f: ExtractionFailure, label: (field: string) => string = (x) => x) => t(kindOf(f), {
    provider: PROVIDER_NAMES[f.provider] ?? f.provider, model: f.model || "?", n: f.fields?.length ?? 0, of: f.of ?? 0,
    fields: (f.fields ?? []).slice(0, 6).map(label).join(", ") + ((f.fields?.length ?? 0) > 6 ? "…" : ""),
  });
}

/** The provider's own message, for whoever wants it. */
export function FailureDetail({ detail }: { detail: string }) {
  const t = useTranslations("review.extraction");
  if (!detail) return null;
  return (
    <details className="text-xs">
      <summary className="inline-block cursor-pointer select-none rounded py-1 underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t("failureDetail")}</summary>
      <p className="mt-1 max-h-40 overflow-y-auto break-words font-mono">{detail}</p>
    </details>
  );
}

/** Where a failure is solved, when it is not on this page: the keys of the user, or the model of the review. */
export function FailureLink({ kind }: { kind: Kind }) {
  const t = useTranslations("review.extraction");
  const { review } = useReview();
  if (kind === "key" || kind === "nokey") return <Button size="sm" variant="outline" asChild><Link href="/app/settings">{t("openMySettings")}</Link></Button>;
  if (kind === "model" && canEdit(review.my_role)) return <Button size="sm" variant="outline" asChild><Link href={`/app/reviews/${review.id}/settings`}>{t("openReviewSettings")}</Link></Button>;
  return null;
}

/** A notice in the page: what happened, and what can be done about it. */
export function Notice({ tone = "info", title, children, actions, className, ...props }: { tone?: "info" | "warn" | "bad"; title?: ReactNode; children?: ReactNode; actions?: ReactNode; className?: string } & Omit<React.HTMLAttributes<HTMLDivElement>, "title">) {
  return (
    <div className={cn("rounded-md px-3.5 py-3 text-sm leading-relaxed", tone === "info" && "bg-brand-50 text-foreground dark:bg-brand-950", tone === "warn" && "bg-maybe-bg text-foreground", tone === "bad" && "bg-exclude-bg text-foreground", className)} {...props}>
      <div className="flex gap-2.5">
        {tone !== "info" && <TriangleAlert className={cn("mt-1 size-4 shrink-0", tone === "bad" ? "text-exclude" : "text-maybe-ink")} aria-hidden />}
        <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-6 gap-y-2.5">
          <div className="min-w-0 max-w-prose flex-1 basis-72 space-y-1">
            {title && <p className="font-semibold">{title}</p>}
            {children}
          </div>
          {actions && <div className="flex flex-wrap gap-2 empty:hidden">{actions}</div>}
        </div>
      </div>
    </div>
  );
}

/** Adds the PDF of a study, or puts another one in its place. */
export function PdfButton({ record, label, onDone, ...button }: { record: StudyRecord; label: string; onDone?: () => void } & Omit<ButtonProps, "onClick">) {
  const t = useTranslations("review.extraction");
  const qc = useQueryClient();
  const { review, refresh } = useReview();
  const onError = useErrorToast();
  const input = useRef<HTMLInputElement>(null);
  const send = useMutation({
    mutationFn: (file: File) => { const form = new FormData(); form.append("file", file); return api.upload(`/reviews/${review.id}/records/${record.id}/pdf`, form); },
    onSuccess: () => {
      toast.success(t(record.has_pdf ? "pdfReplaced" : "pdfAdded"));
      void qc.invalidateQueries({ queryKey: ["paper", review.id, record.id] });
      refresh();
      onDone?.();
    },
    onError,
  });
  return (
    <>
      <input ref={input} type="file" accept="application/pdf,.pdf" className="hidden" tabIndex={-1} aria-hidden
             onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) send.mutate(file); }} />
      <Button variant="outline" size="sm" {...button} disabled={send.isPending || button.disabled} onClick={() => input.current?.click()}><Upload aria-hidden />{send.isPending ? t("pdfSending") : label}</Button>
    </>
  );
}
