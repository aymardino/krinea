"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRouter, Link } from "@/i18n/navigation";
import { api, type User } from "@/lib/api";
import { useSignedIn } from "@/lib/auth";

export default function MagicPage() {
  const t = useTranslations("auth");
  const params = useSearchParams();
  const router = useRouter();
  const signedIn = useSignedIn();
  const [failed, setFailed] = useState(false);
  const started = useRef(false);           // the token is single-use: verify exactly once
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = params.get("token");
    const done = (user: User) => { signedIn(user); router.replace("/app"); };
    if (!token) return setFailed(true);
    api.post<User>("/auth/magic-link/verify", { token })
      .then(done)
      .catch(async () => {
        // A used link while the session from its first use is still valid: just go in.
        try { done(await api.get<User>("/auth/me")); } catch { setFailed(true); }
      });
  }, [params, router, signedIn]);
  return (
    <div className="text-center">
      <p className="text-sm text-muted-foreground">{failed ? t("magicInvalid") : t("magicChecking")}</p>
      {failed && <Link href="/sign-in" className="mt-4 inline-block text-primary underline">{t("noAccount")}</Link>}
    </div>
  );
}
