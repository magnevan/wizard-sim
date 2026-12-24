---
status: accepted
date: 2026-12-24
topic: Sim and determinism
---
# A goblin's glass is a barrier with a pool, and a portal is a row of bodies only Arcane can touch

**Context.** No enemy could hold a ward, a wall or any other magic (#375), so Arcane had nobody to disrupt. The opening's last fight needs goblin casters behind glass, holding portals open that one Arcane hit shuts. It should follow the rules a wizard's Shield follows, and change nothing in the rooms that have none of it.

**Decision.** `sim/src/enemy-magic.ts`, in any mode wrapped by `withEnemyMagic`:

- **Glass** is an ordinary `WALL.barrier` whose owner is an enemy's body, so everything that asks whose side a barrier is on already works: it stops wizards, their shots and beams, and lets goblins and theirs through. A wizard's barrier is paid from their Concentration. A shaman has none, so the pane has a pool (`Walls.hp`, `HEX.pool`), drained at the same rates (`CASTING.barrierBlow`, `DISRUPT.shield`).
- **A portal** puts a row of still bodies (`ARCH.tear`, `onlyArcane`) across its opening while it is hauled or open. Whatever form Arcane takes finds bodies already, so every form shuts it with no code of its own; everything else goes through them.
- **One Arcane hit** on the portal, on a holder or on a holder's glass undoes all of it: the portal shuts, both panes burst, the holders reel. That holds for any amount, unlike a pane alone, which has to be drained.
- **Holding** is being at the portal's end and able to act. A holder who is stunned, frozen or dead brings nobody through, and an open portal stays open.

**Numbers.** One rune held on a whole pane from 5 u, by real inputs, s to burst it: Arcane 0.7, Earth 1.3, Lightning 2.4, Fire 6.0, Cold 7.2, Water 8.9; the bare staff 2.2.

**Rejected.**
- Giving enemies Concentration: a column on every body, saved every tick, for one kind of goblin.
- A portal as a wall or a device: each spell form meets those in its own way, and each would have needed a case.
- The pane in Shield's gold: in a fight you'd take it for a friend's. It is flat, clear and green, drawn on its own (`view3d/enemy-magic.ts`).

**Consequences.** Rings and bursts pass through a goblin's glass, as they do a wizard's, so a shaman can be reached behind it; Arcane ones drain the glass as well. A shaman outside a mode with `withEnemyMagic` (from the F3 panel, say) has no glass and only looses bolts.
