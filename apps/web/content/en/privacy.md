*Version 0.1, under legal review*

*Last updated: 30 December 2026*

## In short

- Krinea stores what you give it: your account details and the content of your reviews (references, PDFs, decisions, extractions).
- Your data is hosted in Frankfurt (Germany, EU). E-mails are sent from France (EU).
- We use three cookies, none for analytics or advertising, and no banner. Visits to the public pages are counted on the server, without cookies and without keeping your IP address.
- Nothing goes to an AI provider unless a reviewer in your team asks for a suggestion or an extraction.
- You can export everything at any time, delete a review yourself, and ask for your account to be deleted.
- The hosted edition is a non-commercial beta run by the maintainer, an individual based in France. This page has not yet been reviewed by a lawyer.

## Who is responsible

The hosted edition of Krinea (the beta at krinea.org) is run by the maintainer of the project, an independent developer-researcher based in France, as a natural person. Under the GDPR, the maintainer is the data controller. No legal entity exists yet and no paid plan is sold.

If you self-host Krinea (open source, AGPL-3.0), you are the controller of your own instance; this policy does not cover it.

To contact the controller, use the [contact page](/contact).

## What we store

### Your account

- Your e-mail address, which is needed to create an account, and your name, which is optional.
- If you set a password: a hash of it (Argon2id). We never store the password itself. Accounts created with a sign-in link or with Google have no password.
- If you sign in with Google: your Google account identifier and the e-mail address verified by Google. We do not receive your Google password.
- Sign-in sessions: a random token kept in an HttpOnly cookie for 30 days. The server stores only its SHA-256 hash, together with the user agent your browser sent when you signed in (browser and operating system) and the session's start and expiry dates.
- The date your account was created, the date of your last sign-in and the date your e-mail address was first verified.
- One-time sign-in links sent by e-mail: stored hashed, with the address they were sent to; valid for 20 minutes.
- Your interface language and the name of your plan.
- When an account is created, the maintainer receives a short e-mail with the address, the sign-up method and the interface language, so that new users can be welcomed and the service kept in order. The maintainer also has an administration page showing account and usage counts.

### Review content

Everything you and your team put in a review:

- imported references: titles, authors, abstracts, DOIs, keywords and other bibliographic fields;
- uploaded PDFs;
- screening decisions and their reasons, notes and labels, and the time spent on each record;
- extraction forms and the values entered or suggested;
- AI answers: screening suggestions (decision, reason, rationale, confidence) and extraction drafts (extracted values and the verbatim quotes supporting them), with the name of the model;
- the text taken from a PDF for an AI extraction;
- PRISMA counts;
- an activity log: who did what, and when;
- invitations sent by e-mail to team members;
- AI usage counters: the number of tokens of each request, with the provider and model.

If you add your own AI provider key, it is encrypted at rest (Fernet: AES-128-CBC with HMAC, key derived from the server secret), never written to logs, and you can remove it at any time.

### Technical data

Server logs are kept for 30 days for security purposes (detecting abuse, diagnosing incidents). They include IP addresses and may contain the e-mail address entered when someone asks for a sign-in link.

Audience of the public pages (home, pricing, about, contact, security, the legal pages, sign-in and sign-up): the server counts each visit with the page, the day, the interface language, the domain of the site that linked to us and a daily fingerprint computed from your IP address and browser signature with a secret that changes every day. Neither the address nor the signature is stored, and the fingerprint cannot be turned back into them. Nothing is counted inside the application, and no third party is involved.

## Why and on what legal basis

| Purpose | Data | Legal basis |
|---|---|---|
| Providing the service (account, reviews, team, exports) | Account and review content | Performance of a contract: the [terms of use](/terms) |
| Sending sign-in links and invitations | E-mail address | Performance of a contract |
| Security, abuse prevention, incident diagnosis | Server logs, IP addresses, sessions, activity log | Legitimate interest |
| AI suggestions and extractions | A record's bibliographic fields, or the text of its PDF, plus the review's question and criteria or extraction form | Your consent, given each time a reviewer triggers the feature |

Consent for AI processing is given action by action; you withdraw it by not triggering the feature or by removing your key.

We do not use your data for advertising, profiling or resale, and we do not train AI models with it.

## Cookies

Krinea uses three cookies, all necessary for the service to work:

- `krinea_session`: keeps you signed in (HttpOnly, 30 days);
- a short-lived state cookie during Google sign-in, which protects that step (10 minutes);
- a cookie that remembers your chosen interface language (one year).

