"use client";

import { useMemo } from "react";

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function kwRegex(kw: string): string {
  const body = kw.split("*").map(escapeRegex).join("\\w*");
  return kw.endsWith("*") ? `\\b${body}` : `\\b${body}\\b`;
}

const NONE: string[] = [];

/** Text with inclusion keywords in green, exclusion keywords in red and, where a list is
 *  searched, the text searched for in yellow (D-64): found as the server finds it, anywhere in
 *  the text and whatever the case, from two characters on. A passage that is both is yellow,
 *  underlined in the colour of its keyword. */
export function Highlight({ text, include = NONE, exclude = NONE, search = "" }: { text: string; include?: string[]; exclude?: string[]; search?: string }) {
  const nodes = useMemo(() => {
    const inc = include.filter(Boolean);
    const exc = exclude.filter(Boolean);
    const term = search.trim();
    if (!text) return [text];
    // Where the keywords are, and of which kind.
    const marks: { start: number; end: number; cls: string }[] = [];
    if (inc.length || exc.length) {
      const all = [...new Set([...inc, ...exc])].sort((a, b) => b.length - a.length);
      const rx = new RegExp(all.map((k) => `(?:${kwRegex(k)})`).join("|"), "gi");
      const incRx = inc.map((k) => new RegExp(`^${kwRegex(k)}$`, "i"));
      for (const m of text.matchAll(rx)) {
        const start = m.index ?? 0;
        if (m[0]) marks.push({ start, end: start + m[0].length, cls: incRx.some((r) => r.test(m[0])) ? "kw-include" : "kw-exclude" });
      }
    }
    // Where the text searched for is.
    const found: { start: number; end: number }[] = [];
    if (term.length >= 2) {
      for (const m of text.matchAll(new RegExp(escapeRegex(term), "gi"))) {
        const start = m.index ?? 0;
        found.push({ start, end: start + m[0].length });
      }
    }
    if (!marks.length && !found.length) return [text];
    // The text is cut wherever a mark starts or ends; each piece takes the classes of the marks over it.
    const cuts = [...new Set([0, text.length, ...[...marks, ...found].flatMap((x) => [x.start, x.end])])].sort((a, b) => a - b);
    const out: React.ReactNode[] = [];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a = cuts[i], b = cuts[i + 1];
      const kw = marks.find((x) => x.start <= a && b <= x.end);
      const hit = found.some((x) => x.start <= a && b <= x.end);
      const piece = text.slice(a, b);
      // A keyword cut by the search keeps its letters together: its pieces lose their padding.
      const part = kw && (kw.start !== a || kw.end !== b) ? "kw-part" : "";
      if (!kw && !hit) out.push(piece);
      else out.push(<mark key={a} className={[kw?.cls, part, hit ? "kw-search" : ""].filter(Boolean).join(" ")}>{piece}</mark>);
    }
    return out;
  }, [text, include, exclude, search]);
  return <>{nodes}</>;
}
