---
status: accepted
date: 2026-12-13
topic: 3D view
---
# The help preview draws with the game's renderer into a box of its canvas

**Context.** The 3D help panel ([design record](../design/2026-12-13-help-panel-3d.md)) shows one live preview of a spell: a wizard casting at a dummy in a small world of its own, drawn as the game draws it.

**Decision.** `Preview3D` (`game/packages/client/src/help-preview3d.ts`) has its own `World`, scene, `Bodies3D` and `Spells3D`, and draws after the game's frame with the game's `WebGLRenderer`, into a box of the canvas (`FxStage.render`'s `box`, which sets viewport and scissor and puts them back). The panel's own canvas, a DOM element over the game, leaves a transparent hole where the box is. The preview steps at 60 Hz from real time while the panel is fully open, and is built on the first open.

**Why.**
- A second WebGL context would compile every effect's shaders again (seconds on a slow machine) and can't share textures; browsers also cap the number of contexts.
- The effect modules cache only geometry at module level, so a second `Spells3D` is safe beside the game's.
- The only sim module state a step leaves behind is the hit kind (`hitKindNow` / `setHitKind`); the preview puts it back after its steps, and `test/help-preview-isolation.test.ts` checks the game's hash is unchanged when preview steps run between its ticks.

**Rejected.**
- Rendering the preview to a texture and drawing it in the panel's 2D canvas: a GPU-to-CPU read each frame.
- Showing the preview inside the game's own scene (a corner of the world): it would sit in the game's lighting, fog and fades.

**Consequences.** The box is drawn after the game's frame, so a screenshot of the canvas while the panel is open shows the preview too. The panel hides the preview's box behind a plain frame until the effects have loaded.
