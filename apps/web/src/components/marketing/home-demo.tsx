"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Bot, Check, CircleHelp, Pause, Play, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/* The one thing the home page shows (D-91): a deck of round white cards that follows a study
   through a review. Two references are screened, as on a phone (right includes, left excludes),
   then the AI fills in the form of the one kept and quotes its sentences, then the PRISMA diagram
   draws itself. It plays alone, and the visitor can take the card, press a button or choose a step.

   The studies and the figures are made up. Nothing here calls the application. */

type Decision = "include" | "maybe" | "exclude";
/** How a card leaves the deck: the way of a decision, or up when there is none to take. */
type Exit = Decision | "up";

const VIEWS = ["south", "kenya", "extraction", "prisma"] as const;
type View = (typeof VIEWS)[number];
const STUDIES: Record<"south" | "kenya", { year: string; source: string; ai: Decision; sure: number }> = {
  south: { year: "2016", source: "Scopus", ai: "exclude", sure: 91 },
  kenya: { year: "2019", source: "Web of Science", ai: "include", sure: 94 },
};
const STEPS: { key: "screening" | "extraction" | "prisma"; views: View[] }[] = [
  { key: "screening", views: ["south", "kenya"] },
  { key: "extraction", views: ["extraction"] },
  { key: "prisma", views: ["prisma"] },
];
/** How long each card stays when the deck plays alone, in ms. */
const STAY: Record<View, number> = { south: 2600, kenya: 2600, extraction: 6400, prisma: 5600 };
/** When the reader, here the demonstration, has checked the values of the AI, in ms. */
const VERIFIED_AT = 4300;

const DECISIONS = {
  exclude: { icon: X, disc: "bg-exclude-solid", chip: "bg-exclude-bg text-exclude" },
  maybe: { icon: CircleHelp, disc: "bg-maybe-solid", chip: "bg-maybe-bg text-maybe-ink" },
  include: { icon: Check, disc: "bg-include-solid", chip: "bg-include-bg text-include" },
} as const;

// A drag starts after this many px, more across than up or down: a finger still scrolls the page.
const SLOP = 8;
// Released past this line, in px, or flicked this fast, in px per ms, the card decides.
const LINE = 84;
const FLICK = 0.5;

const REDUCED = "(prefers-reduced-motion: reduce)";
const onReduced = (changed: () => void) => {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};
const onVisibility = (changed: () => void) => {
  document.addEventListener("visibilitychange", changed);
  return () => document.removeEventListener("visibilitychange", changed);
};

type Sheet = { id: number; view: View; exit?: Exit; thrown?: boolean };
type Drag = { pointer: number; x: number; y: number; at: number; dx: number; on: boolean };

