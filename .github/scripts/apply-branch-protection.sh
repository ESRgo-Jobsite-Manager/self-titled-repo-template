#!/usr/bin/env bash
# Idempotently create or update the GitHub Repository Ruleset for `main`.
#
# Usage:
#   .github/scripts/apply-branch-protection.sh [--dry-run] [--repo owner/name]

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RULESET_FILE="${SCRIPT_DIR}/../rulesets/main-protection.json"
REPO="$(gh repo view --json nameWithOwner -q .nameWithOwner 2>/dev/null || true)"
DRY_RUN=0

while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    --repo)
      if [ $# -lt 2 ]; then
        echo "ERROR: --repo requires an owner/name argument." >&2
        exit 1
      fi
      REPO="$2"
      shift 2
      ;;
    -h|--help)
      echo "Usage: $0 [--dry-run] [--repo owner/name]"
      exit 0
      ;;
    *)
      echo "ERROR: Unknown argument: $1" >&2
      exit 1
      ;;
  esac
done

if [ -z "$REPO" ]; then
  echo "ERROR: Could not detect the repository. Pass --repo owner/name." >&2
  exit 1
fi

if [ ! -f "$RULESET_FILE" ]; then
  echo "ERROR: Ruleset file not found: $RULESET_FILE" >&2
  exit 1
fi

if ! command -v gh >/dev/null 2>&1; then
  echo "ERROR: GitHub CLI (gh) is required." >&2
  exit 1
fi

if command -v python3 >/dev/null 2>&1; then
  RULESET_NAME="$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["name"])' "$RULESET_FILE")"
else
  echo "ERROR: python3 is required to validate $RULESET_FILE." >&2
  exit 1
fi

if [ "$DRY_RUN" -eq 1 ]; then
  echo "[dry-run] Target repository: $REPO"
  echo "[dry-run] Ruleset file:      $RULESET_FILE"
  echo "[dry-run] Ruleset name:      $RULESET_NAME"
  cat "$RULESET_FILE"
  exit 0
fi

EXISTING_ID="$(
  gh api "repos/${REPO}/rulesets" \
    --jq ".[] | select(.name == \"${RULESET_NAME}\") | .id" \
    | head -n 1 || true
)"

if [ -n "$EXISTING_ID" ]; then
  echo "Updating existing ruleset '${RULESET_NAME}' (id=${EXISTING_ID}) on ${REPO}..."
  gh api \
    --method PUT \
    -H "Accept: application/vnd.github+json" \
    -H "X-GitHub-Api-Version: 2022-11-28" \
    "repos/${REPO}/rulesets/${EXISTING_ID}" \
    --input "$RULESET_FILE" >/dev/null
  echo "Updated ruleset id=${EXISTING_ID} successfully."
else
  echo "Creating ruleset '${RULESET_NAME}' on ${REPO}..."
  CREATED_ID="$(
    gh api \
      --method POST \
      -H "Accept: application/vnd.github+json" \
      -H "X-GitHub-Api-Version: 2022-11-28" \
      "repos/${REPO}/rulesets" \
      --input "$RULESET_FILE" \
      --jq '.id'
  )"
  echo "Created ruleset id=${CREATED_ID} successfully."
fi
