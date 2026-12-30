"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowUpDown, Bot, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, ExternalLink, FileText, Lightbulb, Pencil, Search, SlidersHorizontal, Tag, Upload, UserRound, X, XCircle } from "lucide-react";
import { api, ApiError, type ImportRow, type Job, type KeywordCounts, type LabelCount, type StudyRecord, type RecordPage } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { cn, formatDuration } from "@/lib/utils";
import { canEdit, canReview, useReview } from "@/components/app/review-context";
import { Highlight } from "@/components/app/highlight";
import { DecisionFlash, type Flash } from "@/components/app/decision-flash";
import { AiCard, AiRunSummary, aiErrorKind, DEFAULT_PROVIDER, type AiRunResult } from "@/components/app/ai-card";
import { JobProgress } from "@/components/app/job-progress";
import { isLive, useJob } from "@/lib/use-job";
import { followTop } from "@/lib/follow-top";
import { useNarrow } from "@/lib/use-narrow";
import { attachSwipe, type SwipeDecision, type SwipeHandle } from "@/lib/swipe-card";
import { KeywordsCard } from "@/components/app/keywords-card";
import { LearnedCard } from "@/components/app/learned-card";
import { BulkPdfDialog } from "@/components/app/bulk-pdf-dialog";
import { OpenAccessDialog, OpenAccessNote } from "@/components/app/open-access-dialog";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Chips } from "@/components/ui/chips";
import { Sheet, SheetClose, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MultiSelect } from "@/components/ui/multi-select";
import { EmptyState, Kbd, Progress } from "@/components/ui/misc";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

type Stage = "ta" | "ft";
const VIEWS: { [k in Stage]: string[] } = {
  ta: ["todo", "mine_include", "mine_maybe", "mine_exclude", "conflict", "include", "exclude", "all"],
  ft: ["todo", "mine_include", "mine_maybe", "mine_exclude", "conflict", "include", "exclude", "no_pdf", "not_retrieved", "all"],
};
// Orders of the queue (GET /records?sort=...); "import" is the order of the imported files.
// Title/abstract screening also follows your suggestions learned from your decisions (D-54).
const BASE_SORTS = ["import", "title", "title_desc", "year_desc", "year", "author", "journal", "ai", "ai_exclude"];
const SORTS: { [k in Stage]: string[] } = { ta: [...BASE_SORTS, "learned", "learned_exclude"], ft: BASE_SORTS };
// A control of the bar above the columns: they share its width up to a size of their own, on
// one row from the lg width up.
const BAR_ITEM = "sm:min-w-36 sm:max-w-52 sm:flex-1";
// The "No reason" choice of the exclusion reason (a select item cannot have an empty value).
const NO_REASON = "__none__";
// The queue is read this many records at a time (GET /records?offset=...).
const PAGE = 200;
// How many records an AI run takes (D-40, D-43): any number from the record on screen, at most
// AI_ALL (AI_MAX_RUN in the API). A full text is a long prompt, so a full-text run starts at
// one record. A run bigger than AI_CONFIRM asks first, as each record is a call billed to the
// key used.
const AI_DEFAULT_COUNT: { [k in Stage]: number } = { ta: 50, ft: 1 };
const AI_ALL = 20000;
const AI_CONFIRM = 500;
// Longest instructions typed for an AI run (AI_INSTRUCTIONS_MAX in krinea_core).
const AI_NOTE_MAX = 4000;
// The decisions a card is thrown or swiped to (D-68).
const isSwipeDecision = (d: string): d is SwipeDecision => d === "include" || d === "maybe" || d === "exclude";
// What the swipe of the card asks the page, as it is when a pointer comes down or lets go.
type SwipeLive = { can: boolean; leaves: boolean; label: (d: SwipeDecision) => string; send: (d: SwipeDecision) => boolean };
// What takes a decision back (D-71): the record and whether the decision was a consensus, the
// list and the page it stood on, and the reason and the note typed for it. What the decision
// had replaced is kept by the server, which puts it back with its own date (D-73).
type Undo = { id: number; consensus: boolean; key: string; offset: number; reason: string; note: string };

const CHIP: { [decision: string]: string } = {
  include: "bg-include-bg text-include", exclude: "bg-exclude-bg text-exclude",
  maybe: "bg-maybe-bg text-maybe-ink",
};

/** A decision at the top of the card on a phone (D-74), in its colour: whose it is, and which. */
function DecisionChip({ decision, icon, children }: { decision: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span data-chip={decision} className={cn("inline-flex min-h-7 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold leading-tight [&_svg]:size-3.5 [&_svg]:shrink-0", CHIP[decision] ?? "bg-muted")}>
      {icon}<span>{children}</span>
    </span>
  );
}

