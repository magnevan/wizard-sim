#!/usr/bin/env bash
# Two takes of each infirmary character's model reference, from _style.txt + <slug>.txt,
# two Codex jobs at a time (more at once fails to save; tools/sprites-3d/README.md).
# usage: docs/reference/infirmary-npcs/prompts/run.sh [slug ...]   (from the repo root)
set -u
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../../.." && pwd)"
out="$here/.."
build="$here/build"; mkdir -p "$build"
refs=("$root/tools/sprites-3d/input/roster/wizard.png" "$root/tools/infirmary-review/img/green-after-forecourt.jpg")
slugs=("$@"); [ ${#slugs[@]} -eq 0 ] && slugs=(nurse wounded patient guard groundskeeper)
for s in "${slugs[@]}"; do
  for t in a b; do
    { sed "s/{OUT}/$s-$t.png/" "$here/_style.txt"; cat "$here/$s.txt"; } > "$build/$s-$t.txt"
  done
done
for s in "${slugs[@]}"; do
  "$root/tools/concept-gen/gen.sh" "$build/$s-a.txt" "$out" "${refs[@]}" &
  "$root/tools/concept-gen/gen.sh" "$build/$s-b.txt" "$out" "${refs[@]}" &
  wait
done
ls -la "$out"/*.png
