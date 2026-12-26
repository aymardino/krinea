/**
 * The sample review shown on the public site and in the video: fictitious references on solar
 * mini-grids, two reviewers, once in French and once in English. Everything goes through the
 * public API, as a person would do it; nothing is written in the database by hand. The titles,
 * authors, journals, DOIs (10.5555 is the test prefix), figures and quotes are invented.
 *
 *   node scripts/sample.mjs http://127.0.0.1:3000
 *
 * For each language it makes two reviews of the same references: one being screened, with
 * duplicates to check and disagreements to settle, and one finished, with its extractions. Run
 * again, it replaces them. scripts/captures.mjs then takes the pictures.
 */
import { pathToFileURL } from "node:url";

export const PASSWORD = "sample-review-only";
export const PEOPLE = {
  fr: { me: { email: "awa.diallo.fr@example.org", name: "Awa Diallo" }, second: { email: "theo.marchand.fr@example.org", name: "Théo Marchand" } },
  en: { me: { email: "awa.diallo.en@example.org", name: "Awa Diallo" }, second: { email: "theo.marchand.en@example.org", name: "Theo Marchand" } },
};
export const TITLES = {
  fr: { open: "Mini-réseaux solaires en Afrique subsaharienne (mise à jour 2026)", done: "Mini-réseaux solaires en Afrique subsaharienne" },
  en: { open: "Solar mini-grids in sub-Saharan Africa (2026 update)", done: "Solar mini-grids in sub-Saharan Africa" },
};
/** The study whose extraction is shown, by its title. */
export const SHOWN_STUDY = "Levelised cost of electricity of 24 solar mini-grids in rural Kenya";

const WORDS = {
  fr: {
    question: "Dans les zones rurales d'Afrique subsaharienne, que coûtent les mini-réseaux solaires et quels effets ont-ils sur les ménages ?",
    inclusion: "Mini-réseau solaire ou hybride en zone rurale d'Afrique subsaharienne\nCoût mesuré ou modélisé, ou effet mesuré sur les ménages",
    exclusion: "Revues, protocoles et articles d'opinion\nÉtudes hors d'Afrique subsaharienne",
    reasons: { place: "Hors zone d'étude", design: "Pas une étude primaire", outcome: "Ni coût ni effet mesuré", system: "Autre technologie" },
    labels: { cost: "coûts", home: "ménages" },
    schema: [
      ["country", "Pays", "list", [], true],
      ["sites", "Nombre de sites", "number", [], true],
      ["technology", "Technologie", "enum", ["Solaire PV avec batterie", "Hybride solaire-diesel", "Autre"], true],
      ["lcoe", "LCOE médian (USD/kWh)", "number", [], false],
      ["result", "Résultat principal", "sentences", [], true],
      ["funding", "Financement déclaré", "text", [], false],
    ],
    values: { technology: ["Solaire PV avec batterie", "Hybride solaire-diesel"], result: "Le coût dépend surtout du facteur de charge, moins du coût d'installation.", funding: "Fonds de recherche fictif" },
  },
  en: {
    question: "In rural sub-Saharan Africa, what do solar mini-grids cost and what effects do they have on households?",
    inclusion: "Solar or hybrid mini-grid in rural sub-Saharan Africa\nMeasured or modelled cost, or measured effect on households",
    exclusion: "Reviews, protocols and opinion pieces\nStudies outside sub-Saharan Africa",
    reasons: { place: "Outside the study area", design: "Not a primary study", outcome: "No cost or effect measured", system: "Other technology" },
    labels: { cost: "costs", home: "households" },
    schema: [
      ["country", "Country", "list", [], true],
      ["sites", "Number of sites", "number", [], true],
      ["technology", "Technology", "enum", ["Solar PV with battery", "Solar-diesel hybrid", "Other"], true],
      ["lcoe", "Median LCOE (USD/kWh)", "number", [], false],
      ["result", "Main result", "sentences", [], true],
      ["funding", "Funding declared", "text", [], false],
    ],
    values: { technology: ["Solar PV with battery", "Solar-diesel hybrid"], result: "The cost follows the load factor more than the installed cost.", funding: "Fictitious research fund" },
  },
};

/* title | authors | year | journal | my decision | the second reviewer's | abstract. A decision is
   i (include), m (maybe) or e:<reason>; "-" means not decided yet in the review being screened,
   and both then decide as written after the slash in the finished one. */
