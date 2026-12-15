#!/usr/bin/env bash
# Runs this batch: five district paintings, two at a time (more at once has lost saves under load).
# usage: tools/concept-gen/prompts/2026-12-11-opening-district/run.sh <out-dir outside the repo>
# If a log says the save failed, the image is in ~/.codex/generated_images/<the session id in that log>/.
set -u
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/../../../.." && pwd)"
out="${1:?give an output folder outside the repo}"
gen="$root/tools/concept-gen/gen.sh"; plan="$here/plan.jpg"; look="$root/docs/reference/court-kit/court-whole-paintover.png"
"$gen" "$here/d4-as-drawn.txt" "$out" "$plan" "$look" &
"$gen" "$here/d4-campus.txt"   "$out" "$plan" "$look" &
wait
"$gen" "$here/d4-land.txt"     "$out" "$plan" "$look" &
"$gen" "$here/d4-free.txt"     "$out" "$look" &
wait
"$gen" "$here/d4-bold.txt"     "$out" "$look"
ls -la "$out"
