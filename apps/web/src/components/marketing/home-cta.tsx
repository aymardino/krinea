"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { useMe } from "@/lib/auth";

/** The one action of the home page: an account, or the application for who has one and is signed in. */
export function HomeCta({ className }: { className?: string }) {
  const t = useTranslations("marketing.home");
  const nav = useTranslations("nav");
  const { data: me } = useMe();
  return (
    <Button size="lg" className={className} asChild>
      {me ? <Link href="/app">{nav("app")}</Link> : <Link href="/sign-up">{t("cta")}</Link>}
    </Button>
  );
}
