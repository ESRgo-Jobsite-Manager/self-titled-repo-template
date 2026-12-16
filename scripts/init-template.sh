#!/usr/bin/env bash
# Hydrate template placeholders across every tracked text file.
#
#   __OWNER__          GitHub organization or user  (e.g. ESRgo-Jobsite-Manager)
#   __PROJECT_SLUG__   repository name              (e.g. ESRgo-Jobsite-Manager)
#   __PROJECT_TITLE__  human-readable display title (e.g. ESRgo Jobsite Manager)
#
# Usage:
#   bash scripts/init-template.sh [--owner NAME] [--slug NAME] [--title "Title"]
#   bash scripts/init-template.sh --check

set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

OWNER="" SLUG="" TITLE="" CHECK_ONLY=0
while [ $# -gt 0 ]; do
  case "$1" in
    --owner) OWNER="$2"; shift 2 ;;
    --slug)  SLUG="$2";  shift 2 ;;
    --title) TITLE="$2"; shift 2 ;;
    --check) CHECK_ONLY=1; shift ;;
    -h|--help) sed -n '2,12p' "$0"; exit 0 ;;
    *) echo "ERROR: Unknown argument: $1" >&2; exit 1 ;;
  esac
done

if [ "$CHECK_ONLY" -eq 1 ]; then
  LEFTOVER="$(git grep -l -E '__OWNER__|__PROJECT_SLUG__|__PROJECT_TITLE__' -- ':!scripts/init-template.sh' ':!TEMPLATE_SETUP.md' || true)"
  if [ -n "$LEFTOVER" ]; then
    echo "Remaining placeholders found in:"
    echo "$LEFTOVER"
    exit 1
  fi
  echo "OK: Zero template placeholders remaining."
  exit 0
fi

remote="$(git remote get-url origin 2>/dev/null || true)"
if [[ "$remote" =~ github\.com[:/]([^/]+)/([^/]+)$ ]]; then
  OWNER="${OWNER:-${BASH_REMATCH[1]}}"
  SLUG="${SLUG:-${BASH_REMATCH[2]%.git}}"
fi

[ -n "$OWNER" ] || read -rp "GitHub organization or user: " OWNER
[ -n "$SLUG" ]  || read -rp "Repository name [$OWNER]: " SLUG
SLUG="${SLUG:-$OWNER}"

if [ -z "$TITLE" ]; then
  default_title="$(echo "$SLUG" | tr '-_' '  ' | awk '{for(i=1;i<=NF;i++) $i=toupper(substr($i,1,1)) substr($i,2)} 1')"
  read -rp "Display title [$default_title]: " TITLE
  TITLE="${TITLE:-$default_title}"
fi

for v in OWNER SLUG; do
  if [[ ! "${!v}" =~ ^[A-Za-z0-9._-]+$ ]]; then
    echo "ERROR: $v '${!v}' may only contain letters, digits, '.', '_' and '-'." >&2
    exit 1
  fi
done

if [ "${OWNER,,}" = "${SLUG,,}" ]; then
  echo "Detected self-titled repository: ${OWNER}/${SLUG}"
fi

esc() { printf '%s' "$1" | sed -e 's/[\/&|\\]/\\&/g'; }
o="$(esc "$OWNER")"; s="$(esc "$SLUG")"; t="$(esc "$TITLE")"

count=0
while IFS= read -r -d '' f; do
  [ -f "$f" ] || continue
  [ "$f" = "scripts/init-template.sh" ] && continue
  if command grep -Iq -e '__OWNER__' -e '__PROJECT_SLUG__' -e '__PROJECT_TITLE__' "$f"; then
    sed -i.bak -e "s|__OWNER__|$o|g" -e "s|__PROJECT_SLUG__|$s|g" -e "s|__PROJECT_TITLE__|$t|g" "$f"
    rm -f "$f.bak"
    echo "updated: $f"
    count=$((count + 1))
  fi
done < <(git ls-files -z)

echo
echo "Replaced placeholders in $count file(s): owner=$OWNER slug=$SLUG title=\"$TITLE\""
echo "Next: review 'git diff', run 'npm test && npm run build', commit, and complete TEMPLATE_SETUP.md."
