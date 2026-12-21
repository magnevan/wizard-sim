---
status: accepted
date: 2026-12-21
topic: Tools, checks and tests
---
# Pins stay out of git; agents read a synced snapshot

**Area:** `.gitignore`, `tools/map-editor/sync-pins.mjs`

**Context.** The map editor's pins (`tools/kit/scenes/<scene>.pins.json`) were committed, so every note Magne added during a walk showed as an unstaged change and blocked `git pull`.

**Decision.** `*.pins.json` is gitignored and untracked (the pictures in `scenes/shots/` already were). The files stay where the editor, the F9 panel and `hook.mjs` expect them, so nothing in the code changed. For agents that can't see the machine, `tools/map-editor/sync-pins.mjs <folder>` copies the pins and pictures, and a session on the machine uploads them to the project's shared folder under `pins/`.

**Rejected.** A separate pins branch (still needs commits and pulls); moving the files to a new path (touches the store, hook, CLI and tests for no gain).

**Consequences.** Pins are no longer reviewed in PR diffs, and cloud agents see them only as fresh as the last sync. Scripts that name a pin id in a comment (`fade-cost.mjs`) refer to the opening's pins as of 2026-12-21.

**Pulling this change.** Git deletes the working copy of a file the upstream removed, and refuses while it has local edits. On a machine with pins, run `node tools/map-editor/sync-pins.mjs <backup>` first, pull, then copy the files back.
