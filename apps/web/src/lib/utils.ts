import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(iso: string | null | undefined, locale = "en"): string {
  if (!iso) return "";
  const d = new Date(iso.endsWith("Z") || iso.includes("+") ? iso : iso + "Z");
  return d.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
}

/** A time spent, in hours and minutes: "2h 05m" in English, "2 h 05 min" in French. Under a minute
 *  it says so in seconds; the seconds of a longer time say nothing. */
export function formatDuration(seconds: number, locale = "en"): string {
  const total = Math.max(0, Math.round(seconds));
  const [h, m] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60)];
  const fr = locale.startsWith("fr");
  if (h) return fr ? `${h}\u00a0h ${String(m).padStart(2, "0")}\u00a0min` : `${h}h ${String(m).padStart(2, "0")}m`;
  if (m) return fr ? `${m}\u00a0min` : `${m} min`;
  return `${total}\u00a0s`;
}

/** A count as the language writes it: 1,485 in English, 1 485 in French. */
export function formatNumber(n: number, locale = "en"): string {
  return new Intl.NumberFormat(locale).format(n);
}

export function pct(part: number, total: number): number {
  return total ? Math.round((part / total) * 100) : 0;
}
