# Working notes for contributors and coding agents

## Code map (`src/`)

| File | Purpose |
| --- | --- |
| `types.ts` | Data model (`Project`, `Person`, `NameForm`, `DocMeta`, `Source`), `normalizeProject` for older saves, name helpers |
| `store.ts` | IndexedDB persistence, project ZIP save/open |
| `App.tsx` | Editor shell: header toolbar, people list, tree, side panel |
| `PersonEditor.tsx` | Person form: two name spellings, events, family, documents, source picker |
| `PersonView.tsx` | Read-only card (used by the mini-site) |
| `Tree.tsx` | Ancestors/descendants layout, pan/zoom (mouse + touch + pinch) |
| `Viewer.tsx`, `viewer-main.tsx` | Offline mini-site (built into a single `viewer.html`) |
| `exporter.ts` | Mini-site ZIP: `index.html` + `data.js` + `docs/` + `tree.ged` |
| `gedcom.ts` | GEDCOM 5.5.1 import/export (residence `RESI/PLAC`, estate `CAST`, religion `RELI`; alt names: `NAME` + `TYPE aka` + `_ALT Y`; sources: `SOUR`/`PAGE`) |
| `encoding.ts` | GEDCOM charset detection on import: BOM / UTF-16 / strict UTF-8, else scores Windows-1251/1250/1252, KOI8-R, CP866 and declared `CHAR` (incl. ANSEL) |
| `vocab.ts` | Type-ahead suggestions for estate / religion (standard lists per UI language + values used in the project) |
| `types.ts` marriages | `Project.marriages` keyed by `marriageKey(a,b)`: date, place, divorceDate; GEDCOM FAM MARR/DIV |
| `report.ts`, `ReportDialog.tsx` | Proof-of-descent report: `ancestorsOf` (Ahnentafel numbers), `directLine`, `buildReport` (HTML + appendix list + gaps) |
| `gps.ts` | Genealogical Proof Standard: `checkPerson` date-plausibility checks, proof statuses; doc fields `sourceType`/`info`/`evidence`, `Person.parentsProof` |
| `relatives.ts` | `addRelative` / `canAddRelative` — creating a linked relative (used by the side editor and the tree context menu) |
| `CardSettings.tsx` | Dialog with checkboxes for `Project.cardFields` (what tree cards show; defaults in `defaultCardFields`) |
| `i18n.ts` | EN/RU/UK dictionaries (+ `i18n/*.json`: PL, SK, HU, RO, BE; fallback EN), `t(key, vars)`, `useLang`; Russian is the fallback |
| `names.ts`, `NameSwitch.tsx` | Original vs alternative name display mode |
| `IconButton.tsx` | Icon button with instant CSS tooltip (`data-tip`) |

## Rules

- Every user-visible string goes through `t()` and exists in all dictionaries (ru/uk/en in `i18n.ts` + `i18n/*.json`).
- New `Project`/`Person` fields must be optional-safe: add a default in `normalizeProject`.
- All person fields stay optional; no required-field validation.
- After every UI change: build, take screenshots of the built app at 1440 / 1280 / 1024 /
  768 / 420 px (plus hover/tooltip states) and review them before reporting. Check that there
  is no horizontal overflow and that tooltips do not extend the page.
- Verify GEDCOM round-trips (export → import) when touching the data model.
- No personal data, scans or real trees in the repository — see [SECURITY.md](SECURITY.md).
  Never bypass the hooks.
- Commit messages in English.
