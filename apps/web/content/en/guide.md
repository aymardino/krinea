This guide follows a review from the first import to the PRISMA diagram. Each section names the tab of the review where the work happens: Data, Screening, Full text, Extraction, PRISMA, Exports and Settings.

## Before you start

**One review, one project.** Create a review from your dashboard, then open **Settings**:

- **General**: the title and the **research question**. Write the question early: the AI reads it.
- **Screening criteria**: inclusion criteria, exclusion criteria and the list of exclusion reasons (one per line), plus the keywords highlighted in green and red.
- **Team**: invite people by e-mail and give each a role, set how many reviewers must screen each record, and turn blind mode on or off.
- **AI**: the provider and models used for suggestions and extraction (Google Gemini by default, with `gemini-3.8-flash`).

**Roles.**

- *Owner* and *Admin* change the settings, criteria, keywords and files, and settle conflicts.
- *Reviewer* screens and extracts.
- *Viewer* reads and exports.

**AI is optional.** Suggestions and extraction drafts use your own API key (Google Gemini, Anthropic Claude or DeepSeek). The key is stored encrypted, and you can add it in the AI panel of the Screening tab or in your account settings. The AI proposes and never decides: its answers are kept apart from human decisions.

**On a phone.** The tabs of a review are at the bottom of the screen, the less used ones behind **More**. Krinea can also be installed: open the account menu (your initials, at the top right) and choose **Install the app**. It then opens from its own icon, like any other app. It needs a connection.

**Dark theme.** The account menu offers **Light**, **Dark** or **System**, which follows the setting of your device. On the public site the same choice is at the foot of the pages. It is remembered on this device. PDFs, the PRISMA diagram and printed pages stay on white.

## 1. Import your searches (Data tab)

Click **Add search results** and upload your exports: RIS, BibTeX, PubMed (`.nbib`), Web of Science (`.txt`), CSV, TSV or Excel. Naming the source database (Scopus, PubMed…) is optional; PRISMA counts the records of each source.

Each file stays a separate import. You can delete it, filter the lists by it, and give it its own keywords and extraction fields. If your review has several sub-questions, import **one file per search**: the rest of Krinea can then work search by search.

## 2. Remove duplicates (Data tab)

**Detect duplicates** compares every record:

- same DOI, or identical title: always merged;
- titles at least 95 % similar (adjustable), with the same first author or the same year: merged automatically;
- titles between 85 % and 95 % similar: listed under **Pairs to check**, where you choose **Keep this one** or **Different, keep both**;
- below 85 %: different studies.

Duplicates are never deleted: they are set aside, and **Restore** or **Restore all** brings them back.

**Which record is kept.** In **Settings**, **Record kept among duplicates** offers three rules:

- the most complete record (the default);
- the order of your imported files;
- the order of the databases.

The record kept gets its empty fields filled from the others, and every source that found the study counts for PRISMA.

**One search per sub-question: choose the order of your files.** With this rule, each study belongs to the file of its kept copy, and to it alone. Everything follows that file: the file filters, the AI runs, the keywords of each search, the extraction fields of each search and the exports. Rank first the searches a study should belong to when several found it.

**Detect duplicates before screening.** A new detection starts again from scratch: the pairs you settled by hand come back to check, and if another copy of a study is kept, the decisions made on the previous copy no longer count. Avoid running it again once screening has started.

## 3. Title and abstract screening (Screening tab)

On a computer, the list is on the left and the reference in the middle. Each scrolls on its own, and the decision buttons stay under the reference while you read. The round button beside the search field opens the views, the filters and the order of the list; the line under it says what the list shows. The round buttons at the right open the **AI**, the **PDFs** (at full text), the **Keywords** and the **Shortcuts**, one at a time: press the same button again to close its panel.

**On a phone**, there is no list: the page is the reference to decide. At its top are the suggestion of the AI and the one from your decisions, when there are any, then, before the abstract, the DOI, to touch to open the article. Swipe the card, or use the three buttons under it. The line above the buttons opens the exclusion reason, the labels and the note. The arrows above the card go to another reference without deciding, and the button beside them opens the views, the filters, the search and the order described below. The AI, the keywords and the other panels are folded under the card.

**The list.**

