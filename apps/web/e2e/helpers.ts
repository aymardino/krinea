/**
 * What every screening test starts from: a user of its own, signed in in the browser, and a
 * review of its own with four references imported, in the order of the file.
 */
import { expect, type APIRequest, type APIRequestContext, type Page } from "@playwright/test";
import fr from "../messages/fr.json";

// The tests read the French interface: in the standalone build the pages of the default locale
// (English, served without a prefix) answer "/" with a redirect to "/" (see D-72). The words
// come from the messages file, so a change of wording does not break a test.
const sc = fr.review.screening;
export const L = {
  decided: sc.decided,
  undo: sc.undo,
  note: sc.addNote,
  button: fr.common.decision,
  stamp: fr.common.decision,
  previous: fr.common.previous,
  next: fr.common.next,
  filters: sc.filters,
  views: sc.views,
  details: sc.details,
  detailsDone: sc.detailsDone,
  tabs: fr.review.tabs,
  sc,
};

// A decision is not taken within 0.4 s of the one before: the reference that has just come on
// screen was not read (a double press).
export const breathe = (page: Page) => page.waitForTimeout(450);

export const TITLES = [
  "Solar mini-grids in rural Kenya",
  "Hybrid mini-grid sizing for a village in Nigeria",
  "Grid extension policy in Europe",
  "Levelised cost of electricity of mini-grids in Tanzania",
] as const;

const RIS = TITLES.map((title, i) => [
  "TY  - JOUR",
  `AU  - Author${i + 1}, A.`,
  `TI  - ${title}`,
  `PY  - ${2018 + i}`,
  `AB  - Abstract of the reference number ${i + 1}. It runs over a few sentences so that the sheet has some text to read and to swipe across.`,
  "ER  - ",
  "",
].join("\n")).join("\n");

export type Seeded = { rid: number; ids: number[]; email: string };

/** Signs a new user up (the session cookie lands in the page's context), creates a review and
 *  imports the four references. */
export async function seed(page: Page): Promise<Seeded> {
  const api = page.request;
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.org`;
  const reg = await api.post("/api/auth/register", { data: { email, password: "password123", name: "E2E" } });
  expect(reg.ok(), await reg.text()).toBeTruthy();
  const created = await api.post("/api/reviews", { data: { title: "Screening e2e", question: "Do mini-grids pay off?" } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const rid = (await created.json()).id as number;
  const imported = await api.post(`/api/reviews/${rid}/imports`, {
    multipart: { files: { name: "refs.ris", mimeType: "text/plain", buffer: Buffer.from(RIS) }, source_db: "Scopus" },
  });
  expect(imported.ok(), await imported.text()).toBeTruthy();
  const ids = (await records(api, rid)).map((r) => r.id);
  expect(ids).toHaveLength(TITLES.length);
  return { rid, ids, email };
}

/** Another person on the review, in a session of their own beside that of the page: the review then
 *  asks for two decisions on each reference. */
export async function colleague(page: Page, playwright: { request: APIRequest }, rid: number, blind = true): Promise<APIRequestContext> {
  const own = page.request;
  const settings = await own.patch(`/api/reviews/${rid}`, { data: { settings: { required_reviewers: 2, blind } } });
  expect(settings.ok(), await settings.text()).toBeTruthy();
  const other = await playwright.request.newContext({ baseURL: new URL(page.url()).origin });
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.org`;
  const reg = await other.post("/api/auth/register", { data: { email, password: "password123", name: "Nadia" } });
  expect(reg.ok(), await reg.text()).toBeTruthy();
  const invited = await own.post(`/api/reviews/${rid}/invitations`, { data: { email, role: "reviewer" } });
  expect(invited.ok(), await invited.text()).toBeTruthy();
  const token = ((await invited.json()).accept_url as string).split("/").pop();
  const joined = await other.post("/api/reviews/invitations/accept", { data: { token } });
  expect(joined.ok(), await joined.text()).toBeTruthy();
  return other;
}

/** A decision sent straight to the server. */
export async function decide(api: APIRequestContext, rid: number, id: number, decision: string, more: { stage?: string; reason?: string; note?: string } = {}) {
  const r = await api.post(`/api/reviews/${rid}/records/${id}/decision`, { data: { stage: "ta", decision, ...more } });
  expect(r.ok(), await r.text()).toBeTruthy();
}

type Rec = { id: number; title: string; my_decision: { decision: string; reason: string; note: string } | null };

/** Every reference of the review, in the order of the file, with the user's decision. */
export async function records(api: APIRequestContext, rid: number): Promise<Rec[]> {
  const r = await api.get(`/api/reviews/${rid}/records?stage=ta&view=all&limit=200`);
  expect(r.ok(), await r.text()).toBeTruthy();
  return (await r.json()).items as Rec[];
}

/** The user's decision on one reference, as the server has it ("" for none). */
export async function decisionOf(api: APIRequestContext, rid: number, id: number): Promise<string> {
  const rec = (await records(api, rid)).find((r) => r.id === id);
  return rec?.my_decision?.decision ?? "";
}

/** Opens title/abstract screening and waits for the first reference. */
export async function openScreening(page: Page, rid: number): Promise<void> {
  await page.goto(`/fr/app/reviews/${rid}/screening`);
  await expect(onScreen(page)).toHaveText(TITLES[0]);
}

/** The title of the reference in the reading pane. The flying copy of a card (D-68) lives in
 *  a layer of its own outside the article, so it never matches. */
export const onScreen = (page: Page) => page.locator("article h2");

/** The message that follows a decision (D-67). */
export const flash = (page: Page) => page.locator(".decision-flash");
