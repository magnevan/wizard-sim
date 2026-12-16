#!/usr/bin/env bash
# usage: bash tools/concept-gen/prompts/2026-12-15-guards-redo/run.sh <out-dir>   (from the repo root)
# Runs the four guard sheets two at a time, each with today's guard frame and the approved glass material.
set -u
out="$1"
p=tools/concept-gen/prompts/2026-12-15-guards-redo
glass=docs/reference/spell-concepts/shield/shield-looks-2.jpg
one() { bash tools/concept-gen/gen.sh "$p/guards-$1.txt" "$out" "tools/spell-fx-review/img/guard-1-$1-close.jpg" "$glass"; }
one mirror & one spark & wait
one tide & one prism & wait
ls "$out"
