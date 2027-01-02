# Load time
Status: active · Last touched: 2027-01-02
Record: [first measurement](../explorations/2026-12-20-load-time.md), [code/2026-12-20-floor-program-key](../decisions/code/2026-12-20-floor-program-key.md), [code/2026-12-20-building-mesh-speed](../decisions/code/2026-12-20-building-mesh-speed.md), [code/2026-12-20-load-timing](../decisions/code/2026-12-20-load-timing.md), [code/2026-12-22-loading-detail](../decisions/code/2026-12-22-loading-detail.md), [code/2026-12-22-load-overlap](../decisions/code/2026-12-22-load-overlap.md), [code/2026-12-23-smaller-download](../decisions/code/2026-12-23-smaller-download.md). Related: [code/2026-12-14-effects-rehearsal](../decisions/code/2026-12-14-effects-rehearsal.md), [code/2026-12-03-loading-screen](../decisions/code/2026-12-03-loading-screen.md)

## Where it stands
The user finds loading slow, on a fresh load and on room switches, locally too. Every load times its stages (`[load]` console lines, F4 Stats, `npm run check:loading -- --gpu`, `--profile dir` for a returning visit). Headless on the laptop GPU: a **cold** shader cache boots in 88 s (shaders 26, rehearsal 18, ground bake 17, settle 12: all shader compile); a **warm** one in 28 s. (Numbers from 2026-12-20, before the shader work of 2026-12-22.) Left on a warm boot: shaders 13 s, build 5.4 s, batch 1.6 s, rehearsal 2.9 s.

On the laptop on 2026-12-31 (queue job, headless, one load each, a prepared road, Direct3D): first load 100.6 s with the ground shaders of before that day (shaders 78.7), 51.4 s with those of [ground shaders per land](../decisions/code/2026-12-31-ground-shaders-per-land.md) (shaders 30.8, build 8.0, fetch 4.1); return loads 29.8 and 28.8 s (shaders about 15, build 5 to 6). The quicker build of the same day isn't in these.

**The laptop's tests of 31 December to 2 January named the wide land `landb1e2b1dc`, but it isn't in git, so each load rolled one of the prepared roads trip2 to trip6.** Before and after still compare; no wide land was timed.

On the night of 2 January (two rounds, roads): first loads 49.4 to 52.0 s, return loads 25.0 to 38.8 s. What a first load's 29 to 31 s of shaders wait for: the laid stone takes 34 to 37 s, the meadow 30 to 32 s, two more 16 to 19 s; everything but the laid stone is ready 8 to 11 s before the end. On a return visit about 55 lit programs of 103 to 137 KB compile again, 8 to 10 s each.

## Where the time may go

