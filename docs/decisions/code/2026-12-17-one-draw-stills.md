---
status: accepted
date: 2026-12-17
topic: Tools, checks and tests
---
# One draw per still

**Context.** After [the warm render server](2026-12-17-warm-render-server.md), a still drew twice: the first draw baked the whole ground cache, and the second let the wall fades (fade.ts, easing in over `FADE.in`) settle. On SwiftShader each draw of the opening costs 5 to 10 s.

**Decision.** Before its draw, a still sets the view's last-draw time one second back. The fades then step by a whole second and land fully in that one draw, and walk-film's `--settle` defaults to 1.

**Why.** One-draw and four-draw stills of S-00..02 differ no more than two six-draw runs differ from each other. The run-to-run difference is the cloud shadows and the wind, which move with the clock. The camera is reset before the draw, so the long step doesn't move it.

**Consequences.** A full-HD still of the opening is about 10 s faster when warm. Setting `lastDraw` reaches into a private field of View3D. If that field is renamed, stills fall back to the fades' first step, and walls in front of the wizards show half-faded. The lookout pull-out (`?lookout=`, off by default) clamps its own step to 0.1 s and is not reset between stills, so a still with it on needs `--settle 8` or more.
