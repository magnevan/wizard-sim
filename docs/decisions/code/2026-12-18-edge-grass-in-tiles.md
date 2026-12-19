---
status: accepted
date: 2026-12-18
topic: 3D view
---
# Edge grass is drawn in map squares and lit at its corners

**Context.** After the plants' leaves were lit per card corner ([the record](2026-12-18-light-per-leaf-card.md)), hiding the edge grass at A-03 saved about 3.5 of the 6 ms the plants still took. Magne asked for plant shade to be faked more cheaply, such as one shade per bush or cluster. The leaves had nothing left to save that way, so the edge grass was next. It had two costs: clouds, leaf shade and soft shadow at every pixel, and one mesh for the whole map (71,075 tufts in the opening), never left out, so every tuft was worked on every frame.

**Decision.**
- The edge grass and the foot grass use `lightCards` (lab/card-light.ts), as the leaves do: each tuft's light is worked out at its four corners.
- The edge grass is one mesh a 24 u square (`MARGIN_TILE`) with true bounds, so squares out of view cost nothing on the graphics card. Squares of 16 u left out more grass, but took the foliage's draw calls at the battery to 94, over the frame budget's 90; at 24 u they are 83.

**Numbers** (Radeon 780M, 1920 x 1200, the graphics card's own timer, whole frame).

| | Before | Lit at corners | In 16 u squares | In 24 u squares (kept) |
|---|---|---|---|---|
| A-03 | 20.5 ms | 21 ms | 18 to 19.9 ms | 19.6 to 21.1 ms |
| S-06 | 21.5 ms | 20.4 ms | 19 ms | 19.3 to 20.2 ms |
| B-07 | 15.3 ms | 14.8 ms | 14 ms | 13.8 ms |

At A-03 the kept version gains nothing that can be told from the noise; at S-06 it gains 1 to 2 ms.

Rounds where the laptop ran at half speed (the last of three, and at 24 u B-07's second) are left out. B-07 has little edge grass, and its gain is within the noise.

Lighting the corners alone gained nothing at A-03, since all the tufts out of view then paid for their light too. The two changes belong together.

**The look.** By day and by night the pictures match. Under a spell's light the grass behind a bed is now lit like the lawn it stands on. Before, tufts there went black.

**Consequences.** A few more draw calls (one a square in view). `marginGrass` returns a group, not a mesh; its name still starts with `margin-grass`, which the profiler's categories read.
