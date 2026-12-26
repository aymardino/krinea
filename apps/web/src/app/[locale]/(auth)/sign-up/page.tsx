import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { AuthForm } from "@/components/app/auth-forms";
import { safeNext } from "@/lib/safe-next";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return { title: t("signUpMeta") };
}

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const t = await getTranslations("auth");
  return (
    <>
      <AuthForm mode="sign-up" next={safeNext(next)} />
      {/* What the beta costs, and how one leaves: the same as in the privacy page. */}
      <p className="mt-6 border-t border-ink-200 pt-4 text-sm leading-relaxed text-ink-500">
        {t.rich("reassurance", { contact: (chunks) => <Link href="/contact" className="underline underline-offset-2 hover:text-ink-950">{chunks}</Link> })}
      </p>
    </>
  );
}
