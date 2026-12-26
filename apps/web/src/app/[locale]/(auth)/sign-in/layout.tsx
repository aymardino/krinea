import type { Metadata } from "next";
import { pageMetadata } from "@/lib/page-metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return pageMetadata((await params).locale, "signIn");
}

export default function SignInLayout({ children }: { children: React.ReactNode }) {
  return children;
}
