"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { passwordPage } from "@/components/app/auth-forms";
import { Button } from "@/components/ui/button";
import { api, ApiError, type User } from "@/lib/api";
import { useSignedIn } from "@/lib/auth";
import { useErrorText } from "@/lib/errors";
import { safeNext } from "@/lib/safe-next";

export default function MagicPage() {
  const t = useTranslations("auth");
  const c = useTranslations("common.loadError");
  const locale = useLocale();
  const params = useSearchParams();
  const router = useRouter();
  const signedIn = useSignedIn();
  const errorText = useErrorText();
  const [error, setError] = useState<unknown>(null);
  const started = useRef(false);           // the token is single-use: verify exactly once
  const next = safeNext(params.get("next"));
  const token = params.get("token");

  const verify = useCallback(async () => {
    setError(null);
    try {
      if (!token) throw new ApiError(400, "No token", { code: "link_invalid" });
      const user = await api.post<User & { password_cleared: boolean }>("/auth/magic-link/verify", { token, locale });
      signedIn(user);
      // The password that this first proof of the address removed is told, and chosen again.
      const after = next.startsWith("/auth/password") ? safeNext(new URLSearchParams(next.split("?")[1]).get("next")) : next;
      router.replace(user.password_cleared ? passwordPage(after, true) : next);
    } catch (e) {
      // A used link while the session from its first use is still valid: just go in.
      if (e instanceof ApiError && e.code === "link_invalid") {
        try {
          signedIn(await api.get<User>("/auth/me"));
          return router.replace(next);
        } catch { /* nobody is signed in: the link is refused */ }
      }
      setError(e);
    }
  }, [token, locale, next, router, signedIn]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void verify();
  }, [verify]);

  if (!error) return <p role="status" className="py-4 text-center text-sm text-muted-foreground">{t("magicChecking")}</p>;
  // Refused by the server, the link is dead; not answered, it can be tried again.
  const refused = error instanceof ApiError && error.status >= 400 && error.status < 500;
  return (
    <div role="alert">
      <h1 className="font-display text-2xl font-semibold">{refused ? t("magicFailedTitle") : t("magicRetryTitle")}</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{errorText(error)}</p>
      {refused
        ? <Button className="mt-6 w-full" asChild><Link href={{ pathname: "/sign-in", query: next === "/app" ? {} : { next } }}>{t("magicAsk")}</Link></Button>
        : <Button className="mt-6 w-full" onClick={() => void verify()}>{c("retry")}</Button>}
    </div>
  );
}
