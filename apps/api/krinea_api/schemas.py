"""Pydantic request/response models."""
from __future__ import annotations

import datetime as dt
from typing import Any

from pydantic import BaseModel, EmailStr, Field, field_validator


class Ok(BaseModel):
    ok: bool = True


# ── Auth ─────────────────────────────────────────────────────────────────────────
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=200)
    name: str = Field(default="", max_length=200)
    locale: str = "en"


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class MagicLinkIn(BaseModel):
    email: EmailStr
    locale: str = "en"
    next: str = Field(default="/app", max_length=500)      # the page to open once signed in


class TokenIn(BaseModel):
    token: str
    locale: str = "en"                 # the language of the page, for an account the link creates


class UserOut(BaseModel):
    id: str
    email: str
    name: str
    locale: str
    plan: str
    created_at: dt.datetime
    email_verified: bool = False
    is_admin: bool = False
    has_password: bool = False

    class Config:
        from_attributes = True


class SignedInOut(UserOut):
    password_cleared: bool = False     # the address was proven for the first time: see mark_email_verified


class UserUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=200)
    locale: str | None = None
    password: str | None = Field(default=None, min_length=8, max_length=200)


class ProviderKeyIn(BaseModel):
    key: str = Field(min_length=8, max_length=500)


class ProviderKeyOut(BaseModel):
    provider: str
    masked: str
    created_at: dt.datetime


# ── Reviews ──────────────────────────────────────────────────────────────────────
class ReviewCreate(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    description: str = ""
    question: str = ""
    review_type: str = "systematic"
    locale: str | None = None          # the language of the reasons and the form it starts with
    required_reviewers: int = Field(default=1, ge=1, le=5)


class ReviewUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=300)
    description: str | None = None
    question: str | None = None
    review_type: str | None = None
    criteria: dict[str, Any] | None = None
    settings: dict[str, Any] | None = None
    extraction_schema: list[dict[str, Any]] | None = None
    is_archived: bool | None = None


class MemberOut(BaseModel):
    user_id: str
    email: str
    name: str
    role: str
    created_at: dt.datetime


class ReviewOut(BaseModel):
    id: str
    title: str
    description: str
    question: str
    review_type: str
    criteria: dict[str, Any]
    settings: dict[str, Any]
    extraction_schema: list[dict[str, Any]]
    is_archived: bool
    created_at: dt.datetime
    updated_at: dt.datetime
    my_role: str = "viewer"
    members: list[MemberOut] = []
    counts: dict[str, Any] = {}

    class Config:
        from_attributes = True


class ReviewSummary(BaseModel):
    id: str
    title: str
    review_type: str
    my_role: str
    is_archived: bool
    updated_at: dt.datetime
    n_records: int = 0
    n_members: int = 1
    progress: float = 0.0
    # What waits for the person: references to screen, full texts to assess, and, for those who
    # settle them, the conflicts.
    left_ta: int = 0
    left_ft: int = 0
    conflicts: int = 0


class LocaleIn(BaseModel):
    locale: str = Field(pattern="^(en|fr)$")


class InviteIn(BaseModel):
    email: EmailStr
    role: str = "reviewer"
    locale: str | None = None          # the language of the page, for an address without an account

    @field_validator("role")
    @classmethod
    def _role(cls, v):
        if v not in ("admin", "reviewer", "viewer"):
            raise ValueError("role must be admin, reviewer or viewer")
        return v


class InvitationOut(BaseModel):
    id: str
    email: str
    role: str
    created_at: dt.datetime
    expires_at: dt.datetime
    accepted_at: dt.datetime | None
    # Known only when the link is made (its hash alone is stored), to the person who invites.
    accept_url: str | None = None
    email_sent: bool | None = None


class RoleIn(BaseModel):
    role: str


# ── Records ──────────────────────────────────────────────────────────────────────
class RecordOut(BaseModel):
    id: int
    title: str
    abstract: str
    authors: str
    year: str
    journal: str
    volume: str
    issue: str
    pages: str
    doi: str
    url: str
    keywords: str
    pmid: str
    type: str
    language: str
    source_db: str
    import_id: str | None
    is_duplicate: bool
    duplicate_of: int | None
    dup_score: float | None
    dup_reason: str
    pdf_status: str
    has_pdf: bool = False
    labels: str
    notes: str
    ta_status: str = "pending"
    ft_status: str = "pending"
    my_decision: dict[str, Any] | None = None
    decisions: list[dict[str, Any]] = []
    hidden_decisions: int = 0        # how many others have decided, when what they decided is not shown
    ai: dict[str, Any] | None = None
    learned: dict[str, Any] | None = None   # your suggestion learned from your decisions (D-54)

    class Config:
        from_attributes = True
    found_in: list[str] = []


class RecordPage(BaseModel):
    items: list[RecordOut]
    total: int
    next_cursor: int | None = None


