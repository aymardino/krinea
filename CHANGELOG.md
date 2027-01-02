# Changelog

What each version of Krinea contains, newest first. Version numbers follow
[semantic versioning](https://semver.org); every GitHub release is archived on
Zenodo with its own DOI.

## [Unreleased]

- **Home page.** One screen instead of a long page: what Krinea is, one button,
  and a deck of cards that shows a study being screened, extracted and counted
  in the PRISMA diagram. On a phone, the card can be swiped. The questions and
  answers stay on the Pricing page.
- **A new look, softer and rounder.** White cards on a pale blue ground, a
  typeface with rounder letters (DM Sans), large round buttons, and the tabs of
  the review in a bar at the top of the page. It holds for the whole
  application and, in part, for the public site. The dark theme takes the same
  shapes and keeps its colours.
- **Screening, on a computer.** The page fills the window and no longer
  scrolls: the list on the left and the reference in the middle scroll on their
  own, the three decision buttons always in sight. The filters open beside the
  list. The AI, the PDFs, the keywords and the shortcuts are round buttons at
  the right, which open one panel at a time and leave the width to the
  reference.
- **Full text.** A switch at the top of the reference shows the **abstract** or
  the **PDF**, which then takes the whole card. The PDF stays shown from a study
  to the next. A study without a PDF shows how to add one under its abstract.
- **Open-access PDFs, all at once.** In full-text screening, **Find open-access
  PDFs** looks for a free copy of every study without a PDF, in the background.
  The published version comes first, then the accepted manuscript. Preprints
  are left out unless you ask for them, and are then marked as such in the list
  and above the PDF. The studies left without a PDF are listed with why, and a
  link. The button of a single study follows the same order, tries every site
  that has a copy instead of one, and says which version it added.
- **AI suggestions at full text.** With the whole paper to read, the AI checks
  each criterion and answers include or exclude only when the text clearly
  supports it. When it is not sure it says maybe, and names the criterion in
  doubt and why. When only the text is sent
  (below), it is up to 300,000 characters instead of 120,000.
- **Figures.** For full-text suggestions and for extraction, Claude and Gemini
  now receive the PDF itself, with its tables and figures, up to 40 pages and
  10 MB. A larger PDF, or one they turn down, is sent as text, as before, and
  so is every PDF with DeepSeek. This costs more per study. The privacy
  policy, the terms and the security page say so.
- **Settings.** The two model fields of a review name the model used when they
  are left empty, for the AI provider chosen. A name pasted there with a
  space or a typographic hyphen, which the provider would not know, now works.
- **AI suggestions with Claude.** The recent Claude models think before they
  answer, and the limit set on the answer could be used up by the thinking
  alone: the suggestion failed with "did not return valid JSON". They now have
  room for both, for screening and extraction, and Haiku 5.5 thinks more about
  each record to screen. When no answer comes, the AI panel says whether it was
  cut off or declined by the provider.
- **Dark theme.** Krinea can be read on a dark ground: **Light**, **Dark** or
  **System** in the account menu, and at the foot of the public pages. The
  choice stays on the device. The light theme remains the one shown until
  another is chosen. PDFs, the PRISMA diagram and printed pages stay on white.
- **On a phone.** Krinea is laid out as an app: the title of the review in the
  bar at the top and its tabs at the bottom of the window. The files and the
  records of the Data page are short rows instead of wide tables, and the
  filters of the exports are folded.
- **Screening on a phone.** The list of references no longer stands above the
  one to decide: the screen is the card you swipe. The suggestion of the AI
  and the one from your decisions show at its top, then the DOI above the
  abstract, the three buttons stay under the thumb, and the views, files,
  labels, search and order are behind one button.
- **Install.** Krinea can be installed from the browser, on a phone or a
  computer, and then opens from its own icon in a window of its own: **Install
  the app** in the account menu, or the menu of the browser. The language
  chosen is now remembered for a year.
- **Screening.** An exclusion reason that is no longer in the list of the
  review shows in its field, instead of leaving it empty.
- **Screening.** A decision undone now comes back with its own date and time
  spent, so the throughput chart, the time per reviewer and the decisions
  export stay right; undoing a consensus decision puts back the consensus it
  had replaced. Every change of a decision is now kept on the server, ready
  for an export of their history.
- **Hosting.** The Render blueprint no longer has a worker service: the API runs
  the queued jobs itself (`EMBEDDED_WORKER=1`), one paid service fewer. The
  worker stays in `render.yaml` as a comment, with the steps to bring it back.
  A worker service created by an earlier version is not removed by a sync:
  delete it in the dashboard (`docs/deploy-render.md`).

## [0.4.0] - 2026-12-16

- **Screening.** A decision shows for a moment at the top of the window once
  it is recorded, in its colour and with the title of the reference decided,
  and the next reference settles in instead of replacing it at once.
- **Screening.** A reference now goes the way of your decision: right for
  include, left for exclude, up for maybe. You can take the decision that
  way too, by dragging the reference with the mouse or swiping it on a touch
  screen; released too early, it comes back and nothing is decided. A key
  held down decides once, and on a narrow screen a long exclusion reason no
  longer widens the page.
- **Screening.** A decision taken by mistake can be undone: its message at
  the top of the window now stays six seconds and carries an **Undo** button
  (key **Z**). The reference comes back on screen as it was before, with the
  reason and the note you had typed for it.
- **AI screening.** Before a run, you can type instructions for it in the AI
  panel: they are sent with the question and the criteria of the review for
  the references of that run only, and are not kept for the next one. The
  panel shows them under the result of your last run and offers to use them
  again.
- **Extraction.** On the extraction page, those who administer the review
  have an **Edit the form** button, which opens the extraction form in the
  settings of the review.
- **Documentation.** The guide no longer describes criteria per search,
  withdrawn in 0.3.0.
- **Tests.** The screening page is tested in a browser on every change: the
  keys I, M, E and Z, the buttons, the message that follows a decision, Undo,
  and the reference dragged with a mouse or swiped on a phone, each decision
  checked on the server. The tests run the built web app in front of the API.

## [0.3.0] - 2026-12-11

- **Interface.** The pages of the application have a quieter look: white
  panels on a light grey canvas under a header in the blue of the brand, the
  name and the type of the review on one line above its tabs, the key figures
  of a page in one band, and labels in plain case instead of capitals. Counts
  are written with the separators of the language (1,485 or 1 485). The words
  the French interface still showed in English (table headings, activity log,
  PRISMA counts, a few settings) are translated; what you write yourself, such
  as the fields of the extraction form, stays as you wrote it.
- **Interface.** The application takes the whole width of the window, as the
  public site does, instead of a centred column: the logo stays at the left
  edge from one to the other, and the pages use a wide screen, or the room
  gained by zooming out.
- **Settings.** The settings of a review have a menu of their sections that
  stays in view, and the AI settings come before the extraction form
  instead of after it.
- **Screening.** The filters are more compact and the order of the list sits
  at the end of their bar. The decision buttons stay at the bottom of the
  window while you read a long abstract or a PDF. The highlight keywords sit
  under the reference, their two lists side by side, instead of at the end of
  the panels on the right.
- **Screening.** The list of records shows sooner: the counts of the
  highlight keywords are no longer worked out again at each visit, which
  held up the list on a review with many records or many keywords. The
  server keeps them until the records or the keywords change, counts them
  several times faster when it has to, and the page asks for them, for the
  choices of the filters and for the AI panel once the list is there
  instead of all at once. Recording a decision, or adding a PDF to a record,
  no longer reads the decisions of the whole review to answer about that one
  record, and the page asks for the list once after a decision instead of
  twice: both weighed on the server at each decision of a review of 20,000
  records, and slowed every review on it.
- **Screening.** An imported file no longer has a sub-question and criteria of
  its own, which krinea.org offered after 0.2.0: a study found by the search
  of one sub-question and relevant to another was judged against the wrong
  one, by the AI too, and excluded. The criteria are those of the review,
  whichever search found a study. Write the sub-questions of a review with
  its research question, which the AI reads at screening and at extraction.
  The suggestions the AI made with the criteria of a search stay until it is
  run again on those records.
- **Search.** The text typed in the search box of a list is highlighted in
  yellow in the titles of the list and, while screening, in the title, the
  authors, the abstract and the keywords of the record on screen.
- **Hosting.** A small deployment can run without the worker service: with
  `EMBEDDED_WORKER=1` the API runs the queued jobs itself, which saves one
  paid service on hosts that bill each one (`docs/deploy-render.md`). The
  default is unchanged.
- **Extraction form.** A field can depend on the answer to a choice field of
  the form, set in a new "Condition" column: it is then shown, checked and
  exported only for the studies with one of the answers ticked, for example
  the fields of a full extraction against a light one. The AI still fills
  every field, so a field comes back with its value when you correct the
  answer it depends on.
- **Extraction form.** A "doi" field no longer stays empty for a study
  without a DOI: it shows the link its citation holds, and you can type a
  DOI, a handle or a link, which goes into the citation and the exports.
  The pencil next to the field changes a DOI or a link already there.
- **Fixed.** The screening pages could scroll far below their content when
  the list held suggestions from the AI or from your decisions.
- **Fixed.** On a phone, the account menu had no link to the list of reviews
  or to the documentation: it now holds both.
- **Fixed.** On a phone, the overview of a review, the extraction page and
  the settings of a review were wider than the screen, and so were the
  screening pages when a highlight keyword was longer than the screen.
- **Screening.** The views, filters and order of the list sit in a bar above
  the columns, so the list keeps its column for the references: it shows
  about five of them at least, on a small screen or zoomed in too, and stays
  in view while the page scrolls.
- **Extraction.** The list of studies can be ordered as the screening lists
  are: import order, title, year, first author or journal.
- **Exports.** The decision log, the PRISMA counts and the records export
  also come as Excel files, which a spreadsheet opens as they are, whatever
  separator it expects of a CSV.
- **PRISMA.** The boxes of the diagram are wider and as tall as their text
  needs: long source names and exclusion reasons no longer run out of
  their box, and the rows below move down.
- **Exports.** The decision log, the PRISMA counts and the records export
  can be limited to one or more imported files, for example to report each
  search of a review on its own; the records export names the file of each
  record.
- **Fixed.** PRISMA counted a database once more for each study it found
  that was merged as a duplicate: each record now counts once, for the
  database it was imported from.
- **Large reviews.** Reviews of 20,000 references and more stay within the
  memory of a small server: imports, record lists, exports and the suggestions
  learned from your decisions read and write in batches instead of holding
  everything at once, and an import no longer holds up the other users.
- **Full text and extraction.** Many PDFs can be added at once: Krinea finds
  the study of each one by its DOI (metadata, first page or file name), its
  title or its file name, and lists them for you to check, change or leave out
  before they are added.
- **Screening and extraction.** The views, files and labels of the lists (and
  the statuses in extraction) can be ticked several at once, for example the
  records you included and those you marked maybe, or two searches together.
  A record shows when it matches any value ticked in a filter, and every
  filter used; AI runs follow the same list.
- **Screening.** Suggestions learned from your own decisions, with no AI
  service: after 50 inclusions or exclusions at title and abstract (at least 5
  of each), Krinea scores how likely you are to include each reference, orders
  the list by it, shows the suggestion beside the AI's, fills in the exclusion
  reason of lookalike references, and says how reliable it is. Each reviewer's
  suggestions learn from their own decisions only.
- **Extraction.** On a wide screen, the PDF stays in view while the form
  scrolls, so the paper no longer has to be scrolled back to.
- **Fixed.** In data extraction, the AI's answers to choice fields whose options
  have capitals (such as "Capacity expansion") now show: they were saved in
  lower case and the boxes looked empty. Options are matched regardless of
  case, accents, spaces, hyphens and underscores, existing extractions
  included. An answer outside the options shows as "not in the list" instead
  of an empty choice, and an AI answer cut off before the last fields says so.
- **Extraction form.** A "doi" field holds the link of the DOI of the study's
  citation, filled in by Krinea and never asked of the AI; a study without a
  DOI lets you type it into its citation. In the Excel exports, DOIs and web
  addresses are links you can click.
- **Guide.** A user guide on the site (`/guide`, in English and French) walks
  through a review step by step; the "Documentation" link opens it.
- **Extraction form.** It can be imported from a CSV or Excel file (column
  names in English or French) and downloaded as a model; the import fills the
  form, which is saved only when you save it.
- **AI.** The AI panel takes any number of records per run, from the record
  on screen (one by default at full text, 50 at title and abstract) up to the
  whole list, and can redo the suggestions already made. A run follows the
  whole list as filtered and ordered, not only the records loaded on the page,
  and a long run lets other jobs through every 50 records.
- **Screening.** The list goes past its first 200 records, and it can be
  ordered with the AI's exclusions first. At full text, reports flagged not
  retrievable leave the records to screen and the counts of what is left, and
  the list has "No PDF yet" and "Not retrievable" views.
- **Fixed.** The AI screening now receives the review's research question,
  which it never did. In full-text screening the AI only reads records with a
  readable PDF: records without a PDF are left out, and scans without text are
  left aside, so no call is spent on a title and abstract alone.
- **Fixed.** A PDF lost from storage is cleared from its record, so it can be
  uploaded or looked for again; the full-text view can also replace or remove
  a PDF, and `/health` says where PDFs are stored.
- **Exports.** Each filter takes several values: several files, decisions,
  reasons, labels or PDF states at once.
- **Extraction.** The fields of the form can be reordered, and a field can be
  limited to the studies of some searches: a study shows, gets extracted and
  is checked with the general fields and those of its search. A field of kind
  "search", added to the form if wanted, holds the study's search (its file
  name), filled in by Krinea.
