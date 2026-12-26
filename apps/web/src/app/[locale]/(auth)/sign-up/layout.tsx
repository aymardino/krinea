import type { Metadata } from "next";
import { pageMetadata } from "@/lib/page-metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return pageMetadata((await params).locale, "signUp");
}

export default function SignUpLayout({ children }: { children: React.ReactNode }) {
  return children;
}
