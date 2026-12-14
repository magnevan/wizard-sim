---
status: accepted
date: 2026-12-12
topic: Content pipeline
---
# Every scene file is kept in the editor's one layout, by a test; the two that weren't were rewritten once

**Context.** The map editor writes a scene file in one layout (`dumpScene` in `game/packages/client/map-editor/ops.ts`, the same as `tools/kit/scene.py` `dump()`): the scalar keys a line each, then one terrace, corner row or object per line. Two scene files were in other layouts: `buildings.scene.json` (plain indented JSON, a key per line) and `infirmary.scene.json` (written by `tools/kit/trace_plan.py`'s own writer: the scalar keys on one line, whole heights as `2.0`). The first edit and save of either in the editor would have rewritten the whole file, burying the edit in the diff ([#128](https://github.com/magnevan/wizard-sim/issues/128)).

**Decision.**
- Both files were rewritten once through the layout. Their content is the same JSON values; their rooms were exported again (`python tools/kit/room.py buildings`, `... infirmary`), since a room file carries its scene's `sceneHash`, which is taken over the scene file's bytes.
- `trace_plan.py` writes through `scene.py` `dump()`, so a re-traced scene stays in the layout.
- `client/test/map-editor-ops.test.ts` loads every `tools/kit/scenes/*.scene.json` and fails unless `dumpScene` gives the file back byte for byte.

**Why.** With every file in the layout, a save changes only the lines that were edited, and the test catches the next file made outside the editor before its first save does.

**Rejected.** Teaching the writer each file's layout (remembering a file's indentation and number spelling and writing it back the same way): the layout exists so that the two writers agree and diffs stay one line per thing, and a writer with a mode per file gives that up for two files.

**Consequences.** The compiled scenes are unchanged as values. The infirmary's room file changed in its `sceneHash` and in how six heights under `height3d` are spelled (`2` for `2.0`), which the sim doesn't read; `rooms.gen.ts` is unchanged. A scene written by hand or by a new script has to go through `dump()` (or be opened and saved in the editor) before it is committed.

**Record.** [#128](https://github.com/magnevan/wizard-sim/issues/128) · [kit README](../../../tools/kit/README.md).
