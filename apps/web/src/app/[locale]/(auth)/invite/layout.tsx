import type { Metadata } from "next";
import { pageMetadata } from "@/lib/page-metadata";

/** The link of an invitation is sent by e-mail or in a chat: its card says what it is, and never
 *  gives another address than the one that was sent. */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { openGraph, ...page } = await pageMetadata((await params).locale, "invite");
  return { ...page, alternates: undefined, openGraph: { ...openGraph, url: undefined } };
}

export default function InviteLayout({ children }: { children: React.ReactNode }) {
  return children;
}
