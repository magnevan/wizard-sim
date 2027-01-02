---
status: accepted
date: 2027-01-02
topic: Sim and determinism
---
# What blocks the mine is two of the game's walls

**Context.** A rockfall has to stop bodies, sight, Blink and every spell, and to take harm from a wizard's spells. The land's own walls do the first and never the second.

**Decision.** Each block is two TERRAIN walls, its near side and its far one, in ordinary wall slots raised from the top down (`mine.ts`, `raise`). `damageWall` asks `mineBlockAt` whether the wall it strikes is such a side and sends the harm there; bursts and rings, which pass walls by, ask `burstOnMine`; a weapon's swing and Lightning, which strike no wall but enemy glass, ask `facesMine`. The end of what has fallen is one more such wall. Only the numbers are in `w.mine.st`, which is the pool a rollback copies; the fight itself never changes and stays outside it.

**Why.** Everything that already asks for walls (paths, shots, sight, the scripted wizard) works unchanged.

**Rejected.** A body with health that doesn't move: enemies would be pushed about by it, and aiming would snap to it instead of to a goblin.

**Consequences.** Seven wall slots for three blocks. The crowd's blows do nothing to a block; a keg and a brute's slam come by `blowMine`. A new spell path that harms an area has to call `burstOnMine` itself.