- **Views**: To screen, Included by me, Maybe, Excluded by me, Conflicts, Included, Excluded, All. Tick several to see the references of any of them, for example *Included by me* and *Maybe*.
- **Filters**: imported file, label, and a search box. Files and labels can be ticked several at once too. A reference shows when it matches one of the views, one of the files and one of the labels ticked, and the search.
- **List order**: import order, title, year, first author, journal, *AI: include first* or *AI: exclude first*, and *Your suggestions: include first* or *exclude first* (below).
- The list loads 200 references at a time. The links at both ends, and **Next** and **Previous**, go on to the following ones.

**Deciding.**

- **Include**, **Maybe** or **Exclude**. Once the decision is recorded, it shows for a few seconds at the top of the window, in its colour, with the title of the reference decided. The reference itself goes the way of the decision: right for include, left for exclude, up for maybe. You can take the decision that way too, by dragging the reference with the mouse (by its margins or by the handle at its top, as its text stays selectable) or by swiping it on a touch screen; released too early, it comes back to its place and nothing is decided.
- When you exclude, choose an **exclusion reason**. *No reason* empties the field; a reason only counts for an exclusion.
- **Labels** (comma-separated) are shared with the team and can be filtered. A **note** stays with your decision.
- A decision taken by mistake can be undone. For six seconds, the message at the top of the window carries an **Undo** button (key **Z**): the reference comes back on screen as it was before, with the reason and the note you had typed for it, and the decision it had replaced comes back with its own date. Only the last decision is undone this way.
- For an older decision, open the view of your decisions (*Included by me*, *Maybe*, *Excluded by me*) and decide again, or use **Clear my decision**, which takes it back.
- Keyboard: **I** include, **M** maybe, **E** exclude, **Z** undoes the last decision, **←** **→** (or **J** **K**) move, **P** opens the PDF.

**Keywords.** Green and red highlights help you read; their list is under the reference. The review has its own, and each search can add its own when a file is selected. Click a keyword to show only the references that mention it; with several keywords, choose *All of them* or *At least one*. Keywords are a visual aid only: the AI never reads them.

**Working as a team.** With two reviewers or more per record (**Settings**, **Team**), a record is decided when the required decisions agree; otherwise it goes to **Conflicts**, where an admin settles it with **Resolve as consensus**. In blind mode, reviewers do not see each other's decisions; admins do.

**Suggestions from your decisions.** Once you have made 50 inclusions or exclusions, at least 5 of each (*Maybe* does not count), the **From your decisions** panel can suggest a decision for every reference, learned from your own decisions in this review. It uses no AI service and costs nothing: a small statistical model (TF-IDF and logistic regression, as some other screening tools offer) reads the titles, keywords and abstracts on the server.

- Click **Compute the suggestions**. When they are ready, the list shows first the references you are most likely to include (*Your suggestions: include first*); *Your suggestions: exclude first* shows the others first.
- Each reference shows the suggestion and its score out of 100, next to the AI's suggestion if it has one. A likely exclusion comes with the exclusion reason of the references it resembles, filled in for you.
- An exclusion is suggested only for a reference that scores below what 19 in 20 of your inclusions scored, in a test on decisions the model did not learn from.
- The panel shows how reliable the suggestions are (the AUC: the chance that a reference you included scores above one you excluded) and the words that weigh most. The more you decide, the better they get: compute them again from time to time; the panel counts the decisions made since.
- They are yours alone: each reviewer's suggestions learn from their own decisions only, so blind mode hides as much as before. They exist at title and abstract only, and never count as a decision.

## 4. AI suggestions (Screening and Full text tabs)

**What the AI receives for each reference:**

- the research question;
- the review's criteria;
- the instructions typed for the run, if any (below);
- the list of exclusion reasons;
- the record: title, abstract, keywords and so on.

At full text, Claude and Gemini also get the PDF itself, with its tables and figures, up to 40 pages and 10 MB. For a larger PDF, and with DeepSeek, the AI gets the text only, up to 300,000 characters; for a longer document, the beginning and the end. It never receives the highlight keywords.

**Instructions for one run.** Above the button, a box takes what you want to tell the AI about the references of this run, on top of the question and the criteria: a borderline case to include, a detail about the search they come from. It is sent with every reference of the run and is not kept for the next one. The panel shows it under the result of your last run, where **Use them again** puts it back in the box. Up to 4,000 characters. What holds for the whole review belongs in its question and criteria (**Settings**): instructions that fit one search only can exclude a study another search should keep.

