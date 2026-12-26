---
status: accepted
date: 2026-12-25
topic: 3D view
---
# A wall cut away in front of a wizard keeps its own shader: its hole is drawn into the depth first

**Context.** A piece hiding a wizard gets a hole, or its volume fades (`view3d/fade.ts`). Both are a few lines that throw pixels away, but a shader can't be extended in place: each wall's whole program (about 130 KB of stone, light and shadow) was compiled a second time with those lines in it. Since [the shader wait](2026-12-22-shader-wait.md) all of them compile behind the loading screen. In the opening that was 47 programs with the cut in them, 63 s of the 241 s that its 108 largest programs take when compiled one at a time.

**Decision.** A solid piece is cut in two drawings.
1. `keepDepth`: the depth of the pixels it keeps, no colour, in one small shader shared by every wall.
2. The piece itself in a copy of its material (`keptOnly`) with the same program, drawn only where the depth equals its own.

`cutsByDepth` says which materials this fits. Glass, alpha-tested pieces, those with a depth offset or clipping planes, those whose patch moves a vertex or throws pixels away, and any material that isn't a standard, Lambert or basic one still get a copy of their shader (`cutMaterial`). `Fader.warm` keeps stand-ins for the small shader, for the shadow's variants (three picks those by the wearer's sides and pictures too) and for the copies left.

**Why.** On the laptop, the opening's first load with an empty shader cache took 103 s twice with this, against 124 and 116 s without; return loads 89 and 77 s, against 134 and 111 s. Shaders took 45 to 48 s against 68 to 91 s, and there are 389 programs against 407. In one page, the same frame drawn both ways at 16 spots with something cut by depth: 14 match in every pixel, and in the other two at most 56 pixels of a million differ by more than 2 of 255, 15 at most.

**Rejected.**
- Compiling the far walls' copies during play, nearest first (written, not measured): the same work, moved, and a wall stays solid until its copy is ready.
- The cut in every wall's ordinary shader, switched off: no copies, but every wall pixel on screen would then pay for a shader that may throw pixels away.
- An outline of the wizard through the wall: the ground and the enemies behind it stay hidden.

**Consequences.** A cut piece is drawn twice while it is cut. The two drawings must place a vertex to the same bit, so a patch that moves one must assign `transformed`, `mvPosition` or `gl_Position` by name, which is what `cutsByDepth` looks for. Both use three's own steps for a vertex, but no driver has to give two programs the same bits for it, and this was compared on one graphics card only (Radeon 780M, Direct3D): speckles on a wall while it is cut, on another machine, would point here. `test/fade-warm.test.ts` checks both kinds.

**Record.** [Load-time thread](../../threads/load-time.md).