class RecordUpdate(BaseModel):
    labels: str | None = None
    notes: str | None = None
    title: str | None = None
    abstract: str | None = None
    year: str | None = None
    doi: str | None = None
    # Where the study is, as a reviewer types it: a DOI, a handle or a web address, which the
    # server sorts into the DOI or the link of the citation (D-60).
    link: str | None = None


class DecisionIn(BaseModel):
    stage: str = "ta"
    decision: str
    reason: str = ""
    note: str = ""
    seconds: float | None = None
    as_consensus: bool = False

    @field_validator("stage")
    @classmethod
    def _stage(cls, v):
        if v not in ("ta", "ft"):
            raise ValueError("stage must be ta or ft")
        return v

    @field_validator("decision")
    @classmethod
    def _decision(cls, v):
        if v not in ("include", "maybe", "exclude"):
            raise ValueError("decision must be include, maybe or exclude")
        return v


class BulkDecisionIn(BaseModel):
    record_ids: list[int]
    stage: str = "ta"
    decision: str
    reason: str = ""


class DedupRunIn(BaseModel):
    auto_threshold: float = Field(95.0, ge=50, le=100)
    review_threshold: float = Field(85.0, ge=50, le=100)


class ImportSourceIn(BaseModel):
    source_db: str = Field(max_length=300)


class SearchKeywordsIn(BaseModel):
    include: list[str] = []
    exclude: list[str] = []


class CandidateOut(BaseModel):
    id: int
    score: float
    reason: str
    status: str
    a: RecordOut
    b: RecordOut
    suggested_keep: int | None = None


class LearnedRunOut(BaseModel):
    n_include: int
    n_exclude: int
    auc: float | None
    include_terms: list[str]
    exclude_terms: list[str]
    created_at: dt.datetime


class LearnedStatus(BaseModel):
    n_include: int
    n_exclude: int
    min_decisions: int
    min_each: int
    ready: bool
    new_since: int
    run: LearnedRunOut | None = None


class JobOut(BaseModel):
    id: str
    kind: str
    status: str
    progress: float
    result: dict[str, Any]
    error: str
    created_at: dt.datetime
    finished_at: dt.datetime | None
    user_id: str | None = None          # who started it: pages show a person their own last run

    class Config:
        from_attributes = True


class QueueIn(BaseModel):
    """A list as a screening page shows it: views, filters, picked keywords and order. Views,
    labels and files can be several; a single string reads as one."""
    view: list[str] = ["todo"]
    search: str = ""
    label: list[str] = []
    import_id: list[str] = []
    kw: list[str] = []
    kw_mode: str = "all"
    sort: str = "import"

    @field_validator("view", "label", "import_id", mode="before")
    @classmethod
    def _one_or_several(cls, v):
        return [v] if isinstance(v, str) else v


class AIScreenIn(BaseModel):
    stage: str = "ta"
    record_ids: list[int] | None = None       # None (and no queue) = every pending record without a suggestion
    queue: QueueIn | None = None              # the page's list, which the run follows (D-40)
    start_id: int | None = None               # with a queue: the record on screen, taken first
    redo: bool = False                        # with a queue: also replace the suggestions already made
    # What the reviewer adds for this run only (D-66); the limit is AI_INSTRUCTIONS_MAX of krinea_core.
    instructions: str = Field(default="", max_length=4000)
    limit: int = 100
    provider: str | None = None
    model: str | None = None


class ExtractionRunIn(BaseModel):
    record_ids: list[int] | None = None
    replace: bool = False               # also the studies that a person verified, or typed in: they were asked
    provider: str | None = None
    model: str | None = None


class ExtractionSaveIn(BaseModel):
    values: dict[str, Any]              # the fields typed, not the others


class ExtractionVerifyIn(BaseModel):
    values: dict[str, Any]
    quotes: dict[str, Any] = {}
    seconds: float | None = None
    version: int | None = None          # the one the form was read at; None: written whatever changed since


class ExtractionRestoreIn(BaseModel):
    version_id: int
    version: int | None = None


class ExtractionVersionOut(BaseModel):
    """Values that were replaced and that one can go back to."""
    id: int
    status: str
    saved_by: str
    saved_at: dt.datetime | None
    replaced_at: dt.datetime


class ExtractionOut(BaseModel):
    record_id: int
    status: str
    model: str
    values: dict[str, Any]
    quotes: dict[str, Any]
    ai_values: dict[str, Any]
    text_extracted: str = ""
    error: str
    created_at: dt.datetime
    verified_at: dt.datetime | None
    verified_by: str = ""               # a name, or an email address
    flags: dict[str, Any] = {}          # {field: [severity, English sentence]}
    checks: dict[str, Any] = {}         # {field: {severity, code, ...}}, for the reader's language
    version: int = 0
    typed: list[str] = []               # the fields whose value is a person's, not the AI's
    pending: dict[str, Any] = {}        # typed over verified values, not verified yet
    edited_at: dt.datetime | None = None
    edited_by: str = ""
    failure: dict[str, Any] | None = None    # {kind, detail, provider, model, ...}
    versions: list[ExtractionVersionOut] = []

    class Config:
        from_attributes = True
