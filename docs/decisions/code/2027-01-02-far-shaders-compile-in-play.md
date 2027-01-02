---
status: accepted
date: 2027-01-02
topic: 3D view
---
# The loading screen waits only for the shaders near the start

**Context.** Most of a first load is Direct3D compiling shaders (29 to 31 s of a 49 to 52 s first load of a prepared road on the laptop). What each program took there showed the laid stone alone at the end: every other program was ready 8 to 11 s before it. Much of it can't be seen from the start: in the wide land `landb1e2b1dc`, counted in the cloud, the nearest laid stone is about 580 u from where the wizards start, when the view reaches about 35 u, and of its 47 programs of 80 KB and more, 21 stand within 100 u.

**Decision.** When the warm-up begins, `view3d/far-shaders.ts` sorts the map's meshes by how far their edge is from the nearest wizard. Those past 120 u are left out of the warm-up (and a far floor out of the early start). Once the loading screen is gone they are handed to the driver, the nearest first, at most four programs at a time and none while a newcomer waits for the driver (`newcomers.ts`). At the end each is asked for its inputs, one a frame (but not one that never said it was ready), as [the loading screen does](2027-01-02-programs-met-while-loading.md).

Three kinds of mesh need more than their distance:
- **Tiles drawn once behind the screen wherever they are** (`world/seen-once.ts`, and the floors `relief.ts` draws in rows), so that their corners are on the graphics card before play. A far one wears a plain, invisible material for those frames, and its own again before the first frame anyone sees.
- **The fader's stand-ins** for cut pieces (`fade.ts` `warm`) are as far off as the nearest piece they stand for.
- **Floors during the build** are handed over before there is a world on a page's first load. There the room's start spots are a guess (`main3d.ts`); for a named start or a journey gone on with, every floor goes early, as before. A wrong guess only costs time.

The pictures a far piece reads go to the graphics card after its shader, one a frame.

Distance goes by mesh, not by material: a near mesh gets its material's program whatever else wears it, and the same material on another shape far away may need a program of its own.

Nothing is hidden meanwhile. A piece that comes into view before its turn is drawn at once and the page waits for its shader, at most as long as the loading screen would have.

**Measured** on the laptop, prepared roads, 2 January: first load 48.9 s to 38.4 and 38.2 s (shaders 28.1 to 16 s, the first frames 1.1 to 4.1 s), return loads 24.7 to 23.6 and 24.3 s. The far shaders were done 31 s into play, and while walking no frame took over 50 ms after the first half second. On the wide land `landb10beb84` a first load went from 54.8 and 49.6 s to 42.9 and 43.3 s, but a return load from 32.6 and 31.5 s to 36.5 and 36.1 s; why is being looked into ([load time](../../threads/load-time.md)).

**Rejected.**
- Hiding far pieces until they are ready, as newcomers are: a floor that isn't there is worse than a pause, and at 5.5 u/s the edge of the 120 u is about 15 s away.
- Leaving out only the laid stone: the next land's slowest may be another.

**Consequences.** `?farshaders=0` waits for everything, to compare. The scripts that count programs or jump about the map use it (`new-programs.mjs`, `shader-audit.mjs`, `walk-spikes.mjs`). Shots and labs compile as they draw and aren't touched. A jump of more than 120 u inside one map, soon after a load, can pause.

**Record.** [Load-time thread](../../threads/load-time.md).