const REFS = `
Levelised cost of electricity of 24 solar mini-grids in rural Kenya|Kariuki, Wanjiru; Lindqvist, Karin; Okafor, Chidi|2020|Journal of Rural Energy|i|i|We report cost and production records of 24 solar PV mini-grids operating in rural Kenya between 2015 and 2018. Over a 20-year life, we find a median LCOE of 0.62 USD/kWh, with a range of 0.41 to 1.15 USD/kWh. Differences between sites are driven mainly by load factor rather than by installed cost.
Household spending after connection to a solar mini-grid: a panel study in Tanzania|Mwakasege, Neema; Hartmann, Jonas|2021|Energy Access Studies|i|i|We follow 640 households in 16 villages of Tanzania before and after the arrival of a solar mini-grid. Two years after connection, spending on kerosene and dry-cell batteries falls by 41%. We find no detectable change in total household income.
Rural electrification policy in West Africa since 1990: a narrative review|Sawadogo, Issa; Benson, Clara|2018|Development Policy Notes|e:design|e:design|This narrative review traces the public policies that extended national grids in five West African countries. It presents no original data.
Hybrid solar-diesel mini-grids in northern Mali: fuel savings and cost per connection|Traoré, Aminata; Keller, Matthias|2019|Journal of Rural Energy|i|i|Eleven diesel mini-grids in northern Mali were fitted with solar PV between 2014 and 2016. Fuel use falls by 58% on average. The median cost of electricity is 0.71 USD/kWh after the change, against 0.94 USD/kWh before.
Cost-benefit analysis of rural grid extension in southern Europe|Villanueva, Marta; Pereira, Ines; Castellanos, Diego|2016|Utilities and Regulation|e:place|e:place|Remaining unconnected dwellings in rural Spain, Portugal and Italy are few but costly to reach. We perform a cost-benefit analysis of grid extension for 1,240 dwellings.
Willingness to pay for mini-grid electricity in rural Rwanda: a contingent valuation study|Nkurunziza, Aimable; Petrova, Irina; Mutiso, Faith|2019|Energy Access Studies|i|e:outcome|We elicit willingness to pay for connection and monthly service from 780 households in 19 Rwandan villages selected for solar mini-grid development. Median willingness to pay for a basic connection was 24 USD, below the typical connection charge of 35 to 50 USD, while willingness to pay per kWh was close to prevailing mini-grid tariffs.
Solar home systems and evening study time in Uganda: a randomised trial|Nabirye, Joan; Walsh, Declan|2017|Off-grid Systems|e:system|e:system|Solar home systems were offered to 420 households drawn at random. Children in these households study 28 minutes longer each evening. No mini-grid is studied.
Comparing grid extension and solar mini-grids for last-mile electrification in Ethiopia|Tesfaye, Hanna; Haile, Meron; Walsh, Declan|2017|Energy Planning Letters|i|i|Ethiopia plans to reach universal access by extending the national grid, yet many settlements lie far from existing lines. We compare the cost of grid extension and of solar mini-grids for 1,860 settlements using a geospatial least-cost model.
Performance ratio of rural photovoltaic mini-grids: two years of monitoring in Senegal|Ndiaye, Moussa; Rossi, Elena|2022|Off-grid Systems|e:outcome|i|Field data from nine PV-battery mini-grids in Senegal show a mean performance ratio of 0.64. Outages are concentrated in the rainy season and are mostly due to inverter faults. Operating costs are reported for six of the nine sites.
Gender and energy access programmes: protocol for a systematic review|Benson, Clara; Adjei, Akosua|2023|Review Protocols in Energy|e:design|e:design|This protocol sets out the methods of a systematic review of the effects of energy access programmes on women. No results are reported at this stage.
Small businesses and mini-grid electricity in Nigeria: evidence from 38 communities|Okafor, Chidi; Bello, Zainab|2022|Journal of Rural Energy|i|i|We survey 512 small businesses in 38 communities of Nigeria served by solar mini-grids. Appliance financing raises average consumption by 34% without raising peak demand.
Diesel generators and night-time noise in peri-urban Accra|Adjei, Kwame; Mensah, Efua|2015|Urban Environment Reports|e:system|e:system|We measure noise near 60 diesel generators in peri-urban Accra. The study covers no solar system and no rural site.
Battery replacement and the long-run cost of village mini-grids in Zambia|Phiri, Mwansa; Lindqvist, Karin|2021|Energy Planning Letters|i|i|Using maintenance records of 14 solar mini-grids in Zambia, we show that battery replacement represents 27% of lifetime cost. The median LCOE is 0.58 USD/kWh.
Tariffs, arrears and customer retention on private mini-grids in Sierra Leone|Kamara, Fatmata; Hughes, Rhys|2023|Energy Access Studies|m|i|We analyse 31 months of prepaid meter data from 2,300 customers of private solar mini-grids in Sierra Leone. A tariff cut of one fifth reduces dormancy but does not raise revenue.
Mini-grid planning with open geospatial data: a methodological note|Rossi, Elena; Haile, Meron|2020|Methods in Energy Planning|e:outcome|e:outcome|This note describes an open data set of settlements and a clustering method. It reports neither cost nor effect.
Health centre electrification and vaccine storage in Malawi|Banda, Chikondi; Hartmann, Jonas|2019|Global Health Infrastructure|e:system|e:outcome|Among 96 health centres in Malawi, those with a solar system report fewer interruptions of vaccine storage. The systems serve the health centre only.
Kerosene, candles and light: household energy use before and after a mini-grid in Benin|Hounsou, Prisca; Keller, Matthias|2020|Energy Access Studies|i|i|In 12 villages of Benin, the share of households using kerosene falls from 63% to 11% in the 18 months after a solar mini-grid is commissioned.
Community ownership of mini-grids: lessons from South Asia|Rahman, Tahmina; Pereira, Ines|2018|Development Policy Notes|e:place|e:place|Case studies of community-owned mini-grids in Nepal and Bangladesh. No African site is included.
Least-cost electrification of Madagascar: the role of solar mini-grids|Rakoto, Hery; Petrova, Irina|2022|Energy Planning Letters|i|i|A least-cost model of 9,400 settlements in Madagascar selects solar mini-grids for 31% of the population to connect by 2035, at a median cost of 0.55 USD/kWh.
Street lighting and night markets: an ethnography of a newly electrified town in Togo|Agbeko, Kossi; Benson, Clara|2021|Urban Environment Reports|m|m|An ethnography of evening trade after the commissioning of a solar mini-grid. Household spending is described but not measured.
Load growth on rural mini-grids: a five-year study in Tanzania|Mwakasege, Neema; Kariuki, Wanjiru|2023|Journal of Rural Energy|-/i|i|Average consumption per customer on 21 solar mini-grids of Tanzania grows by 6% a year over five years, more slowly than planned. Slow growth adds between 0.08 and 0.17 USD/kWh to the cost of the electricity sold.
Productive use of electricity and mini-grid revenue in rural Uganda|Nabirye, Joan; Okafor, Chidi; Rossi, Elena|2022|Energy Access Studies|-/i|i|Mills, cold storage and welding raise the load factor of eight solar mini-grids in rural Uganda from 22% to 37%, and lower the cost per kWh sold by a quarter.
Mini-grids or grid extension? Connection costs in rural Mozambique|Macamo, Celso; Haile, Meron|2020|Energy Planning Letters|-/i|e:outcome|We compare connection costs for 730 settlements in rural Mozambique. Solar mini-grids cost less than grid extension beyond 17 km from the existing network.
Energy justice and the right to electricity: a legal analysis|Hughes, Rhys|2017|Development Policy Notes|-/e:design|e:design|A legal analysis of the right to electricity in regional human rights law. No field data.
Seasonal demand and battery sizing on mini-grids in Burkina Faso|Sawadogo, Issa; Traoré, Aminata|2021|Off-grid Systems|-/i|-/i|Demand on ten solar mini-grids of Burkina Faso doubles after the harvest. Sizing batteries for the peak adds 19% to the median cost, which reaches 0.66 USD/kWh.
Wind-powered water pumps in the Cape Verde islands|Tavares, Nilda; Castellanos, Diego|2014|Off-grid Systems|-/e:system|-/e:system|Performance of 40 wind-powered water pumps over six years. No electricity is supplied to households.
Trust in prepaid meters: interviews with mini-grid customers in Kenya|Kariuki, Wanjiru; Mutiso, Faith|2022|Energy Access Studies|-/e:outcome|-/e:outcome|Interviews with 58 customers of solar mini-grids in Kenya about prepaid meters and trust. The study measures neither cost nor household outcomes.
Income and electricity access in rural Côte d'Ivoire: a difference-in-differences study|Kouassi, Aya; Lindqvist, Karin|2023|Journal of Rural Energy|-/i|-/i|Comparing 44 villages with and without a solar mini-grid in rural Côte d'Ivoire, we find no effect on household income after three years and a 12% rise in non-farm work.
Financing mini-grids: a survey of investors in Europe|Pereira, Ines; Hughes, Rhys|2019|Utilities and Regulation|-/e:place|-/e:place|A survey of 74 European investors about their conditions for financing mini-grids. No project is studied.
Village mini-grids and school results in Ghana|Mensah, Efua; Adjei, Akosua|2021|Energy Access Studies|-/i|-/i|Pass rates in 26 rural schools of Ghana rise by four points after connection to a solar mini-grid, and households report 35 more minutes of evening study.
`.trim().split("\n").map((line, n) => {
  const [title, authors, year, journal, mine, second, abstract] = line.split("|");
  return { title, authors: authors.split("; "), year, journal, mine, second, abstract, doi: `10.5555/krinea.sample.${101 + n}` };
});
/* The same study found twice, once with its DOI (merged at once) and twice under a title that
   differs a little (for a person to check). */
