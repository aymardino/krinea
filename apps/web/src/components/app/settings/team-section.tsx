"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { LogOut, UserMinus, UsersRound } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { canReview } from "@/components/app/review-context";
import { roleChanges, type Draft } from "@/components/app/settings/draft";
import { Invitations, time, useInvitations } from "@/components/app/settings/invitations";
import { Facts, SettingsSection } from "@/components/app/settings/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/checkbox";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Avatar } from "@/components/ui/misc";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, type Member, type Review } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { useErrorToast } from "@/lib/errors";

export const ROLES = ["admin", "reviewer", "viewer"] as const;

/** The decisions a member has made, at both stages. */
const decisionsOf = (review: Review, id: string) =>
  [review.counts.stages.ta, review.counts.stages.ft].reduce((n, s) => n + (s.reviewers.find((r) => r.user_id === id)?.done ?? 0), 0);

export function TeamSection({ review, value, editable, onChange, refresh }: {
  review: Review; value: Draft["team"]; editable: boolean; onChange: (v: Draft["team"]) => void; refresh: () => void;
}) {
  const t = useTranslations("review.settings");
  const c = useTranslations("common");
  const router = useRouter();
  const qc = useQueryClient();
  const onError = useErrorToast();
  const ask = useConfirm();
  const { data: me } = useMe();
  const rid = review.id;
  const pending = useInvitations(rid, editable);
  const [busy, setBusy] = useState(false);
  const saved = review.settings.required_reviewers;
  const role = (r: string) => c(`role.${r}` as "role.admin");
  const people = (n: number) => t("requiredN", { n });

  // Several people can screen, and one decision is enough: offered once, until answered.
  const [now] = useState(() => Date.now());
  const able = review.members.filter((m) => canReview(m.role)).length
    + (pending.data ?? []).filter((i) => canReview(i.role) && time(i.expires_at) > now).length;
  const offer = editable && able > 1 && saved === 1 && value.required_reviewers === 1 && !review.settings.double_screening_declined;
  const answer = async (settings: { [k: string]: unknown }, said?: string) => {
    setBusy(true);
    try {
      qc.setQueryData(["review", rid], await api.patch<Review>(`/reviews/${rid}`, { settings }));
      refresh();
      if (said) toast.success(said);
    } catch (e) { onError(e); } finally { setBusy(false); }
  };

  const remove = (m: Member) => {
    const name = m.name || m.email;
    ask.open({
      title: t("removeTitle", { name }), description: t("removeText", { name, n: decisionsOf(review, m.user_id) }), action: t("removeAction", { name }), destructive: true,
      onConfirm: async () => {
        try {
          await api.delete(`/reviews/${rid}/members/${m.user_id}`);
          toast.success(t("removed", { name }));
          refresh();
        } catch (e) { onError(e); }
      },
    });
  };
  const leave = () => ask.open({
    title: t("leaveTitle", { title: review.title }), description: t("leaveText", { n: me ? decisionsOf(review, me.id) : 0 }), action: t("leave"), destructive: true,
    onConfirm: async () => {
      try {
        await api.delete(`/reviews/${rid}/members/${me!.id}`);
        void qc.invalidateQueries({ queryKey: ["reviews"] });
        toast.success(t("left", { title: review.title }));
        router.push("/app");
      } catch (e) { onError(e); }
    },
  });

  return (
    <SettingsSection id="team" title={t("team")} hint={editable ? t("teamHint") : undefined}>
      {offer && (
        <section aria-labelledby="double" className="rounded-lg border border-brand-300 bg-brand-50 p-4 text-sm leading-relaxed dark:border-brand-800 dark:bg-brand-950">
          <h3 id="double" className="flex items-start gap-2 font-semibold"><UsersRound className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden />{t("double.title")}</h3>
          <p className="mt-1.5 max-w-[70ch]">{t("double.text")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={() => void answer({ required_reviewers: 2 }, t("double.done"))} disabled={busy}>{t("double.yes")}</Button>
            <Button variant="outline" onClick={() => void answer({ double_screening_declined: true })} disabled={busy}>{t("double.no")}</Button>
          </div>
        </section>
      )}
      {editable ? (
        <>
          <Field label={<span className="leading-snug">{t("required")}</span>} hint={value.required_reviewers > saved ? <span className="text-sm text-foreground">{t("requiredMore", { n: value.required_reviewers })}</span>
                                             : value.required_reviewers < saved ? <span className="text-sm text-foreground">{t("requiredLess", { n: value.required_reviewers })}</span> : t("requiredHint")}>
            {(p) => (
              <Select value={String(value.required_reviewers)} onValueChange={(v) => onChange({ ...value, required_reviewers: Number(v) })}>
                <SelectTrigger {...p} className="max-w-xs"><SelectValue /></SelectTrigger>
                <SelectContent>{[...new Set([1, 2, 3, saved])].sort().map((n) => <SelectItem key={n} value={String(n)}>{people(n)}</SelectItem>)}</SelectContent>
              </Select>
            )}
          </Field>
          <Field label={t("blind")} hint={t("blindHint")}>
            {(p) => <div className="flex items-center gap-2.5 text-sm"><Switch {...p} checked={value.blind} onCheckedChange={(blind) => onChange({ ...value, blind })} /><span aria-hidden>{value.blind ? t("blindOn") : t("blindOff")}</span></div>}
          </Field>
        </>
      ) : <Facts rows={[[t("required"), people(saved)], [t("blind"), review.settings.blind ? t("blindHint") : t("blindOff")]]} />}

      <div>
        <h3 className="text-sm font-medium">{t("members")}</h3>
        <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
          {review.members.map((m) => {
            const name = m.name || m.email;
            const mine = m.user_id === me?.id;
            return (
              <li key={m.user_id} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3 text-sm">
                <span aria-hidden><Avatar name={name} /></span>
                <div className="min-w-0 flex-1 basis-40">
                  <p className="font-medium [overflow-wrap:anywhere]">{name}{mine && <span className="font-normal text-muted-foreground"> ({t("you")})</span>}</p>
                  {m.name && <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{m.email}</p>}
                </div>
                {m.role === "owner" || !editable ? <Badge variant="secondary">{role(m.role)}</Badge> : (
                  <Select value={value.roles[m.user_id] ?? m.role} onValueChange={(r) => onChange({ ...value, roles: { ...value.roles, [m.user_id]: r } })}>
                    <SelectTrigger aria-label={t("roleOf", { name })} className="w-32"><SelectValue /></SelectTrigger>
                    <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r}>{role(r)}</SelectItem>)}</SelectContent>
                  </Select>
                )}
                {mine && m.role !== "owner" ? <Button size="sm" variant="ghost" onClick={leave}><LogOut aria-hidden />{t("leave")}</Button>
                  : editable && m.role !== "owner" && <Button size="sm" variant="ghost" aria-label={t("removeOne", { name })} onClick={() => remove(m)}><UserMinus aria-hidden />{t("remove")}</Button>}
              </li>
            );
          })}
        </ul>
        {roleChanges({ team: value } as Draft, review).map(([id, r]) => (
          <p key={id} className="mt-2 text-sm text-muted-foreground">{t("roleChange", { name: review.members.find((m) => m.user_id === id)?.name ?? "", what: t(`roleHint.${r}` as "roleHint.admin") })}</p>
        ))}
      </div>
      {editable && <Invitations rid={rid} query={pending} />}
      {ask.dialog}
    </SettingsSection>
  );
}
