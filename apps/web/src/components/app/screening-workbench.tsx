"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowUpDown, Bot, ChevronDown, ChevronLeft, ChevronRight, ExternalLink, FileText, Lightbulb, ListChecks, Search, SlidersHorizontal, UserRound, WifiOff, X } from "lucide-react";
import { api, type ImportRow, type KeywordCounts, type LabelCount, type RecordPage, type StudyRecord } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { dropWaiting, forgetFailed, forgetSaved, onDecided, retryFailed, takeDecision, useDecisions, type Decided } from "@/lib/decision-queue";
import { useErrorText, useErrorToast } from "@/lib/errors";
import { useBackCloses } from "@/lib/use-back-closes";
import { useNarrow } from "@/lib/use-narrow";
import { useStored } from "@/lib/use-stored";
import { attachSwipe, type SwipeDecision, type SwipeHandle } from "@/lib/swipe-card";
import { cn, formatDuration, formatNumber } from "@/lib/utils";
import { Abstract } from "@/components/app/abstract";
import { Authors } from "@/components/app/authors";
import { BulkPdfDialog } from "@/components/app/bulk-pdf-dialog";
import { DecisionFlash, type Flash } from "@/components/app/decision-flash";
import { Highlight } from "@/components/app/highlight";
import { KeywordsCard } from "@/components/app/keywords-card";
import { LearnedCard } from "@/components/app/learned-card";
import { canEdit, canReview, useReview } from "@/components/app/review-context";
import { useAiScreening } from "@/components/app/screening/ai-panel";
import { CriteriaCard, CriteriaText } from "@/components/app/screening/criteria-card";
import { DecisionBar, Votes } from "@/components/app/screening/decision-bar";
import { EndOfList } from "@/components/app/screening/end-of-list";
import { FullText, pdfUrl } from "@/components/app/screening/full-text";
import { ShortcutsDialog, useOneKey } from "@/components/app/screening/help";
import { Queue } from "@/components/app/screening/queue";
import { countOf, isChoice, settlement, SORTS, statusOf, staysWith, viewsOf, withDecision, type Choice, type Stage } from "@/components/app/screening/shared";
import { useDrafts } from "@/components/app/screening/use-drafts";
import { useList, type ListState } from "@/components/app/screening/use-list";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chips } from "@/components/ui/chips";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { LoadError, loadFailed } from "@/components/ui/load-error";
import { Progress, Skeleton } from "@/components/ui/misc";
import { MultiSelect } from "@/components/ui/multi-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetClose, SheetContent, SheetTrigger } from "@/components/ui/sheet";

// A control of the bar above the columns: they share its width up to a size of their own, on
// one row from the lg width up.
const BAR_ITEM = "sm:min-w-36 sm:max-w-52 sm:flex-1";
// The queue is read this many records at a time (GET /records?offset=...).
const PAGE = 200;
// A record that has just taken the place of a decided one cannot be decided before this long (ms):
// the second tap of a double tap, or a key pressed twice, falls on nothing.
const SETTLE_MS = 400;
// The longest time counted for one record, in seconds. Reading a full text takes longer, and often
// happens in another tab: it is counted there too.
const LONGEST: { [k in Stage]: number } = { ta: 300, ft: 3600 };

// What the swipe of the card asks the page, as it is when a pointer comes down or lets go.
type SwipeLive = { can: boolean; leaves: (d: SwipeDecision) => boolean; label: (d: SwipeDecision) => string; send: (d: SwipeDecision) => boolean };
// A decision to take back (D-71). What it had replaced is kept by the server, which puts it back
// with its own date (D-73).
type Last = { decided: Decided; label: string };

const CHIP: { [decision: string]: string } = {
  include: "bg-include-bg text-include", exclude: "bg-exclude-bg text-exclude", maybe: "bg-maybe-bg text-maybe-ink",
};

/** A decision at the top of the card on a phone (D-74), in its colour: whose it is, and which. */
function DecisionChip({ decision, icon, children }: { decision: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span data-chip={decision} className={cn("inline-flex min-h-6 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold leading-tight [&_svg]:size-3.5 [&_svg]:shrink-0", CHIP[decision] ?? "bg-muted")}>
      {icon}<span>{children}</span>
    </span>
  );
}

/** The search of the list. It follows the typing a moment later: each list is read from the whole
 *  review. */
function SearchBox({ value, onChange, className, big }: { value: string; onChange: (text: string) => void; className?: string; big?: boolean }) {
  const t = useTranslations("review.screening");
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) { setSeen(value); setText(value); }
  useEffect(() => {
    if (text === value) return undefined;
    const timer = window.setTimeout(() => onChange(text), 250);
    return () => window.clearTimeout(timer);
  }, [text, value, onChange]);
  return (
    <div className={cn("relative", className)}>
      <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input type="search" aria-label={t("searchLabel")} className={cn("text-ellipsis px-8 [&::-webkit-search-cancel-button]:hidden", big && "h-11 text-base")} placeholder={t("search")} value={text} onChange={(e) => setText(e.target.value)} />
      {text && (
        <button type="button" aria-label={t("clearSearch")} title={t("clearSearch")} onClick={() => { setText(""); onChange(""); }}
                className="absolute right-1 top-1/2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <X className="size-3.5" aria-hidden />
        </button>
      )}
    </div>
  );
}

