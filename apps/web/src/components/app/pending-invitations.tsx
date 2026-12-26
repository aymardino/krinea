"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MailOpen } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { useErrorToast } from "@/lib/errors";

type Mine = { items: { id: string; review_title: string; role: string; inviter: string }[]; unproven: number };

/** The invitations sent to the address of the account and not accepted yet, over the list of
 *  reviews: somebody who signed up without the link of the e-mail still finds them. */
export function PendingInvitations() {
  const t = useTranslations("reviews");
  const c = useTranslations("common");
  const router = useRouter();
  const qc = useQueryClient();
  const onError = useErrorToast();
  const { data: me } = useMe();
  const { data } = useQuery<Mine>({ queryKey: ["my-invitations"], queryFn: () => api.get("/reviews/invitations/mine") });
  const [busy, setBusy] = useState("");
  const n = (data?.items.length ?? 0) + (data?.unproven ?? 0);
  if (!data || !n || !me) return null;
  const accept = async (id: string) => {
    setBusy(id);
    try {
      const r = await api.post<{ id: string }>(`/reviews/invitations/${id}/accept`);
      void qc.invalidateQueries({ queryKey: ["reviews"] });
      router.push(`/app/reviews/${r.id}`);
    } catch (e) {
      onError(e);
      setBusy("");
      void qc.invalidateQueries({ queryKey: ["my-invitations"] });
    }
  };
  return (
    <section aria-labelledby="invitations" className="mb-6 rounded-lg border border-brand-300 bg-brand-50 p-4 text-sm leading-relaxed dark:border-brand-800 dark:bg-brand-950 sm:p-5">
      <h2 id="invitations" className="flex items-center gap-2 text-base font-semibold"><MailOpen className="size-5 shrink-0 text-brand-700" aria-hidden />{t("invitations", { n })}</h2>
      {data.unproven > 0 && <p className="mt-2 max-w-[75ch] break-words">{t("invitationUnproven", { email: me.email })}</p>}
      {data.items.length > 0 && <ul className="mt-2 space-y-3">
        {data.items.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="min-w-0 max-w-[75ch] flex-1 basis-60 break-words">{t("invitationFrom", { inviter: i.inviter, title: i.review_title, role: c(`role.${i.role}` as "role.reviewer") })}</p>
            <Button size="sm" onClick={() => void accept(i.id)} disabled={!!busy} aria-label={t("invitationAcceptOne", { title: i.review_title })}>{t("invitationAccept")}</Button>
          </li>
        ))}
      </ul>}
    </section>
  );
}
