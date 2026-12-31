---
status: accepted
date: 2026-12-31
topic: Client and UI
---
# A gain on a HUD bar only raises the fill

**Context.** Magne watched regen in slow motion: going from 40 to 50 health looked like being at 40 to 50 with 10 damage still pending. The bright segment drawn at the new value while the fill caught up looked almost the same as the pale chunk a loss leaves.

**Decision.** `BarDelta` (`game/packages/client/src/bar-delta.ts`) has no heal lead any more. A gain eases the fill up to the new value and draws nothing ahead of it. The pale chunk now only ever means damage. A big gain still flashes, and the numbers beside the rune keys show the new value at once.

**Why.** One look per meaning. The fill is behind by 0.28 s at most as a time constant, so a preview of where it is going says little.

**Rejected.** A lead in another colour or fainter: still a second segment past the fill, which is the shape that reads as pending damage.

**Consequences.** Replaces the heal lead of [the delta cues](2026-12-21-hud-delta-cues.md); the rest of that record holds.
