---
status: accepted
date: 2026-12-22
topic: Sim and determinism
supersedes: [code/2026-12-22-gate-goblin]
---
# The fight at the main gate is staged in the sim, with bodies that are no part of any fight

**Context.** [The scene](../design/2026-12-22-fight-at-the-gate.md) shows a goblin beating a guard and the sergeant flinging it off, beside wizards who may do anything: run past, stand in the middle, arrive one at a time.

**Decision.**
- `sim/src/gate-fight.ts` runs it as phases in `w.gate`. It starts when some wizard is near and has both of them in the picture (`talk.ts framed`), and then plays to its end wherever anybody goes.
- The goblin and the guard are ally bodies of archetype `actor`, whose flag `apart` says: nothing hurts, moves, heals or marks this body, and no enemy goes for it. `alive` (whoever a spell, a floor or an aura can meet) leaves it out; `inWay` (what a blade meets and what you bump into) counts it. A blow at one is answered `skip`.
- The sergeant is her own body from the yard. She sets off from the nearest of a few points on her way that nobody has in the picture, so she comes into it already running. `sergeantAway` holds her lesson's first word until she is back. If she can't get back she is put there: after 8 s once nobody can see it, after 14 s whoever does.
- The young guard waits clear of the fight, and tells who she is once it's over (`guide.ts`). He no longer calls out to her, since she has already seen you.
- The goblin is thrown along a fixed line and lies in the game's own knock-down until it dies the way any goblin does. Its blow and the guard's flinch share one clock (`GATE_FIGHT.beat`): the clip `ward` is made to it (`tools/sprites-3d/ward_moves.py`).

**Why.** In the sim, a party sees one fight at one time, and a rollback replays it.

**Rejected.** A real goblin and a real blow: a wizard could stand in the way, take the guard's place or kill it first, and she could be hurt or miss. A clip played by each client: friends would see it at different times, and the sergeant would be in two places. Waiting for the whole party: one who stays behind would hold it up.

**Consequences.** Three body slots near the main gate. Another staged scene can use `actor`, but the phases here are this scene's own.