- **Files.** When duplicates are kept by the order of the imported files, each
  study belongs only to the file of the record kept: file filters, AI runs,
  keywords of each search and exports follow it. Screening exports gain a
  `file` column.

## [0.2.0] - 2026-11-20

- **AI.** New reviews use Google Gemini, with `gemini-3.8-flash` for screening
  suggestions and extraction drafts. Existing reviews keep their settings.
- **Exports.** A new Exports tab exports the records of each stage (title and
  abstract, full text, extraction) as RIS, CSV or Excel, filtered by decision,
  exclusion reason, PDF, imported file and label, with the number of records
  shown first.
- **Screening.** The exclusion reason has a "No reason" choice that empties it.
- **Fixed.** In a blind review, the decision log export no longer shows a
  reviewer the other reviewers' decisions.

## [0.1.0] - 2026-11-19

First archived release, the version running on krinea.org. DOI:
[10.5281/zenodo.24380294](https://doi.org/10.5281/zenodo.24380294).

- **Accounts and teams.** Sign-in with a password, an e-mail link or Google;
  reviews with roles and e-mail invitations.
- **Imports.** RIS, BibTeX, PubMed, Web of Science, CSV and Excel exports;
  duplicate detection with candidates to review.
- **Screening.** Title/abstract and full-text screening, blind double
  screening with conflicts and consensus, keyboard shortcuts, highlighted
  keywords, and a queue that can be ordered by title, year, first author,
  journal or AI suggestion.
- **AI assistance.** Screening suggestions and extraction drafts run as
  background jobs on Anthropic Claude, Google Gemini or DeepSeek models, with
  the reviewer's own key or included credits. A run waits out rate limits,
  stops on errors it cannot recover from (key refused, model unavailable,
  quota or credit exhausted) and says what went wrong.
- **Extraction.** Forms defined by the review authors; the AI fills each field
  with a verbatim quote, the reviewer verifies it beside the PDF, and the AI's
  values are kept next to the verified ones.
- **Full texts.** PDF upload and open-access lookup through Unpaywall.
- **Reporting.** PRISMA 2020 flow diagram and exports.
- **Interface.** English and French.
- **Engine.** `krinea_core` (MIT licence): parsers, deduplication, screening
  logic, extraction forms, LLM calls with usage, PDF text, PRISMA 2020 SVG
  renderer.
- **Streamlit edition.** The original single-user application
  (`review_app.py`), on the same engine.

[0.4.0]: https://github.com/aymardino/krinea/releases/tag/v0.4.0
[0.3.0]: https://github.com/aymardino/krinea/releases/tag/v0.3.0
[0.2.0]: https://github.com/aymardino/krinea/releases/tag/v0.2.0
[0.1.0]: https://github.com/aymardino/krinea/releases/tag/v0.1.0
