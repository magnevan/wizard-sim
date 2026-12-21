# game/

The real game, after the design phase. The stack is in `docs/decisions/` (2026-11-04: Engine stack): **our own deterministic TypeScript sim, Electron for Steam later**, drawn in 3D with three.js since the port of 2026-11-25 (the PixiJS pixel game it replaced was deleted on 2026-11-30; git history has it). Online play runs rollback netcode (`RollbackSession`, a 2-tick input delay) over WebRTC; the decision began as "lockstep first" and moved to rollback on 2026-11-04 (`docs/decisions/`: "Netcode is rollback"). The research behind the stack is in `docs/explorations/2026-11-04-engine-options.md`. The game is public at https://magnevan.github.io/wizard-sim/.

## Run

```sh
cd game
npm install
npm run dev            # http://localhost:5187: the dev landing page (scenarios, lab links, ...)
npm run check          # typecheck all packages + every test (sim determinism, rules sync, ...)
npm run check:browser  # build, then the golden replay in headless Chrome
npm run check:net      # build, then two headless pages host, join and play a co-op match
```

Every other script (checks, shots, films, balance, profiling, content tools) is in [docs/commands.md](docs/commands.md).

## The rules that keep it deterministic

These matter from day one, because rollback (like lockstep) only works if every peer computes the same bits:

- **The sim sees only `PlayerInput` records and its own state.** No `Date.now`, `performance.now`, timers, promises, DOM or network. The client owns real time and decides how many steps to run.
- **Exact maths only:** `+ - * /`, `Math.sqrt`, `floor`, `round`, `abs`, `min`, `max`, `imul`. Use `trig.ts` instead of `Math.sin`, `cos`, `atan2`, `pow`, `exp` or `**`. Those may differ between V8, SpiderMonkey and JavaScriptCore.
- **Randomness comes from the world's RNG.** Cosmetic randomness (particles, shake) uses its own generator in the client.
- **State lives in typed arrays listed in `buffers()`.** That is what snapshot, restore and the hash walk. A new state array that isn't added there is a desync waiting to happen.
- **Iterate entity pools by slot index.** No `Map`, `Set` or `for…in` for gameplay state, and every `sort` gets a comparator.
- **Events are output, not state.** `world.events` is rebuilt every step for the view (VFX, sound) and the modes' late checks. With rollback, the view keys them by (tick, entity, kind). What an event means is its `kind` plus, where that isn't enough, an `ev` id (`EV` in `world.ts`: a death, a banner, a parry, a rally...); `text` is only a label for the screen, so the view, the sound and the modes never compare it. `note` events (EV.shotWalled, EV.slamDone) are facts for the modes, never drawn.

`test/purity.test.ts` enforces the source rules (the generated spell rules included). The golden replay (`test/golden.json`) catches unintended behaviour changes in the Sanctum; `test/mode-hashes.json` pins a hash every 300 ticks of one scripted run in Survive, the battery, the yard, the courtyard and the practice ground, and a mismatch names the mode and the tick. `check:browser` catches divergence between engines (it also runs in CI, `.github/workflows/browser-check.yml`, not yet gating the deploy). Every PR also runs `npm run check` (typecheck, comment check and these tests) in CI, `.github/workflows/check.yml`. **When a gameplay change moves the golden hash or a mode's trail on purpose, re-record it (`UPDATE_MODE_HASHES=1 npx vitest run packages/sim/test/mode-hashes.test.ts`) and say so.**

## Where things are

- [docs/commands.md](docs/commands.md): every npm script and one-off script.
- [docs/layout.md](docs/layout.md): the folder and file map of `content/`, `packages/` and `scripts/`.
- [docs/renders.md](docs/renders.md): stills and walk films from a cloud session (SwiftShader).
- [docs/profiling.md](docs/profiling.md): the F7 Profile panel, benchmarks, `npm run profile`, `perf:3d`.
- [docs/panels-and-options.md](docs/panels-and-options.md): URL options, sound, the Esc menu, online co-op, F2/F3/F4 panels, the report box, the help panel.
- [docs/plant-bench.md](docs/plant-bench.md): the plant render-mode bench.
- [docs/status.md](docs/status.md): what the sim implements and the open list.
- Per-area rules load beside the code: see `game/CLAUDE.md`.

