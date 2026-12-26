"use client";

import { useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bot, ChevronDown, KeyRound } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { api, type Job, type Review, type Usage } from "@/lib/api";
import { useErrorToast } from "@/lib/errors";
import { cn, formatNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const PROVIDER_NAMES: { [k: string]: string } = { claude: "Anthropic Claude", gemini: "Google Gemini", deepseek: "DeepSeek" };
/** Where each provider explains how to get a key. */
export const KEY_HELP: { [k: string]: string } = {
  claude: "https://platform.claude.com/docs/en/get-api-key", gemini: "https://ai.google.dev/gemini-api/docs/api-key", deepseek: "https://api-docs.deepseek.com/",
};
/** The provider of a review whose settings name none (krinea_core.llm.DEFAULT_PROVIDER). */
export const DEFAULT_PROVIDER = "gemini";
type KeyRow = { provider: string; masked: string; created_at: string };
/** What an AI screening job reports (services/jobs.py); runs made before kinds existed only
 *  have ok, total and errors. */
export type AiRunResult = { ok?: number; failed?: number; skipped?: number; total?: number; provider?: string; model?: string; error_kind?: string; error?: string; errors?: string[]; stopped?: boolean; instructions?: string };
const ERROR_KINDS = ["nokey", "key", "model", "quota", "credit", "output", "other"];

/** What went wrong in an AI run, in words the reviewer can act on, or "" when nothing did. */
export function aiErrorKind(job: Job): string {
  const r = job.result as AiRunResult;
  if (job.status === "failed") return "failed";
  if (r.error_kind) return ERROR_KINDS.includes(r.error_kind) ? r.error_kind : "other";
  return r.errors?.length ? "other" : "";
}

/** Whether this person can ask the AI of the review for something: with a key of their own, or with
 *  credits left. */
export function useAiAccess(review: Review) {
  const provider = review.settings.ai_provider || DEFAULT_PROVIDER;
  const keys = useQuery<KeyRow[]>({ queryKey: ["keys"], queryFn: () => api.get("/auth/keys") });
  const usage = useQuery<Usage>({ queryKey: ["usage"], queryFn: () => api.get("/auth/usage") });
  const mine = keys.data?.find((k) => k.provider === provider);
  const creditsLeft = usage.data ? Math.max(0, usage.data.included_budget - usage.data.included_used) : 0;
  return { provider, name: PROVIDER_NAMES[provider] ?? provider, mine, creditsLeft, known: keys.isSuccess, ready: !!mine || creditsLeft > 0 };
}

/** The outcome of the reviewer's last AI run, kept in the panel once the run is over: how
 *  many suggestions were saved, with which model, the instructions typed for that run if any
 *  (D-66; `onReuse` puts them back in the box), and when something went wrong, what it means
 *  and what to do, with the provider's own message underneath. */
export function AiRunSummary({ job, provider, onReuse }: { job: Job; provider: string; onReuse?: (text: string) => void }) {
  const t = useTranslations("review.screening");
  const r = job.result as AiRunResult;
  const name = PROVIDER_NAMES[r.provider || provider] ?? r.provider ?? provider;
  const kind = aiErrorKind(job);
  const detail = job.status === "failed" ? job.error : r.error || (r.errors ?? []).slice(-1)[0] || "";
  return (
    <div className="space-y-1.5 text-xs leading-snug text-muted-foreground">
      <p>{t("aiLast", { ok: Number(r.ok ?? 0), total: Number(r.total ?? 0) })}{r.model && <> {t("aiLastModel", { model: r.model })}</>}</p>
      {!!r.skipped && <p>{t("aiSkipped", { n: Number(r.skipped) })}</p>}
      {r.instructions && (
        <div>
          <p>{t("aiNoteLast")}</p>
          <p className="mt-0.5 line-clamp-4 whitespace-pre-wrap break-words italic" title={r.instructions}>{r.instructions}</p>
          {onReuse && <button type="button" className="mt-0.5 min-h-6 rounded font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => onReuse(r.instructions ?? "")}>{t("aiNoteReuse")}</button>}
        </div>
      )}
      {kind && <p className="text-exclude">{kind === "failed" ? t("aiFailed") : t(`aiError.${kind}`, { provider: name, model: r.model || "?" })}</p>}
      {detail && (
        <details>
          <summary className="min-h-6 cursor-pointer select-none hover:text-foreground">{t("aiErrorDetail")}</summary>
          <p className="mt-1 break-words font-mono text-xs">{detail}</p>
        </details>
      )}
    </div>
  );
}

/** The AI panel of a page: one line that says whether it can be used, the button that asks it, and
 *  the rest folded (D-24: the key is still added here, not in the user settings). `options` (how
 *  many records, redo) unfold once a key or credits are there; `status` shows the run under way, or
 *  how the last one went. */
export function AiCard({ review, onRun, running, label, hint, options, status }: { review: Review; onRun: () => void; running: boolean; label: string; hint?: string; options?: ReactNode; status?: ReactNode }) {
  const t = useTranslations("review.screening");
  const locale = useLocale();
  const qc = useQueryClient();
  const onError = useErrorToast();
  const { provider, name, mine, creditsLeft, known, ready } = useAiAccess(review);
  const ask = useConfirm();
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const saveKey = useMutation({
    mutationFn: () => api.put(`/auth/keys/${provider}`, { key: draft.trim() }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["keys"] }); setDraft(""); setAdding(false); toast.success(t("aiKeySaved")); },
    onError,
  });
  const removeKey = useMutation({
    mutationFn: () => api.delete(`/auth/keys/${provider}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["keys"] }),
    onError,
  });
  const text = "rounded underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="ai-title">
      <h2 id="ai-title" className="flex items-center gap-2 text-[0.8125rem] font-semibold"><Bot className="size-3.5 text-muted-foreground" aria-hidden />{t("aiTitle")}</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        {name}{known && <> · {mine ? t("aiKeyOn") : creditsLeft > 0 ? t("aiCredits", { n: formatNumber(creditsLeft, locale) }) : t("aiKeyOff")}</>}
      </p>
      {known && !ready && !adding && <p className="mt-2 text-xs text-muted-foreground">{t("aiWhat")}</p>}
      {known && !ready && !adding && <Button variant="outline" size="sm" className="mt-3 w-full" onClick={() => setAdding(true)}><KeyRound aria-hidden />{t("aiKeyAdd")}</Button>}
      {known && !ready && adding && (
        <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); if (draft.trim().length >= 8) saveKey.mutate(); }}>
          <p className="text-xs text-muted-foreground">
            {t("aiNoKey", { provider: name })}
            {KEY_HELP[provider] && <> <a href={KEY_HELP[provider]} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground">{t("aiKeyGet")}</a></>}
          </p>
          <Label htmlFor="ai-key" className="text-xs">{t("aiKeyPlaceholder")}</Label>
          <Input id="ai-key" type="password" autoComplete="off" autoFocus className="h-8 text-xs" value={draft} onChange={(e) => setDraft(e.target.value)} />
          <Button type="submit" size="sm" className="w-full" disabled={draft.trim().length < 8 || saveKey.isPending}>{t("aiKeySave")}</Button>
          <p className="text-xs text-muted-foreground">{t("aiKeyStored")} <Link href="/security" target="_blank" className="underline underline-offset-2 hover:text-foreground">{t("aiKeyMore")}</Link></p>
          <Link href={`/app/reviews/${review.id}/settings`} className={cn(text, "inline-flex min-h-6 items-center text-xs text-muted-foreground")}>{t("aiChange")}</Link>
        </form>
      )}
      {ready && <Button className="mt-3 h-auto min-h-8 w-full whitespace-normal py-1.5" size="sm" variant="outline" onClick={onRun} disabled={running}>{label}</Button>}
      {ready && hint && <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>}
      {/* Outside the folded part: a run under way, or what went wrong in the last one, is seen. */}
      {status && <div className="mt-3 border-t border-border pt-3">{status}</div>}
      {ready && (
        <details className="group mt-2">
          <summary className="flex min-h-8 cursor-pointer select-none list-none items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
            <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" aria-hidden />{t("aiOptions")}
          </summary>
          {options}
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {mine && <span className="inline-flex items-center gap-1.5"><KeyRound className="size-3.5 text-include" aria-hidden /><code className="rounded bg-muted px-1.5 py-0.5">{mine.masked}</code></span>}
            {mine && <button type="button" className={text} onClick={() => ask.open({ title: t("aiRemoveTitle", { provider: name }), description: t("aiRemoveText"), action: t("aiRemoveKey"), onConfirm: () => removeKey.mutateAsync() })} disabled={removeKey.isPending}>{t("aiRemoveKey")}</button>}
            <Link href={`/app/reviews/${review.id}/settings`} className={text}>{t("aiChange")}</Link>
          </div>
        </details>
      )}
      {ask.dialog}
    </section>
  );
}