export function HomeDemo({ className }: { className?: string }) {
  const t = useTranslations("marketing.home");
  const tabs = useTranslations("review.tabs");
  const reduced = useSyncExternalStore(onReduced, () => window.matchMedia(REDUCED).matches, () => false);
  const shown = useSyncExternalStore(onVisibility, () => document.visibilityState !== "hidden", () => true);
  const [inView, setInView] = useState(true);
  const [playing, setPlaying] = useState(true);
  // A card held by the pointer, or the keyboard at work in the deck: the next card waits.
  const [held, setHeld] = useState(false);
  const [typing, setTyping] = useState(false);
  // The cards on screen: the one in front, last, and those still on their way out.
  const [sheets, setSheets] = useState<Sheet[]>([{ id: 0, view: "south" }]);
  const front = sheets[sheets.length - 1];
  const step = STEPS.findIndex((s) => s.views.includes(front.view));
  const deck = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    const el = deck.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setInView(!!entry?.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const next = VIEWS[(VIEWS.indexOf(front.view) + 1) % VIEWS.length];
  const leave = (exit: Exit, to: View = next, thrown = false) =>
    setSheets((all) => {
      const last = all[all.length - 1];
      return [...all.slice(-2, -1), { ...last, exit, thrown }, { id: last.id + 1, view: to }];
    });

  const running = playing && !reduced && shown && inView && !held && !typing;
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => {
      const exit = front.view === "south" || front.view === "kenya" ? STUDIES[front.view].ai : "up";
      setSheets((all) => [...all.slice(-2, -1), { ...all[all.length - 1], exit }, { id: front.id + 1, view: next }]);
    }, STAY[front.view]);
    return () => window.clearTimeout(timer);
  }, [running, front.id, front.view, next]);

  // The card follows the pointer without a render: its place, its lean and how near the line it is.
  const place = (el: HTMLElement, dx: number) => {
    el.style.setProperty("--x", `${dx}px`);
    el.style.setProperty("--turn", `${Math.max(-9, Math.min(9, dx * 0.05))}deg`);
    el.style.setProperty("--reach", String(Math.min(1, Math.abs(dx) / LINE)));
    if (dx) el.dataset.lean = dx > 0 ? "include" : "exclude";
  };
  const grab = (e: React.PointerEvent<HTMLElement>) => {
    if (drag.current || (e.pointerType === "mouse" && e.button !== 0) || (e.target as Element).closest("button")) return;
    drag.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, dx: 0, on: false };
  };
  const pull = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (!d.on) {
      if (Math.abs(dx) < SLOP || Math.abs(dx) < 1.2 * Math.abs(e.clientY - d.y)) return;
      d.on = true;
      d.at = e.timeStamp;
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.dataset.held = "";
      setHeld(true);
    }
    d.dx = dx;
    place(e.currentTarget, dx);
  };
  const drop = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    drag.current = null;
    if (!d.on) return;
    setHeld(false);
    delete e.currentTarget.dataset.held;
    const flick = Math.abs(d.dx) > LINE / 2 && Math.abs(d.dx) / Math.max(16, e.timeStamp - d.at) > FLICK;
    if (e.type === "pointerup" && (Math.abs(d.dx) >= LINE || flick)) leave(d.dx > 0 ? "include" : "exclude", undefined, true);
    else place(e.currentTarget, 0);
  };

  const body = (view: View) => {
    if (view === "extraction") return <Extraction />;
    if (view === "prisma") return <Prisma still={reduced} />;
    return <Study study={view} onDecide={(d) => leave(d)} />;
  };

  return (
    <div id="how-it-works" role="group" aria-label={t("demo")} className={className}>
      <div className="flex items-center gap-2">
        <div role="group" aria-label={t("steps")} className="relative grid flex-1 grid-cols-3 rounded-full border border-[var(--surface-line)] bg-card p-1 shadow-card">
          <span aria-hidden className="deck-tab absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-full bg-brand-solid" style={{ transform: `translateX(${step * 100}%)` }} />
          {STEPS.map((s, i) => (
            <button key={s.key} type="button" aria-pressed={i === step}
                    onClick={() => { setPlaying(false); if (i !== step) leave("up", s.views[0]); }}
                    className={cn("relative h-10 rounded-full px-1 text-[15px] font-medium transition-colors duration-200 max-[345px]:text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ring-offset-background", i === step ? "text-white" : "text-ink-700 hover:text-ink-950")}>
              {tabs(s.key)}
            </button>
          ))}
        </div>
        {!reduced && (
          <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? t("pause") : t("play")}
                  className="inline-flex size-12 shrink-0 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-card hover:text-ink-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
          </button>
        )}
      </div>

      <div ref={deck} tabIndex={-1} onFocus={(e) => setTyping(e.target.matches(":focus-visible"))} onBlur={() => setTyping(false)}
           className="deck relative mt-4 h-[23rem] outline-none max-[345px]:h-[26rem] sm:h-[25rem]">
        <div key={`far-${front.id}`} aria-hidden className="deck-far surface absolute inset-0" />
        <div key={`near-${front.id}`} aria-hidden inert className="deck-near surface absolute inset-0">{held && next === "kenya" && body(next)}</div>
        {sheets.map((s) => {
          const gone = s.exit !== undefined;
          const study = s.view === "south" || s.view === "kenya";
          const hand = study && !gone ? { onPointerDown: grab, onPointerMove: pull, onPointerUp: drop, onPointerCancel: drop } : {};
          return (
            <div key={s.id} inert={gone} data-exit={s.exit} data-thrown={s.thrown ? "" : undefined} {...hand}
                 onAnimationEnd={(e) => { if (gone && e.target === e.currentTarget) setSheets((all) => all.filter((x) => x.id !== s.id)); }}
                 className={cn("deck-sheet surface absolute inset-0 overflow-hidden", gone ? "z-20" : "z-10", study && "deck-study select-none")}>
              {body(s.view)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** A reference to screen: what the AI suggests at the top, the three decisions at the foot. */
function Study({ study, onDecide }: { study: "south" | "kenya"; onDecide: (d: Decision) => void }) {
  const t = useTranslations("marketing.home");
  const c = useTranslations("common.decision");
  const s = useTranslations("review.screening");
  const { year, source, ai, sure } = STUDIES[study];
  const marks = {
    yes: (words: React.ReactNode) => <mark className="kw-include box-decoration-clone">{words}</mark>,
    no: (words: React.ReactNode) => <mark className="kw-exclude box-decoration-clone">{words}</mark>,
  };
  return (
    <div className="flex h-full flex-col">
      {(["include", "maybe", "exclude"] as const).map((d) => <span key={d} aria-hidden data-for={d} className="deck-stamp">{c(d)}</span>)}
      <div className="min-h-0 flex-1 p-5 sm:p-6">
        <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold", DECISIONS[ai].chip)}>
          <Bot className="size-4" aria-hidden />{s("aiChip", { decision: c(ai), n: sure })}
        </span>
        <h2 className="mt-4 text-balance text-[21px] font-semibold leading-[1.28] text-ink-950 sm:text-[26px]">{t.rich(`${study}.title`, marks)}</h2>
        <p className="mt-2 text-[13px] text-ink-500">{year} · {source}</p>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-700 sm:text-base">{t.rich(`${study}.text`, marks)}</p>
      </div>
      <div className="grid grid-cols-3 gap-2 p-3 pt-0 sm:p-4 sm:pt-0">
        {(["exclude", "maybe", "include"] as const).map((d) => {
          const { icon: Icon, disc } = DECISIONS[d];
          // The card would take the focus away with it: the deck gets it, one Tab from the next card.
          const press = (e: React.MouseEvent<HTMLElement>) => {
            e.currentTarget.closest<HTMLElement>(".deck")?.focus({ preventScroll: true });
            onDecide(d);
          };
          return (
            <Button key={d} variant={d} data-for={d} onClick={press} className="deck-decision group h-12 gap-1.5 px-1 font-semibold max-[375px]:gap-1 max-[375px]:text-[13px] max-[345px]:[&_.deck-disc]:hidden sm:h-[3.25rem] sm:gap-2 sm:text-base">
              <span aria-hidden className={cn("deck-disc inline-flex size-6 shrink-0 items-center justify-center rounded-full text-white transition-colors group-hover:bg-white/25", disc)}><Icon className="!size-3.5" /></span>
              {c(d)}
            </Button>
          );
        })}
      </div>
    </div>
  );
}

const FIELDS = ["sites", "country", "cost"] as const;

/** The form of the study kept: each sentence the AI relies on is marked, and its value comes into
 *  the field below. A person then verifies: the button can be pressed, or presses itself. */
function Extraction() {
  const t = useTranslations("marketing.home.extraction");
  const e = useTranslations("review.extraction");
  const [verified, setVerified] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVerified(true), VERIFIED_AT);
    return () => window.clearTimeout(timer);
  }, []);
  const at = (i: number) => ({ "--at": `${500 + i * 900}ms` }) as React.CSSProperties;
  const quote = (i: number) => function Quote(words: React.ReactNode) { return <mark className="deck-quote" style={at(i)}>{words}</mark>; };
  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 p-5 sm:p-6">
        <p className="text-[17px] leading-[1.65] text-ink-700 sm:text-lg sm:leading-[1.65]">{t.rich("text", { sites: quote(0), country: quote(1), cost: quote(2) })}</p>
        <dl className="mt-5 space-y-2">
          {FIELDS.map((f, i) => (
            <div key={f} className="flex h-11 items-center gap-3 rounded-full bg-brand-50 pl-4 pr-2.5 text-[15px]">
              <dt className="text-ink-500">{t(`${f}.label`)}</dt>
              <dd className="deck-value ml-auto flex items-center gap-2 font-semibold text-ink-950" style={at(i)}>
                {t(`${f}.value`)}
                <span aria-hidden className={cn("inline-flex size-6 items-center justify-center rounded-full transition-colors duration-300", verified ? "bg-include-solid text-white" : "bg-card text-brand-600")} style={{ transitionDelay: verified ? `${i * 90}ms` : undefined }}>
                  {verified ? <Check className="size-3.5" /> : <Bot className="size-4" />}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="p-3 pt-0 sm:p-4 sm:pt-0">
        <Button onClick={() => setVerified(true)} aria-pressed={verified}
                className={cn("h-12 w-full text-base font-semibold duration-300 sm:h-[3.25rem]", verified && "bg-include-solid text-white hover:bg-include-solid")}>
          {verified && <Check aria-hidden />}{verified ? e("status.verified") : e("verify")}
        </Button>
      </div>
    </div>
  );
}

const FLOW = [
  { key: "identified", n: 55, out: { key: "duplicates", n: 4 } },
  { key: "screened", n: 51, out: { key: "excluded", n: 38 } },
  { key: "assessed", n: 13, out: { key: "excluded", n: 8 } },
  { key: "included", n: 5, out: null },
] as const;

/** The flow diagram, drawn from the top: a box, the line to what was set aside, the line down. */
function Prisma({ still }: { still: boolean }) {
  const t = useTranslations("marketing.home.prisma");
  return (
    <div className="flex h-full flex-col p-5 sm:p-6">
      {FLOW.map(({ key, n, out }, i) => {
        const at = (ms: number) => ({ "--at": `${150 + i * 620 + ms}ms` }) as React.CSSProperties;
        const last = out === null;
        return (
          <div key={key} className={cn("flex flex-col", !last && "flex-1")}>
            <div className="flex items-center">
              <div style={at(0)} className={cn("deck-box flex h-16 items-center justify-between gap-2 rounded-[20px] px-4", last ? "w-full bg-include-solid text-white" : "w-[56%] bg-brand-50 text-ink-950")}>
                <span className={cn("text-[15px] leading-tight", last ? "font-semibold" : "text-ink-700")}>{t(key)}</span>
                <span className="text-2xl font-semibold tabular-nums"><Count to={n} after={150 + i * 620} still={still} /></span>
              </div>
              {out && (
                <>
                  <span aria-hidden style={at(260)} className="deck-across h-0.5 flex-1 bg-brand-200" />
                  <div style={at(380)} className="deck-box flex w-[36%] items-baseline justify-between gap-2 text-ink-500">
                    <span className="pl-2 text-[14px] leading-tight">{t(out.key)}</span>
                    <span className="text-[17px] font-semibold tabular-nums">{out.n}</span>
                  </div>
                </>
              )}
            </div>
            {!last && <span aria-hidden style={at(440)} className="deck-down ml-[28%] min-h-3 w-0.5 flex-1 bg-brand-200" />}
          </div>
        );
      })}
    </div>
  );
}

/** A number that counts up to its value. */
function Count({ to, after, still }: { to: number; after: number; still: boolean }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (still) return;
    let frame = 0;
    const start = performance.now() + after;
    const tick = (now: number) => {
      const part = Math.min(1, Math.max(0, (now - start) / 600));
      setN(Math.round(to * (1 - (1 - part) ** 3)));
      if (part < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to, after, still]);
  return <>{still ? to : n}</>;
}
