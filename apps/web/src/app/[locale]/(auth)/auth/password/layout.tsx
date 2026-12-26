import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

/** The title of the page, which is drawn in the browser. */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return { title: t("newPasswordMeta") };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
