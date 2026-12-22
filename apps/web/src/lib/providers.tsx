"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "@/lib/install";

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, retry: 1, refetchOnWindowFocus: false } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
      {/* On a phone, above the tabs of the review (D-74). */}
      <Toaster richColors position="bottom-right" closeButton mobileOffset={{ bottom: "calc(4.25rem + env(safe-area-inset-bottom))" }} />
    </QueryClientProvider>
  );
}