No analytics, no advertising, no tracking cookies. Because every cookie is strictly necessary, no cookie banner is needed.

The theme you choose (light, dark or that of your system) is kept in the local storage of your browser. It is never sent to our servers.

## Where data is hosted and who processes it

The web application, the API, the background worker and the PostgreSQL database run on Render, Inc. in the Frankfurt region (Germany, EU). Render takes regular backups of the database. Uploaded PDFs are stored with the application data, in the EU; an EU object-storage bucket may be used later.

A few third parties process data on our behalf:

| Provider | Purpose | Location |
|---|---|---|
| Render, Inc. | Hosting (app, API, worker, database, backups) | USA company; servers in Frankfurt, EU |
| OVHcloud (OVH SAS) | Sending sign-in links and invitations from a mailbox on krinea.org | France, EU |
| Google | Optional sign-in with a Google account | USA |
| Anthropic, Google or DeepSeek | AI suggestions and extractions, only when a reviewer triggers them | Depends on the provider, may be outside the EU |
| Unpaywall (OurResearch) | Finding open-access PDFs, only when a reviewer asks for it: it receives the DOI of each study and a contact e-mail address, that of the service or, when none is set, that of the person searching | USA |

Some of these companies are established in the United States. When data leaves the EU, the transfer relies on the European Commission's standard contractual clauses or, where applicable, on the EU-US Data Privacy Framework.

## AI providers

Data leaves Krinea for an AI provider only when a user with reviewer rights triggers a suggestion (screening) or an extraction in a review. Krinea then sends to the provider configured for that review:

- for title and abstract screening: the record's bibliographic fields (title, authors, year, journal, keywords, abstract), with the review question and the inclusion and exclusion criteria;
- for full-text screening: the same, plus the record's PDF: the file itself, figures included, for Claude and Gemini, or only its text for DeepSeek and for large PDFs;
- for extraction: the PDF, as a file or as text in the same way, with the review question and the extraction form designed by the authors.

The provider is Anthropic (Claude), Google (Gemini) or DeepSeek, as set in the review. The request uses your own API key or, on paid plans once they open, keys held by the service. Each provider applies its own terms: check them before using AI on sensitive material.

Krinea stores the answers: the suggestion and its rationale for screening, the extracted values and their quotes for extraction, and the text read from the PDF for the extraction, so that reviewers can check each value against its source. It also counts the tokens of each request. AI output is stored apart from human decisions and never counts as a decision.

## How long we keep data

| Data | Retention |
|---|---|
| Account data | Life of the account |
| Reviews and their content, including PDFs and AI answers | Until the review's owner deletes them |
| Sign-in links | Valid for 20 minutes, deleted after a day |
| Sessions | 30 days, or until you sign out; expired sessions are deleted |
| Activity log | With the review |
| Server logs (IP addresses, e-mail addresses of sign-in requests) | 30 days |
| Audience counts of the public pages | 13 months |
| Backups | A limited period after deletion, as part of the host's backup cycle |

## Your rights

Under the GDPR you can:

- access the data we hold about you;
- have it corrected;
- have it erased;
- receive it in a portable format;
- object to processing based on legitimate interest;
- lodge a complaint with the CNIL (France) or with the supervisory authority of your own country.

Much of this is self-service:

- export everything from the application at any time: RIS, CSV, Excel, PRISMA;
- a review's owner can delete the review from its danger zone, which deletes its references, PDFs, decisions, AI answers and extractions;
- remove your AI provider key at any time;
- to delete your account, ask through the [contact page](/contact); it is done within 30 days.

For any other request, use the contact page. We may ask you to confirm your identity.

## Security

- Traffic between your browser and Krinea is encrypted with TLS (HTTPS).
- Browsers only talk to the web application, which reaches the API over the host's private network.
- Passwords are hashed with Argon2id; session and sign-in tokens are stored as hashes.
- AI provider keys are encrypted at rest.
- No secret is ever written to logs.
- The code is public, so anyone can audit it.

Krinea has had no external security audit and holds no certification yet. We say so plainly so you can decide what to upload. More on the [security page](/security).

## Children

Krinea is for users aged 16 and over. We do not knowingly collect data from younger people. If you think a child has created an account, tell us through the contact page and we will delete it.

## Changes to this policy

This is version 0.1, still under legal review. It will change as the service grows (paid plans, legal entity). We will tell you in the application before a material change applies. The date at the top of this page shows the current version; earlier versions stay in the public source history.
