---
status: accepted
date: 2026-12-21
topic: Tools, checks and tests
---
# Generated files are kept as-is in a merge and rebuilt by one command

**Context.** The map pipeline's output is committed, because CI doesn't run the slow Python steps (see the header of `game/packages/content/src/scene-room.mjs`). This covers the district and opening scenes, `world/kit-<scene>.json`, the stone layouts, room JSON, `rooms.gen.ts` and the decisions index. In the week of 2026-12-14, 103 of 145 PRs rewrote `docs/decisions/README.md` and about 40 rewrote the opening's room and kit JSON. Parallel branches conflicted on them over and over, and builders hand-merged or re-ran the right steps in the right order from memory (retro, 2026-12-21).

**Decision.** `.gitattributes` gives those paths `merge=generated`. The driver, `tools/merge-generated.mjs`, keeps this branch's copy, so a merge never stops on a generated file. It names each file it kept. The decisions index's hand-written head still gets a real three-way merge. `tools/regen.mjs` then rebuilds everything in dependency order: greybox, planting, compose, compile per scene, `content:build`, then the decisions index. Each clone registers the driver once with `node tools/merge-generated.mjs --install`; without it git falls back to a plain merge. CI now also runs `decisions.mjs --check`, so a stale index can't land.

**Why.** "Keep ours, then regenerate" is the only resolution that's right for generated output. Either side's copy is stale once the sources merge, and a merge driver can't regenerate in place, because git merges files in no set order and the sources may not be merged yet. One command replaces a sequence that lived in builders' heads. Its first run on main found 12 generated files already stale ([#360](https://github.com/magnevan/wizard-sim/issues/360)); they were rebuilt in #360, which moved the practice room's golden hash trail (its scene had been edited without re-export: one prop moved 2 m).

**Rejected.**
- Running the Python pipeline in CI and not committing its output: a full run is about 8 min. It needs scipy and Pillow, the map editor and the game read the files from the tree, and the scenes' room hashes are checked against committed files. This stays possible later.
- `merge=union` or `-merge`: union interleaves JSON lines into invalid files, and `-merge` stops the merge on every generated file.
- Regenerating inside the driver: it runs per file, before the sources are fully merged.

**Not covered.** GitHub's merge button ignores drivers. A PR that shows a conflict is merged with main locally, then regenerated. Since #360 `.github/workflows/regen-check.yml` runs the full regen on PRs that touch the pipeline sources or generated files and fails on any diff (about 10 min, so not on every PR; stone layouts depend on scipy and Pillow, pinned in the workflow). A PR that changes neither stays unchecked.
