# game/ (guidance for Claude)

Read `game/README.md` first: how to run it, the determinism rules and an index of per-area pages in `game/docs/` (commands, layout, renders, profiling, panels and options, status). Rules for one area live beside it and load when you work there: `packages/sim/CLAUDE.md` (sim, rules, rooms), `packages/client/src/net/CLAUDE.md`, `packages/client/src/art/CLAUDE.md`, `packages/client/src/view3d/fx/CLAUDE.md` (effects), `packages/client/src/world/CLAUDE.md` (the world renderer and map pipeline: kit scenes, buildings, ground, foliage).

- **Checks before calling a change done**, run from `game/`:
  - Anything: `npm run check`.
  - Client or sim: also `npm run check:browser`, and `npm run shot:3d` (look at the screenshot).
  - Netcode, lobby or input: also `npm run check:net` on a machine with a GPU, or `npm run check:net:headless` without one (the same two pages, never drawn; CI runs it on every PR); `check:webrtc` for the WebRTC bus.
  - The map editor only (`packages/client/map-editor/`, `src/lab/editor/`; it never reaches the build): `npx tsc -p packages/client` and `npm run editor:check` instead. Its building mode only (`src/world/building/`, `src/lab/editor/building.ts`, `map-editor/buildings.ts`): `npx tsc -p packages/client`, `npx vitest run packages/client/test/building-model.test.ts packages/client/test/building-trim.test.ts packages/client/test/building-roofs.test.ts packages/client/test/building-openings.test.ts packages/client/test/building-columns.test.ts packages/client/test/building-mesh.test.ts packages/client/test/building-align.test.ts` and `npm run building:check`; never the full `npm run check`.
  - A spell effect's draft rounds: see the effects' CLAUDE.md.
- Headless Chrome: the scripts start their own `vite preview` on port 4187 and stop only that process. Never kill Chrome or other node processes broadly; other sessions' servers may be running.
- **URL options:** a new `?key` goes in `packages/client/src/dev-options.ts` (label, help, kind, `live` if it applies without a reload) and is read with `opt()` / `optOn()` / `optNum()`, never `URLSearchParams`; `test/dev-options.test.ts` checks it. Name one to the user both ways: Tune › URL options › its label, or `?key=`.
- New `scripts/*.mjs`: its first lines give a usage line naming the script itself, and it gets an npm script or a line in `docs/commands.md`.

- **Per-frame and per-tick work is sized by what is near the party, never by the map.** A pass over every piece, cell, body or triangle of the map (spell fields, raycasts, surfaces, scene walks) grows with each map we add. Count a new hot loop's work with `workAdd('name', n)` (`packages/sim/src/work.ts`; once per pass, never per item); raycasts are counted already, tagged with `rayTag`. `npm run check:frame-cost` holds the counts to `scripts/frame-cost.budget.json` on the full maps. A budget goes up only with a reason: `npm run frame-cost -- district opening --soft --write --why "<what grew and why it must>"`, which logs it in the file; CI fails a raise with none, and the PR says the same reason. why: code/2026-12-21-perf-work-gate

**Shell patterns that work here.** The worktree guard refuses compound or `cd`-ing commands: run plain, separate ones. For multi-spot edits use the Edit tool, or write a JSON list and run `npm run edit-replace -- file.json` (all or none) instead of inline python/sed. Commit messages: write them to a file and `git commit -F <file>`. Ordinary tests must sit in a package's `test/` to be found.

**Code rules** (each guards against a bug that has happened here):
- **Tests:** fuzz and property tests collect failures and assert once, and stay under 5 s alone. When a timing-sensitive check fails (`check:net`), run it on the base commit before calling it a regression, and say so.
- **Docblocks** sit on the declaration they describe; never two `/** */` blocks in a row.
- **Comments say what holds, not how it came to be.** History goes in a decision record (`docs/decisions/code/`, or `design/` for the user's design calls) and the code keeps one line: `why: code/YYYY-MM-DD-slug`. Write the code record in the same commit as a non-obvious choice. `node tools/docs-check/check-links.mjs` (from the repo root) checks the pointers.
