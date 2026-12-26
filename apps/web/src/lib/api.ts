import { setSessionExpired } from "@/lib/session";

/** Thin typed client for the Krinea API. Cookies carry the session (credentials: include).
 *  By default the browser goes through this app's own `/api` proxy (D-23): same origin, no CORS,
 *  no build-time URL. Set NEXT_PUBLIC_API_URL only to call a separately hosted API directly. */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "/api").replace(/\/+$/, "");

/** A refusal of the API. `message` is its English text, for the console; what a reader sees comes
 *  from `code` and `params` (krinea_api/errors.py), or from `fields` when a form was refused, through
 *  useErrorText (lib/errors.ts). Status 0: the server could not be reached. */
export class ApiError extends Error {
  status: number;
  code: string;
  params: { [k: string]: string | number };
  fields: string[];
  constructor(status: number, message: string, more: { code?: string; params?: { [k: string]: string | number }; fields?: string[] } = {}) {
    super(message);
    this.status = status;
    this.code = more.code ?? "";
    this.params = more.params ?? {};
    this.fields = more.fields ?? [];
  }
}

type ErrorBody = { detail?: unknown; code?: string; params?: { [k: string]: string | number } };

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (init.body && !(init.body instanceof FormData)) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers, credentials: "include" });
  } catch (e) {
    throw new ApiError(0, e instanceof Error ? e.message : "Network error", { code: "offline" });
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: unknown = text;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON body */
  }
  if (!res.ok) {
    const body: ErrorBody = typeof data === "object" && data ? (data as ErrorBody) : {};
    const detail = body.detail ?? text;
    // A form refused by its schema (422): the names of the fields, in their order.
    const fields = Array.isArray(detail)
      ? detail.map((d: { loc?: unknown[] }) => String(d?.loc?.at(-1) ?? "")).filter(Boolean)
      : [];
    // Whether somebody is signed in is what /auth/me is asked: anywhere else, the session is gone.
    if (body.code === "not_signed_in" && path !== "/auth/me") setSessionExpired(true);
    throw new ApiError(res.status, typeof detail === "string" ? detail : JSON.stringify(detail), { code: body.code, params: body.params, fields });
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: "PUT", body: JSON.stringify(body) }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
  upload: <T>(path: string, form: FormData) => request<T>(path, { method: "POST", body: form }),
  url: (path: string) => `${API_URL}${path}`,
};

// ── Types mirroring krinea_api.schemas ─────────────────────────────────────────
export type User = { id: string; email: string; name: string; locale: string; plan: string; created_at: string; email_verified: boolean; is_admin: boolean; has_password: boolean };
export type AdminOverview = {
  generated_at: string;
  totals: { users: number; verified: number; google: number; signups_7d: number; signups_30d: number; active_7d: number; active_30d: number; reviews: number; imports: number; records: number; decisions: number; extractions: number; extractions_verified: number; ai_calls: number; ai_tokens: number };
  series: { days: string[]; signups: number[]; active: number[]; decisions: number[] };
  audience: { views_7d: number; views_30d: number; visitors_7d: number; visitors_30d: number; series: { views: number[]; visitors: number[] }; pages: { path: string; views: number }[]; referrers: { host: string; views: number }[] };
  recent_users: { id: string; email: string; name: string; plan: string; is_active: boolean; created_at: string; last_login_at: string | null; email_verified: boolean; method: "google" | "password" | "email_link"; reviews: number }[];
  recent_reviews: { id: string; title: string; owner_email: string; is_archived: boolean; created_at: string; updated_at: string; records: number; decisions: number; members: number }[];
};
/** What an invitation is about, before signing in; `review_id` for somebody already in the review. */
export type InvitationPreview = { review_title: string; role: string; email: string; inviter: string; expires_at: string; review_id: string | null };
export type Member = { user_id: string; email: string; name: string; role: string; created_at: string };
export type Invitation = { id: string; email: string; role: string; created_at: string; expires_at: string; accepted_at: string | null; accept_url: string | null; email_sent: boolean | null };
export type ReviewSummary = { id: string; title: string; review_type: string; my_role: string; is_archived: boolean; updated_at: string; n_records: number; n_members: number; progress: number; left_ta: number; left_ft: number; conflicts: number };
export type StageStats = { pool: number; pending: number; include: number; maybe: number; exclude: number; conflict: number; my_done: number; my_left: number; my_needed: number; my_seconds: number; not_retrieved?: number; reviewers: { user_id: string; name: string; email: string; role: string; done: number; left: number; seconds: number; include: number; maybe: number; exclude: number }[] };
export type Summary = { records: number; duplicates: number; unique: number; required_reviewers: number; stages: { ta: StageStats; ft: StageStats }; extraction: { pool: number; draft?: number; verified?: number; failed?: number; todo: number; to_verify: number }; pdfs: { available: number; not_retrieved: number; missing: number }; dedup: { pairs: number; different: number; last_run: string | null; not_compared: number } };
export type Criteria = { question: string; inclusion: string; exclusion: string; exclusion_reasons: string[]; highlight_include: string[]; highlight_exclude: string[]; required_reviewers: number; search_keywords?: { [importId: string]: { include: string[]; exclude: string[] } } };
export type Settings = { required_reviewers: number; blind: boolean; ai_provider: string; ai_model_screening: string; ai_model_extraction: string; keeper_rule?: "complete" | "file" | "database"; file_priority?: string[]; source_priority?: string[]; dedup_auto_threshold?: number; dedup_review_threshold?: number; locale?: string; double_screening_declined?: boolean };
// `when`: the answers of a choice field that keep the field (D-62); absent, it always applies.
export type Field = { name: string; label: string; kind: string; options: string[]; hint: string; required: boolean; searches?: string[]; when?: { field: string; values: string[] } };
export type Review = { id: string; title: string; description: string; question: string; review_type: string; criteria: Criteria; settings: Settings; extraction_schema: Field[]; is_archived: boolean; created_at: string; updated_at: string; my_role: string; members: Member[]; counts: Summary };
export type Decision = { reviewer: string; name: string; decision: string; reason: string; note: string; decided_at: string };
export type AISuggestion = { decision: string; reason: string; rationale: string; confidence: number; model: string };
/** Your suggestion learned from your own title/abstract decisions (D-54): score 0 to 1. */
export type LearnedSuggestion = { score: number; decision: string; reason: string };
export type LearnedStatus = { n_include: number; n_exclude: number; min_decisions: number; min_each: number; ready: boolean; new_since: number;
  run: { n_include: number; n_exclude: number; auc: number | null; include_terms: string[]; exclude_terms: string[]; created_at: string } | null };
