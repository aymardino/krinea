# Decision log

Every product or technical decision taken on this project, in order, with the
reason and what it would cost to reverse. Entries marked **proposed** are
recommendations waiting for the owner's answer; they become decisions once
confirmed (or are replaced by what the owner chooses).

Format: number · date · status · decision · why · consequences / how to undo.

---

## D-01 · 2026-10-08 · decided · Leave the original prototype untouched, work in a copy

**Decision.** The project started as a PDF-extraction prototype for a
research review. The prototype's repository is left untouched; all work
happens in a copy, first named `aymardino/systematic_review`, now
`aymardino/krinea`.

**Why.** Owner's instruction. The prototype was in daily use and had to keep
working as is.

**Consequences.** Fixes made in this repository are not back-ported to the
prototype. Undo: none needed, the original is intact.

## D-02 · 2026-10-08 · decided · Remove the cached PDFs from the whole git history

**Decision.** `_pdf_cache/` (≈3.3 GB of copyrighted article PDFs) was
removed from every commit of the copy, not only from the working tree.

**Why.** Owner's instruction; GitHub refuses pushes above 2 GB; the PDFs are
third-party copyrighted material that should not ship in an open-source
repository. Result: 2.84 GB → 58 MB.

**Consequences.** The copy's commit hashes differ from the prototype's. The
prototype's other data files stayed in the working tree until they were
removed on 2026-10-09 (see D-25). Undo: impossible in this repository, but
the prototype's own repository is unaffected.

## D-03 · 2026-10-08 · decided · New GitHub repository, private at creation