const samekw = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const webAddress = (url: string) => (/^https?:\/\//i.test(url) ? url : "");

export function ScreeningWorkbench({ stage }: { stage: Stage }) {
  const locale = useLocale();
  const t = useTranslations("review.screening");
  const c = useTranslations("common");
  const tb = useTranslations("review.bulkPdf");
  const { review, refresh } = useReview();
  const { data: me } = useMe();
  const qc = useQueryClient();
  const errorText = useErrorText();
  const onError = useErrorToast();
  const ask = useConfirm();
  const rid = review.id;
  const admin = canEdit(review.my_role);
  const editable = canReview(review.my_role);
  const blind = review.settings.blind && !admin;
  const stats = review.counts.stages[stage];
  const required = review.counts.required_reviewers;
  // On a phone (D-74) the page is the card to decide, without the list: a strip above it to
  // move and to filter, the decision under the thumb, the rest in sheets.
  const narrow = useNarrow();
  const [toolsOpen, setToolsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [criteriaOpen, setCriteriaOpen] = useState(false);
  useBackCloses(filtersOpen, () => setFiltersOpen(false));
  useBackCloses(criteriaOpen, () => setCriteriaOpen(false));

  // ── The list ───────────────────────────────────────────────────────────────────
  const names = useMemo(() => viewsOf(stage, blind), [stage, blind]);
  const { list, change, move, reset, filtered, key: listKey } = useList(rid, stage, names);
  const { offset, current, at } = list;
  // Going back with Previous lands on the last record of the page before.
  const landOnLast = useRef(false);
  const params = new URLSearchParams({
    stage, search: list.search, limit: String(PAGE),
    ...(offset ? { offset: String(offset) } : {}),
    ...(list.sort !== "import" ? { sort: list.sort } : {}),
  });
  (list.views.length ? list.views : ["all"]).forEach((v) => params.append("view", v));
  list.files.forEach((f) => params.append("import_id", f));
  list.labels.forEach((l) => params.append("label", l));
  list.kw.forEach((k) => params.append("kw", k));
  if (list.kw.length > 1) params.set("kw_mode", list.kwMode);
  const qs = params.toString();
  // The list on screen stays (dimmed) while the next one loads.
  const page = useQuery<RecordPage>({ queryKey: ["records", rid, stage, listKey, offset], queryFn: () => api.get(`/reviews/${rid}/records?${qs}`), placeholderData: keepPreviousData });
  // The decisions taken since the list was read (sent or on their way): the records that they take
  // out of it are gone at once, the others show them.
  const queue = useDecisions();
  const mine = (d: Decided) => d.rid === rid && d.stage === stage && (!me || d.by === me.id);
  const waiting = queue.waiting.filter(mine);
  const failed = queue.failed.filter(mine);
  const readAt = page.dataUpdatedAt;
  const items = useMemo(() => {
    const fresh = new Map<number, Decided[]>();
    for (const d of [...queue.saved.filter((s) => readAt <= s.at), ...queue.waiting]) {
      if (d.rid === rid && d.stage === stage) fresh.set(d.id, [...(fresh.get(d.id) ?? []), d]);
    }
    const all = page.data?.items ?? [];
    if (!fresh.size) return all;
    return all.flatMap((r) => {
      let rec = r;
      for (const d of fresh.get(r.id) ?? []) {
        if (!staysWith(list.views, rec, d.decision, d.consensus)) return [];
        rec = withDecision(rec, d, me ?? undefined, stage, required <= 1);
      }
      return [rec];
    });
  }, [page.data, readAt, queue, rid, stage, list.views, me, required]);
  const total = Math.max(0, (page.data?.total ?? 0) - ((page.data?.items.length ?? 0) - items.length));
  const found = items.findIndex((r) => r.id === current);
  const index = found >= 0 ? found : Math.min(at, Math.max(0, items.length - 1));
  const rec: StudyRecord | undefined = items[index];
  const recId = rec?.id;
  const onlyTodo = list.views.length === 1 && list.views[0] === "todo";
  const toPage = useCallback((o: number, last = false) => { landOnLast.current = last; move({ offset: o, current: null, at: 0 }); }, [move]);
  const changeList = useCallback((patch: Partial<ListState>) => { landOnLast.current = false; change(patch); }, [change]);
  const setViews = (views: string[]) => changeList({ views });
  const search = useCallback((text: string) => changeList({ search: text }), [changeList]);
  const togglePick = (k: string) => changeList({ kw: list.kw.some((x) => samekw(x, k)) ? list.kw.filter((x) => !samekw(x, k)) : [...list.kw, k] });
  const resetList = reset;

  // What fills the filters, the keywords and the AI panel waits for the first page of records.
  // Each of these requests reads the whole review on the server, as the list does: sent
  // together, they held up the list, which is what the reviewer came for.
  const listReady = !page.isPending;
  // A search's own keywords and criteria are edited with its file alone in the list.
  const oneFile = list.files.length === 1 ? list.files[0] : "";
  const imports = useQuery<ImportRow[]>({ queryKey: ["imports", rid], queryFn: () => api.get(`/reviews/${rid}/imports`), enabled: listReady });
  const labelList = useQuery<LabelCount[]>({ queryKey: ["labels", rid], queryFn: () => api.get(`/reviews/${rid}/labels`), enabled: listReady });
  const kw = useQuery<KeywordCounts>({
    queryKey: ["keywords", rid, oneFile],
    queryFn: () => api.get(`/reviews/${rid}/keywords${oneFile ? `?import_id=${oneFile}` : ""}`),
    enabled: listReady,
  });

  // ── What is typed for the record ───────────────────────────────────────────────
  const { drafts, write, drop } = useDrafts(rid, stage);
  // An admin who asked to change their own vote on a record whose votes differ.
  const [ownOn, setOwnOn] = useState<number | null>(null);
  const status = rec ? statusOf(rec, stage) : "pending";
  const settled = rec && settlement(rec);
  const votes = (rec?.decisions ?? []).filter((d) => d.reviewer !== "consensus");
  const others = votes.filter((d) => d.reviewer !== me?.id);
  // Where an admin settles the record rather than votes on it (D-77): the votes differ, one of them
  // is a "maybe", which leads nowhere by itself, or it was settled before.
  const toSettle = admin && !!rec && (status === "conflict" || !!settled || (status === "maybe" && others.length > 0));
  const settling = toSettle && ownOn !== recId;
  const reasons = review.criteria.exclusion_reasons;
  // The words typed for the team's decision are not those of one's own.
  const draftKey = rec ? `${rec.id}${settling ? "!" : ""}` : "";
  const draft = drafts[draftKey] ?? {};
  // The reason starts from the decision there is, else from a suggestion.
  const given = settling ? settled : rec?.my_decision;
  const suggested = (rec?.ai?.decision === "exclude" && rec.ai.reason) || (rec?.learned?.decision === "exclude" && rec.learned.reason) || "";
  const voted = votes.find((d) => d.decision === "exclude" && d.reason)?.reason ?? "";
  const fields = {
    reason: draft.reason ?? given?.reason ?? (settling ? voted : suggested),
    note: draft.note ?? given?.note ?? "",
    labels: (rec && drafts[String(rec.id)]?.labels) ?? rec?.labels ?? "",
  };
  const onField = (patch: { reason?: string; note?: string; labels?: string }) => {
    if (!rec) return;
    if (patch.labels !== undefined) write(String(rec.id), { labels: patch.labels });
    else write(draftKey, patch);
  };
  // The labels belong to the record, not to the decision: they are saved once typed.
  const putLabels = useMutation({
    mutationFn: ({ id, labels }: { id: number; labels: string }) => api.patch<StudyRecord>(`/reviews/${rid}/records/${id}`, { labels }),
    onSuccess: (r, { id, labels }) => {
      qc.setQueriesData<RecordPage>({ queryKey: ["records", rid, stage] }, (p) => (p?.items ? { ...p, items: p.items.map((x) => (x.id === id ? { ...x, labels: r.labels } : x)) } : p));
      if (drafts[String(id)]?.labels === undefined || drafts[String(id)]?.labels === labels) drop(String(id), "labels");
      qc.invalidateQueries({ queryKey: ["labels", rid] });
    },
    onError,
  });
  const saveLabels = () => { if (rec && fields.labels.trim() !== (rec.labels ?? "").trim()) putLabels.mutate({ id: rec.id, labels: fields.labels.trim() }); };

  // ── Moving through the list ────────────────────────────────────────────────────
  // A decision taken back: its record shows once a list read since has it again.
  const back = useRef<{ id: number; key: string; at: number } | null>(null);
  useEffect(() => {
    if (page.isPlaceholderData || !page.data) return;
    const b = back.current;
    if (b) {
      if (b.key === listKey && page.dataUpdatedAt <= b.at) return;
      back.current = null;
      if (b.key === listKey && items.some((r) => r.id === b.id)) { move({ current: b.id }); return; }
    }
    if (!items.length) {                     // a page emptied by decisions: back to the one before
      if (offset > 0 && !page.isFetching) toPage(Math.max(0, offset - PAGE), true);
      return;
    }
    if (items.some((r) => r.id === current)) return;
    const next = landOnLast.current ? items.length - 1 : Math.min(at, items.length - 1);
    landOnLast.current = false;
    move({ current: items[next].id, at: next });
  }, [items, current, at, offset, listKey, page.isPlaceholderData, page.data, page.dataUpdatedAt, page.isFetching, move, toPage]);

  // The record that follows is read from its top: the window comes back to it when it was
  // scrolled further down (a long abstract, a PDF, the buttons on a phone).
  const articleRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const toTop = useCallback(() => {
    const el = articleRef.current;
    const covered = stripRef.current?.getBoundingClientRect().bottom ?? 56;
    if (el && el.getBoundingClientRect().top < covered) el.scrollIntoView({ block: "start" });
  }, []);
  const show = (i: number) => move({ current: items[i].id, at: i });
  // Next and Previous go on to the next or previous page at the ends of the one loaded.
  const goto = (delta: number) => {
    if (!items.length) return;
    const i = index + delta;
    if (i >= items.length && offset + items.length < total) toPage(offset + PAGE);
    else if (i < 0 && offset > 0) toPage(Math.max(0, offset - PAGE), true);
    else show(Math.min(items.length - 1, Math.max(0, i)));
    toTop();
  };

  // ── Deciding ───────────────────────────────────────────────────────────────────
  // The time spent on the record. A title and abstract are read here: the time the page is hidden
  // (a phone in a pocket) does not count.
  const openedAt = useRef(0);
  const arrivedAt = useRef(-SETTLE_MS);
  const decidedJustNow = useRef(false);
  useEffect(() => {
    openedAt.current = Date.now();
    if (decidedJustNow.current) { arrivedAt.current = performance.now(); decidedJustNow.current = false; }
  }, [recId]);
  useEffect(() => {
    if (stage !== "ta") return undefined;
    let hiddenAt = 0;
    const onChange = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt) { openedAt.current += Date.now() - hiddenAt; hiddenAt = 0; }
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [stage]);

  // The sheet a reviewer drags or swipes to decide (D-68) and the decision bar under it.
  const sheetRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const swipe = useRef<SwipeHandle | null>(null);
  const swipeLive = useRef<SwipeLive | null>(null);
  // The decision just recorded, shown for a moment (D-67); the last one stays in the bar, to be
  // taken back until the next (D-71).
  const [flash, setFlash] = useState<Flash | null>(null);
  const [last, setLast] = useState<Last | null>(null);
  const clearFlash = useCallback(() => setFlash(null), []);
  const [asking, setAsking] = useState(false);
  const [askedFor, setAskedFor] = useState(recId);
  if (askedFor !== recId) { setAskedFor(recId); setAsking(false); }
  const wordOf = useCallback((d: { decision: string; consensus: boolean }) =>
    t(d.consensus && d.decision !== "maybe" ? `decided.settled_${d.decision}` as "decided.settled_include" : `decided.${d.decision}` as "decided.include"), [t]);

  // A decision taken back while it was on its way: it is undone as soon as it has arrived.
  const backOnArrival = useRef<number | null>(null);
  const undoOnArrival = useRef<(d: Decided) => void>(() => undefined);
  useEffect(() => onDecided((said) => {
    const d = said.decided;
    if (d.rid !== rid || d.stage !== stage) return;
    const wanted = backOnArrival.current === d.key;
    if (wanted) backOnArrival.current = null;
    if (said.kind === "saved" && wanted) undoOnArrival.current(d);
    else if (said.kind === "saved") {
      if (!said.more) setLast({ decided: d, label: wordOf(d) });
      setFlash({ n: d.key, decision: d.decision, label: wordOf(d), title: d.title || t("untitled") });
    } else {
      // Refused: the record comes back with what had been typed for it, and the bar says why.
      write(`${d.id}${d.consensus ? "!" : ""}`, { reason: d.reason, note: d.note });
      setLast(null);
      if (d.list === listKey) move({ offset: d.offset, current: d.id });
    }
  }), [rid, stage, listKey, t, wordOf, write, move]);

  // Takes back the last decision (D-71): the server puts back what it had replaced, with its date
  // and its time spent, or clears it when there was nothing (D-73). The list is then read again,
  // from the page the record stood on, and the record shows once it is there.
  const undo = useMutation({
    mutationFn: (d: Decided) => api.post<StudyRecord>(`/reviews/${rid}/records/${d.id}/decision/undo?stage=${stage}${d.consensus ? "&consensus=true" : ""}`),
    onSuccess: (r, d) => {
      back.current = { id: d.id, key: d.list, at: Date.now() };
      forgetSaved(rid, stage, d.id);
      write(`${d.id}${d.consensus ? "!" : ""}`, { reason: d.reason, note: d.note });
      if (d.list === listKey && offset !== d.offset) move({ offset: d.offset });
      setLast(null);
      setFlash({ n: -d.key, decision: "undone", label: t("decided.undone"), title: r.title || t("untitled") });
      refresh();
    },
    onError,
  });
  const undoing = undo.isPending;
  useEffect(() => { undoOnArrival.current = (d) => undo.mutate(d); });
  // While the network is away, the last decision taken is still here: taking it back drops it.
  const newest = waiting.length ? waiting[waiting.length - 1] : null;
  const held = queue.held ? newest : null;
  const takeBack = () => {
    if (newest && !dropWaiting(newest.key)) backOnArrival.current = newest.key;
    else if (newest) {
      write(`${newest.id}${newest.consensus ? "!" : ""}`, { reason: newest.reason, note: newest.note });
      if (newest.list === listKey) move({ offset: newest.offset, current: newest.id });
    } else if (last && !undoing) undo.mutate(last.decided);
  };

  // Every way of deciding goes through here: the buttons, the keys, a suggestion accepted, the card
  // dragged or swiped (D-68). The card goes the way of the decision (right include, left exclude,
  // up maybe) unless it was swiped there already: it flies off when the record leaves the list,
  // and leans that way and comes back when it stays. The next record comes at once, and the
  // decision is sent behind it (D-75).
  const send = (decision: Choice, how: { swiped?: boolean; reason?: string } = {}): boolean => {
    if (!rec || !me || !editable || undoing) return false;
    if (performance.now() - arrivedAt.current < SETTLE_MS) return false;
    if (settling && decision === "maybe") { toast.info(t("settle.choose")); return false; }
    const why = decision === "exclude" ? how.reason ?? fields.reason : "";
    // PRISMA counts the full texts excluded by reason: without one, it is asked for (D-39 keeps the
    // choice to give none).
    if (stage === "ft" && decision === "exclude" && !why && how.reason === undefined) { setAsking(true); return false; }
    const leaves = !staysWith(list.views, rec, decision, settling);
    if (!how.swiped) swipe.current?.throwCard(decision, leaves);
    saveLabels();
    takeDecision({
      by: me.id, rid, stage, id: rec.id, title: rec.title, decision, consensus: settling, reason: why, note: fields.note.trim(),
      seconds: Math.min(LONGEST[stage], Math.max(0, (Date.now() - openedAt.current) / 1000)), list: listKey, offset,
    });
    drop(draftKey, "reason", "note");
    setAsking(false);
    setLast(null);
    setOwnOn(null);
    if (leaves) {
      decidedJustNow.current = true;
      move({ current: items[index + 1]?.id ?? items[index - 1]?.id ?? null, at: index });
      toTop();
    } else arrivedAt.current = performance.now();
    return true;
  };
  const clearDecision = useMutation({
    mutationFn: ({ id, consensus }: { id: number; consensus: boolean }) => api.delete(`/reviews/${rid}/records/${id}/decision?stage=${stage}${consensus ? "&consensus=true" : ""}`),
    onSuccess: (_r, { id }) => { forgetSaved(rid, stage, id); setLast(null); refresh(); },
    onError,
  });
  useEffect(() => {
    swipeLive.current = {
      can: !!rec && editable && !undoing, leaves: (d) => !rec || !staysWith(list.views, rec, d, settling),
      label: (d) => c(`decision.${d}` as "decision.include"),
      send: (d) => send(d, { swiped: true }),
    };
  });
  const hasRecord = !!rec;
  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet || !editable) return undefined;
    const handle = attachSwipe(sheet, {
      label: (d) => swipeLive.current?.label(d) ?? "",
      canDrag: () => swipeLive.current?.can ?? false,
      leaves: (d) => swipeLive.current?.leaves(d) ?? true,
      // The sheet shows between the header of the application (on a phone, the strip under it)
      // and the decision bar, where that bar holds to the bottom of the window.
      band: () => ({
        top: (stripRef.current ?? document.querySelector("header"))?.getBoundingClientRect().bottom ?? 0,
        bottom: barRef.current?.getBoundingClientRect().top ?? window.innerHeight,
      }),
      onDecide: (d) => swipeLive.current?.send(d) ?? false,
    });
    swipe.current = handle;
    return () => { handle.destroy(); swipe.current = null; };
  }, [hasRecord, editable]);
  // The sheet hidden behind a card thrown away shows again with the record that follows. A
  // record that changes under a drag drops it: the card held showed the one before.
  useEffect(() => { swipe.current?.reveal(); }, [recId]);

  // ── The panels ─────────────────────────────────────────────────────────────────
  const ai = useAiScreening({ review, stage, list, currentId: recId, enabled: editable && listReady });
  // A new PDF changes the viewer's address, so the browser shows it instead of the old one.
  const [pdfVersion, setPdfVersion] = useState(0);
  const pdfChanged = () => { setPdfVersion((v) => v + 1); refresh(); };
  const pdfUpload = useMutation({
    mutationFn: async ({ id, file }: { id: number; file: File }) => { const f = new FormData(); f.append("file", file); return api.upload<StudyRecord>(`/reviews/${rid}/records/${id}/pdf`, f); },
    onSuccess: pdfChanged, onError,
  });
  const pdfFetch = useMutation({ mutationFn: (id: number) => api.post<StudyRecord>(`/reviews/${rid}/records/${id}/pdf/fetch`), onSuccess: pdfChanged, onError });
  const pdfRemove = useMutation({ mutationFn: (id: number) => api.delete<StudyRecord>(`/reviews/${rid}/records/${id}/pdf`), onSuccess: pdfChanged, onError });
  // Flagged not retrievable, a report leaves "To screen" and "No PDF" (D-46): on to the next one.
  const notRetrieved = useMutation({ mutationFn: (id: number) => api.post<StudyRecord>(`/reviews/${rid}/records/${id}/pdf/not-retrieved`), onSuccess: () => refresh(), onError });
  const [inPdf, setInPdf] = useState(false);
  const [abstractOpen, setAbstractOpen] = useStored<"yes" | "no">("ft-abstract", "no");
  const [swipeSeen, setSwipeSeen] = useStored<"yes" | "no">("swipe-hint", "no");
  const [oneKey] = useOneKey();

  // ── The keyboard ───────────────────────────────────────────────────────────────
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)) return;
      // In a sheet, a dialog, a menu or a list of choices, the keys are its own.
      if (target?.closest?.('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [role="combobox"]')) return;
      const k = (e.key ?? "").toLowerCase();
      const command = e.metaKey || e.ctrlKey;
      // Z, alone or with Ctrl or Cmd, takes back the last decision (D-71), also when it was that of
      // the last record of the list and none is left on screen.
      if (k === "z" && !e.altKey && !e.shiftKey && (command || oneKey === "on")) {
        if (!e.repeat && (last || newest)) { takeBack(); e.preventDefault(); }
        return;
      }
      if (command || e.altKey) return;
      if (e.key === "ArrowRight") goto(1);
      else if (e.key === "ArrowLeft") goto(-1);
      else if (oneKey === "off") return;
      else if (k === "?") setHelpOpen(true);
      else if (k === "j") goto(1);
      else if (k === "k") goto(-1);
      else if (!rec) return;
      else if (k === "p" && rec.has_pdf) window.open(pdfUrl(rid, rec.id), "_blank");
      else if (!editable) return;
      // A key held down decides once: its repeats would decide the records that follow.
      else if (k === "i" || k === "m" || k === "e") { if (!e.repeat) send(k === "i" ? "include" : k === "m" ? "maybe" : "exclude"); }
      else if (/^[1-9]$/.test(k) && reasons[Number(k) - 1]) { if (!e.repeat) send("exclude", { reason: reasons[Number(k) - 1] }); }
      else if (k === "a" && rec.ai && isChoice(rec.ai.decision) && !rec.my_decision) { if (!e.repeat) send(rec.ai.decision, rec.ai.reason ? { reason: rec.ai.reason } : {}); }
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ── The page ───────────────────────────────────────────────────────────────────
  // The review's keywords, plus those of every search (imported file) that found this record.
  // The text typed in the search box is marked too, in the list and in the record (D-64).
  const { inc, exc } = useMemo(() => {
    const own = (rec?.found_in ?? []).map((i) => review.criteria.search_keywords?.[i]).filter((x) => !!x);
    return {
      inc: Array.from(new Set([...review.criteria.highlight_include, ...own.flatMap((x) => x.include)])),
      exc: Array.from(new Set([...review.criteria.highlight_exclude, ...own.flatMap((x) => x.exclude)])),
    };
  }, [rec?.found_in, review.criteria]);
  const fileLabel = imports.data?.find((i) => i.id === oneFile)?.filename;
  const word = (d: string) => c(`decision.${d}` as "decision.include");
  // What the team made of a record is a state ("Included"), where a vote is an action ("Include").
  const statusWord = (d: string) => (d === "include" || d === "exclude" ? t(`decided.${d}`) : word(d));
  const viewName = (v: string) => t(`views.${v}` as "views.todo");
  const viewOptions = names.map((v) => ({ value: v, label: viewName(v), count: countOf(v, stage, review.counts, me?.id) }));
  const fileOptions = (imports.data ?? []).map((i) => ({ value: i.id, label: `${i.filename}${i.source_db ? ` · ${i.source_db}` : ""}` }));
  const labelOptions = (labelList.data ?? []).map((l) => ({ value: l.label, label: l.label, count: l.n }));
  const place1 = offset + index + 1;
  const percent = stats.pool ? Math.round((stats.my_done / stats.pool) * 100) : 0;
  const progressText = [
    t("progress", { done: stats.my_done, total: stats.pool }), stats.my_seconds > 0 && t("timeSpent", { t: formatDuration(stats.my_seconds, locale) }),
    stats.not_retrieved ? t("progressNotRetrieved", { n: stats.not_retrieved }) : "",
  ].filter(Boolean).join(" · ");
  // The keywords the list is filtered by: at the head of the list, or in the filters on a phone.
  const pickedKeywords = !!list.kw.length && (
    <div className="rounded-lg border border-border bg-muted/40 p-2 text-xs">
      <p className="text-muted-foreground">{t("kwFilterTitle")}</p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {list.kw.map((k) => (
          <li key={k} className="inline-flex max-w-full items-center gap-1 rounded-md bg-brand-50 pl-1.5 text-brand-800">
            <span className="truncate">{k}</span>
            <button type="button" aria-label={t("kwRemove", { keyword: k })} title={t("kwRemove", { keyword: k })} onClick={() => togglePick(k)}
                    className="inline-flex size-6 items-center justify-center rounded-md hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-9"><X className="size-3" aria-hidden /></button>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {list.kw.length > 1 ? (
          <div role="group" aria-label={t("kwModeLabel")} className="inline-flex rounded-md border border-border bg-card p-0.5">
            {(["all", "any"] as const).map((m) => (
              <button key={m} type="button" aria-pressed={list.kwMode === m} onClick={() => changeList({ kwMode: m })}
                      className={cn("min-h-6 rounded px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-9", list.kwMode === m ? "bg-brand-600 text-white" : "text-muted-foreground hover:text-foreground")}>
                {t(m === "all" ? "kwModeAll" : "kwModeAny")}
              </button>
            ))}
          </div>
        ) : <span className="text-muted-foreground">{t("kwFilterMore")}</span>}
        <button type="button" onClick={() => changeList({ kw: [], search: "" })} className="min-h-6 rounded font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t("showAll")}</button>
      </div>
    </div>
  );
  const sortSelect = (className?: string) => (
    <Select value={list.sort} onValueChange={(v: string) => changeList({ sort: v })}>
      <SelectTrigger aria-label={t("sortLabel")} title={t("sortLabel")} className={cn("justify-start gap-2 [&>span]:block [&>span]:flex-1 [&>span]:truncate [&>span]:text-left", className)}>
        <ArrowUpDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden /><SelectValue />
      </SelectTrigger>
      <SelectContent>{SORTS[stage].map((s) => <SelectItem key={s} value={s}>{t(`sort.${s}` as "sort.import")}</SelectItem>)}</SelectContent>
    </Select>
  );
  const criteriaButton = (className?: string) => (
    <Sheet open={criteriaOpen} onOpenChange={setCriteriaOpen}>
      <SheetTrigger asChild><Button variant="outline" className={className}><ListChecks aria-hidden /><span className="@max-[20rem]:sr-only">{t("criteria.short")}</span></Button></SheetTrigger>
      <SheetContent title={t("criteria.title")} closeLabel={c("close")}><CriteriaText review={review} /></SheetContent>
    </Sheet>
  );
  const keywords = (
    <KeywordsCard review={review} counts={kw.data} editable={admin} picked={list.kw} onPick={togglePick} onChanged={refresh}
                  search={oneFile && fileLabel ? { importId: oneFile, label: fileLabel } : undefined} />
  );
  const panels = (
    <>
      {/* The PDFs of many studies at once, each sent to the study it belongs to (D-55). */}
      {editable && stage === "ft" && (
        <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="pdfs-title">
          <h2 id="pdfs-title" className="flex items-center gap-2 text-[0.8125rem] font-semibold"><FileText className="size-3.5 text-muted-foreground" aria-hidden />{tb("cardTitle")}</h2>
          <p className="mt-2 text-xs leading-snug text-muted-foreground">{tb("cardText")}</p>
          <BulkPdfDialog reviewId={rid} className="mt-3 w-full" onDone={pdfChanged} />
        </section>
      )}
      {editable && stage === "ta" && <LearnedCard reviewId={rid} onReady={() => changeList({ sort: "learned" })} />}
      {editable && ai.card}
    </>
  );
  // How many filters hold besides the views, whose names are on the button of the filters.
  const nFilters = [list.files.length, list.labels.length, list.kw.length, list.search.trim().length].filter(Boolean).length;
  // What a decision on its way, or one the server refused, has to say: in the bar, which is always
  // on screen, or in place of the record when none is left.
  const notice = (held || failed.length > 0) && (
    <div className="space-y-2 text-sm">
      {held && (
        <p role="status" className="flex items-start gap-2 rounded-md bg-maybe-bg px-3 py-2 text-maybe-ink">
          <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden />{t(queue.held === "session" ? "waitingSession" : "waitingNetwork", { n: waiting.length })}
        </p>
      )}
      {failed.map((f) => (
        <div key={f.key} role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-exclude-bg px-3 py-2">
          <p className="min-w-0 flex-1 basis-60 break-words"><b className="font-semibold text-exclude">{t("notSaved", { decision: word(f.decision), title: f.title || t("untitled") })}</b> {errorText(f.error)}</p>
          <Button size="sm" variant="outline" onClick={() => retryFailed(f)}>{c("loadError.retry")}</Button>
          <Button size="sm" variant="ghost" onClick={() => forgetFailed(f.key)}>{t("notSavedDrop")}</Button>
        </div>
      ))}
    </div>
  );
  const link = rec && (rec.doi
    ? { href: `https://doi.org/${rec.doi}`, text: `doi:${rec.doi}` }
    : webAddress(rec.url) ? { href: rec.url, text: t("openArticle") }
    : rec.title ? { href: `https://scholar.google.com/scholar?q=${encodeURIComponent(rec.title)}`, text: t("findTitle") } : null);
  const articleLink = link && (
    <a data-doi="" href={link.href} target="_blank" rel="noreferrer"
       className={cn("inline-flex max-w-full items-center gap-1 rounded text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", narrow ? "-my-1 min-h-10 text-sm" : "min-h-6 text-xs")}>
      <span className="min-w-0 truncate">{link.text}</span><ExternalLink aria-hidden className="size-3.5 shrink-0" />
    </a>
  );
  const abstract = rec && (rec.abstract
    ? <Abstract text={rec.abstract} include={inc} exclude={exc} search={list.search} />
    : <p data-swipe-text="" className="max-w-[66ch] text-[0.9375rem] text-muted-foreground">{t("noAbstract")}</p>);
  const failedToLoad = loadFailed(page);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)_260px] xl:gap-5 2xl:grid-cols-[320px_minmax(0,1fr)_300px]">
      {ask.dialog}
      <ShortcutsDialog open={helpOpen} onOpenChange={setHelpOpen} stage={stage} />
      <DecisionFlash flash={flash} onDone={clearFlash}
                     undo={last && flash?.n === last.decided.key ? { label: t("undo"), hint: t("undoHint"), busy: undoing, run: takeBack } : undefined} />
      {/* The record that has taken the place of the one decided, for who does not see it come. */}
      <p role="status" className="sr-only">{rec ? t("nowShown", { title: rec.title || t("untitled"), n: place1, total }) : ""}</p>
      {/* The views, the filters and the search of the list, then its order at the far end, in a
          bar above the columns: the list keeps the height of its column for the records. */}
      {!narrow && (
        <div className="flex flex-wrap items-center gap-2 lg:col-span-full">
          <a href="#record" className="sr-only rounded-md bg-card px-3 py-2 text-sm font-medium focus:not-sr-only focus:outline-none focus:ring-2 focus:ring-ring">{t("skipToRecord")}</a>
          <MultiSelect className={BAR_ITEM} ariaLabel={t("viewFilter")} allLabel={t("views.all")} value={list.views} options={viewOptions} onChange={setViews} />
          {fileOptions.length > 1 && <MultiSelect className={BAR_ITEM} ariaLabel={t("fileFilter")} allLabel={t("allFiles")} value={list.files} options={fileOptions} onChange={(files) => changeList({ files })} />}
          {!!labelOptions.length && <MultiSelect className={BAR_ITEM} ariaLabel={t("labelFilter")} allLabel={t("allLabels")} value={list.labels} options={labelOptions} onChange={(labels) => changeList({ labels })} />}
          <SearchBox value={list.search} onChange={search} className="w-full sm:min-w-44 sm:max-w-80 sm:flex-[1.6]" />
          {sortSelect("sm:min-w-40 sm:max-w-60 sm:flex-1 lg:ml-auto")}
          {criteriaButton("xl:hidden")}
        </div>
      )}
      {/* On a phone (D-74): a strip that stays under the header, with how far one is on its edge, to
          go from a record to the next without deciding, to read the criteria and to open the
          filters. The message of a decision shows over the strip, never over the card. */}
      {narrow && (
        <div ref={stripRef} className="sticky top-14 z-20 -mx-4 -mb-1 -mt-3 bg-background px-3 sm:-mx-6 sm:px-5">
          <div className="@container flex min-h-12 flex-wrap items-center justify-between gap-x-2">
            <div className="flex items-center text-sm tabular-nums text-muted-foreground">
              <Button size="icon" variant="ghost" className="size-11" aria-label={c("previous")} onClick={() => goto(-1)} disabled={offset + index <= 0}><ChevronLeft aria-hidden /></Button>
              <span className={cn("whitespace-nowrap", page.isPlaceholderData && "opacity-60")}>{items.length ? `${place1} / ${total || items.length}` : "0"}</span>
              <Button size="icon" variant="ghost" className="size-11" aria-label={c("next")} onClick={() => goto(1)} disabled={offset + index >= total - 1}><ChevronRight aria-hidden /></Button>
            </div>
            <div className="flex min-w-0 items-center gap-2">
              {criteriaButton("min-h-11 shrink-0 rounded-full px-3 text-[0.8125rem]")}
              <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
                <SheetTrigger asChild>
                  <Button variant="outline" className="min-h-11 min-w-0 rounded-full px-3 text-[0.8125rem]">
                    <SlidersHorizontal aria-hidden /><span className="sr-only">{t("filters")}: </span><span className="min-w-0 truncate">{list.views.length ? list.views.map(viewName).join(", ") : t("views.all")}</span>
                    {nFilters > 0 && <span className="shrink-0 rounded-full bg-brand-600 px-1.5 text-xs font-semibold tabular-nums leading-[1.125rem] text-white">{nFilters}</span>}
                  </Button>
                </SheetTrigger>
                <SheetContent title={t("filters")} closeLabel={c("close")}
                              footer={(
                                <>
                                  <Button variant="ghost" className="h-11" onClick={resetList}>{t("filtersReset")}</Button>
                                  <SheetClose asChild><Button className="h-11 min-w-0 flex-1">{t("filtersShow", { n: total })}</Button></SheetClose>
                                </>
                              )}>
                  <div className="space-y-5">
                    <SearchBox big value={list.search} onChange={search} />
                    {pickedKeywords}
                    <Chips label={t("viewFilter")} allLabel={t("views.all")} options={viewOptions} value={list.views} onChange={setViews} />
                    {fileOptions.length > 1 && <Chips label={t("fileFilter")} allLabel={t("allFiles")} options={fileOptions} value={list.files} onChange={(files) => changeList({ files })} />}
                    {!!labelOptions.length && <Chips label={t("labelFilter")} allLabel={t("allLabels")} options={labelOptions} value={list.labels} onChange={(labels) => changeList({ labels })} />}
                    <div>
                      <p className="mb-2 text-xs font-medium text-muted-foreground">{t("sortLabel")}</p>
                      {sortSelect("h-11")}
                    </div>
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>
          <Progress className="h-[3px] rounded-none bg-ink-200" value={percent} aria-label={progressText} />
        </div>
      )}
      {!narrow && (
        <Queue items={items} total={total} offset={offset} pageSize={PAGE} currentId={recId} index={index} search={list.search}
               stale={page.isPlaceholderData} loading={page.isLoading} empty={failedToLoad ? "" : onlyTodo && !filtered && stats.pool > 0 ? t("listDone") : t("empty")}
               drafted={(id) => !!drafts[String(id)]?.note?.trim()}
               onOpen={(i) => { show(i); toTop(); }} onPage={toPage} onStep={goto}
               head={(
                 <>
                   {pickedKeywords}
                   <Progress value={percent} aria-label={progressText} />
                   <p className="text-xs text-muted-foreground">{progressText}</p>
                 </>
               )} />
      )}

      {/* The record to read and to decide. */}
      <section id="record" tabIndex={-1} className="min-w-0 space-y-4 outline-none">
        {!rec && notice}
        {!rec && failedToLoad ? (
          <LoadError query={page} title={t("loadError")} />
        ) : !rec && (page.isLoading || page.isPlaceholderData || (page.isFetching && total > 0)) ? (
          <div className="rounded-lg border border-border bg-card p-6" role="status" aria-label={c("loading")}><Skeleton className="h-6 w-3/4" /><Skeleton className="mt-3 h-4 w-1/2" /><Skeleton className="mt-6 h-40" /></div>
        ) : !rec ? (
          <EndOfList review={review} stage={stage} blind={blind} done={onlyTodo && !filtered} onViews={(views) => { resetList(); setViews(views); }} onReset={resetList} />
        ) : (
          // As tall as the window at least: the bar at its foot is at the same place for every
          // record, whatever the length of its abstract.
          <article ref={articleRef} className={cn("flex flex-col rounded-lg border border-border bg-card",
                                                  narrow ? "min-h-[calc(100dvh-10.5rem-env(safe-area-inset-bottom))] scroll-mt-[6.75rem]" : "min-h-[calc(100dvh-5.5rem)] scroll-mt-[4.5rem]")}>
            {/* The sheet of the record: what a reviewer drags or swipes to decide (D-68), by
                anything but its text and its controls, or by the grip at its top, which takes
                every direction on a touch screen. The decision bar stays outside it. */}
            <div ref={sheetRef} data-swipe={editable ? "" : undefined} className="flex flex-1 flex-col rounded-t-lg bg-card">
              {editable && (
                <div data-swipe-grip="" aria-hidden title={t("swipeHint")} className="group flex h-5 shrink-0 items-center justify-center">
                  <span className="h-1 w-12 rounded-full bg-ink-300 transition-colors group-hover:bg-ink-400" />
                </div>
              )}
              {/* Keyed by the record: the one that takes the place of another settles in (D-67). */}
              <div key={rec.id} className={cn("record-enter", narrow ? "px-4 pb-4" : "px-6 pb-5", !editable && "pt-5")}>
                {/* On a phone, without the list and its marks, the card says what was decided or
                    is suggested for the record before anything else (D-74). As in the list, the
                    learned suggestion goes once you have decided. */}
                {((narrow && (rec.ai || rec.learned)) || rec.my_decision || status !== "pending") && (
                  <div data-suggestions="" className="mb-2 flex flex-wrap items-center gap-1.5">
                    {status !== "pending" && (status !== rec.my_decision?.decision || (!blind && required > 1)) && <StatusBadge status={status} label={blind || required <= 1 ? statusWord(status) : t("teamStatus", { status: statusWord(status) })} />}
                    {rec.my_decision && <DecisionChip decision={rec.my_decision.decision} icon={<UserRound aria-hidden />}>{t("myDecisionChip", { decision: word(rec.my_decision.decision) })}</DecisionChip>}
                    {rec.my_decision && editable && !settling && (
                      <Button variant="link" size="xs" className="h-auto min-h-6 px-1 text-muted-foreground" onClick={() => clearDecision.mutate({ id: rec.id, consensus: false })} disabled={clearDecision.isPending}>{t("clearDecision")}</Button>
                    )}
                    {narrow && rec.ai && <DecisionChip decision={rec.ai.decision} icon={<Bot aria-hidden />}>{t("aiChip", { decision: word(rec.ai.decision), n: Math.round(rec.ai.confidence * 100) })}</DecisionChip>}
                    {narrow && rec.learned && !rec.my_decision && <DecisionChip decision={rec.learned.decision} icon={<Lightbulb aria-hidden />}>{t("learnedChip", { decision: word(rec.learned.decision) })}</DecisionChip>}
                  </div>
                )}
                <h2 ref={titleRef} tabIndex={-1} className={cn("font-display font-semibold outline-none", narrow ? "text-[1.0625rem] leading-[1.3]" : "text-xl leading-[1.35]")}>
                  {rec.title ? <Highlight text={rec.title} include={inc} exclude={exc} search={list.search} /> : <span className="text-muted-foreground">{t("untitled")}</span>}
                </h2>
                <Authors authors={rec.authors} search={list.search} shown={narrow ? 2 : 4} className={cn("mt-1", narrow && "text-[0.8125rem]")} />
                {/* The year and the sources on a line of text, with the way to the article: above the
                    abstract, where the decision bar never hides it. */}
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                  <span className="min-w-0 break-words">{[rec.year, rec.journal, rec.source_db].filter(Boolean).join(" · ")}</span>
                  {articleLink}
                </div>
                {stage === "ft" ? (
                  // The paper is what is read at this stage: its abstract is one line, until asked for.
                  <div className="mt-2">
                    <button type="button" aria-expanded={abstractOpen === "yes"} aria-controls="abstract" onClick={() => setAbstractOpen(abstractOpen === "yes" ? "no" : "yes")}
                            className="-ml-1 inline-flex min-h-8 items-center gap-1 rounded px-1 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11">
                      <ChevronDown className={cn("size-4 transition-transform", abstractOpen === "yes" && "rotate-180")} aria-hidden />{t("abstract")}
                    </button>
                    <div id="abstract" hidden={abstractOpen !== "yes"} className="mt-1">{abstract}</div>
                  </div>
                ) : <div className="mt-4">{abstract}</div>}
                {rec.keywords && (stage === "ta" || abstractOpen === "yes") && <p className="mt-4 max-w-[80ch] text-xs text-muted-foreground"><span className="font-medium">{t("authorKeywords")}</span> <Highlight text={rec.keywords} search={list.search} /></p>}
                {rec.ai && (
                  <div className="mt-4 flex max-w-[80ch] flex-wrap items-start gap-x-3 gap-y-2 rounded-lg border border-conflict/20 bg-conflict-bg/60 p-3 text-sm">
                    <Bot className="mt-0.5 size-4 shrink-0 text-conflict" aria-hidden />
                    <div className="min-w-0 flex-1 basis-3/4 sm:basis-0">
                      <p><span className="font-medium text-conflict">{t("aiSuggests")}</span> <b>{word(rec.ai.decision)}</b> <span className="text-muted-foreground">({t("confidence", { n: Math.round(rec.ai.confidence * 100) })})</span>{rec.ai.reason && <span className="text-muted-foreground"> · {rec.ai.reason}</span>}</p>
                      <p className="mt-0.5 text-muted-foreground">{rec.ai.rationale}</p>
                    </div>
                    {editable && !rec.my_decision && isChoice(rec.ai.decision) && (
                      <Button size="sm" variant="outline" className="shrink-0" onClick={() => send(rec.ai!.decision as Choice, rec.ai!.reason ? { reason: rec.ai!.reason } : {})}>{t("acceptAi")}</Button>
                    )}
                  </div>
                )}
                {/* Your suggestion learned from your own decisions (D-54), beside the AI's. */}
                {rec.learned && !narrow && (
                  <div className={cn("flex max-w-[80ch] items-start gap-3 rounded-lg border border-brand-200 bg-brand-50/60 p-3 text-sm", rec.ai ? "mt-2" : "mt-4")}>
                    <Lightbulb className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
                    <p className="min-w-0"><span className="font-medium text-brand-700">{t("learnedSuggests")}</span> <b>{word(rec.learned.decision)}</b> <span className="text-muted-foreground">({t("learnedScore", { n: Math.round(rec.learned.score * 100) })})</span>{rec.learned.reason && <span className="text-muted-foreground"> · {rec.learned.reason}</span>}</p>
                  </div>
                )}
                {others.length > 0 && !settling && <div className="mt-4"><Votes votes={votes} me={me?.id} /></div>}
                {!!rec.hidden_decisions && <p className="mt-4 text-xs text-muted-foreground">{t(blind ? "hiddenForever" : "hiddenVotes", { n: rec.hidden_decisions })}</p>}
              </div>
              {stage === "ft" && (
                <FullText key={`pdf-${rec.id}`} rec={rec} src={pdfUrl(rid, rec.id, pdfVersion)} editable={editable} onFocusChange={setInPdf}
                          busy={{ upload: pdfUpload.isPending, fetch: pdfFetch.isPending, remove: pdfRemove.isPending, flag: notRetrieved.isPending }}
                          onUpload={(file) => pdfUpload.mutate({ id: rec.id, file })} onFetch={() => pdfFetch.mutate(rec.id)} onNotRetrieved={() => notRetrieved.mutate(rec.id)}
                          onRemove={() => ask.open({ title: t("removePdfTitle"), description: t("removePdfConfirm"), action: t("removePdf"), destructive: true, onConfirm: () => pdfRemove.mutateAsync(rec.id).catch(() => undefined) })} />
              )}
            </div>
            {editable && (
              <DecisionBar barRef={barRef} narrow={narrow} current={settling ? settled?.decision : rec.my_decision?.decision} onDecide={(d) => send(d)}
                           settle={settling ? {
                             votes, settled, me: me?.id, onOwn: rec.my_decision ? () => setOwnOn(rec.id) : undefined,
                             onClear: () => clearDecision.mutate({ id: rec.id, consensus: true }),
                           } : null}
                           onBackToSettle={toSettle && !settling ? () => setOwnOn(null) : undefined}
                           reasons={reasons} fields={fields} onField={onField} onLabelsDone={saveLabels} onReasonDone={() => titleRef.current?.focus({ preventScroll: true })}
                           asking={asking} onAnswer={(reason) => send("exclude", { reason })} onStopAsking={() => setAsking(false)}
                           undo={held ? { label: wordOf(held), busy: false, run: takeBack } : last ? { label: last.label, busy: undoing, run: takeBack } : null}
                           onHelp={() => setHelpOpen(true)} notice={notice}
                           hint={narrow && swipeSeen === "no" ? (
                             <p className="flex items-center gap-3 rounded-md bg-brand-50 py-1 pl-3 pr-1 text-[0.8125rem] leading-snug text-brand-900 [@media(max-height:30rem)]:hidden">
                               <span className="min-w-0 flex-1">{t("swipeFirst")}</span><Button size="sm" variant="ghost" className="shrink-0" onClick={() => setSwipeSeen("yes")}>{t("gotIt")}</Button>
                             </p>
                           ) : inPdf && !narrow ? <p className="text-xs text-muted-foreground">{t("pdfHasKeys")}</p> : undefined} />
            )}
          </article>
        )}
        {/* The highlight keywords, under the record they mark and across the width of the
            column: at the end of the rail they sat far below it. */}
        {!narrow && keywords}
      </section>

      {/* Rail: the criteria, then what suggests. Without the room for a third column it is folded
          under the record: always there, so that a run goes on and says when it ends (D-74). */}
      <aside aria-label={t("tools")} className={cn(narrow ? "rounded-lg border border-border bg-card" : "max-xl:rounded-lg max-xl:border max-xl:border-border max-xl:bg-card lg:col-start-2 xl:col-start-auto")}>
        <button type="button" aria-expanded={toolsOpen} aria-controls="screening-tools" onClick={() => setToolsOpen((o) => !o)}
                className="flex h-12 w-full items-center gap-2 rounded-lg px-4 text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:hidden">
          <span className="min-w-0 flex-1 truncate">{ai.title || t("tools")}</span>
          <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", toolsOpen && "rotate-180")} aria-hidden />
        </button>
        {/* The same elements at every width: a window made narrower, or a tablet turned, keeps
            what was typed in the panels and the PDFs being matched in their dialog. */}
        <div id="screening-tools" className={cn("space-y-4 max-xl:border-t max-xl:border-border max-xl:p-3", !toolsOpen && "max-xl:hidden")}>
          <div className="max-xl:hidden"><CriteriaCard review={review} /></div>
          {narrow && <p className="px-1 text-xs text-muted-foreground">{progressText}{stats.my_left > 0 && ` · ${t("left", { n: formatNumber(stats.my_left, locale) })}`}</p>}
          {narrow && keywords}
          {panels}
        </div>
      </aside>
    </div>
  );
}
