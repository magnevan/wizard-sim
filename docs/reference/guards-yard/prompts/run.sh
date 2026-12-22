#!/usr/bin/env bash
# Model references for the guards' yard, from _person.txt or _thing.txt + <name>.txt; two takes each, two Codex jobs at
# a time. usage: run.sh <crop of the approved painting> <kind: person|thing> <name>   (from the repo root)
set -u
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/../../../.." && pwd)"
build=$(mktemp -d)
for t in a b; do { sed "s/{OUT}/$3-$t.png/" "$here/_$2.txt"; cat "$here/$3.txt"; } > "$build/$3-$t.txt"; done
for t in a b; do bash "$root/tools/concept-gen/gen.sh" "$build/$3-$t.txt" "$here/.." "$root/docs/reference/infirmary-npcs/guard-a.png" "$1" & done
wait
rm -f "$here/../$3-a.log" "$here/../$3-b.log"
