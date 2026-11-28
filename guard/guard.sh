#!/usr/bin/env bash
# Repository guard for a PUBLIC repo: nothing personal, no documents, no data, no secrets.
#
#   guard/guard.sh --staged            pre-commit: checks the staged snapshot
#   guard/guard.sh --range FROM TO     pre-push:   checks every commit in FROM..TO (FROM may be 000..0)
#   guard/guard.sh --tree [REF]        CI:         checks the whole tree of REF (default HEAD) + full history for secrets
#
# Exit code 0 = clean, 1 = blocked. There is NO override flag on purpose.
set -uo pipefail
export LC_ALL=C.UTF-8

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"
POLICY_DIR="$ROOT/guard"
MAX_BYTES=$((300 * 1024))
PRIVATE_DENYLIST="${GENEALOGY_DENYLIST:-$HOME/.config/genealogy-guard/denylist.txt}"
FAIL=0
RED=$'\e[31m'; GRN=$'\e[32m'; RST=$'\e[0m'

block() { echo "${RED}BLOCKED${RST}: $*" >&2; FAIL=1; }

MODE="${1:-}"
case "$MODE" in
  --staged) ;;
  --range) FROM="${2:?from}"; TO="${3:?to}" ;;
  --tree)  REF="${2:-HEAD}" ;;
  *) echo "usage: $0 --staged | --range FROM TO | --tree [REF]" >&2; exit 2 ;;
esac

# ---------- private denylist (local only, mandatory outside CI) ----------
DENY=()
if [[ -f "$PRIVATE_DENYLIST" ]]; then
  while IFS= read -r l; do
    l="${l%%#*}"; l="$(echo -n "$l" | sed 's/[[:space:]]*$//')"
    [[ -n "$l" ]] && DENY+=("$l")
  done < "$PRIVATE_DENYLIST"
elif [[ "$MODE" != "--tree" || -z "${CI:-}" ]]; then
  block "private denylist not found at $PRIVATE_DENYLIST — refusing to continue"
  exit 1
fi

# ---------- helpers to enumerate content for each mode ----------
# list_files: prints "<blob-sha>\t<path>" for added/modified files to check
list_files() {
  case "$MODE" in
    --staged) git diff --cached --name-only --diff-filter=ACMRT -z | while IFS= read -r -d '' p; do
                printf '%s\t%s\n' "$(git rev-parse ":$p")" "$p"; done ;;
    --tree)   git ls-tree -r -z "$REF" | while IFS= read -r -d '' line; do
                meta="${line%%$'\t'*}"; p="${line#*$'\t'}"; printf '%s\t%s\n' "${meta##* }" "$p"; done ;;
    --range)  local revs
              if [[ "$FROM" =~ ^0+$ ]]; then revs=$(git rev-list "$TO"); else revs=$(git rev-list "$FROM..$TO"); fi
              for c in $revs; do
                git diff-tree --no-commit-id -r -z --diff-filter=ACMRT --root "$c" | while IFS= read -r -d '' meta && IFS= read -r -d '' p; do
                  set -- $meta; printf '%s\t%s\n' "$4" "$p"; done
              done | sort -u ;;
  esac
}

