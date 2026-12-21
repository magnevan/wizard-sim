# world/ (the game world's drawing; guidance for Claude)

This folder draws the shipping world: every kit scene (the opening, the court, the district) in the game, the map editor and the greybox page. `kit-render.ts` builds a compiled scene into three.js, and its helpers (`kit-ground`, `kit-masonry`, `kit-steps`, `kit-cliff`, `kit-lip`, `foliage`, ...) each draw one family of pieces. `building/` is the building system: volumes to meshes, also used by the map editor's building mode. `view3d/kit-scene.ts` and `view3d/kit-batch.ts` put the result in the game and merge it into batches. The labs that use this code (`kit3d`, `foliage-lab`, `plant-bench`, the editor) stay in `../lab/`.

## The pipeline: never edit its output

`tools/kit/scenes/<s>.scene.json` (the source; the editor saves it) is compiled by `python tools/kit/compile.py <s> [--room]`, which writes:
- `world/kit-<s>.json`: what this folder draws, plus its `bake`.
- `game/content/generated/layouts/<s>-stones.json`: paving laid stone by stone.
- `game/content/generated/rooms/<s>.room.json`: the walk grid the sim uses.

`npm run content:build` then folds the rooms into `packages/sim/src/rooms.gen.ts`.

Two scenes are themselves generated:
- `district` comes from `tools/opening-paper-map/greybox.py`. Add dressing there, never in the scene.
- `opening` comes from `tools/kit/compose.py opening`.

`node tools/regen.mjs` runs the whole chain in order (`--scenes a,b` for less). After merging main, run it instead of hand-merging any of these files (root `CLAUDE.md`, "Merging main"). Format and tools: `tools/kit/README.md`; rooms: `game/content/README.md`.

## Rules for visual work here (the user's, repeated across many threads)

- **Fix the class, not the instance.** Solve a flaw by a rule in the compiler, generator or renderer, or by an editor warning or compile finding. Never solve it by nudging one scene. Say which of the three you did: rule, warning, or a one-off with the reason.
- **Use what exists first.** Before inventing geometry, check the building system's walls, trim, plinths, arcades and ranges, and the kit's pieces. Structure should read the way a real mason would solve it.
- **Joints are the usual miss.** On every zoom, trace each seam where two pieces meet, including face into face and piece on ground. Get a low-angle close-up of each new joint before passing it. Check scale beside a wizard.
- **Judge in the game.** Use the game camera (`npm run film:walks`) on full-size stills, not lab shots or side-by-side sheets. The game merges kit meshes into world space, so shader effects that read `position.y` break only in the game.
- **Frame cost.** No new scene nodes or separate meshes where batching is possible. Report what `npm run frame-cost` shows the change adds. CI holds the budgets in `game/scripts/frame-cost.budget.json`; a raise needs a reason in the PR.
- **Astra repaints** guide light, materials and ground contact. A new feature Astra invents becomes an `astra-idea` issue, not extra scope.

## Gotchas

- Fine regular stripes on a double-sided mesh are shadow acne, not texture.
- Scene mesh counts include hidden kit-batch sources. Count the visible meshes too.
- Editing client files while `walk-film` runs makes vite reload and kills the run. Run renders one at a time.
- The warm render server (`film:walks --warm`) can keep an old layout after a re-lay, or hang on a camera change (#268). Stop it (`curl -X POST 127.0.0.1:<port>/stop`) and film cold.
- Give each worktree its own `npm ci`. A `node_modules` linked from another checkout makes `@wizard-sim/*` resolve there, and the room-hash tests fail.
- Load-time rules need a measured cost: one vine raycast rule once cost 100 s of load.