const near = (n, from, to) => ({ ...REFS[n], title: REFS[n].title.replace(from, to), doi: "" });
const FILES = [
  ["scopus_2026-11-12.ris", "Scopus", ris, REFS.slice(0, 14)],
  ["wos_2026-11-12.ris", "Web of Science", ris, [REFS[1], REFS[3], near(5, "mini-grid electricity in rural Rwanda", "electricity from mini-grids in rural Rwanda"), REFS[7], ...REFS.slice(14, 24)]],
  ["pubmed_2026-11-14.nbib", "PubMed", nbib, [REFS[8], REFS[15], near(16, "after a mini-grid", "after connection to a mini-grid"), ...REFS.slice(24)]],
];

function ris(refs) {
  return refs.map((r) => ["TY  - JOUR", ...r.authors.map((a) => `AU  - ${a}`), `TI  - ${r.title}`, `JO  - ${r.journal}`, `PY  - ${r.year}`,
    ...(r.doi ? [`DO  - ${r.doi}`] : []), `AB  - ${r.abstract}`, "ER  - ", ""].join("\n")).join("\n");
}
function nbib(refs) {
  return refs.map((r, n) => [`PMID- ${99000001 + n}`, `TI  - ${r.title}`, ...(r.doi ? [`LID - ${r.doi} [doi]`] : []), `AB  - ${r.abstract}`,
    ...r.authors.map((a) => `FAU - ${a}`), `DP  - ${r.year}`, `JT  - ${r.journal}`, ""].join("\n")).join("\n");
}

