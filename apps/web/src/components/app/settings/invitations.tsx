"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { LoadError, loadFailed } from "@/components/ui/load-error";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, type Invitation } from "@/lib/api";
import { useErrorText, useErrorToast } from "@/lib/errors";
import { focusFirstError } from "@/lib/focus-first-error";
import { cn, formatDate } from "@/lib/utils";

const ROLES = ["reviewer", "admin", "viewer"] as const;
/** A date of the API, which says UTC or leaves it out. */
export const time = (iso: string) => Date.parse(/[Z+]/.test(iso) ? iso : `${iso}Z`);

export const useInvitations = (rid: string, enabled: boolean) =>
  useQuery<Invitation[]>({ queryKey: ["invitations", rid], queryFn: () => api.get(`/reviews/${rid}/invitations`), enabled });

/** Inviting somebody, the link to send by hand, and the invitations nobody has accepted yet. */
export function Invitations({ rid, query }: { rid: string; query: UseQueryResult<Invitation[]> }) {
  const t = useTranslations("review.settings");
  const c = useTranslations("common");
  const a = useTranslations("auth");
  const locale = useLocale();
  const qc = useQueryClient();
  const errorText = useErrorText();
  const onError = useErrorToast();
  const ask = useConfirm();
  const form = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState({ email: "", role: "reviewer" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  // The link is known when it is made, and not afterwards: it stays on screen until the next one.
  const [made, setMade] = useState<Invitation | null>(null);
  const [now] = useState(() => Date.now());
  const role = (r: string) => c(`role.${r}` as "role.admin");
  const reload = () => qc.invalidateQueries({ queryKey: ["invitations", rid] });

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) { setError(a("errorEmail")); return focusFirstError(form.current); }
    setBusy("new");
    try {
      setMade(await api.post<Invitation>(`/reviews/${rid}/invitations`, { ...draft, email: draft.email.trim(), locale }));
      setDraft({ ...draft, email: "" });
      setError("");
      void reload();
    } catch (err) {
      setError(errorText(err));
      focusFirstError(form.current);
    } finally { setBusy(""); }
  };
  const resend = async (inv: Invitation) => {
    setBusy(inv.id);
    try {
      setMade(await api.post<Invitation>(`/reviews/${rid}/invitations/${inv.id}/resend`, { locale }));
    } catch (err) { onError(err); } finally { setBusy(""); void reload(); }
  };
  const withdraw = (inv: Invitation) => ask.open({
    title: t("withdrawTitle", { email: inv.email }), description: t("withdrawText"), action: t("withdraw"), cancel: c("back"), destructive: true,
    onConfirm: async () => {
      try {
        await api.delete(`/reviews/${rid}/invitations/${inv.id}`);
        if (made?.id === inv.id) setMade(null);
        toast.success(t("withdrawn"));
        await reload();
      } catch (err) { onError(err); }
    },
  });
  const copy = async () => {
    try { await navigator.clipboard.writeText(made!.accept_url!); toast.success(t("copied")); } catch { document.querySelector<HTMLInputElement>("[data-invite-link]")?.select(); }
  };

  return (
    <div className="space-y-5 border-t border-border pt-5">
      <form ref={form} onSubmit={send} noValidate aria-labelledby="invite-title">
        <h3 id="invite-title" className="text-sm font-semibold">{t("invite")}</h3>
        <div className="mt-3 flex flex-wrap items-start gap-3">
          <Field label={t("inviteEmail")} error={error} className="min-w-0 flex-1 basis-64">
            {(p) => <Input {...p} type="email" autoComplete="off" value={draft.email} onChange={(e) => { setDraft({ ...draft, email: e.target.value }); setError(""); }} />}
          </Field>
          <Field label={t("inviteRole")} className="basis-40 max-sm:flex-1">
            {(p) => (
              <Select value={draft.role} onValueChange={(r) => setDraft({ ...draft, role: r })}>
                <SelectTrigger {...p}><SelectValue /></SelectTrigger>
                <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r}>{role(r)}</SelectItem>)}</SelectContent>
              </Select>
            )}
          </Field>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{t(`roleHint.${draft.role}` as "roleHint.admin")}</p>
        <Button type="submit" className="mt-3" disabled={!!busy}><Send aria-hidden />{t("inviteSend")}</Button>
      </form>

      <div aria-live="polite">
        {made?.accept_url && (
          <div className={cn("rounded-lg border p-4 text-sm leading-relaxed", made.email_sent ? "border-include/30 bg-include-bg" : "border-maybe/40 bg-maybe-bg")}>
            <p className={cn("font-semibold [overflow-wrap:anywhere]", made.email_sent ? "text-include" : "text-maybe-ink")}>{t(made.email_sent ? "invitedTitle" : "notSentTitle", { email: made.email })}</p>
            <p className="mt-1 max-w-[70ch]">{t(made.email_sent ? "invitedText" : "notSentText", { date: formatDate(made.expires_at, locale) })}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Input readOnly data-invite-link="" aria-label={t("inviteLink")} value={made.accept_url} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 basis-56" />
              <Button type="button" variant="outline" onClick={() => void copy()}><Copy aria-hidden />{t("copyLink")}</Button>
            </div>
          </div>
        )}
      </div>

      {loadFailed(query) && <LoadError query={query} />}
      {!!query.data?.length && (
        <div>
          <h3 className="text-sm font-medium">{t("pending")}</h3>
          <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
            {query.data.map((i) => {
              const expired = time(i.expires_at) < now;
              const expires = formatDate(i.expires_at, locale);
              return (
                <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3 text-sm">
                  <div className="min-w-0 flex-1 basis-52">
                    <p className="font-medium [overflow-wrap:anywhere]">{i.email}</p>
                    <p className={cn("text-xs", expired ? "font-medium text-maybe-ink" : "text-muted-foreground")}>{expired ? t("expiredOn", { expires }) : t("sentOn", { sent: formatDate(i.created_at, locale), expires })}</p>
                  </div>
                  <Badge variant="secondary">{role(i.role)}</Badge>
                  <span className="flex flex-wrap gap-1">
                    <Button size="sm" variant="ghost" aria-label={t("resendOne", { email: i.email })} disabled={!!busy} onClick={() => void resend(i)}>{t("resend")}</Button>
                    <Button size="sm" variant="ghost" aria-label={t("withdrawOne", { email: i.email })} disabled={!!busy} onClick={() => withdraw(i)}>{t("withdraw")}</Button>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {ask.dialog}
    </div>
  );
}
