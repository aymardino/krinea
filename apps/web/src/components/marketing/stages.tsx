"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type Stage = { key: string; label: string; title: string; points: string[]; picture: React.ReactNode };

/** The five stages of a review, one tab and one picture of the application each. Every panel is in
 *  the page: the tabs only choose which one is shown, and all are when there is no
 *  JavaScript. On paper, the text of the five and the picture of the chosen one. */
export function Stages({ stages, label }: { stages: Stage[]; label: string }) {
  return (
    <Tabs defaultValue={stages[0]?.key}>
      <TabsList aria-label={label} className="no-print scrollbar-thin -mx-3 flex h-auto items-stretch justify-start gap-1 overflow-x-auto rounded-none border-b border-brand-200 bg-transparent p-0 sm:gap-3 lg:mx-0">
        {stages.map((s) => (
          <TabsTrigger
            key={s.key}
            value={s.key}
            className="-mb-px min-h-11 shrink-0 rounded-none bg-transparent px-3 text-base font-medium text-ink-700 transition-colors hover:text-ink-950 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-brand-500 focus-visible:ring-0 data-[state=active]:bg-transparent data-[state=active]:text-ink-950 data-[state=active]:shadow-[inset_0_-2px_0_0_var(--brand-600)]"
          >
            {s.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {stages.map((s) => (
        <TabsContent
          key={s.key}
          value={s.key}
          forceMount
          className="stage-panel mt-8 grid gap-8 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-solid focus-visible:outline-brand-500 data-[state=inactive]:hidden md:gap-10 lg:grid-cols-[19rem_minmax(0,1fr)] lg:items-start xl:gap-16 print:data-[state=inactive]:grid print:data-[state=inactive]:[&>.stage-picture]:hidden"
        >
          <div>
            <h3 className="text-xl font-semibold leading-snug tracking-[-0.01em] text-ink-950">{s.title}</h3>
            {s.points.map((p) => <p key={p} className="mt-4 max-w-[34rem] text-base leading-relaxed text-ink-700">{p}</p>)}
          </div>
          <div className="stage-picture mx-auto w-full max-w-[22rem] overflow-hidden rounded-xl border border-brand-200 bg-white shadow-[0_24px_48px_-28px_rgb(15_31_58/0.35)] md:max-w-none">
            {s.picture}
          </div>
        </TabsContent>
      ))}
    </Tabs>
  );
}
