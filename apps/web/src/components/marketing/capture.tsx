import { cn } from "@/lib/utils";

/* What scripts/captures.mjs writes in public/screens: one picture for a computer and one for a phone,
   in each language, two points for one of the page. */
const SIZES = { desktop: [2240, 1520], phone: [780, 1400] } as const;
const CARD = { desktop: [992, 1286], phone: [716, 1506] } as const;

/** A picture of the application, in the language of the page. On a narrow window it is the picture
 *  taken on a phone, where the words are still large enough to be read. */
export function Capture({ step, locale, alt, className, only }: {
  step: string; locale: string; alt: string; className?: string; only?: "phone";
}) {
  const [desktop, phone] = step === "conflict" ? [CARD.desktop, CARD.phone] : [SIZES.desktop, SIZES.phone];
  const phoneSrc = `/screens/${step}-phone-${locale}.webp`;
  const [width, height] = only ? phone : desktop;
  return (
    <picture>
      {!only && <source media="(max-width: 767px)" srcSet={phoneSrc} width={phone[0]} height={phone[1]} />}
      <img src={only ? phoneSrc : `/screens/${step}-${locale}.webp`} alt={alt} width={width} height={height} loading="lazy" decoding="async" className={cn("block h-auto w-full", className)} />
    </picture>
  );
}
