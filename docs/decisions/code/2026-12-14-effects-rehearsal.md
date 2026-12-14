---
status: accepted
date: 2026-12-14
topic: 3D view
---
# Behind the loading screen, the effects rehearse every spell once on a throwaway world

**Context.** Issue #57: after the loading screen took the shader compiles out of the first Fire ring ([code/2026-12-03-loading-screen](2026-12-03-loading-screen.md)), its frame still took 56–70 ms on a desktop GPU against 7 ms for the second ring. The rest is first-use work on the CPU and in the driver: the effect code's first run (the JIT), its first buffer fills and uploads (a decal's grid, a batch's instances), a program's first real draw. The loading screen's warm-up only compiles and uploads textures; no effect had run before the first cast.

**Decision.** `view3d/fx/rehearsal.ts`: once a page, after the stage's warm-up and settle frames (only with `FxStage.hold`, so only in the game), `Spells3D.frame()` swaps in a `Rehearsal`: its own sim `World` (Sanctum, four seats, a few goblins held still) where each seat casts a list of spells in turn (`REHEARSAL`, demo.ts notation: every ring and burst, the sprays, beams, rocks and carried missiles, Ice's stream, the zones, the Shield's barrier and the self casts). Each drawn frame steps it 12 ticks through the same `afterStep` path as the game's steps, then `frame()` draws the effects and `render()` draws them alone (an empty world scene) into a 64 px corner, four rehearsal frames to each frame of the host. A frame where a lit mesh in the world scene (a rock, its stones, Ice's spikes) shows with a material not drawn yet is drawn with the world instead, shadows and all: a shadow's depth program compiles only when the shadow pass draws its caster, which the warm-up's compile can't do. When the last cast has played out, `reset()` forgets it all and the game's world is drawn. `Spells3D.busy` (which `View3D.busy` reads) stays true from load until the rehearsal is over, so the loading screen covers it and, offline, the sim waits. `test/rehearsal.test.ts` checks every listed cast still goes off.

**Why.** It runs the code and draws the meshes exactly as the first real casts would, without the sim: the rehearsal's world is its own object, stepped only here, so the game's world and its hash are untouched (the sim is pure; `purity.test.ts`). Drawing small, mostly without the world scene, keeps it cheap: the warm-up has already compiled nearly everything, and what's left to warm doesn't depend on the target's size.

**Rejected.**
- A second, throwaway `Spells3D` for the rehearsal, leaving the game's untouched: the Shield coats are module-wide and a second `ForceFields` re-parents their groups to itself (see [code/2026-12-14-effects-free-what-they-make](2026-12-14-effects-free-what-they-make.md)), and it would double the effects' memory while loading.
- Each effect's update called once with a made-up record: every effect would need its own fake input, kept in step with what the sim really sends; casting real spells needs none.
- Rehearsing on every room change: the JIT and the driver's first draws are once a page.

**Consequences.**
- Online, the game's steps that arrive during the rehearsal aren't kept by the effects (the sim runs on behind the loading screen); a spell cast in that second at boot doesn't draw. Offline the sim waits.
- Drawing the world now and then costs a shadow-map pass at full size each time (about one a lit material, a dozen or so).
- Boot takes longer by the rehearsal: about 1300 sim ticks and about 110 effect frames, drawn four to a host frame (on a desktop GPU, estimated half a second; not measured, see below). In headless Chrome on SwiftShader (software drawing, on a busy 4-core machine) it costs far more: `check:loading` at 1280 x 800 was ready after 50.7 s against 22.4 s before (its worst frame after the screen 32.5 ms against 51.1 ms, noise at that speed). With it, no first cast in the probe compiled a shader program: the first Earth rock's shadow depth program, the one the warm-up left (see [code/2026-12-14-effects-ready-before-first-cast](2026-12-14-effects-ready-before-first-cast.md)), now compiles behind the screen.
- **Not measured here.** The cloud session that built this has no GPU (headless Chrome on SwiftShader): it can count shader programs but not time a frame. A GPU session should measure the first Fire ring's frame again (`npm run profile -- practice-brawl --cpuprof`, or the probe in #57: cast F F, Shift+LMB on `#practice`, read `wizardSim.perf.frame`) with and without the rehearsal (Tune › URL options › No effects rehearsal, or `?norehearse`), and the boot time it adds (`npm run check:loading -- --gpu` prints when the view is ready). If the first ring still costs well over the second, the rest is elsewhere (sound, the HUD, a body's status); if the rehearsal costs more boot than it saves, drop it.

**Record.** Issue #57; the warm-up it extends: [code/2026-12-03-loading-screen](2026-12-03-loading-screen.md).
