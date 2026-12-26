"use client";
import { useTranslations } from "next-intl";
import { RotateCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { useErrorText } from "@/lib/errors";
import { cn } from "@/lib/utils";

/** What a page needs of a React Query result to know that it has nothing to show. */
type Loaded = { data: unknown; error: unknown; isLoading?: boolean; isFetching?: boolean; fetchStatus?: string; refetch: () => unknown };

/** Whether a request ended without an answer: refused, failed, or never sent because the browser is
 *  offline (React Query then waits without an error). To be asked before saying that a list is
 *  empty or that the work is done. */
export const loadFailed = (q: Loaded) => q.data === undefined && (!!q.error || q.fetchStatus === "paused");

/** In place of a list or a page that could not be read. It never says that there is nothing. */
export function LoadError({ query, title, className, children }: { query: Loaded; title?: string; className?: string; children?: React.ReactNode }) {
  const t = useTranslations("common.loadError");
  const text = useErrorText();
  const refused = query.error instanceof ApiError && query.error.status >= 400 && query.error.status < 500;
  return (
    <div role="alert" className={cn("flex flex-col items-center rounded-lg border border-border bg-card px-6 py-12 text-center", className)}>
      <WifiOff className="mb-3 size-7 text-muted-foreground" aria-hidden />
      <p className="text-base font-semibold">{title ?? t("title")}</p>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{refused ? text(query.error) : t("text")}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {!refused && <Button variant="outline" onClick={() => void query.refetch()} disabled={query.isFetching}><RotateCw aria-hidden />{t("retry")}</Button>}
        {children}
      </div>
    </div>
  );
}
