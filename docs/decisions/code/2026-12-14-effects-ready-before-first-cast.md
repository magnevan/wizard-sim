---
status: accepted
date: 2026-12-14
topic: 3D view
---
# Every spell effect exists before the loading screen's warm-up

**Context.** The loading screen ([code/2026-12-03-loading-screen](2026-12-03-loading-screen.md)) compiles the shaders of everything in the effect scenes, hidden effects included, before play starts. An effect that built its drawing slots at its first cast escaped it: its shaders compiled mid-fight (issue #53: the first Frost ring's frame took 3.1 s on a laptop GPU, 7 programs compiled in it). The Fire and Arcane waves (`fx/fire-wave.ts`, `fx/arcane-nova.ts`) already built one hidden slot in their constructors for this; the Frost ring (`fx/cold.ts`), Water's and Steam's rings and bursts (`fx/water.ts`, `fx/steam.ts`), Life's ring and spring (`fx/life.ts`) and Ice's ring (`fx/ice-spikes.ts`) did not.

**Decision.** Those five build one slot up front, hidden (`SlotPool.at(0).hide()` in the constructor), as the waves do. The slots of `water.ts`, `steam.ts` and `ice-spikes.ts` now read the host's ground height through `this.heightAt` when they draw rather than taking the function when made, since the host sets `heightAt` after construction. Water's rain zones use the same slot class as its rings, so their shaders come with it.

**Why.** It is the existing pattern, a line per effect, and it puts these effects' programs in the scenes the warm-up already walks. Measured in headless Chrome (SwiftShader, so counts, not timings): the practice ground with the loading screen's warm-up, then each spell cast in turn on one page, counting the shader programs each first compiles (`renderer.info.programs`):

| First cast | Before | After |
|---|---|---|
| Frost ring | 8 | 0 |
| Water ring | 3 | 0 |
| Steam ring | 2 | 0 |
| Life ring | 3 | 0 |
| Healing spring (Life, Place) | 3 | 0 |
| Ice ring | 3 | 0 |
| Earth rock | 1 | 1 |
| Fire and Arcane rings, Fire spray, Shield barrier, Freezing fog | 0 | 0 |

The Earth rock's one is the shadow's depth program for its stones, which the warm-up's compile doesn't reach (shadow programs compile only as the shadow pass draws, and the rock is hidden until thrown); the rehearsal behind the loading screen ([code/2026-12-14-effects-rehearsal](2026-12-14-effects-rehearsal.md)) draws it.

**Rejected.** Compiling each effect's materials from a list kept beside the warm-up: a second place to forget a new effect in, where the scene walk finds them by itself.

**Consequences.** Each of the five keeps one more hidden slot alive from the start (its meshes, a decal and a particle batch or two). The shield's pane shader per set of coats ([code/2026-12-10-pane-shader-per-coats](2026-12-10-pane-shader-per-coats.md)) still compiles the first time a set of coats is worn, on purpose. A new effect that makes its slots on demand should make its first one up front too.

**Record.** Issue #53.