**Running it.** In the AI panel:

- set **References per run**: 50 by default at title and abstract, 1 at full text. **The whole list** fills in the most the list allows.
- Click **Ask the AI for suggestions**.

The run starts with the reference on screen and follows the list as filtered and ordered, going back to the top at the end. It skips the references you have decided and those that already have a suggestion, unless you tick **Also redo the references that already have a suggestion**. A run of more than 500 references asks first. Long runs go on in the background, and you can keep working.

**Using a suggestion.** The reference shows the AI's decision, its confidence and its reasons. **Accept suggestion** records it as your own decision. Otherwise a suggestion never counts as a decision.

**Cost.** Each reference is one call billed to the key used, unless the provider's free tier covers it. A daily quota may stop a run; the next run picks up where it stopped.

## 5. Full-text screening (Full text tab)

This tab holds the references included at title and abstract.

**Abstract or PDF.** The switch at the top of the reference shows its abstract or its PDF, which then takes the whole card, above the decision buttons. The PDF stays shown from a study to the next; a study without a PDF shows its abstract.

**Getting the PDFs**, under the abstract of a study that has none:

- **Upload PDF**;
- **Find open-access PDF** (needs a DOI): the published version if it can be had, else the accepted manuscript, else a preprint, and Krinea says which;
- once a PDF is there, **Replace PDF** or **Remove PDF**, above it.

**Many PDFs at once.** Press **PDFs** at the right: **Add several PDFs** takes as many files as you choose, or drop. Krinea reads each one and finds its study among those included at title and abstract:

- by its DOI, in the file's metadata, on its first page or in its name (the reference list is never read: the DOIs there belong to other papers);
- otherwise by its title, found at the top of its first pages;
- otherwise by its file name, as Zotero or Mendeley write it (*Author - Year - Title.pdf*).

Nothing is added yet: a list shows each file with the study found and how. Change a study or leave a file out, then click **Add**. When two studies fit as well, none is picked and both are offered first. A study already chosen for one file cannot be chosen for another, and a study that already has a PDF keeps it unless you choose it by hand. The same button is in the Extraction tab.

**Open-access PDFs, all at once.** In the same panel, **Find open-access PDFs** looks for a free copy of every study without a PDF that has a DOI, and adds those it finds: the published version first, then the accepted manuscript. The search runs in the background, and you can keep working.

- **Preprints** are left out, as they can differ from the published article. Tick **Also add preprints when nothing better can be had** to take them: each is then marked as a preprint in the list and above its PDF. A reference that is itself a preprint is always looked for.
- **What is left** is listed afterwards: the articles that are free but whose site does not give the file to a program (open the link, download the PDF, then use **Add several PDFs**), those with only a preprint, and those with no free copy, to get through your institution.

The views **No PDF yet** and **Not retrievable** list what is missing.

**Reports you cannot obtain.** Click **Not retrievable**. The reference leaves *To screen* and the count of what is left, and PRISMA counts it among the *reports not retrieved*: it needs neither a decision nor a reason. Click again to undo.

**Deciding** works as at title and abstract, with a reason for each exclusion. PRISMA lists the full-text exclusion reasons.

**AI at full text** only takes references with a PDF. A scanned PDF without text is set aside without asking the AI, and the AI panel says how many.

## 6. Data extraction (Extraction tab)

### The form (Settings, Extraction form)

The form is the same for every study of the review, and those who administer the review edit it in its settings. On the extraction page, **Edit the form** takes them there.

Each field has:

- a **Key**: its identifier, used to store the data, as the column name in exports and in what the AI reads;
- a **Label**: the name you read in the extraction view;
- a **Kind**;
- **Options**, for the enum and multi kinds;
- an **Instruction for the AI**;
- **Searches**: which searches the field belongs to;
- **Required**: whether it must be filled in.

The arrows set the order of the fields: the order of the form, of the AI's instructions and of the export columns. **Templates** start you with a PICO form or an energy-modelling form.

**From a spreadsheet.** **Import a form (CSV, Excel)** fills the form from a file with one row per field and the column names in the first row: Key, Label, Kind, Options, Instruction for the AI, Required, Searches (the French names work too). Searches are file names, separated by `;` or `|`. Nothing is saved until you click **Save**, and Krinea lists what it could not read. **Download the form (Excel)** gives a model to fill in.

