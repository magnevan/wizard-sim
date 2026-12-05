---
status: accepted
date: 2026-12-05
topic: 3D view
---
# A Stone burst carrying an element: the element's small rings burst out of the line

**Context.** The user's direction, 2026-12-05: the Stone burst (Earth's burst, a line) shows its extra "like the geysers and quakes": Earth's own effect, then the extra's own burst out of it. The sim's Stone burst hits only along its line (`imbueLine`, half-width `SHAPES.imbueLineHalf`), and its extras add only their damage and status.

**Decision.** `ring-shape.ts` `stoneExtra(e)` names the extra from the burst event's element mask (Ice, Arcane, Fire, Cold, Water in that order; Fire with Water is Steam), since the caster's queue is spent by the time the event is read. `stonePops(e)` lays small whole rings of r 0.75 u every 1.3 u along the line, each going off as Earth's spines reach it (the line's front runs it in 0.4 s, `earth-ground.ts` Q.line). Each element's renderer queues its own burst at those spots: Fire's wave (`fire-wave.ts`), Arcane's blast (`arcane-nova.ts`), Frost's (`cold.ts`), Water's (`water.ts`), Steam's (`steam.ts`), and Ice's spikes as small quick rings like an Ice geyser's (`ice-spikes.ts`, at least 1.2 u, or the spikes bunch into one clump). The delayed records keep their cast tick, and every renderer's rewind now keeps a burst by its cast tick (`cast ?? tick`), so a rollback inside the wait doesn't lose it; the held bursts' delay (`heldTicks`) had the same gap.

**Rejected.** The element's own wedge burst narrowed to the line's width (the first draft): a burst draws a curved front, and a wedge 0.45 u wide at its end is a sliver nobody sees. A wedge at the burst's usual width: it would show fire where the sim hits nothing. Reading the caster's runes for the extra (`specOf`): the queue is already spent when the burst event is read, so nothing was drawn.

**Watch.** Steam's rings each leave their own lingering cloud, and six of them make a wall of steam along the line by 1.1 s.