/** A paper of one page, enough for the reading pane: a title, the authors, the abstract and the
 *  sections the quotes come from, in the standard fonts of every PDF reader. */
function pdf(r) {
  const x = (s) => s.normalize("NFC").replace(/[^\x20-\x7e\xa0-\xff]/g, "-").replace(/([\\()])/g, "\\$1");
  const out = [];
  let y = 780;
  const put = (text, size, font, lead = 1.4, after = 8) => {
    const max = 495 / (size * (font === "F2" ? 0.5 : 0.445));      // characters in the width of the column
    let line = "";
    const flush = () => { if (line) { out.push(`BT /${font} ${size} Tf 50 ${y.toFixed(1)} Td (${x(line)}) Tj ET`); y -= size * lead; line = ""; } };
    for (const w of text.split(" ")) { if (line && (line + " " + w).length > max) flush(); line = line ? `${line} ${w}` : w; }
    flush();
    y -= after;
  };
  put(`${r.journal}, ${r.year}`, 9, "F1", 1.4, 14);
  put(r.title, 19, "F2", 1.2, 8);
  put(r.authors.map((a) => a.split(", ").reverse().join(" ")).join(", "), 11, "F1", 1.4, 18);
  put("Abstract", 12, "F2", 1.4, 2);
  put(r.abstract, 11, "F1", 1.45, 14);
  put("1. Data and methods", 12, "F2", 1.4, 2);
  put(`Site records were provided by the operators and checked against meter readings. Each system combines solar PV with battery storage. Costs are given in 2018 USD, with a discount rate of 8% over 20 years.`, 11, "F1", 1.45, 14);
  put("2. Results", 12, "F2", 1.4, 2);
  put(r.abstract.split(". ").slice(1).join(". ") || r.abstract, 11, "F1", 1.45, 6);
  put("The load factor explains more than half of the differences between sites. Installed cost per kilowatt explains less than a fifth.", 11, "F1", 1.45, 14);
  put("Funding", 12, "F2", 1.4, 2);
  put("This work was supported by the Fictitious Research Fund. This article is part of a sample review and describes no real study.", 11, "F1", 1.45, 0);
  const stream = Buffer.from(out.join("\n"), "latin1");
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream.toString("latin1")}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>"];
  let body = "%PDF-1.4\n";
  const at = objects.map((o, n) => { const start = body.length; body += `${n + 1} 0 obj\n${o}\nendobj\n`; return start; });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((a) => `${String(a).padStart(10, "0")} 00000 n \n`).join("")}`;
  return Buffer.from(`${body}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, "latin1");
}