# ---------- 1. file type allowlist ----------
is_allowed_path() {
  local p="$1" base="${1##*/}"
  # explicitly allowed exact files
  case "$base" in
    package.json|package-lock.json|tsconfig.json|tsconfig.*.json|.gitignore|.gitattributes|.editorconfig|.nvmrc|.npmrc|LICENSE|README.md|SECURITY.md) return 0 ;;
  esac
  case "$p" in
    .githooks/pre-commit|.githooks/pre-push|guard/gitleaks.toml) return 0 ;;
  esac
  # never: anything inside data/ private/ samples/ export/ dist/ scans/ docs-data/
  case "$p" in
    data/*|*/data/*|private/*|*/private/*|samples/*|export/*|exports/*|dist/*|scans/*|uploads/*) return 1 ;;
  esac
  case "$base" in
    *.ts|*.tsx|*.js|*.mjs|*.cjs|*.jsx|*.css|*.html|*.md|*.svg|*.yml|*.yaml|*.sh|*.txt) return 0 ;;
    *.json) [[ "$p" == src/i18n/* || "$p" == guard/* || "$p" == .vscode/* ]] && return 0 ;;
  esac
  return 1
}

# ---------- 2. content patterns ----------
PII_REGEXES=(
  '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}'                 # e-mail (filtered below)
  '\+?380[ (-]*[0-9]{2}[ )-]*[0-9]{3}[ -]*[0-9]{2}[ -]*[0-9]{2}'     # UA phone
  '\+?7[ (-]*9[0-9]{2}[ )-]*[0-9]{3}[ -]*[0-9]{2}[ -]*[0-9]{2}'      # RU mobile
  'data:(image|application)/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]{200,}' # embedded files
  '-----BEGIN [A-Z ]*PRIVATE KEY-----'
  'AIza[0-9A-Za-z_-]{35}'
  '(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}'
  'AKIA[0-9A-Z]{16}'
  'sk-[A-Za-z0-9_-]{20,}'
  'xox[abprs]-[A-Za-z0-9-]{10,}'
  'Session_id=|fssessionid=|sessionid2='
  'drive\.google\.com/(file|drive)/|docs\.google\.com/(spreadsheets|document)/d/'
  'familysearch\.org/ark:/61903/[0-9]:[0-9]:[A-Z0-9-]+'
  'yandex\.(ru|com)/archive/catalog/[0-9a-f-]{36}'
)
EMAIL_OK='(@example\.(com|org)|@users\.noreply\.github\.com|noreply@|@localhost)'

# NOTE: must run in the main shell (not in a pipeline), otherwise FAIL=1 is lost.
check_file() { # $1 = label, $2 = file with content
  local label="$1" tmp="$2"
  for re in "${PII_REGEXES[@]}"; do
    local hits; hits="$(LC_ALL=C grep -anoP -- "$re" "$tmp" 2>/dev/null | head -5)"
    if [[ "$re" == *'@[A-Za-z0-9.-]+'* ]]; then hits="$(echo "$hits" | grep -vP "$EMAIL_OK" | sed '/^$/d')"; fi
    [[ -n "$hits" ]] && block "$label: forbidden pattern [$re]:"$'\n'"$(echo "$hits" | cut -c1-160 | sed 's/^/    /')"
  done
  for w in "${DENY[@]}"; do
    if grep -aqiF -- "$w" "$tmp"; then block "$label: contains a private-denylist term (#$(printf '%s\n' "${DENY[@]}" | grep -nxF -- "$w" | cut -d: -f1))"; fi
  done
}
check_str() { # $1 = label, $2 = string
  local t; t="$(mktemp)"; printf '%s' "$2" > "$t"; check_file "$1" "$t"; rm -f "$t"
}

# ---------- run file checks ----------
while IFS=$'\t' read -r blob path; do
  [[ -z "$path" ]] && continue
  if ! is_allowed_path "$path"; then block "file type/location not allowed in public repo: $path"; continue; fi
  size=$(git cat-file -s "$blob")
  (( size > MAX_BYTES )) && block "file too large ($size bytes > $MAX_BYTES): $path"
  if git cat-file -p "$blob" | head -c 8000 | od -An -v -tx1 | grep -q ' 00'; then block "binary content: $path"; continue; fi
  check_str "path '$path'" "$path"
  # the guard's own pattern definitions are allowed to contain the regexes
  [[ "$path" == guard/guard.sh ]] && continue
  tmpf="$(mktemp)"; git cat-file -p "$blob" > "$tmpf"
  if ! iconv -f UTF-8 -t UTF-8 "$tmpf" >/dev/null 2>&1; then block "not valid UTF-8 text: $path"; fi
  check_file "$path" "$tmpf"; rm -f "$tmpf"
done < <(list_files)

# ---------- commit metadata (author e-mail + messages) ----------
meta_commits=""
case "$MODE" in
  --range) if [[ "$FROM" =~ ^0+$ ]]; then meta_commits=$(git rev-list "$TO"); else meta_commits=$(git rev-list "$FROM..$TO"); fi ;;
  --tree)  meta_commits=$(git rev-list "$REF") ;;
esac
for c in $meta_commits; do
  for em in $(git log -1 --format='%ae %ce' "$c"); do
    [[ "$em" =~ @users\.noreply\.github\.com$ || "$em" == "noreply@github.com" ]] || block "commit ${c:0:8}: author/committer e-mail is not a GitHub noreply address ($em)"
  done
  check_str "commit ${c:0:8} message" "$(git log -1 --format='%B' "$c")"
done
if [[ "$MODE" == "--staged" ]]; then
  em="$(git config user.email)"
  [[ "$em" =~ @users\.noreply\.github\.com$ ]] || block "git user.email must be a GitHub noreply address (is: $em)"
fi

# ---------- 3. gitleaks (secrets) ----------
if command -v gitleaks >/dev/null; then
  GL=(gitleaks --no-banner --redact -c "$POLICY_DIR/gitleaks.toml")
  case "$MODE" in
    --staged) "${GL[@]}" git --staged . >/dev/null 2>&1 || block "gitleaks found a secret in staged changes (run: gitleaks git --staged -v)" ;;
    --range)  opt="--log-opts=$FROM..$TO"; [[ "$FROM" =~ ^0+$ ]] && opt="--log-opts=$TO"
              "${GL[@]}" git "$opt" . >/dev/null 2>&1 || block "gitleaks found a secret in commits being pushed" ;;
    --tree)   "${GL[@]}" git . >/dev/null 2>&1 || block "gitleaks found a secret in repository history" ;;
  esac
else
  block "gitleaks is not installed — refusing to continue"
fi

if (( FAIL )); then
  echo "${RED}Guard: BLOCKED. Nothing personal, no documents/data, no secrets may enter this public repo.${RST}" >&2
  exit 1
fi
echo "${GRN}Guard: OK ($MODE)${RST}"
