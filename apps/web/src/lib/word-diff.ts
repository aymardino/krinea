/** The words of `text`, each with whether `other` lacks it at that place (longest common
 *  subsequence, without regard to case or punctuation): what tells two close titles apart. */
export function wordDiff(text: string, other: string): { word: string; differs: boolean }[] {
  const words = text.split(/\s+/).filter(Boolean), theirs = other.split(/\s+/).filter(Boolean);
  const plain = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "") || w;
  const a = words.map(plain), b = theirs.map(plain);
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) best[i][j] = a[i] === b[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
  const out: { word: string; differs: boolean }[] = [];
  for (let i = 0, j = 0; i < a.length; i++) {
    while (j < b.length && a[i] !== b[j] && best[i][j + 1] >= best[i + 1][j] && best[i][j + 1] === best[i][j]) j++;
    const same = j < b.length && a[i] === b[j];
    out.push({ word: words[i], differs: !same });
    if (same) j++;
  }
  return out;
}
