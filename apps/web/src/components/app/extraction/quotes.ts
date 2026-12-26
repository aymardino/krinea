/** Finds a quote in the text of a paper. The text of a PDF breaks lines and words anywhere, glues
 *  letters together (ﬁ) and has typographic signs that a model writes otherwise: the letters and
 *  the digits are compared, and nothing else. */

export type Passage = { start: number; end: number };
/** The parts of the quote in the text, in order. `exact` is false for the passage that looks the
 *  most like a quote whose words are not in the text as such. */
export type Found = { parts: Passage[]; exact: boolean };

type Folded = { letters: string; at: number[] };

const WORD = /[\p{L}\p{N}]/u;

/** The letters and digits of a text, without case nor accents, and where each one stands in it. */
function fold(text: string): Folded {
  const letters: string[] = [];
  const at: number[] = [];
  let i = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    const plain = code < 128 ? ch.toLowerCase() : ch.normalize("NFKD").toLowerCase();
    for (const c of plain) if (WORD.test(c)) for (let u = 0; u < c.length; u++) { letters.push(c[u]); at.push(i); }
    i += ch.length;
  }
  return { letters: letters.join(""), at };
}

// The text of a paper is folded once, not for each of its quotes.
let last: { text: string; folded: Folded } | null = null;
const folded = (text: string) => {
  if (last?.text !== text) last = { text, folded: fold(text) };
  return last.folded;
};

const passage = (text: string, f: Folded, from: number, length: number): Passage => {
  const lastAt = f.at[from + length - 1];
  let end = lastAt + String.fromCodePoint(text.codePointAt(lastAt) ?? 32).length;
  while (/[%)\]°]/.test(text[end] ?? "")) end++;         // what closes the last word goes with it
  return { start: f.at[from], end };
};

// Shorter than this, letters without their spaces are found inside other words ("n = 12" in
// "in 1 200"): what is found must then start and end where a word does.
const SHORT = 12;
const wordEdges = (text: string, p: Passage) => !WORD.test(text[p.start - 1] ?? " ") && !WORD.test(text[p.end] ?? " ");

function find(text: string, f: Folded, needle: string, from: number): { p: Passage; next: number } | null {
  for (let i = f.letters.indexOf(needle, from); i >= 0; i = f.letters.indexOf(needle, i + 1)) {
    const p = passage(text, f, i, needle.length);
    if (needle.length >= SHORT || wordEdges(text, p)) return { p, next: i + needle.length };
  }
  return null;
}

// How many words of the quote are looked for together, and the share of them that must be found
// near each other for a passage to be called the closest one.
const TOGETHER = 3;
const ENOUGH = 0.4;

/** The passage that shares the most groups of words with a quote that is not in the text. */
function closest(text: string, f: Folded, quote: string): Passage | null {
  const words = quote.split(/\s+/).map((w) => fold(w).letters).filter(Boolean);
  const groups = words.length < TOGETHER ? [] : words.slice(TOGETHER - 1).map((_, i) => words.slice(i, i + TOGETHER).join("")).filter((g) => g.length >= 8);
  if (groups.length < 2) return null;
  const hits: { at: number; end: number; group: number }[] = [];
  groups.forEach((g, group) => {
    for (let i = f.letters.indexOf(g), n = 0; i >= 0 && n < 50; i = f.letters.indexOf(g, i + 1), n++) hits.push({ at: i, end: i + g.length, group });
  });
  hits.sort((a, b) => a.at - b.at);
  const width = words.join("").length * 1.6;
  let best: { from: number; to: number; n: number } | null = null;
  for (let i = 0; i < hits.length; i++) {
    const seen = new Set<number>();
    let to = hits[i].end;
    for (let j = i; j < hits.length && hits[j].end - hits[i].at <= width; j++) { seen.add(hits[j].group); to = Math.max(to, hits[j].end); }
    if (!best || seen.size > best.n) best = { from: hits[i].at, to, n: seen.size };
  }
  if (!best || best.n < Math.max(2, groups.length * ENOUGH)) return null;
  return passage(text, f, best.from, best.to - best.from);
}

/** Where a quote stands in a text, or null. A quote cut with an ellipsis has several parts, which
 *  must all be there, one after the other. */
export function locate(text: string, quote: string): Found | null {
  if (!text || !quote.trim()) return null;
  const f = folded(text);
  const parts = quote.split(/\[?\s*(?:\.{3,}|…)\s*\]?/).map((p) => fold(p).letters).filter(Boolean);
  if (!parts.length) return null;
  // Each start of the first part is tried, as the parts must follow each other.
  let from = 0;
  for (let turn = 0; turn < 20; turn++) {
    const first = find(text, f, parts[0], from);
    if (!first) break;
    const found = [first.p];
    let next = first.next;
    for (const part of parts.slice(1)) {
      const more = find(text, f, part, next);
      if (!more) break;
      found.push(more.p);
      next = more.next;
    }
    if (found.length === parts.length) return { parts: found, exact: true };
    from = first.next;
  }
  const near = closest(text, f, quote);
  return near && { parts: [near], exact: false };
}
