#!/usr/bin/env bash
# Scan every commit that is reachable from <after> and not from <before> for secrets.
# Usage: scan_leaks.sh <before> <after>   (gitleaks must be on PATH)
#
# gitleaks-action passes --no-merges --first-parent to git log. With merge
# commits on main that range holds nothing but the skipped merge commit, so a push
# was reported clean without reading a single commit of the PR.
#
# --remerge-diff also shows what a merge commit itself changed by hand: git log prints no
# diff for it by default, and a conflict resolution can add text that no branch commit
# contains. --diff-merges=first-parent would repeat every change of main in each PR that
# merges main, under a new commit, so that an entry in .gitleaksignore would not match.
# A merge with three or more parents has no such diff: git warns, and the scan fails.
set -euo pipefail

before="$1"
after="$2"

if git cat-file -e "${before}^{commit}" 2>/dev/null; then
  range="${before}..${after}"
else
  # A new branch (all zeros) or a commit that is gone after a force-push.
  echo "No starting commit (${before}); scanning the whole history."
  range="${after}"
fi

count="$(git rev-list --count "${range}")"
if [ "${count}" -eq 0 ]; then
  echo "::error::No commit to scan in ${range}. Treating this as a failure instead of a clean result."
  exit 1
fi
echo "Scanning ${count} commit(s) in ${range}"
# A file marked -diff or binary in .gitattributes has no text in git log, and gitleaks
# would skip it. Read the attributes from the empty tree, so that none applies.
GIT_ATTR_SOURCE="$(git hash-object -t tree /dev/null)"
export GIT_ATTR_SOURCE
# Exit code 2: a secret was found. Exit code 1: git or gitleaks failed.
gitleaks git --no-banner --redact --verbose --exit-code 2 \
  --log-opts="--remerge-diff ${range}"
