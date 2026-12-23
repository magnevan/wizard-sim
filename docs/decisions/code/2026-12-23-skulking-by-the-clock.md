---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# Whose turn it is to skulk follows from the clock

**Context.** About one goblin in three should hang back for a few seconds and then rush in ([design](../design/2026-12-23-goblins-fan-out.md)), chosen on the spot, not at birth. It should cope with goblins arriving and dying, like [the six places](2026-12-23-room-for-six.md).

**Decision.** Each slot has its own point in a round of `FAN.turns` seconds, and skulks for the first `FAN.lurk` of them (`fan.ts` `lurk`). Nothing is kept in state. Of the goblins on one body whose turn it is, those who began first skulk, up to a third of the group; under `FAN.pack` goblins nobody does. One that skulks shares the ring of those who wait, circling instead of taking small walks. It stands for the last 0.6 s, then walks at `FAN.rush` for 1.5 s.

- Only one that is on its way in, with a clear line and near its target, takes its turn: never in the middle of a blow, or behind a wall.
- One that skulks still counts among the six, and keeps to its own target. Otherwise a wizard's skulkers counted as having no room, went for the friend, made room by going, and came back, every tick.
- Walk up to one and it strikes, once it has had 2 s to back off from its last blow.
- It walks forwards round you, for want of a side step in the goblin's clips, turned towards you as far as the walk allows (43°).

**Rejected.** A timer for each goblin: state to snapshot and sync, for the same look. Ending it when you turn your back, as in the trial: with goblins all round, somebody is always behind you, so it would flicker between the two. Can come back if a playtest asks for it.