export type StudyRecord = { id: number; title: string; abstract: string; authors: string; year: string; journal: string; volume: string; issue: string; pages: string; doi: string; url: string; keywords: string; pmid: string; type: string; language: string; source_db: string; import_id: string | null; is_duplicate: boolean; duplicate_of: number | null; dup_score: number | null; dup_reason: string; pdf_status: string; has_pdf: boolean; labels: string; notes: string; ta_status: string; ft_status: string; my_decision: Decision | null; decisions: Decision[]; hidden_decisions?: number; ai: AISuggestion | null; learned?: LearnedSuggestion | null; found_in?: string[] };
export type RecordPage = { items: StudyRecord[]; total: number; next_cursor: number | null };
export type ImportRow = { id: string; filename: string; format: string; source_db: string; n_records: number; n_skipped: number; n_duplicates: number; databases: string[]; n_unnamed: number; created_at: string; error?: string; code?: string; params?: { [k: string]: string | number } };
/** What deleting an import takes away (GET …/imports/{id}/contents). */
export type ImportContents = { records: number; decisions: number; reviewers: { name: string; n: number }[]; consensus: number; pdfs: number; extractions: number; returning: number };
export type Candidate = { id: number; score: number; reason: string; status: string; a: StudyRecord; b: StudyRecord; suggested_keep?: number | null };
export type SourceCount = { source: string; n: number };
export type Duplicate = { id: number; title: string; year: string; doi: string; source_db: string; score: number; reason: string; kept_id: number; kept_title: string };
export type Job = { id: string; kind: string; status: string; progress: number; result: { [k: string]: unknown }; error: string; created_at: string; finished_at: string | null; user_id?: string | null };
export type ExtractionCheck = { severity: "error" | "warning"; code: string; value?: string; options?: string };
/** Why the AI could not draft a study, or what its answer lacks (services/extractions.py, KINDS). */
export type ExtractionFailure = { kind: string; detail: string; provider: string; model: string; at?: string; fields?: string[]; of?: number };
/** `pending`: typed over verified values and not verified yet. `typed`: the fields whose value is a
 *  person's. `versions`: values that were replaced and can be brought back (one study only). */
export type Extraction = { record_id: number; status: string; model: string; values: { [k: string]: string }; quotes: { [k: string]: string }; ai_values: { [k: string]: string }; text_extracted: string; error: string; created_at: string; verified_at: string | null; verified_by: string; flags: { [k: string]: [string, string] }; checks: { [k: string]: ExtractionCheck }; version: number; typed: string[]; pending: { [k: string]: string }; edited_at: string | null; edited_by: string; failure: ExtractionFailure | null; versions: { id: number; status: string; saved_by: string; saved_at: string | null; replaced_at: string }[] };
export type Prisma = { identified: number; by_source: { [k: string]: number }; duplicates_removed: number; screened: number; ta_excluded: number; ta_pending: number; ta_maybe: number; ta_conflict: number; sought: number; not_retrieved: number; assessed: number; ft_excluded: number; ft_excluded_reasons: { [k: string]: number }; ft_pending: number; ft_maybe: number; ft_conflict: number; included: number; reports_included: number; n_unnamed: number; n_no_reason: number };
export type Usage = { month: string; included_budget: number; included_used: number; own_key_tokens: number };
type KeywordCount = { keyword: string; n: number };
export type KeywordCounts = { include: KeywordCount[]; exclude: KeywordCount[]; search?: { include: KeywordCount[]; exclude: KeywordCount[] } };
export type LabelCount = { label: string; n: number };
export type Activity = { items: { kind: string; detail: { [k: string]: unknown }; at: string; user: string }[]; throughput: { day: string; [k: string]: number | string }[] };
