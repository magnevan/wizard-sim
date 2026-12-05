---
status: accepted
date: 2026-12-05
topic: 3D view
---
# Shield's force field: a wall-hit note from the sim, the glass pane in the view

**Context.** The user picked the glass pane for Shield's force field (round `shield-1`, [design record](../design/2026-12-05-shield-glass-pane.md)) and said how it moves and answers hits is what matters. The sim told the view only when a barrier broke (a burst at its middle), never where or when it was hit, so a ripple had nowhere to start.

**Decision.**
- `damageWall` (sim `walls.ts`) pushes a note for every hit on a wall: `kind: 'note', ev: EV.wallHit`, `who` the wall's slot, (x, y) the nearest point of the wall to where the blow came from, `amount` the damage, `src` 1 when a pure barrier turned the shot back. Callers pass where the blow came from: a beam's or spray's end, the missile, the enemy, the slam's centre. Notes are never drawn or heard by anything else, and events aren't in the world hash, so the golden hash is unchanged.
- `fx/force-field.ts` draws every `WALL.barrier`: a subdivided pane per segment (flexed by the hits in its vertex shader), an etched seam on the floor, shards. Each line is inked, a wide amber band that darkens the stone with a hot gold core inside it, because gold brighter than the pale paving can only be white (the first draft read white). A soft halo stands in for the bloom the view doesn't have.
- Its ends: a slot that was a barrier last step and is gone now shatters if the sim's burst sits at its middle that step (wall coordinates stay in the slot until it's reused), and otherwise (dismissed, drained, crowded out) sinks into its seam.
- A beam or spray holding on one spot keeps one hit record glowing and starts a new ring every 0.28 s, instead of a record a tick.
- A field's hp is no longer touched (it's held by concentration; per-segment HP breaking was a bug, [design record](../design/2026-12-05-shield-glass-pane.md)). `damageWall` only drains the owner's Shield pool for a barrier or curtain; `structures.ts`'s give-way at the reserve removes every segment sharing the oldest field's `born` and bursts each, so the view shatters the whole cast. The view's weakening (`holdOf`) reads the owner's pool above the reserve, not the segment's hp.
- A barrier draws as one surface: `layout()` chains each cast's segments (owner, born) end to end, so the pane's coordinate along it, its seed and the seam's run are the chain's, hits and cracks match the cast's index rather than the slot, and a joint takes the mean of its two normals (the flex doesn't split it) and the seam is mitred there.
- The lab gains a `wall` scene (goblins up the screen, so a barrier aimed at them stands broadside to the camera) and `?wallhp=` (a share of a new wall's hp, or of a field's concentration held without regen, to film a break).

**Rejected.** Finding hits in the view from hp drops: it knows how much, not where, and a beam's and a goblin's look the same. A per-hit event kind of its own: `note` already means "for the record, nothing draws or plays it".
