"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronDown, Link2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Item = { id: string; text: string };

/** The contents of a reading page, with the section being read marked: a column that stays in view
 *  on a wide window, or `folded` above the text on a narrow one. */
export function Contents({ items, folded = false }: { items: Item[]; folded?: boolean }) {
  const t = useTranslations("marketing");
  const [current, setCurrent] = useState<string>();

  useEffect(() => {
    // The section being read is the last one whose heading has passed the top third of the window.
    const heads = items.map((i) => document.getElementById(i.id)).filter((el) => el !== null);
    const read = () => setCurrent(heads.findLast((el) => el.getBoundingClientRect().top < window.innerHeight / 3)?.id);
    const io = new IntersectionObserver(read, { rootMargin: "0px 0px -66% 0px" });
    heads.forEach((el) => io.observe(el));
    read();
    return () => io.disconnect();
  }, [items]);

  const list = (
    <ol className="space-y-0.5 text-sm leading-5">
      {items.map((i) => (
        <li key={i.id}>
          <a
            href={`#${i.id}`}
            aria-current={current === i.id ? "location" : undefined}
            className={cn("block rounded-md px-3 py-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500", current === i.id ? "bg-brand-50 font-medium text-brand-800" : "text-ink-700 hover:bg-ink-100 hover:text-ink-950")}
          >
            {i.text}
          </a>
        </li>
      ))}
    </ol>
  );

  if (folded)
    return (
      <details className="no-print group mt-8 rounded-xl border border-ink-200 lg:hidden">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between rounded-xl px-4 text-base font-medium text-ink-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 [&::-webkit-details-marker]:hidden">
          {t("contents")}
          <ChevronDown className="size-4 text-ink-500 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
        </summary>
        <nav aria-label={t("contents")} className="border-t border-ink-200 p-1.5">{list}</nav>
      </details>
    );
  return (
    <nav aria-label={t("contents")} className="no-print sticky top-24 hidden max-h-[calc(100dvh-7rem)] self-start overflow-y-auto lg:block">
      <p className="px-3 pb-2 text-sm font-semibold text-ink-950">{t("contents")}</p>
      {list}
    </nav>
  );
}

/** The link of a heading: it goes to it and copies its address, to send it to someone. */
export function HeadingLink({ id, text }: { id: string; text: string }) {
  const t = useTranslations("marketing");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <span className="no-print inline-flex shrink-0 items-center gap-2">
      <a
        href={`#${id}`}
        aria-label={t("copyLink", { title: text })}
        onClick={() => { navigator.clipboard?.writeText(new URL(`#${id}`, window.location.href).href).then(() => setCopied(true), () => {}); }}
        className="heading-link inline-flex size-8 items-center justify-center rounded-md text-ink-500 opacity-0 transition-opacity hover:bg-ink-100 hover:text-brand-700 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-brand-500 group-hover/heading:opacity-100 pointer-coarse:opacity-100"
      >
        {copied ? <Check className="size-4" aria-hidden="true" /> : <Link2 className="size-4" aria-hidden="true" />}
      </a>
      <span role="status" className="text-sm font-medium text-ink-700 max-sm:sr-only">{copied ? t("linkCopied") : ""}</span>
    </span>
  );
}
