---
status: accepted
date: 2026-12-22
topic: 3D view
---
# The loading screen waits for shaders without stopping the page, compiles the see-through walls too, and the effects' noise is cheap to compile

**Context.** Chrome offered to kill the page while the opening loaded. On the laptop with an empty shader cache, main froze for 73 to 80 s at a stretch, and for 38 to 47 s once the floors compiled with everything else ([ground programs](2026-12-22-ground-programs.md)). What was left:
- The warm-up waited for the programs it had moved on from one at a time (`finish`), and each wait stops the page: 38 to 47 s on `arcane.steam.vol`, 5 to 11 s on `missile.steam.gas`.
- `warmGrade` drew with three tiny programs right after the big ones were queued, and waited for them all (26 to 34 s).
- 8 to 11 s in the first frame after loading, in every load, cached or not, and 2 to 5 s twice on the walk east of the bridge: the fader (`view3d/fade.ts`) made its own copy of a wall's or rail's program the first time it stood before a wizard. Three deletes a program with its last material, so it was made again each time.

Timing every program of the opening with Direct3D's compiler (as in [ground programs](2026-12-22-ground-programs.md)) showed 285 s of work, of which three effects took 67 s: `arcane.steam.vol` 27 s, `missile.steam.gas` 26 s and `missile.frost.snow` 13 s, where an ordinary effect takes under half a second.

**Decision.**
- `programsReady` (`view3d/fx/shader-wait.ts`) asks which programs are ready, eight at a time in turn, and rests 50 ms after an answer with none ready (until 2026-12-31 after every answer), lit ones first, and doesn't stop the page while any of them still finish. It waits for a program the old way only after 15 s without news from the lit ones, or 2 s once only effects are left (some never report ready until used, [warm stall](2026-12-20-warm-stall.md)); once such a wait took under 100 ms the rest of that kind follow at once. There is no overall cap: each wait takes one off the list, so it ends. A later warm-up ends the one before.
- `warmGrade` runs before the world's programs are queued.
- `Fader.warm` puts a triangle of no size in the scene for every material a piece can be cut in, behind the loading screen, and keeps those materials for as long as the fader lives. Pieces with and without fading volumes share one cut program.
- `vnoise3` (`view3d/fx/glsl.ts`) hashes a cell's corners four at a time. It gives the same number to the bit, and halves the compile work of the 172 effects that use it.
- The two steam effects call their density function once in a loop (the point, then toward the light) instead of two or three times written out; the frost keeps the shape it has just worked out.

**Why.** Compile work of the opening's programs by the same measure: 285 s before, 196 s after, with the 32 cut programs in both. The three effects went from 27, 26 and 13 s to 2.5, 1.8 and 4.3 s. The pictures are the same: 24 test pictures of each of the three, at different ages, charges and sizes, match the old shader in every pixel, as does the noise itself at 384,000 points. In headless Chrome no program over 20 KB is built after loading.

**Rejected.**
- Leaving the cut pieces out of the load and compiling them during play: some are needed in the first frame, and a wall that stays solid hides the wizard until its program is done.
- Leaving hidden pieces the batches draw out of the warm-up: they share the batches' programs, so it saved none.
- `fbm3`'s three octaves in a loop: 7 s less compile work, but a loop in every effect's inner step.

**Consequences.** A new effect that marches a volume should call its density function from one place, in a loop. Calls written out are compiled one by one. (Loops did not help the stone floors, which the compiler unrolls.) A new kind of cut material belongs in `cutMaterial`, so the stand-ins match it; `test/fade-warm.test.ts` checks that. `node scripts/new-programs.mjs` fails on a cut piece's program built on the walk. The shadow programs of cut pieces (13 KB) still compile when the first frames behind the screen draw them. On the laptop (2026-12-22, empty shader cache, other work running) the first load had no shader waited for the old way, and its longest freeze was 23 s; a second load, of a later main, froze for 24 s at most. The likely cause: Chrome worked through every shader handed over in one batch before it answered the first question.

**Record.** [Load-time thread](../../threads/load-time.md), [#417](https://github.com/magnevan/wizard-sim/issues/417).
