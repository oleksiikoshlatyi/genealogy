# Genealogy

Frontend-only genealogy tree editor (light, minimal UI). Build a family tree,
attach evidence documents to every person and export the result as a
self-contained mini-website that opens offline in any browser.

- Interface languages: English, Russian, Ukrainian (switch in the header; the
  choice is remembered, the mini-site defaults to the language it was exported in).
- Two spellings per person: the name as written in the documents and an
  alternative spelling (each with an optional language note). A header switch
  chooses which one the tree, list and cards show; search covers both.
- Evidence documents can optionally cite a reusable **source** (archive, book,
  website, database, family papers, oral account…) plus the exact place in it.
  Sources are exported to GEDCOM as `SOUR` records with `PAGE` citations.

> This public repository contains source code only. Personal data never goes here —
> see [SECURITY.md](SECURITY.md).
