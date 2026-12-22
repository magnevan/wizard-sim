---
status: accepted
date: 2026-12-22
topic: 3D view
---
# Shaders start compiling while the map is still downloaded and built, a few at a time

**Context.** The user asked whether the loading steps could overlap. They ran strictly in turn: 316 of the opening's 341 programs were handed to the driver in one go, once the map was downloaded, built and batched. Compiling is mostly CPU work, but Chrome does it in the graphics process, on cores of its own, so the page can work meanwhile. Handing all over at once also froze the page for 23 s on the laptop, with no program waited for: the page's first two questions whether a program was ready took 15 s and 9 s, each waiting until the graphics process had worked through what it was given.

**Decision.**
- **The spells' programs** go as soon as the scene's files are asked for (`FxStage.warmEarly`, from `View3D.load`), once a page: they don't depend on the scene.
- **The floors' programs**, the slowest to compile, go as soon as the build has made the floors (`floorsUp` in `buildKitSteps`, `FxStage.warmFirst`). A program depends on the lights and the haze, so `View3D.setHour` sets the scene's first; `cloudify` runs on the floors early, since it changes their shader.
- **What the load draws itself goes before either**: `primeBakes` draws each load-time bake once, tiny, and `warmGrade` the passes after the effects. A draw that first meets its program waits behind the queue.
- **`handOver`** gives the driver a group at a time with a frame in between, and waits while 24 programs are unfinished, at most half a second a group, since a few effects never say they are ready. A new load stops it (`stopWarm`): the rest would compile in the wrong light. The warm-up after the build uses it for everything left. `programsReady` gets its list after the last group.
- **Downloads.** The scene's data and the room's layout start before the spells' textures are in, and map textures load beside the models, not after them.
- `?earlyshaders=0` leaves out the early start, to compare.

**Why.** In headless Chrome with software rendering, 206 of the opening's 322 programs (rehearsal off) are handed over before the map is up, 11 before. The programs' source is the same as main's, all 79 large ones to the letter, and none is compiled twice. In seconds the cloud shows no gain: its four cores draw, compile and build at once, and on a simulated 100 Mbit/s line the fetch stage took 11 s against 8 s. The gain needs spare cores.

On the laptop (Radeon 780M, headless Chrome, empty shader cache, the opening), in run order. The laptop ran at two speeds whatever the version (a frame on the walk after the load took 21 to 24 ms or 47 to 59 ms), so compare within a speed:

| Load | Laptop | Playable | Longest freeze | Download | Build | Shaders |
|---|---|---|---|---|---|---|
| this | fast | 52.5 s | 3.2 s | 7.0 s | 11 s | 20 s |
| no early start | slow | 76.7 s | 4.3 s | 3.3 s | 11 s | 46 s |
| before (disturbed) | slow | 88.3 s | 24 s | 3.0 s | 16 s | 45 s |
| no early start (disturbed) | slow | 77.8 s | 3.4 s | 2.8 s | 9.8 s | 45 s |
| this | slow | 61.9 s | 4.2 s | 6.6 s | 15 s | 23 s |
| before | fast | 61.5 s | 19 s | 2.4 s | 9.0 s | 37 s |

So about 9 s less when fast (one load each) and 15 s less than without the early start when slow. The small groups alone take the long freeze away; the early start is what saves time. It costs about 4 s of download, with the CPU 67 to 88% busy.

On a return visit (shaders cached) the gain is about 3 s: playable in 26.4 and 26.1 s, against 29.8 s before, all with the laptop fast. The build takes over a second longer beside the compiler, and the shaders 5 to 6 s instead of 11 s.

**Rejected.**
- The other world programs during the build: their shaders are final only once the build ends (batches, building stone, cloud shadows), so they would compile twice.
- Asking after every program: each question may hold the page behind the queue.

**Consequences.** A light or a haze added to the scene after `setHour` gives the floors a second set of programs: the count at the end of a load must be the same with `?earlyshaders=0`. The drum room is left out for that reason (`LATE_LIGHTS`): its lights come with its first frame. A new bake drawn during a load belongs in `primeBakes`. So would anything that changes a floor's shader after `floorsUp`.

**Record.** [Load-time thread](../../threads/load-time.md), [shader wait](2026-12-22-shader-wait.md), [ground programs](2026-12-22-ground-programs.md).