/** A person signed in: what a browser would send, with its cookie. */
function client(origin) {
  let cookie = "";
  return async function call(method, path, body, ok = true) {
    const form = body instanceof FormData;
    const r = await fetch(`${origin}/api${path}`, {
      method, body: body === undefined || form ? body : JSON.stringify(body),
      headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}), ...(body === undefined || form ? {} : { "Content-Type": "application/json" }) },
    });
    const set = r.headers.getSetCookie().map((c) => c.split(";")[0]);
    if (set.length) cookie = set.join("; ");
    const text = await r.text();
    if (ok && !r.ok) throw new Error(`${method} ${path}: ${r.status} ${text.slice(0, 300)}`);
    return r.ok ? (text ? JSON.parse(text) : null) : null;
  };
}

/** Signs a person in, and up the first time. */
async function person(origin, who, locale) {
  const call = client(origin);
  const made = await call("POST", "/auth/register", { email: who.email, password: PASSWORD, name: who.name, locale }, false);
  if (!made) await call("POST", "/auth/login", { email: who.email, password: PASSWORD });
  return call;
}

const form = (field, name, type, data, more = {}) => {
  const f = new FormData();
  f.append(field, new Blob([data], { type }), name);
  for (const [k, v] of Object.entries(more)) f.append(k, v);
  return f;
};