**Kinds.**

| Kind | What the AI returns |
|---|---|
| text | a short text |
| sentences | one or two sentences |
| number | a number |
| year | a year |
| yesno | yes or no |
| enum | one of the options |
| multi | one or more of the options |
| list | a comma-separated list |
| search | nothing: Krinea fills it in |
| doi | nothing: Krinea fills it in |

A *search* field is filled in by Krinea with the study's search, the name of the file of its kept copy. It is never asked of the AI. Add it only if you want that column.

A *doi* field is filled in by Krinea with the link of the DOI of the study's citation, such as `https://doi.org/10.1016/...`, which you can click in the extraction view and in the Excel export. The citation is more reliable than the PDF, which does not always print its DOI. A study whose citation has no DOI shows a box to type it in: it then goes into the citation, and into every export.

**Fields of some searches.** Leave **Searches** on *All* for a field asked of every study, or tick one or more searches. A study then shows, gets extracted and is checked with the general fields and those of its own search only.

**Do not rename a key once studies are extracted:** their values are stored under it. Change the label instead.

### Extracting and verifying

**How the AI extracts.** The AI reads each study's PDF once, with all of its fields together, and returns each value with a short verbatim quote. An instruction can therefore refer to another field by its key, for example "Strands touched other than main_strand"; place the field referred to first. Claude and Gemini read the tables and figures too, up to 40 pages and 10 MB; beyond, and with DeepSeek, the AI reads the text only. For a value read in a figure, the quote names the figure: check it on the PDF, as a value read off a chart is approximate.

**Running the AI.** **Extract with AI** runs on the studies shown that have a PDF and no draft yet; filter the list to run it on fewer. The file, label and status filters take several values, as in screening, and the list can be put in import order or ordered by title, year, first author or journal. In an open study, **Run AI again** redoes that one only.

**Verifying.** Open a study to see the values next to the PDF and its extracted text. Errors and warnings point to what needs a look: a required field left empty, a value outside the options, a missing quote. An answer of the AI that is not one of the options is shown in orange, marked "not in the list", to keep or replace. Options are matched regardless of case, accents, spaces, hyphens and underscores. If the AI's answer stops before the last fields, the study says so: run the AI again. Correct what needs it, then click **Save as verified**. The AI's values are kept next to the verified ones.

## 7. Exports (Exports tab)

**Choose the stage:**

- title and abstract screening: every record left after duplicates;
- full-text screening: the records kept at title and abstract;
- data extraction: the studies included at full text.

**Filters.** Decision, exclusion reason, PDF (at full text), imported file and label. Each filter takes several values: a record passes when it matches any value ticked in a filter, and every filter used. The number of records is shown before you download.

**Formats.** RIS for a reference manager, CSV, or Excel. To read an export in a spreadsheet, take the Excel file: it opens as it is. A CSV file separates its columns with commas and is encoded in UTF-8, which suits scripts (R, Python), but a spreadsheet set to another separator, as Excel is in French, shows it in one column.

- **Screening exports** give, for each record, its status and reason at both stages, its PDF, labels and notes, the file of its kept copy (`file`) and every file that found it (`files`).
- **Extraction exports** hold the verified extractions, or every included study with the status of its extraction. The Excel file has three sheets: values, quotes and the form.

In the Excel files, DOIs and web addresses are links you can click.

**Other exports.** The decision log, the PRISMA counts, and the records with duplicates included (with the file each came from), each as CSV or Excel. Pick one or more files to limit them to those searches: the records the files imported, the decisions on the studies that count for them, and PRISMA counts of their own. These count as identified the records the files imported, as screened the studies that count for them, and the difference as duplicates removed.

In blind mode, reviewers only export their own decisions and reasons.

## 8. PRISMA 2020 (PRISMA tab)

The counts and the flow diagram are computed from your decisions: there is nothing to retype. Choose one of the four official templates (new or updated review, with databases only or with other methods too), then **Download SVG**. The page also shows the records found in each source and the full-text exclusion reasons.

## Good practice

- Import one file per search, and set the order of your files before detecting duplicates.
- Write the research question and the criteria before running the AI. Check a few suggestions before a large run.
- Export your work regularly and keep your own copies.
