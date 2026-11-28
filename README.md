# Genealogy

Frontend-only genealogy tree editor (light, minimal UI). Build a family tree,
attach evidence documents to every person and export the result as a
self-contained mini-website that opens offline in any browser.

- Interface languages: Ukrainian, English, Polish, Slovak, Hungarian, Romanian,
  Belarusian, Russian (dropdown in the header; the choice is remembered, the mini-site defaults to the language it was exported in).
- Two spellings per person: the name as written in the documents and an
  alternative spelling (each with an optional language note). A header switch
  chooses which one the tree, list and cards show; search covers both.
- Evidence documents can optionally cite a reusable **source** (archive, book,
  website, database, family papers, oral account…) plus the exact place in it.
  Sources are exported to GEDCOM as `SOUR` records with `PAGE` citations.

- Life status per person (alive / deceased / not specified; deceased is assumed
  when a death date or place is filled) shown as a small heart icon on tree cards.
- Compact icon toolbar with instant tooltips; responsive layout down to phones,
  touch panning in every direction and pinch-to-zoom on the tree.
- GEDCOM import detects the file encoding (UTF-8/UTF-16, Windows-1251/1250/1252,
  KOI8-R, CP866, ANSEL), so trees exported by older programs keep Cyrillic and
  accented names intact.
- Quick add from the tree: right-click a card (long-press on touch, or the “+” that
  appears on hover) to add a father, mother, spouse, son, daughter, brother or sister.
- Tree cards show the birth date (DD.MM.YYYY) with place and the death date by default;
  the ⚙️ dialog chooses what cards show (places, residence, social estate, religion,
  occupation, maiden name, second spelling, spouse, photo, status, documents). The
  choice is stored in the project and carried into the mini-site.
- Brothers and sisters (full and half) are shown on the central person's row, ordered by
  birth (can be switched off in ⚙️).
- Person photo: the circle in the editor, the card context menu, or drag an image onto a
  tree card; without a photo the card shows the initial.
- Marriage as an event (date, place, divorce) per couple; GEDCOM `MARR`/`DIV`.
- 📜 Proof of descent: pick applicant and ancestor → printable report (direct-line chart,
  generation-by-generation facts and evidence with numbered appendices, parent-link proof,
  name spellings, list of gaps) or a ZIP with the report and appendix files.
- Genealogical Proof Standard helpers: evidence classification per document (original /
  derivative / authored; primary / secondary information; direct / indirect / negative
  evidence), parentage proof status with written reasoning, automatic date-plausibility
  checks (⚠ on cards, in the editor and in the report).
- Every field is optional — real research is full of unknowns.

## Development

```bash
npm ci
git config core.hooksPath .githooks   # privacy guard hooks (required)
npm run dev                           # editor at http://localhost:5173
npm run build                         # dist/index.html (editor) + dist/viewer.html (mini-site template)
```

Pushes to `main` run the guard and deploy to GitHub Pages. See
[AGENTS.md](AGENTS.md) for the code map and working rules.

> This public repository contains source code only. Personal data never goes here —
> see [SECURITY.md](SECURITY.md).
