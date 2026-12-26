"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Link, useRouter } from "@/i18n/navigation";
import { passwordPage } from "@/components/app/auth-forms";
import { PasswordInput } from "@/components/app/password-input";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { LoadError, loadFailed } from "@/components/ui/load-error";
import { api, type User } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { useErrorText } from "@/lib/errors";
import { focusFirstError } from "@/lib/focus-first-error";
import { safeNext } from "@/lib/safe-next";

/** Where the link of a forgotten password leads, and where somebody is told that the password
 *  chosen before the address was proven is gone (mark_email_verified, in the API). */
export default function PasswordPage() {
  const t = useTranslations("auth");
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const errorText = useErrorText();
  const next = safeNext(params.get("next"));
  const cleared = params.get("cleared") === "1";
  const meQuery = useMe();
  const { data: me, isFetching } = meQuery;
  const form = useRef<HTMLFormElement>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!isFetching && me === null) router.replace({ pathname: "/sign-in", query: { next: passwordPage(next, cleared) } });
  }, [isFetching, me, router, next, cleared]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) { setError(t("errorPasswordShort")); return focusFirstError(form.current); }
    setBusy(true);
    try {
      qc.setQueryData(["me"], await api.patch<User>("/auth/me", { password }));
      toast.success(t("passwordSaved"));
      router.replace(next);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
      focusFirstError(form.current);
    }
  }

  if (loadFailed(meQuery)) return <LoadError query={meQuery} className="border-0 p-0" />;
  if (!me) return <p role="status" className="py-4 text-center text-sm text-muted-foreground">{t("magicChecking")}</p>;
  return (
    <div>
      <h1 className="font-display text-2xl font-semibold">{cleared ? t("clearedTitle") : t("forgotTitle")}</h1>
      <div className="mt-3 space-y-2 break-words text-sm leading-relaxed text-muted-foreground">
        {cleared ? <><p>{t("clearedText", { email: me.email })}</p><p>{t("clearedNext")}</p></> : <p>{t("newPasswordText")}</p>}
      </div>
      <form ref={form} onSubmit={submit} noValidate className="mt-6 space-y-4">
        {/* For the password manager of the browser: whose password this is. */}
        <input type="email" name="email" autoComplete="username" value={me.email} readOnly hidden />
        <Field label={t("newPassword")} hint={t("passwordHint")} error={error}>
          {(p) => <PasswordInput {...p} value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} autoComplete="new-password" />}
        </Field>
        <Button type="submit" className="w-full" disabled={busy}>{t("savePassword")}</Button>
        <Button type="button" variant="ghost" className="w-full" asChild><Link href={next} replace>{me.has_password ? t("keepPassword") : t("withoutPassword")}</Link></Button>
      </form>
    </div>
  );
}