async function makeReview(me, second, email, locale, finished) {
  const w = WORDS[locale];
  const { id } = await me("POST", "/reviews", { title: TITLES[locale][finished ? "done" : "open"], question: w.question });
  await me("PATCH", `/reviews/${id}`, {
    settings: { required_reviewers: 2, blind: true },
    criteria: { inclusion: w.inclusion, exclusion: w.exclusion, exclusion_reasons: Object.values(w.reasons),
      highlight_include: ["mini-grid*", "solar", "household*", "cost*", "LCOE"], highlight_exclude: ["protocol", "narrative review", "Europe"] },
    extraction_schema: w.schema.map(([name, label, kind, options, required]) => ({ name, label, kind, options, required, hint: "" })),
  });
  const invited = await me("POST", `/reviews/${id}/invitations`, { email, role: "reviewer" });
  await second("POST", "/reviews/invitations/accept", { token: invited.accept_url.split("/").pop() });
  for (const [name, base, write, refs] of FILES) await me("POST", `/reviews/${id}/imports`, form("files", name, "text/plain", write(refs), { source_db: base }));
  await me("POST", `/reviews/${id}/dedup/run`, {});
  if (finished) for (const c of await me("GET", `/reviews/${id}/dedup/candidates`)) await me("POST", `/reviews/${id}/dedup/candidates/${c.id}/merge`);

  const pool = async (stage) => (await me("GET", `/reviews/${id}/records?stage=${stage}&view=all&limit=200`)).items;
  const sample = (rec) => REFS.find((r) => r.doi === rec.doi) ?? REFS.find((r) => r.title.slice(0, 14) === rec.title.slice(0, 14));
  const decide = async (who, rec, code, stage, more = {}) => {
    const [d, reason] = code.split(":");
    await who("POST", `/reviews/${id}/records/${rec.id}/decision`, { stage, decision: { i: "include", m: "maybe", e: "exclude" }[d], reason: reason ? w.reasons[reason] : "", ...more });
  };

  const records = await pool("ta");
  for (const rec of records) {
    const r = sample(rec);
    const [mine, second_] = [r.mine, r.second].map((code) => (code[0] !== "-" ? code : finished ? code.slice(2) : ""));
    if (mine) await decide(me, rec, mine, "ta");
    // The copy still to be compared has one vote only: the conflict is on the other.
    if (second_ && (finished || rec.doi)) await decide(second, rec, second_, "ta");
    if (finished && (mine !== second_ || mine === "m")) await decide(me, rec, r.mine.includes("e") ? "e:outcome" : "i", "ta", { as_consensus: true });
    if (r.abstract.includes("LCOE")) await me("PATCH", `/reviews/${id}/records/${rec.id}`, { labels: w.labels.cost });
    else if (/^Household|^Kerosene|^Income/.test(r.title)) await me("PATCH", `/reviews/${id}/records/${rec.id}`, { labels: w.labels.home });
  }
  if (!finished) return id;

  // Full text: a paper each, but one that could not be found, then the decisions of both.
  const kept = (await pool("ft")).filter((r) => r.ta_status === "include");
  for (const [n, rec] of kept.entries()) {
    const r = sample(rec);
    if (n === kept.length - 1) { await me("POST", `/reviews/${id}/records/${rec.id}/pdf/not-retrieved`); continue; }
    await me("POST", `/reviews/${id}/records/${rec.id}/pdf`, form("file", "paper.pdf", "application/pdf", pdf(r)));
    const code = /Willingness|Tariffs|Performance ratio/.test(r.title) ? "e:outcome" : "i";
    for (const who of [me, second]) await decide(who, rec, code, "ft");
  }

  // The extractions, saved as a person saves them after checking: a value and its quote per field.
  const included = (await pool("ft")).filter((r) => r.ft_status === "include");
  const sentence = (r, re) => r.abstract.split(/(?<=\.) /).find((s) => re.test(s)) ?? "";
  for (const [n, rec] of included.entries()) {
    const r = sample(rec);
    const shown = r.title === SHOWN_STUDY;
    if (!shown && n > included.length - 4) continue;                // the last ones are still to do
    const place = r.abstract.match(/Kenya|Tanzania|Mali|Ethiopia|Nigeria|Zambia|Benin|Madagascar|Uganda|Mozambique|Burkina Faso|Ghana|Côte d'Ivoire/)?.[0] ?? "";
    const values = {
      country: place, sites: r.abstract.match(/\b\d[\d,]*(?= (?:solar|villages|communities|settlements))/)?.[0]?.replace(",", "") ?? "",
      technology: w.values.technology[/diesel/.test(r.abstract) ? 1 : 0], lcoe: r.abstract.match(/median (?:LCOE|cost)[^.]*? (0\.\d+)/)?.[1] ?? "",
      result: w.values.result, funding: w.values.funding,
    };
    const quotes = shown ? {
      country: "24 solar PV mini-grids operating in rural Kenya between 2015 and 2018",
      sites: "cost and production records of 24 solar PV mini-grids",
      technology: "Each system combines solar PV with battery storage",
      lcoe: "we find a median LCOE of 0.62 USD/kWh, with a range of 0.41 to 1.15 USD/kWh",
      result: "Differences between sites are driven mainly by load factor rather than by installed cost",
      funding: "This work was supported by the Fictitious Research Fund",
    } : {
      country: sentence(r, new RegExp(place)), sites: sentence(r, /\d/), technology: "Each system combines solar PV with battery storage",
      lcoe: sentence(r, /USD/), result: sentence(r, /\d/), funding: "This work was supported by the Fictitious Research Fund",
    };
    await me("PUT", `/reviews/${id}/extraction/${rec.id}`, { values, quotes });
  }
  return id;
}

/** Makes the reviews of one language, in place of those of a former run. */
export async function makeSample(origin, locale) {
  const { me: a, second: b } = PEOPLE[locale];
  const [me, second] = [await person(origin, a, locale), await person(origin, b, locale)];
  for (const r of await me("GET", "/reviews")) if (Object.values(TITLES[locale]).includes(r.title)) await me("DELETE", `/reviews/${r.id}`);
  const done = await makeReview(me, second, b.email, locale, true);
  const open = await makeReview(me, second, b.email, locale, false);
  return { open, done };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const origin = process.argv[2]?.replace(/\/+$/, "");
  if (!origin) { console.error("node scripts/sample.mjs <address of a running copy, for example http://127.0.0.1:3000>"); process.exit(1); }
  for (const locale of ["fr", "en"]) console.log(locale, await makeSample(origin, locale));
}
