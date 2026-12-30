#!/usr/bin/env bash
# Puts the newest lands that .github/workflows/lands.yml dealt into packages/client/public/lands: the newest batch on main of each kind
# (artifact `lands`, and `lands-<trouble>` for each finished story), whichever run it came from, so a story whose dealing failed keeps its last ones.
# For CI: needs gh with a token that may read the actions, jq and unzip. why: code/2026-12-30-lands-dealt-on-a-schedule
set -euo pipefail
cd "$(dirname "$0")/.."
out=packages/client/public/lands
rm -rf "$out"; mkdir -p "$out"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
for name in lands $(jq -r '.[] | "lands-" + .trouble' packages/client/src/land-stories.json); do
  # (a pull request's run, from a fork too, can leave an artifact of any name: only main's own count)
  id=$(gh api "repos/$GITHUB_REPOSITORY/actions/artifacts?name=$name&per_page=100" --jq \
    '[.artifacts[] | select((.expired | not) and .workflow_run.head_branch == "main" and .workflow_run.head_repository_id == .workflow_run.repository_id)] | max_by(.created_at) | .id // empty') || { echo "::warning::$name: its batches could not be listed"; continue; }
  if [ -z "$id" ]; then echo "::warning::$name: no batch"; continue; fi
  if gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/$id/zip" > "$tmp/$name.zip" && unzip -qo "$tmp/$name.zip" -d "$out"; then echo "$name: $id"; else echo "::warning::$name: batch $id could not be fetched"; fi
  rm -f "$tmp/$name.zip"
done
