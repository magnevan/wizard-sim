---
status: accepted
date: 2026-12-22
topic: 3D view
---
# Shaders start compiling while the map is still downloaded and built, a few at a time

**Context.** The user asked whether the loading steps could overlap. They ran strictly in turn: 316 of the opening's 341 programs were handed to the driver in one go, once the map was downloaded, built and batched. Compiling is mostly CPU work, but Chrome does it in the graphics process, on cores of its own, so the page can work meanwhile. Handing all over at once also froze the page for 23 s on the laptop, with no program waited for: probably the first question to the graphics process waited until it had taken in all it was given (not confirmed).

**Decision.**
- **The spells' programs** go as soon as the scene's files are asked for (`FxStage.warmEarly`, from `View3D.load`), once a page: they don't depend on the scene.
- **The floors' programs**, the slowest to compile, go as soon as the build has made the floors (`floorsUp` in `buildKitSteps`, `FxStage.warmFirst`). A program depends on the lights and the haze, so `View3D.setHour` sets the scene's first; `cloudify` runs on the floors early, since it changes their shader.
- **What the load draws itself goes before either**: `primeBakes` draws each load-time bake once, tiny, and `warmGrade` the passes after the effects. A draw that first meets its program waits behind the queue.
- **`handOver`** gives the driver a group at a time with a frame in between, and waits while 24 programs are unfinished, at most half a second a group, since a few effects never say they are ready. A new load stops it (`stopWarm`): the rest would compile in the wrong light. The warm-up after the build uses it for everything left. `programsReady` gets its list after the last group.
- **Downloads.** The scene's data and the room's layout start before the spells' textures are in, and map textures load beside the models, not after them.
- `?earlyshaders=0` leaves out the early start, to compare.

**Why.** In headless Chrome with software rendering, 206 of the opening's 322 programs (rehearsal off) are handed over before the map is up, 11 before. The programs' source is the same as main's, all 79 large ones to the letter, and none is compiled twice. In seconds the cloud shows no gain: its four cores draw, compile and build at once, and on a simulated 100 Mbit/s line the fetch stage took 11 s against 8 s. The gain needs spare cores and is measured on the laptop.

**Rejected.**
- The other world programs during the build: their shaders are final only once the build ends (batches, building stone, cloud shadows), so they would compile twice.
- Asking after every program: each question may hold the page behind the queue.

**Consequences.** A light or a haze added to the scene after `setHour` gives the floors a second set of programs: the count at the end of a load must be the same with `?earlyshaders=0`. The drum room is left out for that reason (`LATE_LIGHTS`): its lights come with its first frame. A new bake drawn during a load belongs in `primeBakes`. So would anything that changes a floor's shader after `floorsUp`.

**Record.** [Load-time thread](../../threads/load-time.md), [shader wait](2026-12-22-shader-wait.md), [ground programs](2026-12-22-ground-programs.md).
