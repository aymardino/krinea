"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useLayoutEffect, useState } from "react";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { applyTheme, useDark } from "@/lib/theme";
import "@/lib/install";

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, retry: 1, refetchOnWindowFocus: false } } }),
  );
  const dark = useDark();
  // Changing the language builds the root element again, without the class of the theme (D-82).
  useLayoutEffect(applyTheme, []);
  return (
    <QueryClientProvider client={client}>
      <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
      {/* Clear of the bars at the foot of a review on a phone (--toast-bottom, D-74). */}
      <Toaster theme={dark ? "dark" : "light"} richColors position="bottom-right" closeButton offset={{ bottom: "var(--toast-bottom, 24px)" }} mobileOffset={{ bottom: "var(--toast-bottom, 16px)" }} />
    </QueryClientProvider>
  );
}