export function ScreeningWorkbench({ stage }: { stage: Stage }) {
  const t = useTranslations("review.screening");
  const c = useTranslations("common");
  const tb = useTranslations("review.bulkPdf");
  const to = useTranslations("review.openAccess");
  const { review, refresh } = useReview();
  const { data: me } = useMe();
  const qc = useQueryClient();
  const rid = review.id;
  // On a phone (D-74) the page is the card to decide, without the list: a strip above it to
  // move and to filter, the decision under the thumb, the rest in sheets.
  const narrow = useNarrow();
  const [toolsOpen, setToolsOpen] = useState(false);
  // Views, files and labels can be picked several at once (none: no filter); a record shows
  // when it matches any view, any file and any label picked.
  const [views, setViews] = useState<string[]>(["todo"]);
  const [search, setSearch] = useState("");
  const [fileIds, setFileIds] = useState<string[]>([]);
  const [labelFilter, setLabelFilter] = useState<string[]>([]);
  const [sort, setSort] = useState("import");
  // Keywords clicked in the rail: the queue shows the records that mention all of them (or any).
  const [kwFilter, setKwFilter] = useState<string[]>([]);
  const [kwMode, setKwMode] = useState<"all" | "any">("all");
  const [current, setCurrent] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [labels, setLabels] = useState("");
  const [aiCount, setAiCount] = useState(String(AI_DEFAULT_COUNT[stage]));
  const [aiRedo, setAiRedo] = useState(false);
  // The decision just recorded, shown for a moment (D-67) with the way to take it back (D-71).
  const [flash, setFlash] = useState<(Flash & { undo?: Undo }) | null>(null);
  const clearFlash = useCallback(() => setFlash(null), []);
  // What the reviewer tells the AI for the next run only (D-66), on top of the question and
  // the criteria of the review: sent with the run, emptied once it has started, kept nowhere.
  const [aiNote, setAiNote] = useState("");
  // The queue is read PAGE records at a time, from the first page again whenever the list
  // changes; `last` lands on the last record of the page reached (going back with Previous).
  const listKey = JSON.stringify([views, search, fileIds, labelFilter, sort, kwFilter, kwMode]);
  const [paging, setPaging] = useState({ key: "", offset: 0, last: false });
  const offset = paging.key === listKey ? paging.offset : 0;
  const landOnLast = paging.key === listKey && paging.last;
  const openedAt = useRef<number>(Date.now());
  const onError = (e: unknown) => toast.error(e instanceof ApiError && e.status === 402 ? t("aiNeedKey") : e instanceof ApiError ? e.message : c("error"));

  const params = new URLSearchParams({
    stage, search, limit: String(PAGE),
    ...(offset ? { offset: String(offset) } : {}),
    ...(sort !== "import" ? { sort } : {}),
  });
  const viewList = views.length ? views : ["all"];
  viewList.forEach((v) => params.append("view", v));
  fileIds.forEach((f) => params.append("import_id", f));
  labelFilter.forEach((l) => params.append("label", l));
  kwFilter.forEach((k) => params.append("kw", k));
  if (kwFilter.length > 1) params.set("kw_mode", kwMode);
  const qs = params.toString();
  // The list on screen stays (dimmed) while the next one loads.
  const page = useQuery<RecordPage>({ queryKey: ["records", rid, stage, views, search, fileIds, labelFilter, kwFilter, kwMode, sort, offset], queryFn: () => api.get(`/reviews/${rid}/records?${qs}`), placeholderData: keepPreviousData });
  const samekw = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const togglePick = (k: string) => {
    setKwFilter((f) => (f.some((x) => samekw(x, k)) ? f.filter((x) => !samekw(x, k)) : [...f, k]));
    setCurrent(null);
  };
  const showAll = () => { setKwFilter([]); setSearch(""); setCurrent(null); };
  // A search's own keywords and criteria are edited with its file alone in the list.
  const oneFile = fileIds.length === 1 ? fileIds[0] : "";
  const onlyTodo = views.length === 1 && views[0] === "todo";
  // Whether a record decided or flagged here leaves the list: every view picked drops it.
  const leavesList = (dropping: string[]) => views.length > 0 && views.every((v) => dropping.includes(v));
  // What fills the filters, the keywords and the AI panel waits for the first page of records.
  // Each of these requests reads the whole review on the server, as the list does: sent
  // together, they held up the list, which is what the reviewer came for.
  const listReady = !page.isPending;
  const imports = useQuery<ImportRow[]>({ queryKey: ["imports", rid], queryFn: () => api.get(`/reviews/${rid}/imports`), enabled: listReady });
  const labelList = useQuery<LabelCount[]>({ queryKey: ["labels", rid], queryFn: () => api.get(`/reviews/${rid}/labels`), enabled: listReady });
  const kw = useQuery<KeywordCounts>({
    queryKey: ["keywords", rid, oneFile],
    queryFn: () => api.get(`/reviews/${rid}/keywords${oneFile ? `?import_id=${oneFile}` : ""}`),
    enabled: listReady,
  });
  const items = useMemo(() => page.data?.items ?? [], [page.data]);
  const total = page.data?.total ?? 0;
  const index = Math.max(0, items.findIndex((r) => r.id === current));
  const rec: StudyRecord | undefined = items[index] ?? items[0];
  const pageTo = useCallback((o: number, last = false) => { setPaging({ key: listKey, offset: o, last }); setCurrent(null); }, [listKey]);
  // A decision taken back (D-71). `back` is the record to show again once the list has been
  // read after `at`, the time its decision was taken back; `typed` is what its reviewer had
  // typed for it, which comes back with it.
  const back = useRef<{ id: number; key: string; at: number; reason: string; note: string } | null>(null);
  const typed = useRef<{ id: number; reason: string; note: string } | null>(null);

  useEffect(() => {
    if (page.isPlaceholderData || !page.data) return;
    const b = back.current;
    if (b) {
      // The list from before the decision was taken back: the record is not in it yet.
      if (b.key === listKey && page.dataUpdatedAt <= b.at) return;
      back.current = null;
      if (b.key === listKey && items.some((r) => r.id === b.id)) {
        typed.current = { id: b.id, reason: b.reason, note: b.note };
        setCurrent(b.id);
        return;
      }
    }
    if (!items.length) {                     // a page emptied by decisions: back to the one before
      if (offset > 0) setPaging({ key: listKey, offset: Math.max(0, offset - PAGE), last: false });
      return;
    }
    if (current === null || !items.some((r) => r.id === current)) {
      setCurrent(landOnLast ? items[items.length - 1].id : items[0].id);
      if (landOnLast) setPaging((p) => ({ ...p, last: false }));
    }
  }, [items, current, landOnLast, offset, listKey, page.isPlaceholderData, page.data, page.dataUpdatedAt]);
  useEffect(() => {
    openedAt.current = Date.now();
    setNote(rec?.my_decision?.note ?? "");
    setLabels(rec?.labels ?? "");
  }, [rec?.id, rec?.my_decision, rec?.labels]);
  // The exclusion reason starts from your decision, else from the AI's suggestion, else from
  // the one learned from your decisions, also when a suggestion arrives while the record is
  // open (without touching the note or the timer).
  useEffect(() => {
    const learnedReason = rec?.learned && rec.learned.decision === "exclude" ? rec.learned.reason : "";
    setReason(rec?.my_decision?.reason ?? (rec?.ai?.reason || learnedReason || ""));
  }, [rec?.id, rec?.my_decision, rec?.ai, rec?.learned]);
  // The record of a decision taken back shows with the reason and the note typed for it (D-71).
  // This comes after the two effects above, which have just filled both from the record.
  useEffect(() => {
    const kept = typed.current;
    if (!kept || kept.id !== rec?.id) return;
    typed.current = null;
    setReason(kept.reason);
    setNote(kept.note);
  }, [rec?.id, rec?.my_decision]);

  const stageStats = review.counts.stages[stage];
  const required = review.counts.required_reviewers;
  const editable = canReview(review.my_role);
  const admin = canEdit(review.my_role);

  // The record that follows is read from its top: the window comes back to it when it was
  // scrolled further down (a long abstract, a PDF, the buttons on a phone).
  const articleRef = useRef<HTMLElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const toTop = useCallback(() => {
    const el = articleRef.current;
    const covered = stripRef.current?.getBoundingClientRect().bottom ?? 56;
    if (el && el.getBoundingClientRect().top < covered) el.scrollIntoView({ block: "start" });
  }, []);

  // Next and Previous go on to the next or previous page at the ends of the one loaded.
  const goto = useCallback((delta: number) => {
    if (!items.length) return;
    const i = index + delta;
    if (i >= items.length && offset + items.length < total) pageTo(offset + PAGE);
    else if (i < 0 && offset > 0) pageTo(Math.max(0, offset - PAGE), true);
    else setCurrent(items[Math.min(items.length - 1, Math.max(0, i))].id);
  }, [items, index, offset, total, pageTo]);

  // The record on screen: its frame, the sheet a reviewer drags or swipes to decide (D-68)
  // and the decision bar under it. `away` is set while the card of the record on screen is
  // out of the window: the time of the list it was thrown from.
  const sheetRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const swipe = useRef<SwipeHandle | null>(null);
  const swipeLive = useRef<SwipeLive | null>(null);
  const away = useRef<number | null>(null);
  const decide = useMutation({
    mutationFn: ({ id, decision, consensus }: { id: number; decision: string; consensus?: boolean; undo: Undo }) =>
      api.post<StudyRecord>(`/reviews/${rid}/records/${id}/decision`, {
        stage, decision, reason: decision === "exclude" ? reason : "", note,
        seconds: Math.min(3600, (Date.now() - openedAt.current) / 1000), as_consensus: !!consensus,
      }),
    onSuccess: (r, vars) => {
      setFlash({ n: Date.now(), decision: vars.decision, label: t(`decided.${vars.decision}` as "decided.include"), title: r.title || t("untitled"), undo: vars.undo });
      if (labels !== (rec?.labels ?? "")) api.patch(`/reviews/${rid}/records/${vars.id}`, { labels }).then(() => qc.invalidateQueries({ queryKey: ["labels", rid] })).catch(() => undefined);
      const next = items[index + 1]?.id ?? items[index - 1]?.id ?? null;
      if (leavesList(["todo", "conflict"])) {
        setCurrent(next);
        if (next !== null) toTop();
      }
      // refresh() asks again for the review and for everything under its records, once: a
      // second invalidation here restarted each of those requests, and the server answered
      // the list twice for one decision.
      refresh();
    },
    onError,
  });
  const clear = useMutation({ mutationFn: (id: number) => api.delete(`/reviews/${rid}/records/${id}/decision?stage=${stage}`), onSuccess: () => refresh(), onError });
  // Takes back the decision whose message shows (D-71): the server puts back what it had
  // replaced, with its date and its time spent, or clears it when there was nothing (D-73).
  // The list is then read again, from the page the record stood on, and the record shows
  // once it is there.
  const undo = useMutation({
    mutationFn: (u: Undo) =>
      api.post<StudyRecord>(`/reviews/${rid}/records/${u.id}/decision/undo?stage=${stage}${u.consensus ? "&consensus=true" : ""}`),
    onSuccess: (r, u) => {
      back.current = { id: u.id, key: u.key, at: Date.now(), reason: u.reason, note: u.note };
      if (u.key === listKey) setPaging({ key: listKey, offset: u.offset, last: false });
      setFlash({ n: Date.now(), decision: "undone", label: t("decided.undone"), title: r.title || t("untitled") });
      refresh();
    },
    onError,
  });
  const undoing = undo.isPending;
  const takeBack = () => { if (flash?.undo && !undoing) undo.mutate(flash.undo); };
  // Every way of deciding goes through here, one decision at a time: the buttons, the keys, a
  // suggestion accepted, the card dragged or swiped (D-68). The card goes the way of the
  // decision (right include, left exclude, up maybe) unless it was swiped there already: it
  // flies off when the record leaves the list, and leans that way and comes back when it stays.
  // Nothing is decided while a decision is being taken back (D-71).
  const sending = decide.isPending;
  const decided = decide.isSuccess;
  const listAt = page.dataUpdatedAt;
  const leavesOnDecision = leavesList(["todo", "conflict"]);
  const send = (decision: string, how?: { consensus?: boolean; swiped?: boolean }): boolean => {
    if (!rec || !editable || sending || undoing) return false;
    away.current = leavesOnDecision ? listAt : null;
    if (!how?.swiped && isSwipeDecision(decision)) swipe.current?.throwCard(decision, leavesOnDecision);
    decide.mutate({
      id: rec.id, decision, consensus: how?.consensus,
      undo: { id: rec.id, consensus: !!how?.consensus, key: listKey, offset, reason, note },
    });
    return true;
  };
  useEffect(() => {
    swipeLive.current = {
      can: !!rec && editable && !sending && !undoing, leaves: leavesOnDecision,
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
      leaves: () => swipeLive.current?.leaves ?? true,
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
  useEffect(() => {
    away.current = null;
    swipe.current?.reveal();
  }, [rec?.id]);
  // With the same record still on screen, the sheet shows again when the decision was refused.
  // Decided, the last record of a list waits hidden for the list to be read again, rather
  // than show once more before it leaves.
  useEffect(() => {
    const gone = away.current;
    if (sending || gone === null || (decided && gone === listAt)) return;
    away.current = null;
    swipe.current?.reveal();
  }, [sending, decided, listAt]);
  // AI suggestions run in the background. Each one shows as soon as it is saved (below); the
  // end of the run is announced here, and how it went stays in the AI panel.
  const aiJob = useJob(rid, ["ai_screen"], (job) => {
    const r = job.result as AiRunResult;
    const ok = Number(r.ok ?? 0);
    const kind = aiErrorKind(job);
    if (job.status === "failed") toast.error(t("aiFailed"), { description: job.error });
    else if (!kind && r.total === 0) toast.info(t("aiNothing"));
    else if (!kind) toast.success(t("aiDone", { ok }));
    else if (ok > 0) toast.warning(t("aiPartial", { ok, failed: Number(r.failed ?? 0) }), { description: t("aiSeePanel") });
    else toast.error(t("aiNone"), { description: t("aiSeePanel") });
    qc.invalidateQueries({ queryKey: ["records", rid] });
  });
  // The AI follows the list as shown (views, files, labels, keywords, search and order), from the
  // record on screen round to the top, and takes the records without your decision and (unless
  // redone) without a suggestion, as many as typed (1 = the record on screen, if it has neither).
  // The server reads them from the whole list, not only from the page loaded here (D-40).
  const aiLimit = Math.min(AI_ALL, Math.max(1, Math.floor(Number(aiCount)) || 1));
  const aiList = {
    stage, redo: aiRedo,
    queue: { view: viewList, search, sort, label: labelFilter, import_id: fileIds, kw: kwFilter, kw_mode: kwMode },
  };
  const aiRun = useMutation({
    mutationFn: () => api.post<Job>(`/reviews/${rid}/ai/screen`, { ...aiList, limit: aiLimit, start_id: rec?.id ?? null, instructions: aiNote.trim() }),
    onSuccess: (job) => { setAiNote(""); aiJob.follow(job); },
    onError,
  });
  const aiRunning = aiRun.isPending || aiJob.running;
  // How many records of the list a run can take; asked again whenever the list or the
  // decisions change (its key starts like the list's), but not while a run goes on, nor at
  // each digit typed in the number (the next run takes the smaller of the two).
  const aiPreview = useQuery<{ available: number; next: number; no_pdf?: number }>({
    queryKey: ["records", rid, "ai-preview", JSON.stringify(aiList)],
    queryFn: () => api.post(`/reviews/${rid}/ai/screen/preview`, { ...aiList, limit: AI_ALL }),
    enabled: editable && !aiRunning && listReady,
  });
  const aiAvailable = aiPreview.data?.available ?? 0;
  const aiNext = Math.min(aiAvailable, aiLimit);
  // In full-text screening the records without a PDF are left out (D-44), and the panel says so.
  const aiNoPdf = aiPreview.data?.no_pdf ? t("aiNoPdf", { n: aiPreview.data.no_pdf }) : "";
  const aiNothing = aiNoPdf || t(aiRedo ? "aiNothingRedo" : "aiNothing");
  const runAi = () => {
    if (!aiNext) toast.info(aiNothing);
    else if (aiNext <= AI_CONFIRM || window.confirm(t("aiConfirm", { n: aiNext }))) aiRun.mutate();
  };
  const aiHint = !aiPreview.data ? undefined
    : aiAvailable ? [t(aiRedo ? "aiScopeRedo" : "aiScope", { n: aiAvailable, k: aiNext }), aiNoPdf].filter(Boolean).join(" ")
    : aiNothing;
  // While a run goes on, the queue is fetched again each time it saves one more suggestion
  // (a fetch already under way is let finish rather than restarted).
  const aiProgress = (aiJob.job?.result ?? {}) as AiRunResult;
  const aiSaved = Number(aiProgress.ok ?? 0);
  useEffect(() => {
    if (aiSaved > 0) qc.invalidateQueries({ queryKey: ["records", rid] }, { cancelRefetch: false });
  }, [aiSaved, qc, rid]);
  // How your last run on this stage went (runs from before the stage was recorded count for both).
  const lastAiRun = aiJob.jobs.find((j) => j.kind === "ai_screen" && !isLive(j) && !!me && j.user_id === me.id
    && ((j.result as { stage?: string }).stage ?? stage) === stage);
  // A new PDF changes the viewer's address, so the browser shows it instead of the old one.
  const [pdfVersion, setPdfVersion] = useState(0);
  const pdfChanged = () => { setPdfVersion((v) => v + 1); qc.invalidateQueries({ queryKey: ["records", rid] }); };
  const pdfUpload = useMutation({
    mutationFn: async ({ id, file }: { id: number; file: File }) => { const f = new FormData(); f.append("file", file); return api.upload<StudyRecord>(`/reviews/${rid}/records/${id}/pdf`, f); },
    onSuccess: pdfChanged, onError,
  });
  const pdfFetch = useMutation({ mutationFn: (id: number) => api.post<StudyRecord>(`/reviews/${rid}/records/${id}/pdf/fetch`),
    onSuccess: (r) => { pdfChanged(); if (!r.has_pdf) toast.info(to(r.open_access?.outcome === "blocked" ? "blockedToast" : "note.none")); }, onError });
  const pdfRemove = useMutation({ mutationFn: (id: number) => api.delete<StudyRecord>(`/reviews/${rid}/records/${id}/pdf`), onSuccess: () => { setPdfVersion((v) => v + 1); refresh(); }, onError });
  // Flagged not retrievable, a report leaves "To screen" and "No PDF" (D-46): go on to the next.
  const notRetrieved = useMutation({
    mutationFn: (id: number) => api.post<StudyRecord>(`/reviews/${rid}/records/${id}/pdf/not-retrieved`),
    onSuccess: (r) => {
      if (r.pdf_status === "not_retrieved" && leavesList(["todo", "no_pdf"])) setCurrent(items[index + 1]?.id ?? items[index - 1]?.id ?? null);
      refresh();
    },
    onError,
  });

  // Keyboard shortcuts
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(tag)) return;
      // In a sheet, a dialog or a menu, the keys are its own: the record behind is out of reach.
      if ((e.target as HTMLElement)?.closest?.('[role="dialog"], [role="menu"], [role="listbox"]')) return;
      const k = (e.key ?? "").toLowerCase();
      // Z, alone or with Ctrl or Cmd, takes back the decision whose message still shows (D-71),
      // also when it was the last record of the list and none is left on screen.
      if (k === "z" && !e.altKey && !e.shiftKey) {
        if (flash?.undo && !e.repeat) { takeBack(); e.preventDefault(); }
        return;
      }
      if (e.metaKey || e.ctrlKey || !rec || !editable) return;
      // A key held down decides once: its repeats would decide the records that follow.
      if (k === "i" || k === "m" || k === "e") { if (!e.repeat) send(k === "i" ? "include" : k === "m" ? "maybe" : "exclude"); }
      else if (e.key === "ArrowRight" || k === "j") goto(1);
      else if (e.key === "ArrowLeft" || k === "k") goto(-1);
      else if (k === "p" && rec.has_pdf) window.open(api.url(`/reviews/${rid}/records/${rec.id}/pdf`), "_blank");
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rec, editable, send, goto, rid, flash, takeBack]);

  // The review's keywords, plus those of every search (imported file) that found this record.
  // The text typed in the search box is marked too, in the list and in the record (D-64).
  const ownSets = (rec?.found_in ?? []).map((i) => review.criteria.search_keywords?.[i]).filter((x) => !!x);
  const inc = Array.from(new Set([...review.criteria.highlight_include, ...ownSets.flatMap((x) => x.include)]));
  const exc = Array.from(new Set([...review.criteria.highlight_exclude, ...ownSets.flatMap((x) => x.exclude)]));
  const fileLabel = imports.data?.find((i) => i.id === oneFile)?.filename;
  const fileInput = useRef<HTMLInputElement>(null);

  const decisionWord = (d: string) => c(`decision.${d}` as "decision.include");
  const viewOptions = VIEWS[stage].filter((v) => v !== "all").map((v) => ({ value: v, label: t(`views.${v}`) }));
  const fileOptions = (imports.data ?? []).map((i) => ({ value: i.id, label: `${i.filename}${i.source_db ? ` · ${i.source_db}` : ""}` }));
  const labelOptions = (labelList.data ?? []).map((l) => ({ value: l.label, label: `${l.label} (${l.n})` }));
  const pickViews = (v: string[]) => { setViews(v); setCurrent(null); };
  const pickFiles = (v: string[]) => { setFileIds(v); setCurrent(null); };
  const pickLabels = (v: string[]) => { setLabelFilter(v); setCurrent(null); };
  const progress = (
    <div>
      <Progress className={cn(narrow && "h-1.5")} value={stageStats.pool ? Math.round((stageStats.my_done / stageStats.pool) * 100) : 0} />
      <p className="mt-1 text-xs text-muted-foreground">{t("progress", { done: stageStats.my_done, total: stageStats.pool })}{stageStats.my_seconds ? ` · ${formatDuration(stageStats.my_seconds)}` : ""}{stageStats.not_retrieved ? ` · ${t("progressNotRetrieved", { n: stageStats.not_retrieved })}` : ""}</p>
    </div>
  );
  // The keywords the list is filtered by: at the head of the list, or in the filters on a phone.
  const pickedKeywords = !!kwFilter.length && (
    <div className="rounded-lg border border-border bg-muted/40 p-2 text-xs">
      <p className="text-[11px] text-muted-foreground">{t("kwFilterTitle")}</p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {kwFilter.map((k) => (
          <li key={k} className="inline-flex max-w-full items-center gap-1 rounded-md bg-brand-50 pl-1.5 text-brand-800">
            <span className="truncate">{k}</span>
            <button type="button" aria-label={t("kwRemove", { keyword: k })} title={t("kwRemove", { keyword: k })} onClick={() => togglePick(k)}
                    className="rounded-r-md px-1 py-0.5 hover:bg-black/10"><X className="size-3" /></button>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {kwFilter.length > 1 ? (
          <div role="group" aria-label={t("kwModeLabel")} className="inline-flex rounded-md border border-border bg-card p-0.5">
            {(["all", "any"] as const).map((m) => (
              <button key={m} type="button" aria-pressed={kwMode === m} onClick={() => { setKwMode(m); setCurrent(null); }}
                      className={cn("rounded px-2 py-0.5", kwMode === m ? "bg-brand-solid text-white" : "text-muted-foreground hover:text-foreground")}>
                {t(m === "all" ? "kwModeAll" : "kwModeAny")}
              </button>
            ))}
          </div>
        ) : <span className="text-muted-foreground">{t("kwFilterMore")}</span>}
        <button type="button" onClick={showAll} className="font-medium text-primary underline-offset-4 hover:underline">{t("showAll")}</button>
      </div>
    </div>
  );
  const searchBox = (className?: string) => (
    <div className={cn("relative", className)}>
      <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input className={cn("px-8", narrow && "h-11 text-base")} placeholder={t("search")} value={search} onChange={(e) => { setSearch(e.target.value); setCurrent(null); }} />
      {search && (
        <button type="button" aria-label={t("clearSearch")} title={t("clearSearch")} onClick={() => { setSearch(""); setCurrent(null); }}
                className="absolute right-1.5 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
  const sortSelect = (className?: string) => (
    <Select value={sort} onValueChange={(v: string) => { setSort(v); setCurrent(null); }}>
      <SelectTrigger aria-label={t("sortLabel")} title={t("sortLabel")} className={cn("justify-start gap-2 [&>span]:flex-1 [&>span]:text-left", className)}>
        <ArrowUpDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden /><SelectValue />
      </SelectTrigger>
      <SelectContent>{SORTS[stage].map((s) => <SelectItem key={s} value={s}>{t(`sort.${s}`)}</SelectItem>)}</SelectContent>
    </Select>
  );
  // What goes with a decision, typed before it: beside the buttons, or in a sheet on a phone.
  const reasonSelect = (className?: string) => (
    // "No reason" empties the field, so an exclusion can go without one (even when the AI had
    // proposed one).
    <Select value={reason} onValueChange={(v) => setReason(v === NO_REASON ? "" : v)}>
      <SelectTrigger aria-label={t("reason")} className={className}><SelectValue placeholder={t("reason")} /></SelectTrigger>
      <SelectContent>
        <SelectItem value={NO_REASON} className="text-muted-foreground">{t("noReason")}</SelectItem>
        {/* A reason since renamed or removed from the review's list is still the one that would
            be saved: the field shows it rather than nothing. */}
        {[...new Set([...review.criteria.exclusion_reasons, reason].filter(Boolean))].map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
      </SelectContent>
    </Select>
  );
  const labelsInput = (className?: string) => (
    <div className="relative"><Tag className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className={cn("pl-8", className)} placeholder={`${t("labels")} (${t("labelsHint")})`} value={labels} onChange={(e) => setLabels(e.target.value)} /></div>
  );
  const status = (stage === "ta" ? rec?.ta_status : rec?.ft_status) ?? "pending";
  const consensus = admin && status === "conflict" && (
    <div className={cn("flex items-center gap-1 text-xs", narrow ? "flex-wrap" : "ml-auto")}><span className="text-muted-foreground">{t("consensus")}:</span>
      {["include", "maybe", "exclude"].map((d) => <Button key={d} size={narrow ? "sm" : "xs"} variant="outline" onClick={() => send(d, { consensus: true })}>{decisionWord(d)}</Button>)}
    </div>
  );
  const keywords = (
    <KeywordsCard review={review} counts={kw.data} editable={admin} picked={kwFilter} onPick={togglePick} onChanged={refresh}
                  search={oneFile && fileLabel ? { importId: oneFile, label: fileLabel } : undefined} />
  );
  const panels = (
    <>
        {/* The PDFs of many studies at once, each sent to the study it belongs to (D-55). */}
        {editable && stage === "ft" && (
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="flex items-center gap-2 text-[13px] font-semibold"><FileText className="size-3.5 text-muted-foreground" />{tb("cardTitle")}</p>
            <p className="mt-2 text-[11px] leading-snug text-muted-foreground">{tb("cardText")}</p>
            <BulkPdfDialog reviewId={rid} className="mt-3 w-full" onDone={() => { setPdfVersion((v) => v + 1); refresh(); }} />
            {/* The open-access PDFs of every study without one, best version first (D-88). */}
            <OpenAccessDialog reviewId={rid} onAdded={pdfChanged} />
          </div>
        )}
        {editable && (
          <AiCard review={review} onRun={runAi} running={aiRunning} label={t("runAi")} hint={aiRunning ? undefined : aiHint}
                  options={(
                    <div className="mt-3 space-y-2">
                      <div className="space-y-1 text-[11px] text-muted-foreground">
                        <label htmlFor="ai-note" className="block">{t("aiNote")}</label>
                        <Textarea id="ai-note" className="min-h-[72px] px-2 py-1.5 text-xs" maxLength={AI_NOTE_MAX} placeholder={t("aiNotePlaceholder")}
                                  value={aiNote} disabled={aiRunning} onChange={(e) => setAiNote(e.target.value)} />
                        <p className="leading-snug">{t("aiNoteHint")}</p>
                      </div>
                      <div className="space-y-1 text-[11px] text-muted-foreground">
                        <label htmlFor="ai-count" className="block">{t("aiBatch")}</label>
                        <div className="flex items-center gap-2">
                          <Input id="ai-count" type="number" inputMode="numeric" min={1} max={AI_ALL} className="h-7 w-20 px-2 text-xs tabular-nums"
                                 value={aiCount} disabled={aiRunning} onChange={(e) => setAiCount(e.target.value)}
                                 onBlur={() => setAiCount(String(aiLimit))} />
                          {aiAvailable > 1 && (
                            <button type="button" className="font-medium text-primary underline-offset-2 hover:underline disabled:opacity-50" disabled={aiRunning}
                                    onClick={() => setAiCount(String(aiAvailable))}>{t("aiBatchAll")}</button>
                          )}
                        </div>
                      </div>
                      <label className="flex items-start gap-2 text-[11px] leading-snug text-muted-foreground">
                        <input type="checkbox" className="mt-0.5 accent-brand-600" checked={aiRedo} disabled={aiRunning} onChange={(e) => setAiRedo(e.target.checked)} />
                        {t("aiRedo")}
                      </label>
                    </div>
                  )}
                  status={aiRunning
                    ? (
                      <>
                        <JobProgress job={aiJob.job} label={aiProgress.total ? t("aiRunningCount", { ok: aiSaved, total: aiProgress.total }) : t("aiRunning")} />
                        {aiProgress.instructions && (
                          <div className="mt-2 text-[11px] leading-snug text-muted-foreground">
                            <p>{t("aiNoteNow")}</p>
                            <p className="mt-0.5 line-clamp-4 whitespace-pre-wrap break-words italic" title={aiProgress.instructions}>{aiProgress.instructions}</p>
                          </div>
                        )}
                      </>
                    )
                    : lastAiRun && <AiRunSummary job={lastAiRun} provider={review.settings.ai_provider || DEFAULT_PROVIDER} onReuse={setAiNote} />} />
        )}
        {editable && stage === "ta" && <LearnedCard reviewId={rid} onReady={() => { setSort("learned"); setCurrent(null); }} />}
        <div className="rounded-lg border border-border bg-card p-4 text-xs">
          <p className="text-[13px] font-semibold">{c("decision.conflict")}</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-conflict">{stageStats.conflict}</p>
          <Tooltip><TooltipTrigger asChild><p className="mt-1 text-muted-foreground">{t("reviewersPerRecord", { n: required })}</p></TooltipTrigger><TooltipContent>{review.settings.blind ? t("blindOn") : t("blindOff")}</TooltipContent></Tooltip>
        </div>
        {(!narrow || editable) && (
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-[13px] font-semibold">{t("shortcuts")}</p>
            {!narrow && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{t("shortcutList")}</p>}
            {editable && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{t("swipeList")}</p>}
          </div>
        )}
    </>
  );
  // How many filters hold besides the views, whose names are on the button of the filters.
  const nFilters = [fileIds.length, labelFilter.length, kwFilter.length, search.trim().length].filter(Boolean).length;
  const resetFilters = () => { setViews(["todo"]); setFileIds([]); setLabelFilter([]); setKwFilter([]); setSearch(""); setSort("import"); setCurrent(null); };
  const typedDetails = [reason && t("reasonShort", { reason }), labels.trim(), note.trim() && `“${note.trim()}”`].filter(Boolean).join(" · ");

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[280px_minmax(0,1fr)_240px] 2xl:grid-cols-[320px_minmax(0,1fr)_280px]">
      <DecisionFlash flash={flash} onDone={clearFlash}
                     undo={flash?.undo ? { label: t("undo"), hint: t("undoHint"), busy: undoing, run: takeBack } : undefined} />
      {/* The views, the filters and the search of the list, then its order at the far end, in a
          bar above the columns: the list keeps the height of its column for the records. */}
      {!narrow && (
        <div className="flex flex-wrap items-center gap-2 lg:col-span-3">
          <MultiSelect className={BAR_ITEM} ariaLabel={t("viewFilter")} allLabel={t("views.all")} value={views} options={viewOptions} onChange={pickViews} />
          {fileOptions.length > 1 && <MultiSelect className={BAR_ITEM} ariaLabel={t("fileFilter")} allLabel={t("allFiles")} value={fileIds} options={fileOptions} onChange={pickFiles} />}
          {!!labelOptions.length && <MultiSelect className={BAR_ITEM} ariaLabel={t("labelFilter")} allLabel={t("allLabels")} value={labelFilter} options={labelOptions} onChange={pickLabels} />}
          {searchBox("w-full sm:min-w-52 sm:max-w-80 sm:flex-[1.6]")}
          {sortSelect("sm:min-w-44 sm:max-w-60 sm:flex-1 lg:ml-auto")}
        </div>
      )}
      {/* On a phone (D-74): how far one is, then a strip that stays under the header, to go from
          a record to the next without deciding and to open the filters. The message of a
          decision shows over the strip, never over the card. */}
      {narrow && progress}
      {narrow && (
        <div ref={stripRef} className="sticky top-14 z-20 -mx-4 -my-3 flex h-12 items-center justify-between gap-3 bg-background px-3 sm:-mx-6 sm:px-5">
          <div className="flex items-center text-sm tabular-nums text-muted-foreground">
            <Button size="icon" variant="ghost" className="size-10" aria-label={c("previous")} onClick={() => { goto(-1); toTop(); }} disabled={offset + index <= 0}><ChevronLeft /></Button>
            <span className={cn(page.isPlaceholderData && "opacity-60")}>{items.length ? `${offset + index + 1} / ${total || items.length}` : "0"}</span>
            <Button size="icon" variant="ghost" className="size-10" aria-label={c("next")} onClick={() => { goto(1); toTop(); }} disabled={offset + index >= total - 1}><ChevronRight /></Button>
          </div>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" className="h-10 min-w-0 rounded-full">
                <SlidersHorizontal aria-hidden /><span className="sr-only">{t("filters")}: </span><span className="min-w-0 truncate">{views.length ? viewOptions.filter((o) => views.includes(o.value)).map((o) => o.label).join(", ") : t("views.all")}</span>
                {nFilters > 0 && <span className="shrink-0 rounded-full bg-brand-solid px-1.5 text-[11px] font-semibold tabular-nums leading-[1.125rem] text-white">{nFilters}</span>}
              </Button>
            </SheetTrigger>
            <SheetContent title={t("filters")} closeLabel={c("close")}
                          footer={(
                            <>
                              <Button variant="ghost" className="h-11" onClick={resetFilters}>{t("filtersReset")}</Button>
                              <SheetClose asChild><Button className="h-11 min-w-0 flex-1">{t("filtersShow", { n: total })}</Button></SheetClose>
                            </>
                          )}>
              <div className="space-y-5">
                {searchBox()}
                {pickedKeywords}
                <Chips label={t("viewFilter")} allLabel={t("views.all")} options={viewOptions} value={views} onChange={pickViews} />
                {fileOptions.length > 1 && <Chips label={t("fileFilter")} allLabel={t("allFiles")} options={fileOptions} value={fileIds} onChange={pickFiles} />}
                {!!labelOptions.length && <Chips label={t("labelFilter")} allLabel={t("allLabels")} options={labelOptions} value={labelFilter} onChange={pickLabels} />}
                <div>
                  <p className="mb-2 text-xs font-medium text-muted-foreground">{t("sortLabel")}</p>
                  {sortSelect("h-11")}
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      )}
      {/* Queue: down to the bottom of the window wherever the page is scrolled, less the padding
          of the page (1.5rem). It stays in view under the app header (4.5rem) while the page
          scrolls, and grows as it gets there. In a window too short to hold it, it keeps the
          height of about five records and goes with the page.
          Not on a phone, where it stood between the filters and the record to decide (D-74). */}
      {!narrow && <aside ref={followTop} className="flex max-h-[28rem] flex-col rounded-lg border border-border bg-card lg:self-start lg:[@media(min-height:34rem)]:sticky lg:[@media(min-height:34rem)]:top-[4.5rem] lg:[@media(min-height:34rem)]:max-h-[max(calc(100dvh_-_max(var(--panel-top,15.5rem),4.5rem)_-_1.5rem),22rem)]">
        <div className="space-y-2 border-b border-border p-3">
          {pickedKeywords}
          {progress}
        </div>
        {/* relative: the texts for screen readers on the marks (absolutely positioned) scroll
            with the list. Without it they keep their place in the full list, outside its
            scrolling box, and the page scrolls far below its content. */}
        <ol className={cn("scrollbar-thin relative flex-1 overflow-y-auto p-1.5 transition-opacity", page.isPlaceholderData && "opacity-60")}>
          {offset > 0 && (
            <li><button type="button" onClick={() => pageTo(Math.max(0, offset - PAGE), true)} className="w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium text-primary hover:bg-muted">{t("pagePrev", { n: Math.min(PAGE, offset) })}</button></li>
          )}
          {items.map((r, i) => (
            <li key={r.id}>
              <button onClick={() => setCurrent(r.id)} className={cn("w-full rounded-lg px-2.5 py-2 text-left transition-colors", r.id === rec?.id ? "bg-brand-50" : "hover:bg-muted")}>
                <p className="line-clamp-2 text-xs font-medium leading-snug">{r.title ? <Highlight text={r.title} search={search} /> : t("untitled")}</p>
                <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span>{offset + i + 1}</span>{r.year && <span>· {r.year}</span>}
                  {r.ai && (
                    <span title={t("aiListMark", { decision: c(`decision.${r.ai.decision}` as "decision.include") })}
                          className={cn("inline-flex", r.ai.decision === "include" && "text-include", r.ai.decision === "maybe" && "text-maybe", r.ai.decision === "exclude" && "text-exclude")}>
                      <Bot className="size-3" aria-hidden /><span className="sr-only">{t("aiListMark", { decision: c(`decision.${r.ai.decision}` as "decision.include") })}</span>
                    </span>
                  )}
                  {r.learned && !r.my_decision && (
                    <span title={t("learnedListMark", { decision: c(`decision.${r.learned.decision}` as "decision.include") })}
                          className={cn("inline-flex", r.learned.decision === "include" && "text-include", r.learned.decision === "maybe" && "text-maybe", r.learned.decision === "exclude" && "text-exclude")}>
                      <Lightbulb className="size-3" aria-hidden /><span className="sr-only">{t("learnedListMark", { decision: c(`decision.${r.learned.decision}` as "decision.include") })}</span>
                    </span>
                  )}
                  {r.my_decision && <span className={cn("ml-auto size-2 rounded-full", r.my_decision.decision === "include" && "bg-include", r.my_decision.decision === "maybe" && "bg-maybe", r.my_decision.decision === "exclude" && "bg-exclude")} />}
                  {r.has_pdf && (r.open_access?.version === "submitted"
                    ? <span title={to("version.submitted")} className="inline-flex text-maybe"><FileText className="size-3" aria-hidden /><span className="sr-only">{to("version.submitted")}</span></span>
                    : <FileText className="size-3" />)}
                </p>
              </button>
            </li>
          ))}
          {offset + items.length < total && (
            <li><button type="button" onClick={() => pageTo(offset + PAGE)} className="w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium text-primary hover:bg-muted">{t("pageNext", { n: Math.min(PAGE, total - offset - items.length) })}</button></li>
          )}
          {page.isLoading && <li className="p-3 text-xs text-muted-foreground">{c("loading")}</li>}
          {!page.isLoading && !items.length && <li className="p-3 text-xs text-muted-foreground">{onlyTodo ? t("allDone") : t("empty")}</li>}
        </ol>
        <div className="flex items-center justify-between border-t border-border p-2 text-xs text-muted-foreground">
          <Button size="xs" variant="ghost" onClick={() => goto(-1)} disabled={offset + index <= 0}><ChevronLeft />{c("previous")}</Button>
          <span>{items.length ? `${offset + index + 1} / ${total || items.length}` : "0"}</span>
          <Button size="xs" variant="ghost" onClick={() => goto(1)} disabled={offset + index >= total - 1}>{c("next")}<ChevronRight /></Button>
        </div>
      </aside>}

      {/* Reading pane */}
      <section className="min-w-0 space-y-5">
        {!rec && page.isLoading ? (
          <p className="p-6 text-center text-sm text-muted-foreground">{c("loading")}</p>
        ) : !rec ? (
          <EmptyState icon={onlyTodo ? <Check /> : <Search />} title={onlyTodo ? t("allDone") : t("empty")} />
        ) : (
          <article ref={articleRef} className={cn("rounded-lg border border-border bg-card", narrow ? "scroll-mt-[6.75rem]" : "scroll-mt-20")}>
            {/* The sheet of the record: what a reviewer drags or swipes to decide (D-68), by
                anything but its text and its controls, or by the grip at its top, which takes
                every direction on a touch screen. The decision bar stays outside it. */}
            <div ref={sheetRef} data-swipe={editable ? "" : undefined}>
              {editable && (
                <div data-swipe-grip="" aria-hidden title={t("swipeHint")} className="group flex h-6 items-center justify-center">
                  <span className="h-1 w-10 rounded-full bg-border transition-colors group-hover:bg-muted-foreground/50" />
                </div>
              )}
              {/* Keyed by the record: the one that takes the place of another settles in (D-67). */}
              <div key={rec.id} className={cn("record-enter", narrow ? "px-4 pb-5" : "px-6 pb-6", editable ? "pt-0" : narrow ? "pt-4" : "pt-6")}>
                {/* On a phone, without the list and its marks, the card says what was decided or
                    is suggested for the record before anything else (D-74). As in the list, the
                    learned suggestion goes once you have decided. */}
                {narrow && (rec.my_decision || rec.ai || rec.learned) && (
                  <div data-suggestions="" className="mb-3 flex flex-wrap gap-1.5">
                    {rec.my_decision && <DecisionChip decision={rec.my_decision.decision} icon={<UserRound aria-hidden />}>{t("myDecisionChip", { decision: decisionWord(rec.my_decision.decision) })}</DecisionChip>}
                    {rec.ai && <DecisionChip decision={rec.ai.decision} icon={<Bot aria-hidden />}>{t("aiChip", { decision: decisionWord(rec.ai.decision), n: Math.round(rec.ai.confidence * 100) })}</DecisionChip>}
                    {rec.learned && !rec.my_decision && <DecisionChip decision={rec.learned.decision} icon={<Lightbulb aria-hidden />}>{t("learnedListMark", { decision: decisionWord(rec.learned.decision) })}</DecisionChip>}
                  </div>
                )}
                {!narrow && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {rec.year && <Badge variant="brand">{rec.year}</Badge>}
                    {rec.journal && <Badge variant="secondary">{rec.journal}</Badge>}
                    {rec.source_db && <Badge variant="secondary">{rec.source_db}</Badge>}
                    <StatusBadge status={status} label={decisionWord(status)} />
                    {rec.doi && <a className="ml-auto inline-flex items-center gap-1 text-primary hover:underline" href={`https://doi.org/${rec.doi}`} target="_blank" rel="noreferrer">doi:{rec.doi}<ExternalLink className="size-3" /></a>}
                  </div>
                )}
                <h2 className={cn("font-display font-semibold", narrow ? "text-xl" : "mt-3 text-2xl", "leading-snug")}><Highlight text={rec.title} include={inc} exclude={exc} search={search} /></h2>
                <p className="mt-1 text-sm text-muted-foreground"><Highlight text={rec.authors} search={search} /></p>
                {/* The year and the sources on a line of text: as badges they pushed the title and
                    the abstract down the screen of a phone. The status shows once there is one. */}
                {narrow && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span className="min-w-0 break-words">{[rec.year, rec.journal, rec.source_db].filter(Boolean).join(" · ")}</span>
                    {status !== "pending" && <StatusBadge status={status} label={decisionWord(status)} />}
                  </div>
                )}
                {/* Above the abstract: under it, the decision bar hid the way to the article. */}
                {narrow && rec.doi && <a data-doi="" className="-mb-2 mt-1 inline-flex min-h-10 max-w-full items-center gap-1.5 text-sm text-primary hover:underline" href={`https://doi.org/${rec.doi}`} target="_blank" rel="noreferrer"><span className="min-w-0 truncate">doi:{rec.doi}</span><ExternalLink aria-hidden className="size-3.5 shrink-0" /></a>}
                <div data-swipe-text="" className="mt-4 max-w-[92ch] lg:mt-5 text-[15px] leading-relaxed">
                  {rec.abstract ? <Highlight text={rec.abstract} include={inc} exclude={exc} search={search} /> : <span className="italic text-muted-foreground">{t("noAbstract")}</span>}
                </div>
                {rec.keywords && <p className="mt-4 max-w-[92ch] text-xs text-muted-foreground"><span className="font-medium">{t("keywords")}:</span> <Highlight text={rec.keywords} search={search} /></p>}
                {rec.ai && (
                  <div className={cn("mt-5 flex items-start gap-3 rounded-lg border border-conflict/20 bg-conflict-bg/60 p-3 text-sm", narrow && "flex-wrap")}>
                    <Bot className="mt-0.5 size-4 shrink-0 text-conflict" />
                    <div className={cn("min-w-0", narrow && "flex-1 basis-3/4")}>
                      <p><span className="font-medium text-conflict">{t("aiSuggests")}</span> <b>{decisionWord(rec.ai.decision)}</b> <span className="text-muted-foreground">({Math.round(rec.ai.confidence * 100)}%)</span>{rec.ai.reason && <span className="text-muted-foreground"> · {rec.ai.reason}</span>}</p>
                      <p className="mt-0.5 text-muted-foreground">{rec.ai.rationale}</p>
                    </div>
                    {editable && !rec.my_decision && <Button size={narrow ? "sm" : "xs"} variant="outline" className="ml-auto shrink-0" onClick={() => { setReason(rec.ai?.reason ?? ""); send(rec.ai!.decision); }}>{t("acceptAi")}</Button>}
                  </div>
                )}
                {/* Your suggestion learned from your own decisions (D-54), beside the AI's. */}
                {rec.learned && (
                  <div className={cn("flex items-start gap-3 rounded-lg border border-brand-200 bg-brand-50/60 p-3 text-sm", rec.ai ? "mt-2" : "mt-5")}>
                    <Lightbulb className="mt-0.5 size-4 shrink-0 text-brand-600" />
                    <p className="min-w-0"><span className="font-medium text-brand-700">{t("learnedSuggests")}</span> <b>{decisionWord(rec.learned.decision)}</b> <span className="text-muted-foreground">({t("learnedScore", { n: Math.round(rec.learned.score * 100) })})</span>{rec.learned.reason && <span className="text-muted-foreground"> · {rec.learned.reason}</span>}</p>
                  </div>
                )}
                {(rec.decisions.length > 0 || (required > 1 && review.settings.blind && !admin)) && (
                  <div className="mt-4 space-y-1 text-xs text-muted-foreground">
                    {rec.decisions.map((d) => (
                      <p key={d.reviewer}><span className="font-medium text-foreground">{d.reviewer === me?.id ? t("yourDecision") : d.name}</span>: {c(`decision.${d.decision}` as "decision.include")}{d.reason && ` · ${d.reason}`}{d.note && ` · “${d.note}”`}</p>
                    ))}
                    {review.settings.blind && !admin && required > 1 && <p className="italic">{t("others")}: {t("blindHidden")}</p>}
                  </div>
                )}
              </div>

              {stage === "ft" && (
                <div className="border-t border-border bg-muted/30 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{t("fullText")}</span>
                    <input ref={fileInput} type="file" accept="application/pdf" className="hidden"
                           onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pdfUpload.mutate({ id: rec.id, file: f }); }} />
                    {rec.has_pdf ? (
                      <>
                        <Button size="sm" variant="outline" asChild><a href={api.url(`/reviews/${rid}/records/${rec.id}/pdf?v=${pdfVersion}`)} target="_blank" rel="noreferrer"><FileText />{t("openPdf")}</a></Button>
                        {editable && <Button size="sm" variant="ghost" onClick={() => fileInput.current?.click()} disabled={pdfUpload.isPending}><Upload />{t("replacePdf")}</Button>}
                        {editable && <Button size="sm" variant="ghost" onClick={() => window.confirm(t("removePdfConfirm")) && pdfRemove.mutate(rec.id)} disabled={pdfRemove.isPending}><XCircle />{t("removePdf")}</Button>}
                      </>
                    ) : (
                      <>
                        <Button size="sm" variant="outline" onClick={() => fileInput.current?.click()} disabled={pdfUpload.isPending}><Upload />{t("uploadPdf")}</Button>
                        {rec.doi && <Button size="sm" variant="outline" onClick={() => pdfFetch.mutate(rec.id)} disabled={pdfFetch.isPending}><Search />{t("fetchPdf")}</Button>}
                        <Button size="sm" variant={rec.pdf_status === "not_retrieved" ? "secondary" : "ghost"} onClick={() => notRetrieved.mutate(rec.id)}><XCircle />{rec.pdf_status === "not_retrieved" ? t("notRetrievedOn") : t("notRetrieved")}</Button>
                      </>
                    )}
                  </div>
                  {rec.open_access && rec.pdf_status !== "not_retrieved" && <OpenAccessNote found={rec.open_access} doi={rec.doi} />}
                  {rec.has_pdf && <iframe title="pdf" src={api.url(`/reviews/${rid}/records/${rec.id}/pdf?v=${pdfVersion}`)} className="mt-3 h-[620px] w-full rounded-lg border border-border bg-white" />}
                  {!rec.has_pdf && !rec.open_access && rec.pdf_status !== "not_retrieved" && <p className="mt-2 text-xs text-muted-foreground">{t("noPdf")}</p>}
                </div>
              )}
            </div>

            {/* The decision stays in reach: its bar holds to the bottom of the window while the
                record runs below it, on a window tall enough to leave room for reading. */}
            {editable && !narrow && (
              <div ref={barRef} className="z-10 space-y-3 rounded-b-lg border-t border-border bg-card p-4 md:[@media(min-height:36rem)]:sticky md:[@media(min-height:36rem)]:bottom-0">
                {/* One column below the md width: without it a long exclusion reason widened
                    the grid, and the page with it. */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {reasonSelect()}
                  {labelsInput()}
                  <Textarea className="min-h-9 md:h-9" placeholder={t("addNote")} value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="include" onClick={() => send("include")} disabled={sending}>{c("decision.include")}<Kbd>I</Kbd></Button>
                  <Button variant="maybe" onClick={() => send("maybe")} disabled={sending}>{c("decision.maybe")}<Kbd>M</Kbd></Button>
                  <Button variant="exclude" onClick={() => send("exclude")} disabled={sending}>{c("decision.exclude")}<Kbd>E</Kbd></Button>
                  {rec.my_decision && <Button variant="ghost" size="sm" onClick={() => clear.mutate(rec.id)}>{t("clearDecision")}</Button>}
                  {consensus}
                </div>
              </div>
            )}
            {/* On a phone (D-74) the bar is the three buttons, where the card goes for each:
                exclude at the left, include at the right. The line above them says what would go
                with the decision, the reason suggested included, and opens it. */}
            {editable && narrow && (
              <div ref={barRef} data-decision-bar="" className="z-10 space-y-2 rounded-b-lg border-t border-border bg-card p-3 [@media(min-height:36rem)]:sticky [@media(min-height:36rem)]:bottom-[calc(3.5rem+env(safe-area-inset-bottom))]">
                <div className="flex items-center gap-2">
                  <Sheet>
                    <SheetTrigger className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md text-left text-[13px] text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <Pencil className="size-3.5 shrink-0" aria-hidden /><span className={cn("min-w-0 truncate", typedDetails && "text-foreground")}>{typedDetails || t("details")}</span>
                    </SheetTrigger>
                    <SheetContent title={t("details")} closeLabel={c("close")} footer={<SheetClose asChild><Button className="h-11 flex-1">{t("detailsDone")}</Button></SheetClose>}>
                      <div className="space-y-3">
                        {reasonSelect("h-11 text-base")}
                        {labelsInput("h-11 text-base")}
                        <Textarea className="text-base" placeholder={t("addNote")} value={note} onChange={(e) => setNote(e.target.value)} />
                        <p className="text-xs text-muted-foreground">{t("detailsHint")}</p>
                      </div>
                    </SheetContent>
                  </Sheet>
                  {rec.my_decision && <Button variant="ghost" size="sm" className="shrink-0" onClick={() => clear.mutate(rec.id)}>{t("clearDecision")}</Button>}
                </div>
                {consensus}
                <div className="grid grid-cols-3 gap-2">
                  <Button variant="exclude" className="h-12 px-2" onClick={() => send("exclude")} disabled={sending}><X aria-hidden />{c("decision.exclude")}</Button>
                  <Button variant="maybe" className="h-12 px-2" onClick={() => send("maybe")} disabled={sending}><CircleHelp aria-hidden />{c("decision.maybe")}</Button>
                  <Button variant="include" className="h-12 px-2" onClick={() => send("include")} disabled={sending}><Check aria-hidden />{c("decision.include")}</Button>
                </div>
              </div>
            )}
          </article>
        )}
        {/* The highlight keywords, under the record they mark and across the width of the
            column: at the end of the rail they sat far below it. */}
        {!narrow && keywords}
      </section>

      {/* Rail: what acts on the list first, the reminders last. On a phone it is folded under
          the card: always there, so that a run goes on and says when it ends (D-74). */}
      <aside className={narrow ? "rounded-lg border border-border bg-card" : undefined}>
        {narrow && (
          <button type="button" aria-expanded={toolsOpen} aria-controls="screening-tools" onClick={() => setToolsOpen((o) => !o)}
                  className="flex h-12 w-full items-center gap-2 rounded-lg px-4 text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="min-w-0 flex-1 truncate">{aiRunning && aiProgress.total ? t("aiRunningCount", { ok: aiSaved, total: aiProgress.total }) : t("tools")}</span>
            <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", toolsOpen && "rotate-180")} aria-hidden />
          </button>
        )}
        {/* The same elements at every width: a window made narrower, or a tablet turned, keeps
            what was typed in the panels and the PDFs being matched in their dialog. */}
        <div id="screening-tools" hidden={narrow && !toolsOpen} className={narrow ? "space-y-3 border-t border-border p-3" : "space-y-4"}>
          {narrow && keywords}
          {panels}
        </div>
      </aside>
    </div>
  );
}
