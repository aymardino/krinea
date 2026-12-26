This guide follows a review from the first import to the PRISMA diagram. Each section names the tab of the review where the work happens: Data, Screening, Full text, Extraction, PRISMA, Exports and Settings.

## Before you start

**One review, one project.** Create a review from your dashboard, then open **Settings**:

- **General**: the title and the **research question**. Write the question early: the AI reads it.
- **Screening criteria**: inclusion criteria, exclusion criteria and the list of exclusion reasons (one per line), plus the keywords highlighted in green and red.
- **Team**: invite people by e-mail and give each a role, set how many reviewers must screen each reference (the question is also asked when you create the review), and turn blind mode on or off.
- **AI**: the provider and models used for suggestions and extraction (Google Gemini by default, with `gemini-3.8-flash`).

**Roles.**

- *Owner* and *Admin* change the settings, criteria, keywords and files, and settle conflicts.
- *Reviewer* screens and extracts.
- *Viewer* reads and exports.

**AI is optional.** Suggestions and extraction drafts use your own API key (Google Gemini, Anthropic Claude or DeepSeek). The key is stored encrypted, and you can add it in the AI panel of the Screening tab or in your account settings. The AI proposes and never decides: its answers are kept apart from human decisions.

**On a phone.** The tabs of a review are at the bottom of the screen, the less used ones behind **More**. Krinea can also be installed: open the account menu (your initials, at the top right) and choose **Install the app**. It then opens from its own icon, like any other app. It needs a connection.

## 1. Import your searches (Data tab)

Click **Add search results** and upload your exports: RIS, BibTeX, PubMed (`.nbib`), Web of Science (`.txt`), CSV, TSV or Excel. Krinea guesses the database of each file (Scopus, PubMed…); correct it if needed, since PRISMA counts the references of each database. It can also be corrected after the import. A file that is refused says why, and what to do.

Each file stays a separate import. You can delete it, filter the lists by it, and give it its own keywords and extraction fields. If your review has several sub-questions, import **one file per search**: the rest of Krinea can then work search by search.

## 2. Remove duplicates (Data tab)

**Detect duplicates** compares every reference:

- same DOI: always merged; identical title: merged too, unless the DOIs differ;
- titles at least 95 % similar (adjustable), with the same first author or the same year: merged automatically;
- titles between 85 % and 95 % similar: listed under **Pairs to check**, where you answer **Same study**, once the copy to keep is ticked, or **Different studies**;
- below 85 %: different studies.

Duplicates are never deleted: they are set aside, and **Restore** or **Restore all** brings them back.

**Which reference is kept.** In **Settings**, **Reference kept among duplicates** offers three rules:

- the most complete reference (the default);
- the order of your imported files;
- the order of the databases.

The reference kept gets its empty fields filled from the others, and every source that found the study counts for PRISMA.

**One search per sub-question: choose the order of your files.** With this rule, each study belongs to the file of its kept copy, and to it alone. Everything follows that file: the file filters, the AI runs, the keywords of each search, the extraction fields of each search and the exports. Rank first the searches a study should belong to when several found it.

**Detect duplicates before screening.** A new detection keeps to your answers: pairs you called different are not brought together again, and those you merged stay merged. With the default rule, a reference that already has a decision is kept before the others. With an order of files or databases, another copy may be kept, and the decisions made on the previous one no longer count: Krinea says how many studies are concerned.

## 3. Title and abstract screening (Screening tab)

The page has three columns: the list on the left, the reference in the middle, and on the right the **eligibility criteria**, then the panels that help you decide. The views, the filters and the order of the list are in a bar above the columns. The decision buttons stay at the bottom of the window while you read a long abstract or a PDF.

**On a phone**, there is no list: the page is the reference to decide. At its top are the suggestion of the AI and the one from your decisions, when there are any, then, before the abstract, the DOI, to touch to open the article. Swipe the card, or use the three buttons under it. The line above the buttons opens the exclusion reason, the labels and the note. Above the card, the arrows go to another reference without deciding, **Criteria** recalls what to include and exclude, and the last button opens the views, the filters, the search and the order described below. The AI, the keywords and the other panels are folded under the card.

**The list.**