**Decision.** Code lives in `aymardino/systematic_review` (renamed
`aymardino/krinea` since, see D-26), created private by the owner (the
session's GitHub integration cannot create repositories).

**Why.** A separate home for a product that will diverge from the original
tool. Private first because publishing is a one-way door; flipping to public
is one click.

**Consequences.** Make it public when the licence (D-13) and name (P-01) are
settled.

## D-04 · 2026-10-08 · decided · English for code, docs and default UI; French available in the UI

**Decision.** Source code, comments, commit messages and documentation are in
English. The interface ships in English and French with a language switch;
strings live in `i18n.py` (one dictionary per language).

**Why.** Owner's instruction; an open-source project reaches more
contributors in English; researchers in Africa work in both languages.

**Consequences.** Every new UI string needs an entry in both languages (a
test fails otherwise). Adding a language = one more dictionary.

## D-05 · 2026-10-08 · decided · Streamlit for the first version, a full web stack for the product

**Decision.** Version 1 (`review_app.py`) is a Streamlit application reusing
the existing extraction code. The product version will be a separate web
application (see P-04) with the same Python core modules.

**Why.** Streamlit gave a working seven-stage pipeline in one day, and it
validated the domain logic (parsers, dedup, screening, extraction schema)
which carries over unchanged. Streamlit cannot provide accounts, keyboard
shortcuts, a marketing site or a polished product feel.

**Consequences.** Two front ends for a while. The Streamlit app stays as the
free self-hosted "single researcher" edition.

## D-06 · 2026-10-08 · decided · SQLite for version 1, PostgreSQL for the product

**Decision.** `review.db` (SQLite) for the Streamlit edition. The web product
uses PostgreSQL from day one.

**Why.** SQLite is zero-setup and perfect for one container with a persistent
disk. PostgreSQL is needed as soon as several users write concurrently,
sessions run on several instances, or Render's managed database is used
(Render has no persistent disk on free instances, and a disk pins the
service to one instance).

**Consequences.** The product's data layer is written with SQLAlchemy so the
schema is shared; the Streamlit edition can later point at PostgreSQL too.

## D-07 · 2026-10-08 · decided · The author defines the extraction form

**Decision.** Extraction fields are per project (name, label, kind, options,
instruction for the AI, required), edited in the app, importable as JSON/CSV.
The former fixed 51-field energy schema is an importable template.

**Why.** Owner's instruction. A review tool must serve any discipline.

**Consequences.** The AI prompt, the verification form and the exports are
generated from the schema. Domain-specific consistency rules (power pools,
ISO codes) do not apply to arbitrary schemas; only generic checks do.

## D-08 · 2026-10-08 · decided · Duplicate detection strategy

**Decision.** Three signals: identical DOI; identical normalised title;
fuzzy title similarity (rapidfuzz ratio) restricted to records whose years
are within one year of each other. A fuzzy match is merged automatically
above 95 % when the year or the first author agrees and the DOIs do not
conflict; between 85 % and 95 % (or without corroboration) it is queued for
a human. The most complete record is kept and its gaps filled from the
others; sources are merged for PRISMA counts.

**Why.** DOI and title are the signals with the best precision; year and
first author remove most false positives (series of papers with near-identical
titles). Thresholds are sliders in the UI.

**Consequences.** Planned enrichment (P-07): abstract similarity as a
corroborating signal and PMID/other identifiers.

## D-09 · 2026-10-08 · decided · Screening model: one decision per reviewer and stage, consensus by rule

**Decision.** Decisions are stored per (record, stage, reviewer). A record's
status is computed: pending until the required number of reviewers decided;
include/exclude when they agree; maybe when one says maybe; conflict
otherwise. A decision recorded under the reviewer name `consensus` settles a
conflict. Blind mode hides other reviewers' decisions.

**Why.** Mirrors Rayyan's single/double screening and conflict resolution
with the simplest possible storage.

**Consequences.** The decision log is a complete audit trail (exported as
CSV). Reviewers are identified by name in version 1; by account in the
product.

## D-10 · 2026-10-08 · decided · AI is advisory, never decisive

**Decision.** AI suggestions (screening) and AI drafts (extraction) are
stored separately from human decisions and always require a human action to
become a decision. Every extracted value carries a verbatim quote.

**Why.** Methodological acceptability (PRISMA, Cochrane) and trust: the
reviewer must remain accountable for every inclusion.

**Consequences.** The product can offer "accept all suggestions above X %
confidence" as an explicit, logged bulk action, never as a default.

## D-11 · 2026-10-08 · decided · Visual identity of version 1

**Decision.** Light theme, teal primary (#0E7490), header band, stage
navigation as pills, bordered cards, green/red keyword highlighting.

**Why.** Readable for hours of screening; neutral enough to rebrand once the
name is chosen.

**Consequences.** The product gets a proper design system (P-05); the
Streamlit theme follows it.

## D-12 · 2026-10-08 · decided · Deployment of version 1: Docker + Render blueprint

**Decision.** `Dockerfile`, `docker-compose.yml` and `render.yaml` (one
Docker web service, persistent disk on `/data`, port taken from `PORT`).

**Why.** Owner wants Render; Docker keeps self-hosting identical.

**Consequences.** Persistent disks need a paid Render instance. See
`docs/deploy-render.md`.

## D-13 · 2026-10-08 · decided · Licence: AGPL-3.0 for the application, MIT for the core modules

**Decision.** The application (web app, API, Streamlit edition) is licensed
under AGPL-3.0. The reusable core modules (bibliographic parsers,
deduplication, screening logic, extraction schema) are licensed under MIT so
other tools can embed them.

**Why.** Owner's choice. AGPL keeps the code open and self-hostable while
obliging anyone who offers it as a hosted service to publish their changes,
which protects the paid hosted offer (D-15). MIT on the core maximises reuse
and goodwill in the research-software community.

**Consequences.** `LICENSE` at the root is AGPL-3.0 (`apps/api` declares
AGPL-3.0-only in its package metadata); `packages/core/LICENSE` is MIT and
`packages/core` declares MIT. A licence header (SPDX identifier) in every
source file is planned, not done yet. Contributors accept both licences and
sign off their commits (DCO, see `CONTRIBUTING.md`). The MIT licence file
added earlier at the root is replaced.

## D-14 · 2026-10-08 · decided · Product name: Tamis

**Decision.** The product is called **Tamis** (French for sieve). Repository,
package names, domain and brand follow (`tamis`, `tamis.app` to be
registered by the owner; `tamis.com` is probably taken).

**Why.** Owner's choice among the shortlist. One word, pronounceable in
French and English, describes exactly what the tool does with a search
(it sifts), and the mesh motif gives a natural logo.

**Consequences.** Rename the GitHub repository to `aymardino/tamis` (GitHub
keeps a redirect from the old name). Check trademark collisions before
launch. Register `tamis.app` and, if free, `tamis.io`.

## D-15 · 2026-10-08 · decided · Business model: open source + paid hosted service

**Decision.** The code is open source (D-13) and self-hostable for free. The
owner runs a hosted service at the product domain with three tiers:
**Free** (hosted, limits on active reviews and collaborators, bring your own
AI key), **Pro** (unlimited reviews, team features, included AI credits,
priority support), **Institution** (SSO, admin console, invoicing, data
residency). Free access for reviewers in low-income countries.

**Why.** Owner's choice. It is the model that universities trust (they can
audit and self-host) and that still funds hosting and development.
Reference points: Rayyan (Free / Essential / Advanced individual tiers,
Professional at about USD 8 per month billed yearly) and Covidence (USD 339
per review per year).

**Consequences.** The marketing site has a pricing page; billing (Stripe) and
plan limits are part of phase 4; usage metering starts in phase 1 so limits
can be enforced later.

## D-16 · 2026-10-08 · decided · AI access: bring your own key, plus included credits on paid tiers

**Decision.** Any user may store their own provider key (Anthropic, Google,
DeepSeek), encrypted at rest per user and never logged. Paid tiers include a
monthly AI budget billed at provider cost plus margin, shown as a meter in
the app. The self-hosted edition supports keys only.

**Why.** Owner's choice. Keys keep the free edition useful without the
project paying for inference; credits remove the setup barrier for
non-technical teams.

**Consequences.** The API needs a key vault (encryption key in the
environment), per-call cost accounting, and a hard stop when the budget is
exhausted. Model choice stays per project.

## D-17 · 2026-10-08 · decided · Product architecture and stack

**Decision.** Monorepo: `apps/api` (Python 3.11+, FastAPI, SQLAlchemy 2,
Alembic, PostgreSQL in production, SQLite for local development and tests),
`apps/web` (Next.js App Router, TypeScript, Tailwind, shadcn/ui, next-intl
for en/fr, TanStack Query), `packages/core` (the Python modules already
written). Background jobs run from a database-backed queue processed by a
worker process (no Redis at first). PDFs go to local disk in development
and to an S3-compatible bucket in production. Authentication: email and
password (argon2) plus magic links; Google and ORCID sign-in later.

**Why.** Reuses everything built so far; FastAPI and Next.js are the most
common pairing for this kind of product and are well supported on Render;
a database queue avoids a paid Key Value instance until load justifies it.

**Consequences.** Two languages in the repository (Python, TypeScript). CI
(`.github/workflows/ci.yml`, since D-28) runs the root and API test suites and
the web build on every push and pull request. The Streamlit edition keeps
working from `packages/core`.

## D-18 · 2026-10-08 · decided · Tamis visual identity

**Decision.** Typeface Inter for the interface and a serif (Source Serif 4)
for marketing headings; palette built on a deep teal primary (sieve/mesh
motif), warm amber accent for highlights and progress, slate neutrals;
semantic colours for decisions: green include, amber maybe, red exclude.
Light and dark themes from the same tokens. The screening workflow follows
the conventions every review tool shares (a queue of records, a reading
pane, decisions, filters, a progress overview) but the layout, components,
icons, copy and visual language are Tamis's own: no element of Rayyan's
interface is reproduced (see D-19). Keyboard shortcuts I / M / E and arrows.

**Why.** Distinct from Rayyan's indigo and Covidence's palette, readable for
long sessions, and the mesh motif makes the name visible. An original design
is also the legal posture (D-19).

**Consequences.** Tokens live in `apps/web` (CSS variables) and are mirrored
in the Streamlit theme. Rayyan screenshots are used only to list features,
never as a visual reference during design work.

## D-19 · 2026-10-08 · decided · Legal posture towards competitors

**Decision.** Tamis competes on features and openness, never by copying.
Rules: no competitor name in the product, domain, logo or metadata; no
competitor UI code, graphics, icons, colours, screenshots or copy in the
codebase or the marketing site; original layout and visual language;
comparisons on the website only as factual, verifiable statements (price,
licence, self-hosting, features) without denigration; migration helpers
only read the user's own exported files; third-party dependencies tracked
with their licences; privacy policy, terms of service and a GDPR data
processing agreement before the hosted service takes payments; hosting in
an EU region.

**Why.** Workflows and features of review software are not protected by
copyright, and building a competitor is lawful. The residual risks are
copyright on expression (code, graphics, text), trademark confusion, and, in
French law, unfair competition or parasitism when a look and feel is copied
slavishly. The rules above remove those risks. This is a working posture,
not legal advice: a lawyer reviews the terms and the brand before launch.

**Consequences.** Design reviews check originality; a `THIRD_PARTY_NOTICES`
file listing the dependencies and their licences is planned (not written
yet); the brand name is checked and filed as a trademark before public
launch.

---

## Proposed decisions (waiting for the owner)

P-01 to P-05 were decided on 2026-10-08 (see D-13 to D-18).

## D-22 · 2026-10-08 · decided · Sign in with Google (OpenID Connect)

**Decision.** Google sign-in uses the authorization-code flow handled entirely
by the API (`/auth/google/start`, `/auth/google/callback`): signed state and
nonce in a short-lived cookie, local verification of the ID token against
Google's keys, accounts matched by verified e-mail and stored as external
identities (`oauth_accounts`), so ORCID can follow the same path. The web app
only shows the button when the API reports the provider as configured.

**Why.** Researchers already have Google accounts; keeping the flow in the API
means one session mechanism (the same cookie) for every sign-in method and no
secrets in the browser.

**Consequences.** Needs an OAuth client in Google Cloud Console per
environment. Since D-23 no public API address is needed: the callback is
`<public origin>/api/auth/google/callback`.

### P-06 · PRISMA 2020

Recommendation: reproduce the official PRISMA 2020 template exactly (three
side bands Identification / Screening / Included, the two database/other
sources variants, grey optional boxes), rendered as SVG in the app and
exported as PNG, SVG and DOCX. The templates are CC BY 4.0.

### P-07 · Duplicates on abstract and keywords

Recommendation: keep title/DOI as primary signals and add abstract
similarity (TF-IDF cosine or MinHash) and shared keywords as corroboration
for the 85–95 % band, with the similarity breakdown shown to the reviewer.
Abstract-only matches are never auto-merged (conference vs journal versions
share abstracts but are different reports).

### P-08 · Charts and analytics

Recommendation: overview dashboard (imported per source, duplicates,
decisions donut, conflicts, throughput per reviewer and per day, time per
record), screening keyword counts for include/exclude filters, year and
journal distributions, source overlap, extraction dashboards per field
(counts per option, numeric distributions), all exportable.

## D-20 · 2026-10-08 · decided · Tamis product, first implementation

**Decision.** The product exists as a monorepo: `packages/core` (MIT engine),
`apps/api` (FastAPI, SQLAlchemy, PostgreSQL/SQLite), `apps/web` (Next.js 16,
TypeScript, Tailwind 4, next-intl, Radix UI primitives with Tamis's own
components, because the shadcn CLI needs network access the build
environment does not have). Fonts are embedded (Inter, Source Serif 4 via
fontsource) so builds never call Google. Charts are hand-written SVG/HTML
following the data-visualisation rules (one axis, status colours only for
statuses, labels in text ink, hover tooltips); the decision colours were
validated for colour-vision deficiency in light mode (amber moved from
#b45309 to #d97706 so that "maybe" and "exclude" stay distinguishable).

**Why.** Everything in D-17 and D-18, delivered; the environment constraints
dictated the two substitutions above.

**Consequences.** Dark mode has tokens but no toggle yet; its amber/green
pair sits in the validator's warning band and is acceptable only because
every status is also labelled. Alembic migrations replace `create_all` once
the schema stabilises. Billing (Stripe), SSO/ORCID sign-in, Rayyan/Covidence
importers, abstract-based duplicate signals and per-field extraction
dashboards are the next increments (see P-06 to P-08).

## D-21 · 2026-10-08 · decided · Deployment topology

**Decision.** Four services: `tamis-web` (Next.js standalone image),
`tamis-api` (Docker, uvicorn), `tamis-worker` (same image, `python -m
tamis_api.worker`), managed PostgreSQL. PDFs go to an S3-compatible bucket
in production (`S3_BUCKET`), or to a disk mounted at `/data` for small
self-hosted setups. `docker-compose.yml` runs the same four services on one
machine; `render.yaml` is the Render blueprint (region Frankfurt, EU). The
Streamlit edition keeps its own single-container Dockerfile at the root.

**Why.** D-17; separating the worker keeps AI batches off the request path;
a bucket keeps the API stateless so Render can scale it and no paid disk is
needed.

**Consequences.** DNS: apex to `tamis-web`, `api.` to `tamis-api`; cookies
are same-site across the two hosts. Secrets (`SECRET_KEY`, provider keys,
Resend, bucket credentials) live in the Render dashboard.

## D-23 · 2026-10-08 · decided · One public origin: the web app proxies the API

**Decision.** Browsers only talk to the web app. `apps/web/src/app/api/[...path]/route.ts`
forwards `/api/*` to the API (`API_URL`, an internal address in production) and streams
the response back, cookies included. The API builds public links (magic links,
invitations, Google redirects) from `BASE_URL` when set, otherwise from the origin the
proxy reports in `X-Tamis-Origin`, trusted only when `X-Tamis-Proxy-Key` equals the
API's `SECRET_KEY`. `DATABASE_URL` values of the form `postgres://` or `postgresql://`
are rewritten to the psycopg driver. `render.yaml` no longer hard-codes any domain.

**Why.** The first Render deployment failed three ways: Render's PostgreSQL URL
(`postgres://`) made SQLAlchemy crash at startup (hence the "server failure" mails), the
blueprint pointed the browser at `api.tamis.app` before any domain existed, and two
`onrender.com` hosts are different *sites* (the suffix is on the Public Suffix List), so
a `SameSite=Lax` session cookie set by the API would never have been sent by the web app.
One origin removes all three classes of problem and leaves one domain to buy and
configure.

**Consequences.** `NEXT_PUBLIC_API_URL` is no longer baked into the web image and is
only for calling a separately hosted API directly (CORS then applies, with
`CORS_ORIGINS`). The OAuth state cookie is scoped to `/`. The API's public hostname is
unused by the product; a custom domain goes on `tamis-web` only. Large PDF uploads and
exports stream through the Next.js server. Supersedes the DNS note in D-21.

## D-24 · 2026-10-08 · decided · Settings live where they are used

**Decision.** The screening rail edits the highlight keywords in place (chips with
match counts, add with Enter, remove with ×) and the AI panel shows the review's
provider, the key on file or the included credits, and otherwise a field to paste the
provider key right there. The review settings and the user settings keep the full
forms; the rail saves to the same endpoints.

**Why.** Founder feedback on the hosted beta: keywords and the AI key were "too far"
(two pages away) from the screen where they matter, so reviewers did not use them.

**Consequences.** Admin-only for keywords (same rule as the settings page); any
reviewer can add their own key. The run button stays disabled until a key or credits
exist, which replaces the 402 error path for most users.

## D-25 · 2026-10-08 · decided · Marketing site structure and the pages a hosted service needs

**Decision.** Header: Features · Pricing · About, the repository as an icon and a
footer link (no star counter), a menu on phones. Hero in two columns from 1024 px with
the screening preview beside the text. Trust strip with four verifiable facts, pricing
teaser, closing section "Free to try, free to leave". Footer in four columns. New pages
now: /about, /contact, /privacy, /terms, /legal (Markdown under
`apps/web/content/<locale>`, version 0.1 "under legal review"); later: /docs,
/security, /cite, /dpa, /changelog, /accessibility. Pro is a waitlist and the
Institution plan points to /contact until billing and the legal documents exist. No
e-mail address is published until a domain with working mail exists
(`NEXT_PUBLIC_CONTACT_EMAIL`); since D-28 that address is contact@krinea.org.

**Why.** Three critiques (information architecture, density at 100 % zoom, content and
trust) converged: the source link outweighed the product, the single-column hero left
half the viewport empty and pushed the product below the fold, and accounts already
exist, so GDPR article 13 and LCEN information are due now, not later.

**Consequences.** The legal texts must be read by a lawyer before any paid plan (P-09);
the publisher identity in /legal is withheld under LCEN 6-III as a non-professional
publisher until a legal entity exists. The files of the original extraction prototype
that still sat at the repository root were removed on 2026-10-09; the core package
took over the three pieces the Streamlit edition used (PDF text, Unpaywall lookup, the
energy template).

## D-26 · 2026-10-09 · decided · Renamed Tamis → Krinea

**Decision.** The product, packages (`krinea_core`, `krinea_api`), cookie, proxy headers,
Render service names, site copy and legal texts are renamed to **Krinea** (Greek *krinō*:
to separate, to judge; root of *criterion*). New mark: a circle divided by a diagonal,
two filled dots on the kept side, one hollow dot on the other. Taglines: "Systematic
reviews, judged on the evidence." / "La revue systématique, jugée sur pièces."
Domain: krinea.org (and .app when available).

**Why.** "Tamis" is a common word in French and English (a kitchen sieve) and, worse,
TAMIS is an established surgical acronym (transanal minimally invasive surgery) with
many systematic reviews on PubMed: the exact audience of this tool would have found
colorectal surgery when searching the name. Two naming rounds vetted candidates
against the web, GitHub and the founder's INPI search; Krinea had no indexed use and no
trademark hit.

**Consequences.** Earlier entries keep the historical name. GitHub repository renamed
to `aymardino/krinea` (old URLs redirect); Render services to be renamed in the
dashboard before the next blueprint sync; the first citation of the software must use
the new name.

## D-27 · 2026-10-09 · decided · One sans-serif family; wide-screen layouts

**Decision.** Headings use the same family as the body (Inter), bold, with tighter
letter-spacing; the serif display face of D-18 is dropped. The marketing container
grows to 1 400 px from 1 536 px wide, the application to 1 600 px; the screening
workbench's side columns widen on those screens.

**Why.** Founder feedback on the live site: the serif headlines read as a template
rather than as the research tools people already use, and on a 1 900 px screen the
1 150 px column left too much empty space, in the application as well as on the
marketing pages.

**Consequences.** Brand images regenerated in the sans-serif; `font-display` remains as
a class so no markup changed. Readability keeps a line length under about 80 characters
in text columns (prose pages stay at 768 px).

## D-28 · 2026-10-12 · decided · Audit after the 2026-10-11 merge

**Decision.** A review of the repository after the merge of an old local branch on
2026-10-11 led to these fixes, all in place:

- **Root shims.** `biblio.py`, `dedup.py`, `screening.py` and `extraction_schema.py` at the
  root are again shims to `krinea_core` (the merge had replaced them with stale copies).
  `tests/test_shims.py` fails as soon as a root module stops being the engine module.
  `requirements.txt` installs `./packages/core`, and the root `Dockerfile` copies it.
- **Account pre-hijacking.** When a sign-in link or a Google sign-in verifies an address
  that had never been verified, the API clears the account's password and deletes its
  other sessions, so whoever registered the address first loses access.
- **Public origin from configuration only.** The web proxy no longer derives the origin
  it reports to the API from client headers (`X-Forwarded-Host`, `X-Forwarded-Proto`). In
  production it sends `PUBLIC_ORIGIN` (run time) or `NEXT_PUBLIC_SITE_URL` (build time,
  default `https://krinea.org`); only in development does it use the `Host` header. The
  API still prefers `BASE_URL`, which `render.yaml` declares on `tamis-api` (`sync:
  false`) and which is required in production.
- **`dev_link` fail-safe.** The sign-in link is returned in the API response only when
  debug mode is on and the link's host is `localhost` or `127.0.0.1`.
- **Secret guard.** With `KRINEA_ENV=production` the API refuses to start when
  `SECRET_KEY` is empty, shorter than 16 characters or a known placeholder (`change-me`,
  `change-me-in-production`, `dev-secret-change-me`); `docker-compose.yml` requires
  `SECRET_KEY` (`${SECRET_KEY:?…}`).
- **PDF deletion and purge.** Deleting a review, records or an import deletes their
  stored PDFs (local disk or S3). The worker deletes sign-in-link tokens older than a day
  and expired sessions, at most once an hour.
- **E-mail.** The hosted service sends through an SMTP mailbox at OVHcloud (France, EU)
  for krinea.org (`ssl0.ovh.net`, port 465); Resend remains an option. In production
  without a configured provider the API refuses to send (`502` with the reason) and the
  sign-in page hides the e-mail-link option. The public contact address is
  contact@krinea.org.
- **Compose and environment.** `docker-compose.yml` passes the SMTP and S3 settings and
  `PUBLIC_ORIGIN`, and binds the API port to the local machine only.
- **CI.** `.github/workflows/ci.yml` runs the root and API test suites and the web build
  on every push and pull request.
- **Community files.** `CONTRIBUTING.md` (licences per directory, DCO sign-off with
  `git commit -s`), `SECURITY.md` (private reporting to contact@krinea.org or through
  GitHub private vulnerability reporting), `CODE_OF_CONDUCT.md` (Contributor Covenant
  2.1) and `CITATION.cff` for release 0.1.0, which the site footer shows. One repository
  URL everywhere: https://github.com/aymardino/krinea. The energy template has 51
  fields, not 52.
- **Public pages.** The privacy policy, security page and terms describe the actual data
  flows: what each AI task sends, what Krinea stores, retention of sign-in links and
  sessions, and OVHcloud as e-mail processor.

**Why.** The merge silently reintroduced divergent copies of the engine and an outdated
README; the review then found security gaps that matter as soon as the service is public
(pre-registered accounts, a forgeable origin in e-mailed links, a development shortcut
that could leak sign-in links, placeholder secrets accepted in production), PDFs that
outlived their review, and documentation that no longer matched the code.

**Consequences.** Self-hosters upgrading must set a real `SECRET_KEY` and, on public
servers, `BASE_URL` and `PUBLIC_ORIGIN`. A password set on an account whose address was
never verified stops working at the first e-mail or Google sign-in. Undo: each item is a
separate commit and can be reverted on its own, though reverting the security items is
not advised.

### P-09 · Legal vehicle for a paid offer

Undecided; until then the hosted service stays free.

## D-29 · 2026-11-17 · decided · Which duplicate is kept; filters by imported file

**Decision.** When records are merged, the reviewer decides which one is kept, or the
review's rule does:

- **Source order.** A review can rank its databases (settings, "Preferred sources for
  duplicates", stored in `settings.source_priority`). The record from the source highest in
  the list is kept, then the most complete one, then the earliest import. A record ranks by
  its own source (the label given at import, otherwise the first source it lists), never by
  the sources it absorbed in an earlier merge. With no order saved, the rule is unchanged:
  the most complete record is kept.
- **Explicit choice on a pair.** Each pair to check offers "Keep this one" on both records
  (`POST /dedup/candidates/{id}/merge?keep={record_id}`), the record the rule would keep
  being marked as suggested; "Different, keep both" is unchanged.
- **Groups and chains.** Records certain to be the same study merge in one group whatever
  their number (union of the certain pairs, so A = B and B = C put A, B and C together). A near
  match of a record merged away, automatically or by hand, is asked about the kept record,
  once, with the best score found; a pair already answered stays answered.
- **Merging fills gaps.** The kept record keeps its own values; its empty fields are filled
  from the other records, and its sources list its own source first, then the others, so
  PRISMA counts every database the study was found in. Removed duplicates stay restorable.
- **Filter by file.** Screening and extraction lists filter by imported file
  (`import_id`). A record merged away from that file still counts for it through the
  record it was merged into. Extraction also filters by status and PDF, and "Extract with
  AI" then runs on the studies shown only.
- **AI runs stay inside the review.** Explicit `record_ids` sent to the screening or
  extraction runs are intersected with the review's own pool, and the job runners skip any
  record of another review.

## D-30 · 2026-11-17 · decided · Keywords per search; exact label filter

**Decision.** A review often runs one search per sub-question. Each imported file (one
search) can carry its own highlight keywords, stored in `criteria.search_keywords` by import
id and set with `PUT /imports/{import_id}/keywords` (administrators, like the review's own
keywords). They are highlighted in addition to the review's keywords on the records that
search found, a merged record getting the keywords of every search that found it (the record
lists them in `found_in`). The screening rail shows both lists when a file is selected.
Keywords stay shared by the team, so double screening shows everyone the same highlights,
and they remain a visual aid: eligibility criteria stay the review's own, and the AI does
not read them. Deleting an import deletes its keywords. Screening and extraction lists also
filter by label, matched exactly ("SQ1" does not match "SQ10").

## D-31 · 2026-11-17 · decided · Record kept by file order; merges can be undone

**Decision.** The review settings offer three rules for the record kept among duplicates:
the most complete one (default), the order of the imported files (for instance one file per
search query, the most reliable first; `settings.keeper_rule = "file"` with
`settings.file_priority`, a list of import ids), or the order of the databases (`"database"`,
`settings.source_priority`). Within a file or a database, the most complete record wins. A
review that saved a database order before the rule existed keeps using it.

Merges can be undone without loss. The first time a merge fills a record's gaps, its own
values are stored (`record_originals`). Restoring one duplicate recomputes the record it had
been merged into from those values and the duplicates still merged; "Restore all"
(`POST /dedup/restore-all`) brings every duplicate back and gives kept records their own
values back. Pairs answered "different" stay answered. Merges made before originals were
stored only get their list of sources put right. Deleting an import recomputes the records
that had absorbed its duplicates.

## D-32 · 2026-11-18 · decided · Pages follow background jobs; detection thresholds are kept

**Decision.** Duplicate detection, AI screening and AI extraction run in the worker in
production (`INLINE_JOBS=0`), so starting one answers at once with a queued job. The pages
now follow the job (`GET /jobs/{id}` every 1.5 seconds), show a progress bar, and refresh
their data and report the result only when it ends; a job already under way when a page
opens (after a reload, or started by a teammate) is found in `GET /reviews/{id}/jobs` and
followed too. Detection reports its progress (undoing the previous merges, comparing titles,
writing the merges) through a separate session, so the work itself stays one transaction;
SQLite allows one writer at a time, so there the bar only moves when the job ends. The worker,
once it has been up for two minutes, marks failed the jobs its previous instance left running
(a deploy or a crash stops it mid-job), so no page waits forever. The thresholds of the last
detection are saved in the review settings (`dedup_auto_threshold`, `dedup_review_threshold`,
between 50 and 100) and the sliders start from them.

**Why.** On the hosted service the page reported "0 duplicates removed" at once and showed
the new result only after a reload, with no sign that anything was running, and the
thresholds went back to 95 and 85 at every visit.

## D-33 · 2026-11-18 · decided · Screening queue filtered by several keywords; pasted keyword lists

**Decision.** A click on a highlight keyword in the screening rail adds it to the queue's
filter (a second click takes it out) instead of typing it into the search box. The filter
shows above the queue with a remove button per keyword, a choice between records that
mention all of them or at least one (`GET /records?kw=...&kw=...&kw_mode=all|any`), and
"Show all", which also clears the search box; the search box has its own clear button.
Keywords match as the counts in the rail count them (whole words, `*` as wildcard, title,
abstract and keywords), so a keyword shown with 90 records filters those 90. The keyword
fields take several keywords at once: commas, semicolons, tabs and line breaks separate
them, so a column pasted from a spreadsheet goes in as is, and the stored lists are split
the same way when read. Gemini calls are serialised, because its SDK keeps a single key
for the whole process and two users' calls made at once could otherwise swap keys.

**Why.** A pasted list became one long keyword, the only way back after a click on a
keyword was to empty the search box by hand, and two keywords could not be combined.

## D-34 · 2026-11-19 · decided · AI screening suggestions follow the queue on screen

**Decision.** "Ask the AI for suggestions" sends the records of the queue as shown (view,
file, label, keywords and search applied): its first records with neither a suggestion
nor the reviewer's decision, 50 at most per run. The AI panel says so, with the number.

**Why.** The run took the next 50 undecided records of the whole review in import order.
With a filter on, those were seldom the records on screen, so nothing seemed to happen.

## D-35 · 2026-11-19 · decided · Current Gemini models; AI runs say what went wrong

**Decision.** Gemini defaults move to `gemini-3.5-flash-lite` for screening and
`gemini-3.8-flash` for extraction, and Gemini is called through the maintained `google-genai`
SDK with one client per call (the key never goes into process-wide state, so the calls of
D-33 no longer need to be serialised). The output cap of a Gemini call is at least 8192
tokens, since its thinking counts against it, and no temperature is sent. A screening run
starts with the record on screen, then the next ones of the queue without a suggestion or
the reviewer's decision, going round to the top. A failure that every following record
would hit (key refused, model not available, quota, no credit) stops the run at once; a
rate limit is first waited out (the delay the provider asks for, one minute at most, three
times); five failures in a row stop it too. The job's result says what happened
(`error_kind`, the provider's message without the key, the model used) and the AI panel
keeps the reviewer's last run in words they can act on. The queue is fetched again each
time the run saves a suggestion, so each one shows as it comes, and the queue marks the
records that have one.

**Why.** Since 18 September 2026 Google opens the 2.5 models only to projects that used them
before: with a new key every call failed, the run reported 0 suggestions in a toast that
vanished, and the suggestions of a run that worked went to records above the one on screen.
Gemini's thinking could also use up the old 1024-token cap and leave an empty answer.

## D-36 · 2026-11-19 · decided · Screening queue in the order the reviewer picks

**Decision.** The screening queue has an order selector: import order (the default), title
A to Z or Z to A, year newest or oldest first, first author, journal, or the AI's
suggestion (include, most confident first, then maybe, then exclude, least confident
first). It is `GET /records?sort=...`, applied after every filter and before the page is
cut. Titles and names sort as one alphabetises them (accents, case and leading quotes
ignored); records without the value sorted on come last, and equal values keep the import
order. With an order other than import, the cursor is the last record of the previous page.

**Why.** The queue could only be read in import order.

## D-37 · 2026-11-19 · decided · Releases archived on Zenodo, with a changelog

**Decision.** Each GitHub release is archived by Zenodo, which gives it a DOI (one per
version, plus a concept DOI that always points to the latest). Zenodo copies its metadata
from `CITATION.cff`, which now carries the author's ORCID and affiliation. `CHANGELOG.md`
says what each version contains, and `codemeta.json` describes the software for HAL and
Software Heritage. The first release is v0.1.0, the version the site already shows (DOI
10.5281/zenodo.24380294; concept DOI 10.5281/zenodo.24380293).

**Why.** A DOI makes Krinea citable in articles and dates each version publicly; journals
for research software such as JOSS ask for tagged releases or a changelog.

**Consequences.** A new version changes the number everywhere it appears (`CITATION.cff`,
`codemeta.json`, `apps/api/pyproject.toml`, `apps/api/krinea_api/__init__.py`,
`packages/core/pyproject.toml`, `packages/core/krinea_core/__init__.py`,
`apps/web/package.json`, `apps/web/src/lib/site.ts`,
`apps/web/content/{en,fr}/about.md`, README), adds a `CHANGELOG.md` section, then gets a
tag and a GitHub release. Undo: switch the repository off in Zenodo; archived versions stay
online.

## D-38 · 2026-11-20 · decided · Gemini 3.8 Flash by default

**Decision.** New reviews use Google Gemini, and `gemini-3.8-flash` is the default model for
screening suggestions as well as extraction drafts (it replaces `gemini-3.5-flash-lite` for
screening, chosen in D-35). The default provider is `krinea_core.llm.DEFAULT_PROVIDER`; the
API reads it for the settings of a new review and for a review whose settings name no
provider, and the web app and the Streamlit edition repeat it. Existing reviews keep the
provider stored in their settings, and a model typed in the review settings still wins.

**Why.** One model for both tasks. Gemini 3.8 Flash is Google's current stable Flash model
(from 1 December 2026 Google answers `gemini-2.5-pro` requests with it), and Gemini's free
tier covers it, so a reviewer can try the AI with a free Google AI Studio key.

**Consequences.** Screening costs more per record than with Flash-Lite. Google's prices per
million tokens: 0.75 USD in and 3.75 USD out until 31 December 2026, then 1.50 and 7.50,
against 0.30 and 2.50 for `gemini-3.5-flash-lite`. A reviewer who prefers the cheaper model
types it in the review settings.

## D-39 · 2026-11-20 · decided · Exports of each stage, filtered; "No reason" in screening

**Decision.** A review has an Exports tab. It exports the records of a stage: title and
abstract screening (every unique record), full-text screening (the records kept at title and
abstract) or extraction (the studies included at full text). Filters: decision (included,
maybe, excluded, conflict, pending), exclusion reason (or excluded without one), PDF at full
text (on file, missing, not retrievable), imported file (a merged duplicate counts for every
file that found it) and label (exact match). The page shows how many records the file will
hold; formats are RIS, CSV and Excel. A screening export has one row per record, with its
status and reason at both stages, PDF, labels, notes and the files it was found in; the
reason is the one PRISMA counts (consensus first). The extraction export holds the verified
extractions, or every included study with the status of its extraction. API:
`GET /export/screening.{ris,csv,xlsx}`, `GET /export/extractions.{csv,xlsx,ris}` (with
`status`, `import_id`, `label`) and `GET /export/count`; the earlier export URLs still work.
Control characters that Excel refuses are dropped from Excel exports. In a blind review, a
member below admin gets only their own reasons and, in the decision log, only their own
decisions. The exclusion reason of the screening page has a "No reason" choice that empties
it.

**Why.** Exports were all or nothing, on the PRISMA page: the records kept after title and
abstract screening (to fetch the full texts) or the reports excluded at full text with their
reasons could only be had by filtering a full CSV by hand. The decision log gave a blind
reviewer the other reviewers' decisions. A reason chosen for an exclusion, or proposed by
the AI, could not be removed.

## D-40 · 2026-11-20 · decided · AI runs over the whole list; lists read 200 at a time

**Decision.** The AI panel of a screening page picks how many records a run takes: 50, 200,
500 or the whole list. The server reads them from the list as the page shows it (view, file,
label, keywords, search and order; `queue` in `POST /ai/screen`), whole and not only the
records the page has loaded: from the record on screen, down the list and round to the top,
without the records the reviewer decided and, unless "redo" is ticked, without those that
already have a suggestion (a redo replaces them). `POST /ai/screen/preview` says how many
records of the list a run can take and how many the next one takes; the panel shows both, and
a run of more than 500 records asks first. A run goes back in line every 50 records
(`Requeue` in `services/jobs.py`), so that the jobs queued meanwhile, anybody's, do not wait
for its end; when jobs run inline, the turns follow each other at once. The screening list is
read 200 records at a time (`GET /records?offset=`): Next and Previous go on to the next or
previous 200 at the ends of the list, as do links at both ends. The list can also be ordered
with the AI's exclusions first (`sort=ai_exclude`): exclude, the surest first, then maybe,
then include, the least sure first; records without a suggestion last.

**Why.** A run took 50 records at most, chosen among the 200 the page had loaded: once these
had a suggestion, the panel said there was nothing left to do although thousands of records
had none, and the list could not be read past its 200th record. A suggestion could not be
made again after a change of criteria or model. With a single worker (D-17), a run over
thousands of records would have held up every other job for hours.

## D-41 · 2026-11-20 · decided · Export filters take several values

**Decision.** The filters of the Exports tab (D-39) are lists to tick: decision, exclusion
reason, PDF, imported file and label each take several values. A record passes when it
matches any value ticked in a filter, and every filter used. The reason filter shows when the
exclusions are part of the export (no decision filter, or "Excluded" ticked) and keeps the
records excluded for one of the reasons ticked ("No reason given": excluded without one). The
API takes repeated parameters (`?import_id=a&import_id=b`); a single value works as before.

**Why.** The records of two searches, or the exclusions for two reasons, took two files to
merge by hand.

## D-42 · 2026-11-20 · decided · Under the file order, a record belongs to its kept file

**Decision.** When a review keeps duplicates by the order of its imported files
(`keeper_rule = "file"`, D-31), each record belongs to one file only: that of the copy kept.
The file filters of the screening, full-text and extraction lists, the AI runs that follow
them (D-40), the keywords of each search (D-30) and the file filter of the exports count it
for that file alone (`screening.in_file`); under the other rules a record still counts for
every file that found it (D-29). Screening exports add a `file` column, the file of the copy
kept, and list it first in `files`. Decisions do not move: a record is screened once, whatever
file shows it.

**Why.** A review that runs one search per sub-question screens each study against the
criteria of one search, and ranks the files to say which. Shown under every search that had
found it, a study included with the criteria of query 1 seemed included for queries 3 and 5
too.

**Consequences.** Which copy is kept is set at the last duplicate detection. Detection starts
again from scratch: a new run after screening may keep another copy of a study, and the
decisions made on the copy set aside then no longer count, until it is restored.

## D-43 · 2026-11-20 · decided · Any number of records per AI run, one at full text

**Decision.** The AI panel takes the number of records a run handles as typed, from 1 (the
record on screen, if it has neither a suggestion nor the reviewer's decision) up to the whole
list, which a link fills in. It replaces the choice between 50, 200, 500 and all (D-40). The
number starts at 50 in title and abstract screening and at 1 in full-text screening. The
preview asks the server how many records of the list a run can take, and the page works out
the next run from it, so typing the number sends no request.

**Why.** At full text the prompt holds the whole text, up to 120,000 characters: 50 records
at a time used a lot of the reviewer's API quota before they could judge the first answers.

## D-44 · 2026-11-20 · decided · AI screening reads the research question; full text or nothing

**Decision.** The screening prompt carries the review's research question (the General
settings field, `review.question`); it read `criteria.question`, which no page sets, and so
always said "(not stated)". In full-text screening, an AI run takes only the records with a
PDF, and the preview says how many of the list are left out for want of one (`no_pdf`). A
record whose PDF gives less than 500 characters of text (a scan without a text layer) is left
aside when its turn comes: the AI is not asked, the run goes on, and the result counts it
(`skipped`), which the AI panel shows.

**Why.** Without a PDF, or with a scan, the full-text prompt held only the title and abstract
while asking for a decision on the full text: a billed call whose answer said nothing more
than the first screening. And the question that frames the review never reached the AI that
screens for it.

## D-45 · 2026-11-20 · decided · A PDF lost from storage can be added again

**Decision.** When a record's PDF can no longer be read because the storage says the file is
gone (`storage.missing`: a missing local file, or a 404 from the bucket, never a network
error), Krinea clears the record's PDF (`storage.forget_if_lost`) where it notices: opening
the PDF or its text, AI screening at full text, AI extraction. The full-text view then offers
to upload the PDF or look for it again; it also has "Replace PDF" and "Remove PDF" next to
"Open PDF" (the API already had `DELETE /records/{id}/pdf`). The PDF is served with
`Cache-Control: private, no-store`, so a replaced PDF shows at once. `/health` says where PDFs
are stored (`pdf_storage`: `s3` or `local`).

**Why.** Without a bucket (`S3_BUCKET` unset), PDFs went to the API's own disk, which Render
empties at each deploy or restart, and which the worker never sees. A PDF found through the
open-access lookup vanished after a deploy: the record still pointed to it, the viewer showed
"No PDF for this record", AI screening took it for a scan, and the page offered no way to add
it again.

**Consequences.** The hosted service needs a bucket on both `tamis-api` and `tamis-worker`
(`docs/deploy-render.md`); `pdf_storage: local` on the hosted service means PDFs will be lost.

## D-46 · 2026-11-20 · decided · Reports not retrieved leave the records to screen

**Decision.** A report flagged "not retrievable" at full text (`pdf_status = not_retrieved`)
leaves the full-text "To screen" view, the full-text pool of the summary and what each
reviewer has left; the summary counts these reports (`stages.ft.not_retrieved`), and the
screening list shows the number next to the progress. The full-text list gains two views:
"No PDF yet" (records without a PDF that are not flagged, the PDFs still to find) and "Not
retrievable". Unflagging a report brings it back. PRISMA was already right: these reports go
to "Reports not retrieved" and not to the reports assessed, so they need no decision and no
exclusion reason.

**Why.** A report that cannot be obtained cannot be assessed, yet it stayed in the list to
screen and in the count of what was left, which then never reached zero; and the list had no
way to show the reports flagged, or those whose PDF was still to be found.

## D-47 · 2026-11-20 · withdrawn · Each search can have its own sub-question and criteria

**Withdrawn** by D-61 (2026-12-07).

**Decision.** An imported file (one search) can carry its own sub-question and inclusion and
exclusion criteria, stored in `criteria.search_criteria` by import id and set with
`PUT /imports/{import_id}/criteria` (administrators; empty fields remove them; deleting the
import removes them). The screening rail shows them in a "Criteria of the search" card, for
the file the list is filtered on, else for the searches the record on screen belongs to, and
administrators edit them there. AI screening gives them to the model with the review's own
question and criteria: those of the file of the copy kept under the file order (D-42), else
of every file that found the record, which is then included if it meets the criteria of at
least one of these searches (`krinea_core.screening.search_block`). The highlight keywords,
of the review or of a search, still never reach the AI (D-30).

**Why.** A review that runs one search per sub-question screens each study against the
criteria of its own search, but the AI only had the review's criteria, the same for every
search, and so could judge a study of one sub-question by the criteria of another, or by
none.

## D-48 · 2026-11-20 · decided · Extraction fields in order, general or of some searches

**Decision.** The extraction form of the settings has arrows to move a field up or down; the
order is that of the form, of the AI's instructions and of the export columns. A field can be
limited to some searches (imported files): `searches`, a list of import ids, absent for a
field asked of every study (`extraction_schema.fields_for`). A study gets the general fields
and those of the searches it belongs to (`screening.record_files`: the file of the copy kept
under the file order, D-42, else every file that found it): the extraction view shows only
these, the AI extracts only these, and only these are checked (a required field of another
search is not reported missing). Exports keep one column per field, empty where a field does
not apply; the "fields" sheet of the Excel export names the searches of each field.

**Why.** A review with one search per sub-question extracts some data from every study and
some only from the studies of one sub-question; with one form for all, the AI was asked for
fields that did not apply, and their absence was reported as an error.

## D-49 · 2026-11-21 · decided · A "search" field kind, filled in by Krinea

**Decision.** The extraction form has a field kind `search` (`extraction_schema.AUTO_KINDS`).
A review adds such a field if it wants it, where it wants it in the form. Its value is the
study's search: the name of the file of the copy kept (D-42). Krinea fills it in, in the
extraction view (read-only) and in the exports; the AI is never asked for it, nothing typed
is stored for it, and it is never reported missing. Extraction exports otherwise keep their
columns as they were: no search column unless the form has one.

**Why.** A review with one search per sub-question wants the search of each study next to
its data; the reviewer chooses whether the table carries it, and where.

## D-50 · 2026-11-21 · decided · A user guide on the site

**Decision.** The site has a user guide at `/guide` (`/fr/guide` in French), a Markdown page
like the legal ones (`apps/web/content/{en,fr}/guide.md`). It follows a review from the first
import to the PRISMA diagram, tab by tab, with the interface's own words: settings and roles,
imports, duplicates and the file order, screening, AI suggestions (what the AI receives, how a
run picks its references, cost), full texts and reports not retrieved, the extraction form
(keys, labels, kinds, fields of some searches) and verification, exports, PRISMA. The
"Documentation" link of the header and footer opens it; it used to open the README, written
for developers. A change in how a step works updates the guide in the same commit.

**Why.** Nothing explained to users how the steps fit together, nor the rules added since
release 0.1.0 (file order, criteria and fields per search, reports not retrieved, filtered
exports); journals for research software ask for user documentation too.

## D-51 · 2026-11-21 · decided · The extraction form from a spreadsheet

**Decision.** The extraction form of the settings can be imported from a CSV or Excel file
(`POST /reviews/{id}/extraction-schema/import`, administrators) and downloaded
(`GET /reviews/{id}/extraction-schema.{csv,xlsx}`). A file holds one row per field, with the
column names in the first row, in English or French (Key or Clé, Label or Libellé, Kind or
Type, Options, Instruction for the AI or Consigne pour l'IA, Required or Obligatoire, Searches
or Requêtes; `extraction_schema.HEADERS`); kinds may be written in French (texte, nombre,
liste...). A CSV may use commas, semicolons (French spreadsheets) or tabs; in an Excel file the
"fields" sheet is read when there is one, so an extraction export can serve as a model, else
the first sheet. Searches are file names of the review. The import fills the form on the
page and saves nothing: the reviewer checks it, then saves. What could not be read (an
unknown kind, an unknown file, a key used twice) comes back as warnings.

**Why.** A form of fifty fields drafted in a spreadsheet, as the protocol often is, had to be
typed again field by field.

## D-52 · 2026-11-21 · decided · The DOI from the citation, and links in Excel

**Decision.** An extraction form can have a "doi" field (`extraction_schema.AUTO_KINDS`), as it
can have a "search" one (D-49): Krinea fills it in with the link of the DOI of the study's
citation (`https://doi.org/` followed by the bare DOI, `biblio.doi_url`), and it is never asked
of the AI. The extraction view shows the link; a study whose citation has no DOI shows a box
to type it, which sets the citation's DOI (`PATCH /records/{id}`, now kept bare whatever form
it was typed in, and refused when it holds no DOI). In every Excel export, a `doi` cell keeps
its bare DOI and links to https://doi.org/, and a cell holding one web address links to it
(at most 65,000 links a sheet, Excel's limit being 65,530).

**Why.** The AI could only take the DOI from the PDF, and some PDFs do not print it, while the
imported citation nearly always has it. The bare DOI stays in the `doi` column, the form a
reference manager reads; the field holds the link, which a reader clicks.

## D-53 · 2026-11-21 · decided · Choice values written as the options are

**Decision.** The values of enum and multi fields are matched with the options regardless of
case, accents, spaces, hyphens and underscores, and written as the option is
(`extraction_schema.canonical`): when the AI answers, when a reviewer saves, when an
extraction is shown and when it is exported, so the values saved before this decision are
shown right without a migration. Yes/no fields take yes, no and their usual synonyms. An
answer that is no option is kept and flagged, and the extraction view shows it, marked "not
in the list", instead of an empty choice. The prompt asks for options copied exactly as
written. An extraction allows 200 output tokens a field (8,192 to 16,384), Gemini gets 8,192
more for its thinking on top of the answer, DeepSeek stays at 8,192, and an answer that misses
fields says so in the extraction's error instead of leaving them empty.

**Why.** The engine wrote every choice in lower case while the screen compared it with the
options as written: with options such as "Capacity expansion", every enum and multi field
looked empty although the AI had answered, quote included, and the checks, which ignored case,
raised nothing. An answer such as "not applicable" outside the options was invisible. And a
cut-off answer lost its last fields without a word, the thinking of Gemini counting against
the same 8,192 tokens as the answer.

## D-54 · 2026-11-22 · decided · Screening suggestions learned from each reviewer's decisions

**Decision.** At title and abstract, a reviewer who has made 50 inclusions or exclusions, at
least 5 of each ("maybe" teaches nothing), can compute suggestions learned from their own
decisions, with no AI service (`krinea_core.learn`). Each record is a TF-IDF vector of the
words and pairs of consecutive words of its title, keywords and abstract (accents, case and
stop words dropped, terms found in at least two records, sublinear counts, rows of unit
length), and an L2 logistic regression with both classes weighted alike learns from the
decisions. It is written in numpy, already installed through pandas, and gives the same
scores as scikit-learn's `LogisticRegression(C=1, class_weight="balanced")` (to 1e-4). A run
is a job of the worker: it scores every record of the review (duplicates aside) into
`learned_scores`, replacing the reviewer's previous scores, and keeps in `learned_runs` what
it learned from. Five-fold cross-validation on at most 1,000 decisions gives the AUC shown as
the reliability, and the boundaries of the suggestions: exclude below the 5th percentile of
the held-out scores of the reviewer's inclusions, include above the 95th percentile of those
of their exclusions, maybe between (one boundary halfway when the two part cleanly). A likely
exclusion gets the reason, among those with at least 3 excluded records, whose records it
resembles most (cosine to their centre). The list can be ordered by the scores, each record
shows its suggestion beside the AI's and fills in the suggested reason, and the panel shows the
words that weigh most and how many decisions were made since the run.

**Why.** Suggestions from the reviewer's first decisions, as Rayyan offers, without paying
for an AI service or sending the records anywhere. A fixed number of decisions rather than a
share of the review: the model learns from examples of each kind whatever the size of the
review (10% of 10,000 records is 1,000 decisions, of 200 records only 20). Boundaries from the
reviewer's own decisions rather than fixed probabilities: with this regularisation and a few
dozen decisions the probabilities stay near 0.5, and in a systematic review a suggested
exclusion must rarely be a study the reviewer would include. One model per reviewer, so blind
screening stays blind. In the worker, as a run reads the whole review: about 1 second for 600
decisions and 8 seconds for 5,000 on a laptop, more on a small server.

## D-55 · 2026-11-22 · decided · Many PDFs at once, each matched to its study

**Decision.** In full-text screening and in extraction, **Add several PDFs** takes many files.
The page sends each one to `POST /reviews/{id}/pdfs/match`, which reads it without storing it
and finds its study among those included at title and abstract (`krinea_core.pdfmatch`): by
DOI, from the document's metadata, its first page or its file name; else by title, a record's
title found at the top of the first two pages (rapidfuzz partial ratio of 90 or more, leading
the next record by 5, titles of 20 characters or more) or equal to the metadata title; else by
file name, the first author and the year set aside. A match needs one clear winner; otherwise
none is picked and the closest studies are offered first. The reviewer checks the list, changes
a study or leaves a file out, and the page then sends each PDF to its study through the
endpoint that takes one PDF. By default a study that already has a PDF keeps it, and a study
goes to one file only.

**Why.** Adding PDFs one study at a time was the slow part of full-text screening. The
reference list is never searched for DOIs, as those of other papers, often other records of
the same review, would match the wrong study. A wrong PDF means wrong extracted data, so
nothing is attached before the reviewer has seen the list. Matching without storing keeps the
server free of files nobody kept, at the cost of sending each PDF twice; a review adds a few
dozen at a time.

## D-56 · 2026-11-24 · decided · Large reviews within 512 MB

**Decision.** No request or job holds a whole review, or a whole import file, in memory.
Imports read the file as it streams from the disk copy the upload left (RIS, PubMed and Web of
Science line by line, CSV 2,000 rows at a time keeping only the columns read; BibTeX and Excel
at once) and write the records 1,000 at a time in one transaction, in a worker thread so that
the API keeps answering. Record lists read only the columns their views, filters and orders
need (abstracts only when keywords are picked) and read whole only the records of the page;
the decisions of a review are read as rows rather than mapped objects, and keyword counts as a
stream. Exports are written to a temporary file 1,000 records at a time (Excel in write-only
mode) and sent from disk. The learned suggestions (D-54) hash terms into 2^20 columns, as
scikit-learn's HashingVectorizer, so that no vocabulary is kept, build their features 4,096
records at a time in 32-bit arrays and multiply by blocks of rows. PDFs are read one at a time,
MuPDF's cache emptied after each, and the image sets `MALLOC_ARENA_MAX=2`.

Measured on 20,000 synthetic references on a laptop: importing an export that carries the
cited references (124 MB) went from +434 MB to +6 MB, opening the screening page from +124 MB
to +24 MB, the Excel export from +452 MB to +25 MB, the learned suggestions from +1,183 MB to
+170 MB.

**Why.** On 2026-11-23 a new account imported 19,846 references and the API, on Render's
Starter plan (512 MB), ran out of memory and restarted. A larger plan costs more every month;
reading and writing in batches keeps reviews of this size, and larger, on the same plan.

## D-57 · 2026-11-26 · decided · The other exports by imported file, and PRISMA sources counted once

**Decision.** The decision log, the PRISMA counts and the records export (duplicates
included) take the file filter of the other exports, several files at once, and nothing else:
PRISMA counts every decision, so decision, reason, label and PDF filters would make its
numbers wrong. With files chosen, the records export holds the records those files imported,
the decision log the decisions on the records that count for them (`scr.in_file`, D-29, D-42),
and the PRISMA counts are those of their searches alone: identified are the records the files
imported, screened the unique records that count for them, the duplicates removed the
difference, and the later counts follow the screened records. The records export gains a
`file` column. The PRISMA counts per source now count each record once, for the source it was
imported with (the label of its import, else the first source it lists), instead of every
source a record lists.

**Why.** A review that holds several searches, one per sub-question, reports each with its own
PRISMA flow, and the file filter of the exports page did not reach these exports. Without the
file order, a study that two searches found counts for both, each one's duplicates removed
being those within its own files; with it, a study counts for the file it was kept from, and
another search that found it counts it as a duplicate removed. Counting the sources each
record lists counted a database once more for each of its records merged as a duplicate: the
kept record lists the sources of its duplicates, which also count through their own records,
so the sources added up to more than the records identified.

## D-58 · 2026-12-02 · decided · A PRISMA diagram that fits its text

**Decision.** In the PRISMA diagram, a box is as tall as its text needs and never less than in
the official template; a row takes the height of its tallest box and the rows below move down.
Lines are broken by their measured width (the advance widths of Arial, with 4 % of room for a
fallback font) rather than by a count of characters, a word wider than a line is cut, and
"(n = 12)" stays whole. Boxes are 240 px wide instead of the template's 198 px; the font stays
at 9 pt. In the variants with other methods, the box of reports excluded from those methods
keeps its own height. Names are escaped once (a source or a reason holding "&" was escaped
twice).

**Why.** The height of the boxes of sources and of exclusion reasons was computed from the
number of entries, so a reason long enough to break over lines ran out of its box, above and
below. Wider boxes break fewer lines and keep the figure compact; a smaller font would be hard
to read once the figure is reduced to the width of a journal column.

## D-59 · 2026-12-04 · withdrawn · Extraction is told the sub-question of the study's search

**Withdrawn** by D-61 (2026-12-07).

**Decision.** With the form and the text of the PDF, the AI that extracts is given the research
question of the review, as before, and the sub-question of the search (imported file) the
study belongs to when that search has one (D-47): the file of the copy kept under the file
order (D-42), else every file that found the study (`ai.extraction_context`). It is read at
each extraction, so a sub-question written or changed later applies to the next extractions;
extractions already made stay as they are until they are run again. The inclusion and
exclusion criteria, of the review and of its searches, are not given, nor are the highlight
keywords.

**Why.** Screening was given the sub-questions when they were added; extraction only took the
fields of the study's search (D-48) and kept the review's question as its one line of context.
An open field ("anything the reviewer should check") was then answered against the general
question alone, and a study found for a narrower sub-question was flagged as marginal to the
review. The criteria stay out because they decide whether a study is kept: given to an
extraction, they would push the model towards the values they expect instead of what the text
says.

## D-60 · 2026-12-04 · decided · A "doi" field takes a handle or a link when there is no DOI

**Decision.** A "doi" field (D-52) holds the https://doi.org/ link of the DOI of the study's
citation or, when the citation has no DOI, the web address it holds (`biblio.study_link`: the
first http or https address of its link, the `UR` tag of a RIS file for example), in the
extraction view and in the exports. The reviewer can change what the field shows, or fill it
when the citation has neither: the box takes a DOI, a handle or a link, and the server sorts
what was typed (`biblio.doi_or_link`, the `link` of `PATCH /records/{id}`). A DOI goes to the
DOI of the citation, kept bare. A handle (`hdl:20.500.1/23`, `hdl.handle.net/20.500.1/23` or
the bare handle) becomes its address at hdl.handle.net and, like any other web address,
replaces the link of the citation. Anything else is refused and nothing is written. Typed
over a DOI, a link takes its place: the page empties the DOI in the same request.

**Why.** Conference papers, theses and reports often have no DOI but a handle or a page in a
repository. The box refused them ("This is not a DOI") and the field stayed empty, in the
form and in the exports, even when the citation already held a link. The link a database
exports is often its own page about the study, which only its subscribers open: it is shown
for what it is, with a line saying the citation has no DOI, and the reviewer can replace it
with the handle of the study. A DOI could not be corrected once typed either; the same box
now does it.

## D-61 · 2026-12-07 · decided · One set of criteria for the review: the searches lose their own

**Decision.** A search (imported file) no longer has a sub-question and inclusion and
exclusion criteria of its own: D-47 and D-59 are withdrawn. The "Criteria of the search" card
of the screening pages, `PUT /imports/{import_id}/criteria`,
`krinea_core.screening.search_block` and the `searches` argument of `build_screening_prompt`
are removed. AI screening is given the research question and the criteria of the review, the
same for every record, and an extraction the research question alone, as before D-59. The
texts written under D-47 stay where they were stored (`criteria.search_criteria`), unread and
not shown, so nothing a reviewer wrote is destroyed; deleting a file still removes its entry.
What stays tied to a search: its highlight keywords, the extraction fields limited to some
searches (D-48) and the "search" field (D-49).

**Why.** The eligibility of a study is that of the review (PRISMA 2020, item 5): it does not
depend on the search that found the study. With criteria per search, a record found by the
search of one sub-question and relevant to another was judged against the wrong
sub-question, by the reviewer reading the card and by the AI, and excluded although the
review should keep it. Under the file order (D-42) the error was built in: a record found by
several searches counts for one file only, and was screened with the criteria of that one.
A review with sub-questions writes them with its research question, which the AI reads at
screening and at extraction.

**Consequences.** The suggestions the AI made with the criteria of a search stay as they are
until the AI is run again on those records. To undo: revert the commit; the stored texts are
read again.

## D-62 · 2026-12-07 · decided · A field can depend on the answer to a choice field

**Decision.** A field of the extraction form can carry a condition, `when`: the key of a
choice field of the form (enum, multi or yesno) and one or more of its answers. The field
then applies only to the studies with one of these answers (`extraction_schema.applicable`,
compared as choices are, D-53; any of the answers ticked, for a multiple choice): the
extraction view shows it, the checks flag it and the exports fill its column for those
studies only, and the view says how many fields are left out. The AI is still asked every
field of the study, and what it answers for a field that does not apply is kept: when the
reviewer corrects the answer the field depends on, the field comes back with its value,
with no new extraction. A condition names a field without a condition of its own, and
answers that field can have; the form is refused otherwise. The form editor has a
"Condition" column, which lists the choice fields placed before the field; the form read
from or written to a spreadsheet has a "when" column, `key = answer | answer`. A condition
adds to the searches of a field (D-48): both must hold.

**Why.** Some reviews extract more from some studies than from others, by a level of
extraction or a study design decided at the top of the form. Without a condition every
study showed every field, the fields that did not concern it stayed to be skipped by hand,
and what the AI wrote in them went into the exports. The AI keeps being asked everything
because it can get the deciding answer wrong: the reviewer who corrects it should not have
to pay for a second extraction.

**Consequences.** The Streamlit edition skips the checks of the fields that do not apply,
but still shows and exports them. To undo: remove the conditions of the form.

## D-63 · 2026-12-09 · decided · The worker can run inside the API

**Decision.** With `EMBEDDED_WORKER=1` the API starts the worker loop in a thread of its own
process at start-up (`jobs.start_embedded_worker`), and the deployment needs no worker
service: jobs are queued, followed and requeued exactly as with a worker process, and the
hourly purge runs. The default is unchanged (a worker process, D-17), and `INLINE_JOBS` keeps
its meaning for development and tests. `/health` says where jobs run (`"jobs"`: `inline`,
`embedded` or `worker`). The claim of a queued job is now one conditional UPDATE, so two loops
alive at the same time, during a deploy or while a worker service is being stopped, never run
the same job; and a queue that cannot be read is read again ten seconds later instead of
ending the loop, since nothing would restart a thread as the host restarts a process.

**Why.** A host that bills each service makes the worker a third of the cost of the
services of a small deployment, for a process that waits most of the time. The hosted service
has a handful of active reviews; its bill matters more than the isolation of its jobs.

**Consequences.** The jobs share the memory and the CPU of the API: on a 512 MB instance
the learned suggestions of a 20,000-record review (D-54, about 170 MB) come on top of the
requests, the pages answer more slowly while duplicates are detected, and a job that takes
the process over its memory restarts the API as well as the job. The API must stay a single
process, as the worker is a single one. To undo: start the worker service again and remove
the variable.

## D-64 · 2026-12-10 · decided · The text searched for is highlighted

**Decision.** What is typed in the search box of a list is marked in yellow wherever the
records show it: the titles of the list, and on the screening pages the title, the authors,
the abstract and the keywords of the record on screen. It is found as the server finds it
(the text typed as a whole, anywhere in the field and whatever the case), from two characters
on. The highlight keywords keep their green and red; a passage that is both is yellow,
underlined in the colour of its keyword.

**Why.** A search narrowed the list without showing why a record was in it: the word had to
be looked for again by eye in each abstract, or added to the highlight keywords of the review
for the time of the search.

**Consequences.** A record found by its DOI alone shows no mark, the DOI being a link. The PDF
of a study is shown by the browser's own viewer, which has its own search.

## D-65 · 2026-12-12 · withdrawn · Instructions for the AI at screening, written by the authors

**Withdrawn** by D-66, the day it was made.

**Decision.** A review has an optional text of instructions for the AI
(`criteria.ai_instructions`, 4,000 characters at most), sent with the research question and
the criteria for every screening suggestion, at both stages, under a heading of its own after
the exclusion criteria. Owners and admins write it in the AI panel of the screening pages just
before a run, which saves it first when it changed, or with the criteria in the settings;
reviewers read it in the panel. A run carries the text as it was when it started (job
payload): changing it for the next run does not reach the one under way. Extraction is not
concerned: its guidance is the hint of each field.

**Why.** Since D-61 the AI is given the question and the criteria of the review and nothing
else. What a reviewer wants to tell it beyond them (the sub-questions, a borderline case, a
definition, a correction after reading its first suggestions) had no place but the criteria
themselves, which are the protocol's and are read by people too. The text belongs to the
review instead of being typed for one run and lost: co-reviewers see what the AI was told, and
the next run tells it the same.

**Consequences.** The text goes with every record, hence the limit. Suggestions already made
keep what they were made with until the AI is run again on those records. The text can be
changed between two runs on different files, which brings back the risk D-61 removed when it
narrows eligibility to one search: it is meant for what holds for the whole review, and the
guide says so. To undo: revert the commit; the stored text stays, unread.

## D-66 · 2026-12-12 · decided · Instructions for the AI are typed for one run and not kept

**Decision.** D-65 is withdrawn. The AI panel of the screening pages has a box,
"Instructions for this run": what a reviewer types there is sent with the question and the
criteria of the review for the records of that run only (`instructions` of
`POST /ai/screen`, 4,000 characters at most, under a heading of its own after the exclusion
criteria). The box empties once the run has started; the panel shows the text during the run
and under the result of the reviewer's last run, where it can be put back in the box. Nothing
is stored with the review and the settings have no field for it: `criteria.ai_instructions`,
written under D-65 for a few hours, is no longer read. Anyone who can run the AI can type
instructions. Extraction is not concerned: its guidance is the hint of each field.

**Why.** What was wanted was the opposite of D-65: a word to the AI about some records (those
of one search, a batch with a borderline case), added to the general criteria and gone with
the run, typed where the run is started. A text saved with the review was a second set of
criteria beside the first, and one more thing to remember to empty before the next run.

**Consequences.** A suggestion does not say which instructions it was made with: the job of
the run does while it is kept, and the activity log (`instructions` of the `ai_screen`
entry). Instructions that fit one search only can exclude a study another search should keep,
the risk D-61 removed for stored criteria: what holds for the whole review belongs in its
question and criteria, and the guide says so. To undo: revert the commit.

## D-67 · 2026-12-13 · decided · A decision shows for a moment, and the next record settles in

**Decision.** On the screening pages, once the server has recorded a decision (button, key or
accepted suggestion, consensus too), a rounded label appears under the header for a second
and a half: the decision in words, in its colour (green, amber, red), with the title of the
record decided. It takes no click, holds nothing up and is replaced by the next decision;
screen readers are told the same words. The record that takes the place of another on screen
fades in over a fifth of a second. Readers who ask their system for less motion get the label
without movement and no fade.

**Why.** In the "to screen" view a decided record gives way to the next at once: nothing said
the decision had gone through, nor which one, and two records with similar titles could be
taken for one. A key pressed by mistake went unseen.

**Consequences.** The label comes when the server has answered, not at the click: a decision
that failed shows its error instead. To undo: revert the commit.

## D-68 · 2026-12-13 · decided · The record goes the way of the decision, and is dragged or swiped there

**Decision.** On the screening pages the sheet of the record (its reading part and, at the
full-text stage, its PDF section, without the decision bar) goes the way of the decision: right
for include, left for exclude, up for maybe. A reviewer can take the decision that way. With a
mouse, the sheet is dragged by anything but its text and its controls, or by a grip at its
top. On a touch screen it is swiped sideways from anywhere but its controls, and in every
direction from the grip. What moves is a copy of the part of the sheet seen in the window, in a
layer above the page, with the word of the decision on it: the word and a tint grow with the
distance, and past a line (three tenths of the width of the sheet, between 90 and 170 px; a
fifth of the height of the window upwards, between 90 and 150 px) the word fills with its
colour and a release decides. A quick flick decides short of the line. A card released short of
it, or on its way back, returns to its place and nothing is decided; Escape, a second finger or
a scroll taken over by the browser do the same. Decided with a button, a key or an accepted
suggestion, the card flies off the same way. In a view the record does not leave once decided,
the card leans that way and comes back. Readers who ask their system for less motion keep the
drag, but nothing flies: a card released past the line fades where it is, and a button moves
nothing.

**Why.** The label of D-67 said which decision had been taken, but the record itself gave way
to the next without a move: the decision was wanted on the record, plainly, and a thumb was
wanted to be enough on a phone. Right for yes and left for no is what readers know from other
applications.

**Consequences.** `lib/swipe-card.ts` is plain DOM code: no package was added, and the page is
not rendered again while a pointer moves. The buttons keep their order (Include, Maybe,
Exclude) although the card includes to the right. Every way of deciding goes through one
function that takes one decision at a time, and a key held down decides once: its repeats used
to decide the records that followed. After a decision the window comes back to the top of the
next record when it was scrolled further down. The decision bar is one column below the md
width: a long exclusion reason widened it, and the page with it. Text stays selectable with a
mouse, as a press on text never starts a drag. A PDF shown in the sheet keeps the pointer for
itself: the sheet is then dragged by its grip or its margins. A decision is undone as before,
by opening the record again. To undo: revert the commit.

## D-69 · 2026-12-14 · withdrawn · An AI run can take the records the reviewer decided

**Withdrawn** the day it was made, and its code reverted: a suggestion is of no use on a record
its reviewer has already decided. A run leaves these records out, as since D-34.

**Decision.** The AI panel of a screening page has a second box, "Also take the references you
have already decided" (`decided` in `POST /ai/screen` and its preview). Ticked, a run no longer
leaves out the records the member decided; with "redo" as well, it takes the whole list. The box
is off by default. A run writes suggestions only, never a decision (D-10).

**Why.** Since D-34 a run left out the records the reviewer had decided, whatever was ticked.
A reviewer who changed the criteria, the model or the instructions of a run (D-66) and wanted
the AI's reading of records already decided had to clear each decision first, and to take it
again afterwards.

**Consequences.** The sentence of the panel says what the next run takes in each of the four
cases. In the "To screen" view the box changes nothing, as that list holds no record the
member decided. To undo: revert the commit.

## D-70 · 2026-12-14 · withdrawn · The AI puts the labels the instructions of a run name

**Withdrawn** the day it was made, and its code reverted: labels are the reviewer's to put, not
the AI's. The answer of the AI has its four keys again and a run writes suggestions only.

**Decision.** When a reviewer types instructions for a run (D-66), the prompt asks for one more
key, `labels`: the labels these instructions tell the AI to put on the study. The server keeps
those the instructions name, word for word whatever the case, in the reviewer's spelling
(`labels_asked` in `krinea_core.screening`), five at most per record, and adds them to the
labels of the record, after those already there (`with_labels`). The result of the run counts
them (`labels`) and the panel says so. Without instructions the prompt does not ask for labels
and none is put.

**Why.** A reviewer asked the AI for labels in the instructions and none came: the answer had
four keys and nothing read a fifth. Labels are the reviewer's to choose, so the AI is not left
to make them up: a label it returns that the instructions do not name is dropped, which also
keeps a model's stray words out of a field the team shares.

**Consequences.** The AI still decides nothing (D-10): it writes a label only because the
reviewer asked for it in that run, and never removes one. Instructions that describe labels
without naming them ("the country studied") put nothing: the labels have to be written out.
The suggestion does not keep which labels came from the AI. To undo: revert the commit.

## D-71 · 2026-12-15 · decided · The last decision can be undone from its message

**Decision.** On the screening pages the message that follows a decision (D-67) stays six
seconds instead of a second and a half and carries an Undo button; the key Z, alone or with
Ctrl or Cmd, does the same while the message shows and the focus is outside a text field. A
pointer over the message or the focus in it keeps it there. Undoing puts the record back as it
was for its reviewer: the decision is cleared when there was none before, and the decision it
had replaced is recorded again otherwise, with its reason and its note (a consensus decision
is cleared). The list is read again from the page the record stood on and the record comes
back on screen, with the reason and the note that had been typed for it; a short message says
the decision was undone. Only the last decision is undone this way, and nothing is decided
while a decision is being undone.

**Why.** A key (I, M, E), a click or a swipe (D-68) can decide a record its reviewer did not
mean to decide, and in the "to screen" view the record has left the list by the time the
message says so. Taking the decision back meant opening the view of one's decisions, finding
the record there and clearing its decision.

**Consequences.** Nothing new on the server: undoing uses the two requests that record and
clear a decision. The server keeps no history of decisions, so a decision recorded again takes
the date of the undo and no time spent; this only concerns a decision that had replaced
another, whose date the replacement had already taken. Labels typed with the decision stay on
the record: they belong to the record, not to the decision. For six seconds the message takes
the clicks made where it shows, under the header; it leaves at the next decision. Older
decisions are changed as before, from the views of one's decisions.

## D-72 · 2026-12-16 · decided · The screening page is tested in a browser, in CI

**Decision.** The web app has end-to-end tests, written with Playwright and run by CI after
the build (`apps/web/e2e/`, `pnpm test:e2e`). They start the API on a throwaway SQLite
database and the standalone build of the web app, as the Dockerfile serves it, and drive
Chromium. Each test signs up a user of its own and imports four references into a review of
its own, then decides as a reviewer does: the keys I, M and E, a key held down, keys typed in
a text field, the arrows and J/K, the three buttons, Undo from the message and with Z or
Ctrl+Z, the note that comes back with the reference, the sheet dragged by its grip past the
line, short of it and stopped with Escape, a press on the text, and on a phone (Pixel 7, real
touch events) a swipe sideways across the text, up from the grip, up the text and too short.
Each decision is checked on the server as well as on screen.

**Why.** D-67, D-68 and D-71 changed how a decision is taken and taken back, through code
(`lib/swipe-card.ts`, the keys of the workbench) that no test covered: CI only built the web
app. A regression there decides records the reviewer did not mean to decide, which is the
mistake these features exist to prevent.

**Consequences.** The tests read the French interface, with its words taken from
`messages/fr.json`: in the standalone build, pages of the default locale served without a
prefix (`/`, `/app/...`) answered with a redirect to themselves when the tests were written,
while `/fr/...` served normally (`next dev` does not show it). `@playwright/test` is a
development dependency; CI downloads Chromium at each run and keeps the traces of a failed
test for a week. The CI job of the web app takes a minute or two longer. Undo: remove the
steps after the build in `ci.yml`, `apps/web/e2e/` and `playwright.config.ts`.

## D-73 · 2026-12-16 · decided · Decisions keep their history, and undoing puts back the decision replaced

**Decision.** Every change of a decision is kept in a new table, `decision_events`, where rows
are only added: who changed it and when, what the decision became (nothing when it was
cleared) and what it replaced, with the date, the time spent and the person of the decision
replaced. A decision recorded one by one, in bulk, cleared or undone each leaves a row. Undoing
(D-71) is now done by the server, with `POST /records/{id}/decision/undo`: it takes back the
last change of that reviewer's decision on that record and stage, and puts back what it had
replaced with its own date, time spent and person, or clears the decision when there was none.
It refuses (409) when that change is not the caller's, is itself an undo, or no longer matches
the decision as it stands. A consensus decision undone puts back the consensus it replaced.
The time spent on the decision undone does not count. The history is not shown yet.

**Why.** The decision table holds one row per record, stage and reviewer, which a change
overwrote and a clearing deleted. A decision put back by an undo therefore took the date of
the undo and no time spent: the throughput chart counted it on the wrong day, the decisions
export showed the wrong date, the learned suggestions counted it as new and the time per
reviewer fell. A consensus undone was cleared, and D-09's audit trail had become untrue.

**Consequences.** All reads of decisions (statuses, PRISMA, exports, dashboard) are unchanged:
the `decisions` table keeps the current state. The new table is created at start-up by
`create_all()`, with no migration, and needs no back-fill since each row carries the state it
replaced. Its rows go with their record or review. The page no longer sends the decision it had
replaced; the screen is the same. An export of the history, next to the decisions export, is
the next step. To undo: drop the route and the table, and the page sends the decision replaced
again as in D-71.

## D-74 · 2026-12-22 · decided · On a phone, Krinea is an app: one card at a time, and it can be installed

**Decision.** Below 1024 px, where the pages have no room for columns side by side, the
application is laid out as a phone app. The title of the review is in the blue bar, after the
way back to the reviews, and its tabs are in a bar at the bottom of the window: Overview,
Screening, Full text and Extraction, the others behind "More". The screening pages lose the
list of records. What is left is the record to decide, with, at its top, the reviewer's own
decision if there is one, the AI's suggestion and the one learned from the reviewer's decisions
(the last two were the marks of the list). The link of its DOI is above the abstract: below it,
as first built, the decision bar hid it until one scrolled. A strip above the card goes to the
record before or after without deciding, and opens the views, files, labels, search and order in one
sheet, as chips rather than menus. The three buttons hold to the bottom, exclude at the left
and include at the right as the card goes; a line above them says what the decision would carry
(the reason suggested included) and opens the reason, the labels and the note. The panels of
the rail and the keywords are folded under the card. On the Data page the imported files and
the records become short rows, the records folded; the filters of the Exports page are folded
too. The table of the duplicates set aside and that of the extraction page stay. A web app
manifest (`app/manifest.ts`) lets a browser install Krinea; the account menu has "Install the
app", which opens the browser's dialog where there is one and says where to look elsewhere.

**Why.** On a phone the list and five menus stood above the record: one scrolled a full screen
to reach what one swipes. The swipe (D-68) already goes from a record to the next, and the two
marks of the list were the only thing read there. An installed web app needs no store, no
second code base and no release of its own.

**Consequences.** On a phone one no longer jumps to any record of the list by its title: the
search does it. The page asks the width of the window (`lib/use-narrow.ts`) instead of hiding
one layout with CSS, so that a phone does not build two hundred rows it never shows. The
buttons of a phone are in the reverse order of a computer's, which keep theirs. A finger that
swipes up from the grip has half the way to the top of the window to go at most, as the grip
is now near it. There is no service worker: the installed app needs a connection, and nothing
old is ever served from a cache; screening offline would be another decision, as decisions
would have to wait on the phone and be reconciled. The app opens on an address without a
language, so the cookie that remembers it now lasts a year instead of ending with the browser.
Undo: `useNarrow()` answering false gives the former content back, and the title and tabs of
the review layout are shown at every width again in place of `BottomNav`; the manifest and the
menu entry go on their own.

## D-82 · 2026-12-30 · decided · A dark theme, chosen by the reader

**Decision.** The dark tokens that D-18 asked for and D-20 left without a control are finished
and can be chosen: light, dark, or as the system is. The control is in the account menu of the
application and, on the public site, at the foot of the pages and in the menu of a phone. The
choice is kept in `localStorage` (`krinea-theme`) and never sent; a short script in the head puts
the class `dark` on the root before the first paint, so that a dark page does not flash white.
Without a choice the page is light, whatever the system says. In the dark theme the two ramps
(`brand`, `ink`) run the other way round, so that a class such as `text-brand-700` or
`bg-brand-50` means the same thing in both, and the `dark:` variants of the components are gone.
What carries white text (the bar of the application, the counters, the decision just taken) has
tokens of its own, ending in `-solid`. Paper stays white: the PDF viewers, the PRISMA diagram,
and any page printed, whatever the theme.

**Why.** Screening means hours in front of the same page. Forced on as they were, the old tokens
left 675 texts under the WCAG AA contrast in 28 views (21 pages on a computer, 7 on a phone).

**Consequences.** The light theme keeps its colours: the same 28 views were compared pixel by
pixel, and only the new control differs. A new surface takes `bg-card` or `bg-background`, not
`bg-white`, and a fill under white text takes a `-solid` token. The screenshots and the video of
the home page are still those of the light theme. The bar of an installed app keeps the blue of
the header, which is the same in both themes. The numbers D-75 to D-81 belonged to an interface
since withdrawn and are not used again. Undo: remove the control and the script; the tokens can
stay.

## D-83 · 2026-12-30 · decided · Claude gets room to think; a missing answer says why

**Decision.** A Claude call allows 16,384 output tokens for the thinking on top of the answer's
(1,024 for a screening suggestion, 8,192 to 16,384 for an extraction), as Gemini calls have
allowed 8,192 since D-35, and it is streamed, since the SDK refuses a plain call with a limit
that high. For screening, `claude-haiku-5-5` is asked for a high effort
(`llm.CLAUDE_SCREENING_EFFORT`); no other model is sent the setting, as the older ones refuse it.
The way a call ended is now read for the three providers: an answer cut off by the limit
(`cut`) and one declined by the provider's safeguards (`refused`) have their own `error_kind`
and their own words in the AI panel. A declined call is not made a second time.

**Why.** Claude Haiku 5.5 thinks unless told otherwise, and its thinking counts against the
limit. With 1,024 tokens for both, the thinking could take everything: the reply came back
empty and the reviewer read "did not return valid JSON", with the advice to run again, about a
paper that was perfectly readable.

**Consequences.** The limit is a ceiling, not a cost: only the tokens written are billed. The
high effort (the model's own default is medium) puts the care of a suggestion before its speed
and its price: a run is slower and writes more tokens. It was not measured against reviewers'
decisions. Haiku stays the default for screening. `anthropic` 0.77 or later is needed. Undo: `CLAUDE_THINKING_TOKENS = 0` and an empty
`CLAUDE_SCREENING_EFFORT` give the former requests back.

## D-84 · 2026-12-30 · withdrawn · At full text the AI settles; "maybe" names what is missing

**Decision.** The screening prompt of the full-text stage no longer repeats the caution of the
title and abstract stage. It asks for include or exclude after each criterion is checked against
the text, and keeps "maybe" for a deciding criterion that the text does not report, or that falls
where the text is cut off or unreadable; the rationale then names the criterion and what is
missing. A study is still never excluded only because information is missing. The prompt of the
title and abstract stage is unchanged.

**Why.** "Maybe" at title and abstract sends the study to the full text. At full text there is
nothing further to read, so a "maybe" that does not say what is missing leaves the reviewer with
the whole paper to read again.

**Consequences.** Suggestions already saved stay as they are until they are asked for again.
Undo: give both stages the same sentence again in `build_screening_prompt`.

## D-85 · 2026-12-30 · decided · Up to 300,000 characters of a PDF for a screening suggestion

**Decision.** A full-text suggestion sends up to 300,000 characters of the PDF
(`ai.MAX_FULL_TEXT`) instead of 120,000. A longer document still keeps its beginning (70 %) and
its end. Extraction keeps its own limit, 800,000.

**Why.** A long article, a review or a report could pass 120,000 characters and lose its middle,
methods and results included, just where a criterion is checked.

**Consequences.** Nothing changes for a paper under the old limit. A longer one costs more, in
proportion to its text. The new limit aims to stay under 100,000 tokens, above which Claude Haiku
5.5 is billed at five times its price a token. Undo: put
120,000 back.

## D-86 · 2026-12-30 · decided · Claude and Gemini get the PDF itself, figures included

**Decision.** For a full-text suggestion and for an extraction, the PDF goes to Claude and Gemini
as a file (`llm.call_json(pdf=...)`), and the prompt asks for its tables and figures to be read.
Up to 40 pages and 10 MB (`storage.pdf_fits_ai`); a larger or encrypted PDF is sent as text, as
before. So is one the provider turns down (HTTP 400, 413 or 422), in a second call. DeepSeek
gets the text. For a value read in a figure, the quote of the extraction names the figure, and
says "approximate" when it was read off a chart. The text of the PDF is still read and stored
with the extraction, to check the values against.

**Why.** Results are often given in figures only, and tables lose their columns once turned into
text. A reviewer expects an AI that reads the paper to see what they see in it.

**Consequences.** A study costs more: Claude counts each page as text and as an image (up to
1,568 tokens more a page). The page limit bounds it, and the byte limit keeps the request within
the memory of the server (D-56). Past about 100,000 tokens, Haiku 5.5 costs five times as much a
token. Scans without a text layer are still left aside (D-44), although these models could read
them. The Streamlit edition still sends text. The privacy policy, the terms and the security page
name the file. Undo: empty `llm.PDF_PROVIDERS`.

## D-87 · 2026-12-30 · decided · At full text the AI may doubt, and says why

**Decision.** Replaces D-84. At full text the AI answers include or exclude only when the text
clearly supports it; when it is not sure it answers "maybe", and the rationale names the criterion
in doubt and why: what the text does not report, or what can be read either way.

**Why.** D-84 pressed the AI to settle. A reviewer who leans on a suggestion pays more for a wrong
include or exclude, stated with confidence, than for a doubt to settle in the PDF. What was wrong
with the former "maybe" was that it did not say what the doubt was about.

**Consequences.** More "maybe" than under D-84. Suggestions already saved stay as they are until
they are asked for again. Undo: the sentence for the full text in `build_screening_prompt`.

## D-88 · 2026-12-30 · decided · Open-access PDFs of all the studies at once, published version first

**Decision.** **Find open-access PDFs**, in the PDFs panel of full-text screening, looks up every
study without a PDF (not flagged not retrievable, with a DOI) in a background job, ten per turn of
the worker. Unpaywall says which version each open copy is: the published version is tried first,
then the accepted manuscript, on every site that has one and not only the first; a page without a
link to its PDF is read for the one it declares (`citation_pdf_url`). DOIs of arXiv, which Unpaywall does not know,
go to arXiv. A preprint is left out unless
the reviewer ticks the box, except when the reference is itself a preprint. The button of a single
study takes a preprint when there is nothing better. The version is kept (`open_access` table) and
shown above the PDF; a preprint is marked there and in the list. The studies left without a PDF are
listed with why: open but the site refuses programs, only a preprint, no open copy. A PDF added or
removed by hand clears what the lookup had found.

**Why.** The lookup existed for one study at a time, from the first full-text screen, and was never
extended when many PDFs could be added at once (D-55). It tried only the copy Unpaywall ranks best
and never said which version came: when only a preprint is open, that is the preprint, taken for the
article. Extracted values can differ between the two.

**Consequences.** Sites that refuse programs are not worked around: their link is given. Unpaywall
receives the DOI and a contact address, that of the service (`UNPAYWALL_EMAIL`) or else that of the
person searching; the privacy policy says so. PDFs found before this have no version shown. The
server refuses links to its own network, and PDFs over 50 MB. Undo: the button and the job; the
table can stay.

## D-89 · 2026-12-30 · decided · Round white cards on a pale blue ground; the screening page fills the window

**Decision.** The light theme changes: a pale blue ground (`--background` under `.app-ui`), white
cards without borders (`surface`), buttons and fields as pills, DM Sans instead of Inter. The blue
bar at the top goes; the tabs of a review stand in a white pill in the header
(`review-tabs.tsx`). The public pages keep a white ground. The dark theme (D-82) keeps its colours
and takes the shapes.

Screening from 1024 px wide: the columns fill the window (`tall:`, at least 36rem high) and the page
does not scroll. The list and the record each scroll in their own card, and the decision bar is the
foot of the record. The filters open from a button beside the search field. The panels of the right
column become round buttons, one panel open at most: beside the record from 1280 px, over it below.
At full text a switch shows the abstract or the PDF, one at a time in the same card; the PDF stays
the choice from a study to the next, and a study without one shows its abstract. A phone keeps the
layout of D-74, with the new look and the switch.

**Why.** The former light theme was found odd by its user. Eight directions, then four mixes of two of
them, were drawn before any code; this one was chosen: round shapes, the list still there, the
record in the middle with little around it. The PDF had been under the abstract, at the bottom of a
long page.

**Consequences.** The panels are one press away instead of always in sight: a run of the AI shows its
count on its button. The keys that scroll a page scroll the record. The fix of the height of the
list (`follow-top.ts`) has no more use and is removed. The screen captures and the video of the home
page still show the former look, until they are made again. Undo: the commit of this entry.

## D-90 · 2027-01-02 · decided · The Render blueprint has no worker service

**Decision.** `render.yaml` declares two services, `tamis-api` and `tamis-web`, and the database. The
API runs the queued jobs in a thread (`EMBEDDED_WORKER=1`, D-63), a value now written in the
blueprint instead of typed in the dashboard. The block of `tamis-worker` stays in the file as a
comment, with the steps to bring it back. Changes the topology of D-21 on Render only: `docker
compose` keeps its worker, and the default of the variable stays a worker process.

**Why.** The hosted service has run this way since D-63 and its worker service was deleted, but the
file still declared it: Render creates again, and bills, a service that a blueprint declares and
that was deleted by hand.

**Consequences.** Those of D-63: the jobs share the memory and the CPU of the API. A deployment made
from the former blueprint keeps its worker until it is deleted in the dashboard, since a sync
removes no service. The variable is now changed in the file, as a sync resets a fixed value. Undo:
uncomment the block and set the variable to "0", then give the worker its keys
(`docs/deploy-render.md`).

## D-91 · 2027-01-02 · decided · The home page is one screen

**Decision.** Replaces the home page of D-25. A title, a line, one button and a deck of cards
(`home-demo.tsx`), on the ground of the application (D-89). The deck follows a study: two references
are screened, the AI fills in the form of the one kept and quotes its words, a person verifies, the
PRISMA diagram draws itself. It plays alone, can be paused, and answers to the visitor: a card is
swiped or decided with its buttons, a step is chosen at the top. For those who ask for less motion
it does not play alone. The header of this page offers to sign in, the button being in the page, and
its footer keeps contact, support and the legal pages. The sections, the video and their components
are gone.

**Why.** On a phone the page was thirteen screens long, and its user found it heavy, with too much
text. What it said is elsewhere: the questions on the Pricing page, the rest in the guide and on the
About page.

**Consequences.** The studies and the figures of the deck are made up, in the language of the page,
and it is not the code of the screening page: a change of look there is to be carried over by hand.
The captures and the video in `public/` are no longer shown anywhere. Undo: the commit of this entry.
