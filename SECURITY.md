# Security rules for this public repository

This repository contains **only the source code** of the genealogy tree editor.
Family trees, people, documents and scans live in the user's browser and in
exported files — they are **never** committed here.

Enforced automatically, in three layers (no override flag exists):

1. **pre-commit** hook — `guard/guard.sh --staged`
2. **pre-push** hook — `guard/guard.sh --range` for every pushed commit + full tree check
3. **GitHub Actions** — `guard/guard.sh --tree` + gitleaks on the full history; the
   GitHub Pages deploy job only runs if the guard job passes.

What is blocked:

- Any file type outside the source-code allowlist (images, PDF, archives, GEDCOM,
  spreadsheets, databases, arbitrary JSON, …) and anything under `data/`, `private/`,
  `samples/`, `export/`, `scans/`, `uploads/`, `dist/`.
- Files larger than 300 KB and any binary content.
- E-mail addresses (except `example.com` / GitHub noreply), phone numbers,
  embedded base64 files, links to concrete archive records / cloud documents.
- Secrets: API keys, tokens, private keys, session cookies (custom rules + gitleaks).
- Commits whose author/committer e-mail is not a GitHub noreply address.
- A private, local-only denylist of personal names, places and identifiers
  (kept outside the repo so that the list itself does not leak).

Hooks are enabled with: `git config core.hooksPath .githooks`
Never use `git commit --no-verify` / `git push --no-verify` in this repository.
