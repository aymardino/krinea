"use client";

import { use } from "react";
import { useTranslations } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import { BottomNav } from "@/components/app/bottom-nav";
import { ReviewProvider, useReviewQuery } from "@/components/app/review-context";
import { ReviewHeading, useReviewTabs } from "@/components/app/review-tabs";
import { Skeleton } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

export default function ReviewLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const c = useTranslations("common");
  const pathname = usePathname();
  const { data: review, isLoading, error } = useReviewQuery(id);
  const tabs = useReviewTabs(review);
  if (isLoading) return <div className="p-6"><Skeleton className="h-9 w-80" /><Skeleton className="mt-6 h-64" /></div>;
  if (error || !review) return <div className="p-10 text-center text-exclude">{error ? String(error) : c("error")}</div>;
  // The screening pages have the title at the top of their list, and the whole window (D-89).
  const workbench = /\/(screening|full-text)$/.test(pathname);
  return (
    <ReviewProvider review={review}>
      <div className={cn("px-4 pt-3 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:px-6 lg:pb-6", workbench ? "lg:pt-0" : "lg:pt-2")}>
        {/* On a phone the title is in the bar of the application (D-74). */}
        {!workbench && <ReviewHeading review={review} className="mb-5 hidden lg:block" />}
        {children}
      </div>
      <BottomNav tabs={tabs} />
    </ReviewProvider>
  );
}
