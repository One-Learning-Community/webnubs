#!/usr/bin/env bash
# Decides whether a push to main needs the full gate run before the release job.
#
# A merged "Version packages" pull request changes version numbers and changelogs and nothing
# else, so its tree is the tree of the commit before it, which the gates already passed. It
# skips them only when ALL of these hold; any doubt runs the gates:
#
#   1. the push is one commit, so there is exactly one change to account for;
#   2. that commit's subject starts with "Version packages";
#   3. every file it changes is a changeset file, a package's CHANGELOG.md, or a package.json;
#   4. in each package.json, the only line that changed is "version";
#   5. the commit before it has a passing run of both gate jobs on GitHub.
#
# Reads BEFORE and AFTER (the push's old and new tip), REPO (owner/name) and GH_TOKEN.
# Prints `skip=true` or `skip=false` plus the reason, and appends skip=… to $GITHUB_OUTPUT when set.
set -euo pipefail

: "${BEFORE:?}" "${AFTER:?}" "${REPO:?}"

decide() {
  echo "skip=$1" >>"${GITHUB_OUTPUT:-/dev/null}"
  echo "skip=$1 ($2)"
  exit 0
}

if ! [[ "$BEFORE" =~ ^[0-9a-f]{40}$ ]] || [ "$BEFORE" = "0000000000000000000000000000000000000000" ]; then
  decide false "no previous tip to compare with"
fi

[ "$(git rev-list --count "$BEFORE..$AFTER")" = 1 ] || decide false "the push is not exactly one commit"
[ "$(git rev-parse "$AFTER^")" = "$BEFORE" ] || decide false "the commit does not sit directly on the previous tip"

git log -1 --format=%s "$AFTER" | grep -q '^Version packages' || decide false "not a Version packages commit"

while IFS= read -r file; do
  case "$file" in
    .changeset/*) ;;
    packages/*/CHANGELOG.md | widgets/*/CHANGELOG.md) ;;
    packages/*/package.json | widgets/*/package.json)
      # Only the version line may differ.
      other=$(git diff -U0 "$BEFORE" "$AFTER" -- "$file" | grep -E '^[+-]' | grep -vE '^(\+\+\+|---)' | grep -vE '^[+-]\s*"version":' || true)
      [ -z "$other" ] || decide false "$file changes more than its version"
      ;;
    *) decide false "$file is not a changeset, a changelog or a package version" ;;
  esac
done < <(git diff --name-only "$BEFORE" "$AFTER")

runs=$(gh api "repos/$REPO/commits/$BEFORE/check-runs?per_page=100" --paginate --jq '.check_runs[] | [.name, .conclusion] | @tsv')
for job in "every gate, on the pinned toolchain" "webnubs/laravel, on PHP 8.5"; do
  printf '%s\n' "$runs" | awk -F'\t' -v job="$job" 'index($1, job) && $2 == "success" { found = 1 } END { exit !found }' \
    || decide false "the previous commit has no passing run of \"$job\""
done

decide true "a Version packages commit on a tree the gates already passed"