- **Views**: *To screen*, *Included by me*, *Maybe, by me* and *Excluded by me*, then those of the team: *Conflicts*, *Maybe, to settle*, *Included by the team* and *Excluded by the team*. Each says how many references it holds. Tick several to see the references of any of them.
- **Filters**: imported file, label, and a search box. Files and labels can be ticked several at once too. A reference shows when it matches one of the views, one of the files and one of the labels ticked, and the search.
- **List order**: import order, your latest decisions, title, year, first author, journal, *AI: include first* or *AI: exclude first*, and *Your suggestions: include first* or *exclude first* (below).
- The view, the filters and the reference on screen are in the address of the page: you can bookmark it, send it to a colleague or reload the page without losing your place.
- The list loads 200 references at a time. The links at both ends, and **Next** and **Previous**, go on to the following ones.

**Deciding.**

- **Include**, **Maybe** or **Exclude**. The reference goes the way of the decision (right for include, left for exclude, up for maybe) and the next one comes at once. You can take the decision that way too, by dragging the reference with the mouse (by its margins or by the handle at its top, as its text stays selectable) or by swiping it on a touch screen; released too early, it comes back to its place and nothing is decided.
- **Reason, labels, note**, beside the buttons, opens what goes with a decision. The reason only counts for an exclusion, and the note stays with your decision. Labels (comma-separated) are shared with the team and can be filtered. What you typed without deciding is there when you come back to the reference.
- A decision taken by mistake can be undone. The message at the top of the window carries an **Undo** button, and the same button then stays beside the decisions (key **Z**): the reference comes back on screen with the reason and the note you had typed, and the decision it had replaced comes back with its own date. Only the last decision is undone this way.
- For an older decision, open the view of your decisions (*Included by me*, *Maybe, by me*, *Excluded by me*) and decide again, or use **Clear my decision**, which takes it back.
- If the connection drops, carry on: your decisions wait in the page and leave when it is back. Keep the page open until then; a message says how many are waiting.
- Keyboard: **I** include, **M** maybe, **E** exclude, **1** to **9** exclude with the reason of that rank in the list, **A** accept the AI's suggestion, **Z** undo the last decision, **←** **→** (or **J** **K**) move, **P** open the PDF, **?** show this list. The single-key shortcuts can be turned off in that same window, for example if you dictate your text.

**Keywords.** The words that speak for inclusion are highlighted in green with a plain underline, those that speak for exclusion in red with a dashed one; their list is under the reference. The review has its own, and each imported search can add its own when its file is selected. Click a keyword to show only the references that mention it; with several keywords, choose *All of them* or *At least one*. Keywords are a visual aid only: the AI never reads them.

**Working together.** With two reviewers or more per reference (**Settings**, **Team**), a reference waits until each has decided. Then:

- all say the same: that is the decision of the team;
- one includes and another excludes: the reference goes to **Conflicts**;
- one says "maybe": it goes to **Maybe, to settle**.

An admin then opens one of these views. The decisions of each show with their reasons and notes, above the buttons, and **Include** or **Exclude** settles it for the team. The decisions of each stay as they are, and a settlement can be taken back.

**Blind mode.** Nothing tells a reviewer what the others decided, nor even that there is a conflict. An admin, who decides too, sees the decisions of the others on a reference only after giving their own; the page only says how many people have decided.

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
- the reference: title, abstract, keywords and so on.

At full text it also gets the text of the PDF, up to 120,000 characters; for a longer document, the beginning and the end. It never receives the highlight keywords.

**Instructions for one run.** Above the button, a box takes what you want to tell the AI about the references of this run, on top of the question and the criteria: a borderline case to include, a detail about the search they come from. It is sent with every reference of the run and is not kept for the next one. The panel shows it under the result of your last run, where **Use them again** puts it back in the box. Up to 4,000 characters. What holds for the whole review belongs in its question and criteria (**Settings**): instructions that fit one search only can exclude a study another search should keep.

**Running it.** In the AI panel:

- set **References per run**: 50 by default at title and abstract, 1 at full text. **The whole list** fills in the most the list allows.
- Click **Ask the AI for suggestions**.

The run starts with the reference on screen and follows the list as filtered and ordered, going back to the top at the end. It skips the references you have decided and those that already have a suggestion, unless you tick **Also redo the references that already have a suggestion**. A run of more than 500 references asks first. Long runs go on in the background, and you can keep working.

**Using a suggestion.** The reference shows the AI's decision, its confidence and its reasons. **Accept suggestion** records it as your own decision. Otherwise a suggestion never counts as a decision.

**Cost.** Each reference is one call billed to the key used, unless the provider's free tier covers it. A daily quota may stop a run; the next run picks up where it stopped.

## 5. Full-text screening (Full text tab)

This tab holds the references included at title and abstract.

**Getting the PDFs:**

