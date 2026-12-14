---
status: accepted
date: 2026-12-14
topic: Tools, checks and tests
---
# The GPU-free netcode check runs the real 3D page with its render call skipped

**Context.** With the pixel game gone, the two-page co-op check (`scripts/net-e2e.mjs`, `npm run check:net`) runs two 3D pages, and two pages drawn on software GL (SwiftShader) can't hold 60 ticks a second, so it needed `--gpu` and no machine without a graphics card, CI included, could run it ([#40](https://github.com/magnevan/wizard-sim/issues/40)). The issue suggested a selftest-style page that runs the sim and the net with no 3D view.

**Decision.** `?norender=1` (Tune › URL options › No drawing; `dev-options.ts`) makes `View3D.render()` return at once (`game/packages/client/src/view3d/view3d.ts`). Everything else on the page runs as it does for a player: `main3d.ts` boots as usual, the scene loads and builds, `View3D.draw()` still updates the bodies, effects and HUD, and the sim, net, Co-op panel and Esc menu work. `main3d.ts` also turns `hold` off with it, since holding the picture while shaders compile would wait for frames that never render. `net-e2e.mjs --norender` (`npm run check:net:headless`) runs the same scenarios as `check:net` this way: host, join and start from the Co-op panel, both players acting, the simulated slow link, the aim-guess comparison, reload and rejoin, the scenario switch, and a 3.5 s stall on one page. It takes about a minute after the build on SwiftShader, and every PR runs it (`.github/workflows/net-check.yml`).

**Why.** The check is there to cover what the vitest netplay test (`netplay.test.ts`, an in-memory bus with fake timers) can't: real pages, real timers, BroadcastChannel, the Co-op panel's DOM, reload and rejoin, the link simulator and event-loop stalls. Skipping one call keeps all of that on the page players actually run, so the check can't drift from the game. A selftest page would be a second boot path to keep in step with `main3d.ts`, and its own lobby wiring would test itself rather than the game's.

**Rejected.**
- A selftest page with the sim and the net but no 3D view (#40's suggestion): a second boot path that the game never uses; a change to how `main3d.ts` wires the net, the panels or a room switch could break the game and still pass.
- Keeping the check GPU-only: no CI run, so a netcode regression is caught only when someone runs it by hand.

**Consequences.** The headless check says nothing about drawing: a bug that only shows when a frame renders, or the GPU's frame time squeezing the tick loop, needs `check:net` on a real GPU, which stays the check to run after a netcode change on a machine that has one. The page's update work still runs in `draw()`, so a throw there still fails the check. If drawing ever does work the net depends on (the report's screenshot is the one render a page asks for directly), that path must not be needed by the check.

**Record.** [#40](https://github.com/magnevan/wizard-sim/issues/40), closed by PR #111 (commit `bad7501`); its CI run and these docs: [#124](https://github.com/magnevan/wizard-sim/issues/124). Whether the deploy waits on it: [the deploy's checks](../design/2026-12-12-deploy-waits-for-checks.md) and [running it on every PR](../design/2026-12-14-net-check-on-prs.md).
