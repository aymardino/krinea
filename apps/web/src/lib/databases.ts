/** The databases of scientific literature one exports searches from, under the names PRISMA
 *  diagrams usually give them. A file from another one is named by hand. */
export const DATABASES = ["PubMed", "MEDLINE", "Embase", "Scopus", "Web of Science", "Cochrane Library", "CINAHL", "PsycINFO",
  "ERIC", "IEEE Xplore", "ScienceDirect", "ProQuest", "EBSCOhost", "LILACS", "Google Scholar", "ClinicalTrials.gov"] as const;

// How a file names the database it comes from, in its name or in its first lines.
const SIGNS: [RegExp, string][] = [
  [/pub.?med/i, "PubMed"], [/medline/i, "MEDLINE"], [/embase/i, "Embase"], [/scopus/i, "Scopus"],
  [/web.?of.?science|savedrecs|\bwos\b|(^|[_-])wos([_.-]|$)/i, "Web of Science"], [/cochrane|(^|[_-])central([_.-]|$)/i, "Cochrane Library"],
  [/cinahl/i, "CINAHL"], [/psyc?h?.?info/i, "PsycINFO"], [/(^|[\W_])eric([\W_]|$)/i, "ERIC"], [/ieee/i, "IEEE Xplore"],
  [/science.?direct/i, "ScienceDirect"], [/proquest/i, "ProQuest"], [/ebsco/i, "EBSCOhost"], [/lilacs/i, "LILACS"],
  [/google.?scholar|scholar.?google/i, "Google Scholar"], [/clinical.?trials/i, "ClinicalTrials.gov"],
];

const named = (text: string) => SIGNS.find(([sign]) => sign.test(text))?.[1] ?? "";

/** The database a file seems to come from, from the start of its content and then from its name
 *  ("" when nothing tells). `several`: the file itself names more than one, and each of its
 *  references keeps its own unless a name is given for them all. */
export async function guessDatabase(file: File): Promise<{ name: string; several: string[] }> {
  const head = await file.slice(0, 200_000).text().catch(() => "");
  // The database line of a RIS record ("DB  - Embase"), of a BibTeX entry ("source = {Scopus}").
  const own = [...head.matchAll(/^DB {2}- (.+)$/gm), ...head.matchAll(/^\s*source\s*=\s*[{"]([^}"]+)[}"]/gm)].map((m) => m[1].trim()).filter(Boolean);
  const several = [...new Set(own)];
  if (several.length > 1) return { name: "", several };
  if (several.length === 1) return { name: named(several[0]) || several[0], several: [] };
  if (/^(FN (Clarivate|Thomson)|PT J\s*$)/m.test(head.slice(0, 2000))) return { name: "Web of Science", several: [] };
  if (/^PMID- /m.test(head.slice(0, 2000))) return { name: "PubMed", several: [] };
  // The table of a Scopus export says so at the end of each line.
  if (/,"?Scopus"?\s*$/m.test(head)) return { name: "Scopus", several: [] };
  return { name: named(file.name), several: [] };
}