- **Upload PDF**;
- **Find open-access PDF** (needs a DOI);
- once a PDF is there, **Replace PDF** or **Remove PDF**.

**Many PDFs at once.** In the **PDFs** panel on the right, **Add several PDFs** takes as many files as you choose, or drop. Krinea reads each one and finds its study among those included at title and abstract:

- by its DOI, in the file's metadata, on its first page or in its name (the reference list is never read: the DOIs there belong to other papers);
- otherwise by its title, found at the top of its first pages;
- otherwise by its file name, as Zotero or Mendeley write it (*Author - Year - Title.pdf*).

Nothing is added yet: a list shows each file with the study found and how. Change a study or leave a file out, then click **Add**. When two studies fit as well, none is picked and both are offered first. A study already chosen for one file cannot be chosen for another, and a study that already has a PDF keeps it unless you choose it by hand. The same button is in the Extraction tab.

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

**From a spreadsheet.** **A CSV or Excel file…** fills the form from a file with one row per field and the column names in the first row: Key, Label, Kind, Options, Instruction for the AI, Required, Searches (the French names work too). Searches are file names, separated by `;` or `|`. Nothing is saved until you click **Save**, and Krinea lists what it could not read. **Download the form (Excel)** gives a model to fill in.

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

**How the AI extracts.** The AI reads each study's PDF once, with all of its fields together, and returns each value with a short verbatim quote. An instruction can therefore refer to another field by its key, for example "Strands touched other than main_strand"; place the field referred to first.

**Running the AI.** The button **Extract the studies shown with AI** runs on the studies shown that have a PDF and no draft yet; filter the list to run it on fewer. The file, label and status filters take several values, as in screening, and the list can be put in import order or ordered by title, year, first author or journal. In an open study, **Run the AI again** redoes that one only.

**Verifying.** Open a study to see the values next to the PDF and its extracted text. Errors and warnings point to what needs a look: a required field left empty, a value outside the options, a missing quote. An answer of the AI that is not one of the options is shown in orange, marked "not in the list", to keep or replace. Options are matched regardless of case, accents, spaces, hyphens and underscores. If the AI's answer stops before the last fields, the study says so: run the AI again. Correct what needs it, then click **Save as verified**. The AI's values are kept next to the verified ones.

**Nothing is lost.** What you type is saved as a draft as you go, and stays in the browser if the connection drops. Running the AI again does not replace typed or verified values without asking, and the values it replaces can be brought back.

## 7. Exports (Exports tab)

**Choose the stage:**

- title and abstract screening: every reference left after duplicates;
- full-text screening: the references kept at title and abstract;
- data extraction: the studies included at full text.

**Filters.** Decision, exclusion reason, PDF (at full text), imported file and label. Each filter takes several values: a reference passes when it matches any value ticked in a filter, and every filter used. The number of references is shown before you download.

**Formats.** RIS for a reference manager, CSV, or Excel. To read an export in a spreadsheet, take the Excel file: it opens as it is. A CSV file separates its columns with commas and is encoded in UTF-8, which suits scripts (R, Python), but a spreadsheet set to another separator, as Excel is in French, shows it in one column.

- **Screening exports** give, for each reference, its status and reason at both stages, its PDF, labels and notes, the file of its kept copy (`file`) and every file that found it (`files`).
- **Extraction exports** hold the verified extractions, or every included study with the status of its extraction. The Excel file has three sheets: values, quotes and the form.

In the Excel files, DOIs and web addresses are links you can click.

**Other exports.** The decision log, the PRISMA counts, and the references with duplicates included (with the file each came from), each as CSV or Excel. Pick one or more files to limit them to those searches: the references the files imported, the decisions on the studies that count for them, and PRISMA counts of their own. These count as identified the references the files imported, as screened the studies that count for them, and the difference as duplicates removed.

In blind mode, reviewers only export their own decisions and reasons.

## 8. PRISMA 2020 (PRISMA tab)

The counts and the flow diagram are computed from your decisions: there is nothing to retype. The boxes count settled decisions only. While work remains, the page says that the diagram is provisional and what is missing, and so does the downloaded file, with the date. Choose one of the four official templates (new or updated review, with databases only or with other methods too), then **Download SVG** or **Download PNG**. The page also shows the records found in each source and the full-text exclusion reasons.

## Good practice

- Import one file per search, and set the order of your files before detecting duplicates.
- Write the research question and the criteria before running the AI. Check a few suggestions before a large run.
- Export your work regularly and keep your own copies.
