import { useLocale } from "next-intl";
import { cn } from "@/lib/utils";

/* The latest changes a user can see, taken from CHANGELOG.md with their dates (newest first). They
   are written again by hand at each release, in both languages. */
const ENTRIES: { date: string; en: string; fr: string }[] = [
  {
    date: "2026-12-16",
    en: "A screening decision taken by mistake can be undone: its message stays six seconds, with an Undo button.",
    fr: "Une décision de tri prise par erreur s'annule : son message reste six secondes, avec un bouton Annuler.",
  },
  {
    date: "2026-12-16",
    en: "At screening, a reference goes the way of your decision, and you can decide by dragging it or swiping it.",
    fr: "Au tri, une référence part du côté de votre décision, et vous pouvez décider en la glissant ou en la balayant.",
  },
  {
    date: "2026-12-11",
    en: "Many PDFs can be added at once: Krinea finds the study of each one by its DOI.",
    fr: "Plusieurs PDF s'ajoutent en une fois : Krinea retrouve l'étude de chacun par son DOI.",
  },
];

/** The latest changes, as a dated list. */
export function Changelog({ className }: { className?: string }) {
  const locale = useLocale();
  const day = new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <ol className={cn("space-y-4", className)}>
      {ENTRIES.map((e) => (
        <li key={e.en} className="grid gap-x-6 sm:grid-cols-[9rem_1fr]">
          <time dateTime={e.date} className="text-sm leading-6 tabular-nums text-ink-500">
            {day.format(new Date(`${e.date}T00:00:00Z`))}
          </time>
          <p className="max-w-[38rem] text-base leading-6 text-ink-800">{locale === "fr" ? e.fr : e.en}</p>
        </li>
      ))}
    </ol>
  );
}