| Stage | What happens | When |
|---|---|---|
| JavaScript | Parses all room definitions (`rooms.gen.ts`, 7.1 MB raw) and every spell effect module | page start |
| Scene loading | Models, textures, scene data | each scenario change |
| Scene construction | Geometry, buildings (some ~320 ms each, [#219](https://github.com/magnevan/wizard-sim/issues/219)), batches | each scenario change |
| Ground bake | The floors' colour baked round the camera, in the first frame; 15 to 17 s at boot | page load |
| Shader compile | Every program of the world and both effect scenes, polled until ready; 11.5 s once on a GPU ([#72](https://github.com/magnevan/wizard-sim/issues/72), before later changes) | each scenario change |
| Effects rehearsal | Every spell cast once on a throwaway world | once per page |

The scenario-change rows also run when switching rooms in a running game. A room switch skips the rehearsal and the JS parse, and the user sees both as slow.

## Related issues
[#107](https://github.com/magnevan/wizard-sim/issues/107) room data and effects eager in the bundle · [#219](https://github.com/magnevan/wizard-sim/issues/219) bake building meshes at content-build time · [#260](https://github.com/magnevan/wizard-sim/issues/260) KTX2 textures (measure texture cost before building a pipeline) · [#295](https://github.com/magnevan/wizard-sim/issues/295) GPU re-measure of the rehearsal.

## Next
- [ ] **Start here:** read the laptop queue's job `20270102-134353-first-load-of-a-wide-land-far` (`node tools/laptop/queue.mjs show <id> --to <dir>`): first and return loads of a real wide land (`landb10beb84`, in `game/kept-lands`) with and without `?farshaders=0`, then 90 s of walking each. `land` in `loads.json` says which one it loaded.
- [ ] What a first load still waits for now: list `shaders` of the `far` runs by when they were ready. "First frames" went from 1.1 to 4.1 s on first loads with the far shaders left out; why isn't known (one freeze of 4 s in the first frame).
- [ ] The slowest shaders now, by Direct3D's compiler in the cloud: the laid stone 28 s, the meadow 23 s, a force field with Cold 14 s; the other 330 or so 190 s in all.
- [ ] Return visits compile nearly everything again. Laptop, 2026-12-25, opening, the same shader sources every load, public page and dev server alike: 148 s first, 122 and 118 s after. Chrome keeps 6 MB of compiled shaders by default and the opening has more. Raising it (`--gpu-disk-cache-size-kb`, `--gpu-program-cache-size-kb`, `--enable-features=ANGLEPerContextBlobCache`) gave 32 to 34 s on loads soon after each other, but the first load after a pause of minutes to hours lost them all, five times of five; why is not known. So: fewer and smaller programs.
- [ ] The opening's programs doubled in weight since 2026-12-22: 344 to 451, 15.5 to 25.7 MB of source. Compiled one at a time, the 108 largest take 241 s: the ground 125 s (58 s of it the twins now gone), pieces that can be cut away 63 s, 31 of those 40 never drawn on a walk of the route.
- [ ] Download the opening's far places after play begins: a first visit fetches every model on the route before the start court shows.
- [ ] The "page unresponsive" prompt (user, 2026-12-21, often after switching tabs mid-load): the build and batch now run in slices and the warm-up times only shown time ([code/2026-12-21-sliced-scene-build](../decisions/code/2026-12-21-sliced-scene-build.md)). The first ground bake now waits for the warm-up and shares its programs ([code/2026-12-22-ground-programs](../decisions/code/2026-12-22-ground-programs.md)). The loading screen names each stage, piece and shader as it runs and lists the freezes ([code/2026-12-22-loading-detail](../decisions/code/2026-12-22-loading-detail.md)), so the user can copy what their own load did. The warm-up now polls without holding the page, the see-through walls compile with it, and the three effects that took 13 to 27 s each to compile take 2 to 4 s ([code/2026-12-22-shader-wait](../decisions/code/2026-12-22-shader-wait.md)); the longest freeze on the laptop fell from 73 to 80 s to about 24 s, the handing over of every shader in one batch. Still single long frames: the settle frames and the rehearsal's on a cold cache. Measure them on the laptop GPU, visible and after a tab switch.
- [ ] Measure in a visible browser window, first visit and reload: the numbers so far are headless with a cold shader cache. The user can read their own from F4 Stats or the console.
- [ ] Build 5.4 s and batch 1.6 s on every warm boot. Baking buildings was rejected on size (the opening's geometry is about 119 MB); meshing itself is 35% faster. Next: `weld`, a worker for meshing, batches.
- [ ] Cold cache (a first visit, or after Chrome updates): cut the number and weight of programs. `npm run audit:shaders` lists them: the court has 258 and the opening 320, 3.3 MB of them 30 standard-material variants (about 109 KB each, mostly the kit's own patched floors, stone and building surfaces), 182 effect programs (about 8 KB, one per effect), 24 that no live material uses. Next: the remaining standard variants differ in real code (stone style, bake mode), so merging needs the stone style as a uniform; effects the first minute never uses compiled after play begins; the unused 24.
- [ ] Why the world's 143 materials take 9 s to report ready from a warm cache.
- [ ] The cold room switch's fetch (12 to 14 s against 1.2 s warm): explain.
- [ ] Decide on the rehearsal from the numbers: keep, skip in dev, or spread over frames after play begins. The cost is a possible first-cast hitch, and weapons and guards are not warmed by it anyway.
- [ ] [#107](https://github.com/magnevan/wizard-sim/issues/107): split the generated room data so a room loads with its scene (agrees with the world-streaming work; record in `docs/decisions/code/`).
- [ ] [#260](https://github.com/magnevan/wizard-sim/issues/260), only if the numbers show scene construction or texture decode matter.

## Done
- [x] Play starts once the shaders within 120 u are ready, the far ones are made in play ([code/2027-01-02-far-shaders-compile-in-play](../decisions/code/2027-01-02-far-shaders-compile-in-play.md)). Laptop, 2 January, prepared roads: first load 48.9 s to 38.4 and 38.2 s, return loads 24.7 to 23.6 and 24.3 s; the far ones are done 31 s into play, with no frame over 50 ms after the first half second.
- [x] Loads that failed and started over, or never ended (three times in laptop tests): with no dealt land to be had, `rollLand` rolled its prepared road anew for each scenario it compared, and a third of the time found none. OpenGL's loads that "never finished" may have been this.
- [x] The wait for shaders no longer rests 50 ms after an answer that some are ready: worked out as about 2 s less, but on the laptop no gain shows (first loads 49.4 and 52.0 s before, 49.4 and 50.7 s after) ([code/2026-12-22-shader-wait](../decisions/code/2026-12-22-shader-wait.md)).
- [x] Vulkan and OpenGL in Chrome (`--use-angle=`) tried on the laptop, 2026-12-31: Vulkan loads in 43 s, first or not, but freezes 12 s at the first frame and draws at 30 frames a second against 60; OpenGL finished no load in 35 minutes. Not a way out.
- [x] A wide land's build on the processor: 31.5 s to 23.3 s in the cloud, two lookups ([code/2026-12-31-quicker-land-build](../decisions/code/2026-12-31-quicker-land-build.md)).
- [x] The ground's shaders hold only the code of the land they are drawn on: the two slowest went from 94 and 114 s of Direct3D compile to 23 and 28 s, in the cloud ([code/2026-12-31-ground-shaders-per-land](../decisions/code/2026-12-31-ground-shaders-per-land.md)).
- [x] Six natural floors share one ground shader: 387 to 380 programs in the opening, the baked ground the same to the byte ([code/2026-12-26-natural-floors-share](../decisions/code/2026-12-26-natural-floors-share.md)).
- [x] For a friend on the network, a built copy (`npm run build`, then `npm run preview -w @wizard-sim/client -- --host`, port 4187) against the dev server, 2026-12-26: the opening 60 MB in 415 files against 227 MB in 1,301, the first generated road 27 MB in 203 against 112 MB in 1,190. A host on the dev server and a friend on a built copy of the same commit play one match, joined by code.
- [x] The map's shaders are no longer compiled a second time in play once the shield fight's cart comes ([code/2026-12-26-one-light-pool](../decisions/code/2026-12-26-one-light-pool.md)).
- [x] A budget for the shaders of the two full maps, in `check:frame-cost` ([code/2026-12-25-shader-budget](../decisions/code/2026-12-25-shader-budget.md)).
- [x] Walls cut away in front of a wizard no longer need a second copy of their shader ([code/2026-12-25-cut-by-depth](../decisions/code/2026-12-25-cut-by-depth.md)). First load on the laptop 103 s twice, from 124 and 116 s; return loads 89 and 77 s, from 134 and 111 s.
- [x] The opening's 20 floor programs were compiled twice, for 8 lights and again for 9; now once, and `check:loading` fails if any floor is ([code/2026-12-25-floors-compiled-once](../decisions/code/2026-12-25-floors-compiled-once.md)). First load on the laptop 148 and 141 s to 124 and 116 s.
- [x] The lobby downloads the picked room while people gather, so Start has about 0.6 MB left to fetch ([code/2026-12-23-lobby-downloads-ahead](../decisions/code/2026-12-23-lobby-downloads-ahead.md)).
- [x] The download: the build packs pictures, models and stone layouts, and a first visit to the opening fetches 51 MB, not 145 (the lobby about 3, not 12); `node scripts/download-size.mjs` measures it ([code/2026-12-23-smaller-download](../decisions/code/2026-12-23-smaller-download.md)).
- [x] The court fight's mid-fight compiles (the rock wall, the first goblin, the blink, the star over a hat) happen behind the loading screen; `node scripts/new-programs.mjs --bench court-horde` fails if one comes back ([code/2026-12-22-fight-programs](../decisions/code/2026-12-22-fight-programs.md)).
- [x] The steps overlap: the spells' shaders compile from the start of the load and the ground's from early in the build, while the page downloads and builds; the rest go over a few at a time; models and map textures download together ([code/2026-12-22-load-overlap](../decisions/code/2026-12-22-load-overlap.md)). In the opening 206 of 322 programs are handed over before the map is up (11 before). On the laptop with an empty shader cache: playable in 52.5 s against 61.5 s, the longest freeze 3 to 4 s against 19 to 24 s. Return visits: 26 s against 30 s. The longest freezes left are "Light and shade" (3 to 4 s) and "First frames" (2 to 3 s).
- [x] Effects' shared noise and the three slowest effects made cheap to compile, see-through walls compiled at load: 285 s to 196 s of compile work in the opening, by Direct3D's compiler in the cloud.
- [x] The loading screen shows every stage live, with counts, files and freezes, and a copy button.
- [x] Floors: baking and drawing share a program, five weathered floors share one; 31 to 13 floor programs in the opening, about a third of the compile work, and none built mid-walk ([#417](https://github.com/magnevan/wizard-sim/issues/417)).
- [x] Asked the user: fresh loads and room switches both.
- [x] Stage timing in the console, F4 Stats and `check:loading`.
- [x] First run with and without `?norehearse=1` on the laptop GPU: the rehearsal is 18 s of an 88 s cold boot.
- [x] [#219](https://github.com/magnevan/wizard-sim/issues/219): bake rejected on size, `geometry()` meshing 6.4 s to 4.2 s, output identical ([code/2026-12-20-building-mesh-speed](../decisions/code/2026-12-20-building-mesh-speed.md)).
- [x] Shader audit; floors and stone rims share programs whatever their texture size or rim, court 267 to 258 programs ([code/2026-12-20-floor-program-key](../decisions/code/2026-12-20-floor-program-key.md)).
- [x] Shader warm-up stall rule ([code/2026-12-20-warm-stall](../decisions/code/2026-12-20-warm-stall.md)).
