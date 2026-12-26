"use client";

import { useId, useState } from "react";
import { useLocale } from "next-intl";
import { cn, formatNumber } from "@/lib/utils";

/* Small, dependency-free charts that follow the dataviz rules: thin marks, one
   axis, status colours only for statuses, labels in text ink, hover tooltips. */

/** `rest`: what is not done yet. It is left as the empty part of the bar rather than drawn, so
 *  that a stage nobody has begun looks empty. */
export type Segment = { key: string; label: string; value: number; color: string; rest?: boolean };

/** 100 % stacked horizontal bar for a part-to-whole of statuses. */
export function StackedBar({ segments, label, className }: { segments: Segment[]; label: string; className?: string }) {
  const locale = useLocale();
  const number = (n: number) => formatNumber(n, locale);
  const [hover, setHover] = useState<string | null>(null);
  const total = segments.reduce((a, s) => a + s.value, 0);
  const shown = segments.filter((s) => s.value > 0);
  const share = (n: number) => new Intl.NumberFormat(locale, { style: "percent" }).format(total ? n / total : 0);
  return (
    <div className={className}>
      <div className="flex h-4 w-full gap-0.5 overflow-hidden rounded-md bg-muted ring-1 ring-inset ring-border" role="img" aria-label={`${label}. ${segments.map((s) => `${s.label}: ${number(s.value)}`).join(", ")}`}>
        {shown.map((s) => (
          <div key={s.key} title={`${s.label}: ${number(s.value)} (${share(s.value)})`}
               onMouseEnter={() => setHover(s.key)} onMouseLeave={() => setHover(null)}
               style={{ flex: `${s.value} 0 0px`, background: s.rest ? undefined : s.color }}
               className={cn("h-full min-w-0.5 transition-opacity", hover && hover !== s.key && "opacity-50")} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-hidden>
        {segments.map((s) => (
          <li key={s.key} className="inline-flex items-center gap-1.5">
            <span className={cn("size-2.5 rounded-sm", s.rest && "bg-muted ring-1 ring-inset ring-ink-300")} style={s.rest ? undefined : { background: s.color }} />
            <span className="text-foreground">{s.label}</span><span className="tabular-nums">{number(s.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal bars: one value per row, single hue, direct labels. */
export function RowBars({ rows, max, className, color = "var(--brand-500)" }: { rows: { key?: string; label: string; value: number; hint?: string }[]; max?: number; className?: string; color?: string }) {
  const m = max ?? Math.max(0, ...rows.map((r) => r.value));
  return (
    <ul className={cn("space-y-2", className)}>
      {rows.map((r, i) => (
        <li key={r.key ?? i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto]">
          <span className="truncate" title={r.label}>{r.label}</span>
          <div aria-hidden className="order-last col-span-2 h-2 rounded-full bg-muted sm:order-none sm:col-span-1">
            {r.value > 0 && <div className="h-full min-w-1 rounded-full" style={{ width: `${Math.min(100, m ? (r.value / m) * 100 : 0)}%`, background: color }} />}
          </div>
          <span className="text-right text-xs tabular-nums text-muted-foreground">{r.hint ?? r.value}</span>
        </li>
      ))}
    </ul>
  );
}

/** Vertical bars over time (one series), with a hover tooltip. `summary` says in a sentence what
 *  the bars show, for those who do not see them. */
export function TimeBars({ points, className, height = 120, summary }: { points: { label: string; value: number }[]; className?: string; height?: number; summary: string }) {
  const id = useId();
  const locale = useLocale();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(0, ...points.map((p) => p.value));
  const w = 100 / Math.max(1, points.length);
  // A single day is not as wide as the card.
  const bar = Math.min(w * 0.7, 6);
  return (
    <div className={cn("relative pt-6", className)}>
      {/* A few bars carry their own figure; many are read one at a time, under the pointer. */}
      {points.length <= 10 && (
        <div aria-hidden className="absolute inset-x-0 top-6 h-[120px]">
          {points.map((p, i) => p.value > 0 && <span key={i} style={{ left: `${i * w}%`, width: `${w}%`, bottom: `${(p.value / max) * ((height - 4) / height) * 100}%` }} className="absolute pb-0.5 text-center text-xs tabular-nums text-foreground">{formatNumber(p.value, locale)}</span>)}
        </div>
      )}
      <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="h-[120px] w-full" role="img" aria-labelledby={id}>
        <title id={id}>{summary}</title>
        <line x1="0" x2="100" y1={height - 0.5} y2={height - 0.5} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        {points.map((p, i) => {
          const h = max ? Math.max(p.value ? 2 : 0, (p.value / max) * (height - 4)) : 0;
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={i * w} y={0} width={w} height={height} fill="transparent" />
              <rect x={i * w + (w - bar) / 2} y={height - h} width={bar} height={h} fill={hover === i ? "var(--brand-700)" : "var(--brand-500)"} />
            </g>
          );
        })}
      </svg>
      {hover !== null && points.length > 10 && points[hover] && (
        <div className="pointer-events-none absolute top-0 whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-xs text-background shadow-md"
             style={hover < points.length / 2 ? { left: `${hover * w}%` } : { right: `${100 - (hover + 1) * w}%` }}>{points[hover].label}: <b>{formatNumber(points[hover].value, locale)}</b></div>
      )}
      <div aria-hidden className="mt-1 flex justify-between text-xs text-muted-foreground"><span>{points[0]?.label}</span>{points.length > 1 && <span>{points[points.length - 1].label}</span>}</div>
    </div>
  );
}
