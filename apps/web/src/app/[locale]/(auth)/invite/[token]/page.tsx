"use client";

import { use, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@/i18n/navigation";
import { api, ApiError, type InvitationPreview } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { useErrorText } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import { LoadError, loadFailed } from "@/components/ui/load-error";

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const t = useTranslations("auth");
  const c = useTranslations("common");
  const s = useTranslations("review.settings");
  const router = useRouter();
  const qc = useQueryClient();
  const errorText = useErrorText();
  const meQuery = useMe();
  const { data: me } = meQuery;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // Asked again for each account: to somebody already in the review, the link gives the review.
  const preview = useQuery<InvitationPreview>({
    queryKey: ["invite", token, me?.id ?? ""], queryFn: () => api.get(`/reviews/invitations/${token}/preview`),
    enabled: me !== undefined, retry: false, staleTime: 60_000,
  });
  const inside = preview.data?.review_id;
  useEffect(() => { if (inside) router.replace(`/app/reviews/${inside}`); }, [inside, router]);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      const r = await api.post<{ id: string }>("/reviews/invitations/accept", { token });
      void qc.invalidateQueries({ queryKey: ["reviews"] });
      router.push(`/app/reviews/${r.id}`);
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }
  /** Back to this page with nobody signed in: the invitation is for another account. */
  async function changeAccount() {
    setBusy(true);
    try {
      await api.post("/auth/logout");
      qc.setQueryData(["me"], null);
    } catch (e) { setError(e); } finally { setBusy(false); }
  }

  const title = "font-display text-2xl font-semibold";
  const failed = error ?? preview.error;
  if (loadFailed(meQuery)) return <LoadError query={meQuery} className="border-0 p-0" />;
  if (failed instanceof ApiError && failed.code.startsWith("invitation_")) {
    const heading = failed.code === "invitation_used" ? t("inviteUsedTitle") : failed.code === "invitation_expired" ? t("inviteExpiredTitle") : t("inviteErrorTitle");
    return (
      <div role="alert">
        <h1 className={title}>{heading}</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{errorText(failed)}</p>
        <div className="mt-6 space-y-3">
          {me ? <Button className="w-full" asChild><Link href="/app">{t("inviteReviews")}</Link></Button>
              : <Button className="w-full" asChild><Link href={{ pathname: "/sign-in", query: { next: `/invite/${token}` } }}>{c("signIn")}</Link></Button>}
          {!me && <Button className="w-full" variant="outline" asChild><Link href="/">{t("inviteHome")}</Link></Button>}
        </div>
      </div>
    );
  }
  if (loadFailed(preview)) return <LoadError query={preview} className="border-0 p-0" />;
  if (!preview.data || me === undefined) return <p role="status" className="py-4 text-center text-sm text-muted-foreground">{c("loading")}</p>;
  if (inside) return <p role="status" className="py-4 text-center text-sm text-muted-foreground">{t("inviteOpening")}</p>;
  const p = preview.data;
  const next = `/invite/${token}`;
  const other = !!me && me.email.toLowerCase() !== p.email.toLowerCase();
  return (
    <div className="break-words">
      <h1 className={title}>{t("inviteTitle")}</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{t("inviteText", { inviter: p.inviter })}</p>
      <p className="mt-2 text-lg font-semibold leading-snug">{p.review_title}</p>
      <div className="mt-4 rounded-lg bg-muted px-4 py-3 text-sm leading-relaxed">
        <p className="font-medium">{t("inviteRole", { role: c(`role.${p.role}` as "role.reviewer") })}</p>
        <p className="mt-1 text-muted-foreground">{s(`roleHint.${p.role}` as "roleHint.reviewer")}</p>
      </div>
      {!!error && <p role="alert" className="mt-4 text-sm font-medium text-exclude">{errorText(error)}</p>}
      {me ? (
        <div className="mt-6 space-y-3">
          <Button className="w-full" onClick={accept} disabled={busy}>{t("inviteAccept")}</Button>
          <p className="text-sm leading-relaxed text-muted-foreground">{other ? t("inviteAsOther", { invited: p.email, email: me.email }) : t("inviteAs", { email: me.email })}</p>
          <Button className="w-full" variant={other ? "outline" : "ghost"} onClick={changeAccount} disabled={busy}>{t("inviteSwitch")}</Button>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          <p className="text-sm leading-relaxed text-muted-foreground">{t("inviteKrinea")}</p>
          <p className="text-sm leading-relaxed">{t("inviteNeedAccount", { email: p.email })}</p>
          <Button className="w-full" asChild><Link href={{ pathname: "/sign-up", query: { next } }}>{c("signUp")}</Link></Button>
          <Button className="w-full" variant="outline" asChild><Link href={{ pathname: "/sign-in", query: { next } }}>{t("inviteHaveAccount")}</Link></Button>
        </div>
      )}
    </div>
  );
}
