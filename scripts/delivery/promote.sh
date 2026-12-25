#!/usr/bin/env bash
set -euo pipefail
repo=boyyhbm/apex-ridge
git fetch origin main dev/spa-visual-lab
old=$(git rev-parse origin/main)
new=$(git rev-parse HEAD)
test "$new" = "$(git rev-parse origin/dev/spa-visual-lab)"
git merge-base --is-ancestor "$old" "$new"
test -z "$(git status --porcelain)"
if [[ "$new" != "$old" ]]; then
  git push --atomic origin "$old:refs/heads/rollback/pages-$old" "$new:refs/heads/main"
fi
# GITHUB_TOKEN pushes alone do not trigger the legacy Pages builder.
if [[ -n "${GITHUB_ACTIONS:-}" ]]; then
  gh api -X POST "repos/$repo/pages/builds" || echo 'Checking if automatic build started'
fi
for i in {1..40}; do
  published=$(gh api "repos/$repo/pages/builds/latest" --jq 'select(.status=="built")|.commit' || true)
  if [[ "$published" == "$new" ]] && python scripts/delivery/verify.py; then exit 0; fi
  sleep 12
done
echo "Deployment unverified. Inspect Pages builds and compare to $old" >&2
exit 1
