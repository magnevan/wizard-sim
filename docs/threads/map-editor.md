# A map editor the user and an LLM share

Status: active; the tools (paint, stairs, curves, rounds, lines, props and set pieces, scatters and dressing, markers, concept images, pins), draft and Save (which re-exports a room scene's sim room), and stones laid in the background are built; on `main` since the kit branches merged; next: curved flights, a walk mode · Last touched: 2026-12-10
Record: [the spec](../explorations/2026-11-23-map-editor.md) · [flexible building](../explorations/2026-11-23-flexible-building.md) (the kit, the grid, who draws the layout) · [the decision](../decisions/log.md#2026-11-23-a-square-grid-and-a-modular-kit-the-llm-arranges-layout-code-places-geometry-explorations2026-11-23-flexible-buildingmd) · the kit: `tools/kit/` · [the opening thread](opening.md) (the places it's for)

## Where it stands

The editor works: `npm run dev` in `game/`, then http://localhost:5187/editor.html. The user edits scenes (`tools/kit/scenes/*.scene.json`) in 3D (paint terraces, stairs, props, wall sections as plain, window or door) and pins notes; Claude edits the same scene through `tools/map-editor/cli.mjs`, and new pins reach the session through a `UserPromptSubmit` hook. Since 2026-11-25 edits go to a draft and the scene file changes only on Save (Ctrl+S), with the unsaved edits listed and shown on the map. The user's answers (2026-11-23): edit in 3D, talk in the terminal, Claude edits directly ([decision](../decisions/log.md#2026-11-23-the-map-editor-edit-in-3d-talk-in-the-terminal-claude-edits-directly-explorations2026-11-23-map-editormd)). What was built and how it was checked: [the spec's last section](../explorations/2026-11-23-map-editor.md#what-was-built-2026-11-23); how to use it: [tools/map-editor/README.md](../../tools/map-editor/README.md).

## Next

Editor changes live here; building the courtyard and growing the kit is its own thread, [kit-courtyard](kit-courtyard.md), which files editor gaps here as it hits them.

- [ ] Curved flights, when the compiler has them ([kit-courtyard](kit-courtyard.md)).
- [ ] A walk mode (walk the place at the game's camera), and a pin that links a spot on a concept to a spot on the map.
- [ ] Later: push instead of pull, an MCP bridge with a Claude Code channel (check that an event starts a turn in an idle session).

## Done

- 2026-12-26: a Style menu for buildings, on a placed one, in the Prop tool's bar and in building mode ([the looks](../../tools/kit/looks/README.md)). Before it the editor drew every styled house in a scene as the academy's.
- 2026-12-10: Save re-exports a room scene's sim room (room.py in the compile worker, then rooms.gen.ts; #35), and the scene's markers (starts, dummies, gates, doors, tagged spots) are shown, placed from the Prop tool, dragged, renamed and tagged, with `cli.mjs markers` (#34); [PR #127](https://github.com/magnevan/wizard-sim/pull/127).
- 2026-11-30: a comment pass over the editor and the kit renderers (`prune-comments`); the kit branches (`kit-clean`, `court-kit`) are merged into `main`, so editor work now starts from `main`. The kit renderer gained pipes and glyph paths (2026-11-26/27, for the infirmary), which the editor shows.
- 2026-11-25: edits go to a draft (`<scene>.draft.json`) and the scene file changes only on Save (Ctrl+S), with Unsaved changes listed and shown on the map, and Discard; the road and paving are laid again stone by stone in the background after each edit (`tools/kit/stones_worker.py`).
- 2026-11-24: scatters (a level filled with set pieces) and dressing by a style with per-instance variation; `cli.mjs view` pictures from any bearing and elevation; the floor list comes from the textures.
- 2026-11-24: the Line tool (L); balustrades in whole modules (chamfers no longer squashed); a flight's balustrade back on its wall; tiling textures mapped in world space (floors, and walls, treads, kerbs when theirs exist).
- 2026-11-24: a figure for scale (W), a stair's handles, copy and paste of cells (Ctrl+drag with R, Ctrl+C, Ctrl+V).
- 2026-11-23: for the courtyard: the Round tool (O: three clicks fit a round, or drag a whole circle; handles and inspector), set pieces in the Prop tool (stand-ins at their footprint), steps as treads, rock faces on open edges.
- 2026-11-23: concept images on a map: drop or paste one, the Concepts panel (K), a click on the image pins a note for Claude; Claude sees it marked with `cli.mjs ref <scene> show`.
- 2026-11-23: curves by hand: the Curve tool (A), handles on a selected curve, bulge ±½ and semicircle ([what and how](../explorations/2026-11-23-map-editor.md#what-was-built-2026-11-23)); the floors `deck` and `water` for the courtyard.
- 2026-11-23: a usability pass after Fable's review and a from-scratch build (camera hints, strokes on the floor, + level, Add a stair here, selection, prop drag, map panel).
- 2026-11-23: slice A: the compiler on scenes, the scene server (Vite plugin), the 3D editor, the CLI and the hook; `npm run editor:check` passes.

- 2026-11-23: the spec ([exploration](../explorations/2026-11-23-map-editor.md)), with a Codex mockup of the screen and an icon sheet.
