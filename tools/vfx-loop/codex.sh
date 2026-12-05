#!/usr/bin/env bash
# Ask Codex for a text answer about images: a VFX judge, critic or advisor call.
#
# usage: tools/vfx-loop/codex.sh [-m model] [-e effort] <prompt.txt> <answer.md> [images...]
#
# Codex runs read-only from the repo root, so a prompt may name code paths for it to read.
# The answer (Codex's last message) goes to <answer.md>, its log beside it as <answer>.log.
# Exit 0 on an answer, 3 when Codex is out of quota (use a fresh Claude subagent instead),
# anything else on a failure (see the log). Gives up after 15 minutes.
set -u
# The default suits judging (cheap, good with pictures); the advisor passes -m gpt-6.2-astra -e high.
model="gpt-6.1-terra"; effort="medium"
while [ "${1:-}" = "-m" ] || [ "${1:-}" = "-e" ]; do
  if [ "$1" = "-m" ]; then model="$2"; else effort="$2"; fi; shift 2
done
if [ $# -lt 2 ]; then sed -n '4p' "$0"; exit 2; fi
abs() { echo "$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"; }
prompt="$(abs "$1")"
mkdir -p "$(dirname "$2")"
out="$(abs "$2")"; shift 2
log="${out%.*}.log"
imgs=()
for f in "$@"; do
  [ -f "$f" ] || { echo "no such image: $f"; exit 2; }
  imgs+=(-i "$(abs "$f")")
done

# The Codex app ships its CLI inside its install folder, which can't be listed directly.
if [ -z "${CODEX_EXE:-}" ]; then
  dir="$(powershell.exe -NoProfile -Command '(Get-AppxPackage -Name OpenAI.Codex).InstallLocation' | tr -d '\r')"
  CODEX_EXE="$(cygpath -u "$dir")/app/resources/codex.exe"
fi
root="$(cd "$(dirname "$0")/../.." && pwd)"

# notify=[]: skip the app's turn-ended hook; --ephemeral: don't keep the session.
{ echo "Do not generate images. Do not edit files. Answer in text only."; echo; cat "$prompt"; } |
  timeout 900 "$CODEX_EXE" exec -c 'notify=[]' -c model_reasoning_effort=$effort -m "$model" \
    --ephemeral --skip-git-repo-check -s read-only -C "$root" -o "$out" \
    "${imgs[@]}" - > "$log" 2>&1
code=$?
if grep -qiE "usage limit|rate limit|quota" "$log" && [ ! -s "$out" ]; then
  echo "codex out of quota ($log): use a Claude subagent"; exit 3
fi
if [ $code -ne 0 ] || [ ! -s "$out" ]; then echo "codex failed, exit $code ($log)"; exit 1; fi
echo "answer: $out"
