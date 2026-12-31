import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/app/app-shell";

export const metadata: Metadata = { robots: { index: false, follow: false } };

// The bar of the browser, or of the phone once Krinea is installed, takes the ground
// of the header (app-shell.tsx changes it in the dark theme); the page runs to the edges of the screen, and the bars at its foot keep clear of the
// phone's own (env(safe-area-inset-*), D-74).
export const viewport: Viewport = { themeColor: "#e8edfb", viewportFit: "cover" };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
