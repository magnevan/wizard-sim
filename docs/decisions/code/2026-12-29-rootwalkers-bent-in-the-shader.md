---
status: accepted
date: 2026-12-29
topic: 3D view
---
# A rootwalker has no bones: the vertex shader bends it

**Context.** Its model came as a single mesh of 6,000 triangles without a skeleton, four legs and a crown that no goblin's or person's rig fits. Packs of them stand close together. (The boar got a rig and clips of its own, and is a body like any other: `view3d/boar-moves.ts`.)

**Decision.** `view3d/furrow-foes.ts` draws all walkers, big and small, with one instanced mesh. Each instance hands the shader its stride, crouch, lean, lifted leg and tint, and the shader moves a vertex by where it sits on the model: legs by quarter, away from the middle and below the knee, the crown above its knot. The same code runs in the shadow pass. They skip the body pipeline (`bodies.ts`), and their falls are drawn here too.

**Why.** One draw for any number of them, no skinning on the processor, and the lean towards whoever cast Life can point any way, which clips can't.

**Rejected.** Rigging and clips through the body pipeline: better steps, but a lean in any direction would still have to be laid over them.

**Consequences.** They have no hit-stops or planned falls and no ice breaking off them, only a tint, a flash and one fall. If their walk looks cheap beside the boar's, a rig is the next step and this part of the file goes.
