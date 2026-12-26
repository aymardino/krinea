## Why Krinea

Krinea started as a small extraction tool. The maintainer was running a real systematic review on long-term energy-system models in Africa and needed to pull structured data out of hundreds of PDFs without losing track of where each value came from. The script grew a form, then a way to quote the source passage next to every extracted value, then a screening step so the same team could first decide which papers to read at all.

At some point it was clear that the tool was no longer a script. A review needs one place where references, decisions, conflicts, extractions and PRISMA counts live together, where two people can screen blind and then compare, and where the final diagram is computed rather than typed by hand. Krinea is that place. It is built by someone who does reviews, for people who do reviews.

## The name

*Krinea* comes from the Greek verb *krinō*: to separate, to sift, to judge. It is the root of *criterion* and *critique*. A systematic review is exactly that: thousands of records go in, a handful of included studies come out, and every decision along the way has to be explained. The mark is a circle divided in two, with what is kept on one side and what is set aside on the other.

## What Krinea is, and what it is not

Krinea is a workbench. You use it to:

- import references from RIS, BibTeX, PubMed, Web of Science, Scopus CSV or Excel files;
- remove duplicates;
- screen titles and abstracts, then full texts, alone or as a team, with single or double screening, blind mode and conflict resolution;
- extract data with an AI assistant that fills a form you designed and quotes the passages it relied on;
- report with the PRISMA 2020 counts and flow diagram;
- export your work as RIS, CSV or Excel at any time.

Krinea is not a methods authority. It does not tell you which criteria to use, how many screeners you need or when a study is good enough. Those choices are yours, and you are responsible for them.

The AI suggests; it never decides. Every suggestion is stored apart from human decisions and never counts as one. A record is included, excluded or extracted because a person said so.

For reporting, Krinea follows the PRISMA 2020 statement. The templates are reproduced under CC BY 4.0 from prisma-statement.org (Page MJ et al., BMJ 2021;372:n71).

## Open source

The application is released under the AGPL-3.0 licence. The core engine, the Python package `krinea_core` with the parsers, deduplication, screening rules and extraction schema, is released under the MIT licence so that it can be reused in other tools.

The source code is at [github.com/aymardino/krinea](https://github.com/aymardino/krinea). Anyone can self-host Krinea with Docker Compose or the Render blueprint. Issues and pull requests are welcome.

## The hosted edition

A hosted edition exists so that you can try Krinea without installing anything. It is a beta, served at krinea.org. The web app, the API, the background worker and the database run on Render in Frankfurt, Germany, in the EU.

The hosted edition is operated by the maintainer as a private individual. It is non-commercial for now and provided as is, best effort, with no uptime guarantee. No paid plan is sold yet. Pro and Institution plans are announced on the [pricing page](/pricing) and will open only once billing and legal documents are ready. When they do, paid hosted plans will fund the hosting and the maintainer's time. Whatever happens to the hosted edition, the code stays free under AGPL-3.0.

If you want to support the hosted edition, you can [buy the maintainer a coffee](https://www.buymeacoffee.com/aymardinho). Donations are voluntary, unlock nothing and are not tax deductible; they go towards the servers, the domain name and the mailbox.

See the [privacy policy](/privacy), the [terms of use](/terms) and the [legal notice](/legal) for details on data, responsibilities and publication.

## Who is behind it

Krinea is an independent project by an individual developer-researcher based in France, referred to on this site as the maintainer. There is no company or legal entity behind it yet. Krinea is not affiliated with, funded by or endorsed by any institution, company or other review tool. Contributors on GitHub are welcome and credited in the repository.

## How to cite

Cite Krinea with its DOI. The concept DOI [10.5281/zenodo.24380293](https://doi.org/10.5281/zenodo.24380293) covers every version and resolves to the latest; each release also has its own DOI on Zenodo, to cite when you need to say which version you used (it is shown in the site footer). A `CITATION.cff` file in the repository holds the full citation metadata, and GitHub offers it as "Cite this repository".

> Plakoo, K. A. (2026). Krinea [Computer software]. Zenodo. https://doi.org/10.5281/zenodo.24380293

## Contact

For bugs and public questions, use [GitHub issues](https://github.com/aymardino/krinea/issues). For private matters, see the [contact page](/contact). Security issues are reported privately, never in a public issue: see the [security page](/security).
