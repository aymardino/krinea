"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { canReview } from "@/components/app/review-context";
import { Button } from "@/components/ui/button";
import type { Review } from "@/lib/api";

const EVENT = "krinea:welcome";
const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const subscribe = (l: () => void) => { window.addEventListener(EVENT, l); return () => window.removeEventListener(EVENT, l); };

/** What is expected of somebody who has just joined a review: shown over its overview until their
 *  first decision, or until they hide it. */
export function WelcomeCard({ review }: { review: Review }) {
  const t = useTranslations("review.welcome");
  const key = `krinea.welcome.${review.id}`;
  const hidden = useSyncExternalStore(subscribe, () => read(key) !== null, () => true);
  const { ta, ft } = review.counts.stages;
  const reviewer = canReview(review.my_role);
  if (hidden || review.my_role === "owner" || ta.my_done + ft.my_done > 0) return null;
  const hide = () => {
    try { localStorage.setItem(key, "1"); } catch { /* no storage: it comes back next time */ }
    window.dispatchEvent(new Event(EVENT));
  };
  return (
    <section aria-labelledby="welcome" className="relative mb-6 rounded-lg border border-brand-300 bg-brand-50 p-5 pr-14 text-sm leading-relaxed dark:border-brand-800 dark:bg-brand-950">
      <h2 id="welcome" className="font-display text-base font-semibold">{t("title")}</h2>
      {reviewer ? (
        <div className="mt-2 max-w-[70ch] space-y-1">
          <p>{t("reviewer")}</p>
          <p>{t("left", { n: ta.my_left })}{review.settings.required_reviewers > 1 ? ` ${t("double", { n: review.settings.required_reviewers })}` : ""}</p>
        </div>
      ) : <p className="mt-2 max-w-[70ch]">{t("viewer")}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {reviewer && ta.my_left > 0 && <Button asChild><Link href={`/app/reviews/${review.id}/screening`}>{t("start")}</Link></Button>}
        <Button variant="outline" asChild><Link href={`/app/reviews/${review.id}/settings#criteria`}>{t("criteria")}</Link></Button>
      </div>
      <Button size="icon" variant="ghost" className="absolute right-2 top-2 hover:bg-brand-100" aria-label={t("dismiss")} onClick={hide}><X aria-hidden /></Button>
    </section>
  );
}
