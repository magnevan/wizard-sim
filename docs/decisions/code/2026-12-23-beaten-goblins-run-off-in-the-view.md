---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# A soaked torch goblin is dead to the sim and runs off only in the view

**Context.** [Water beats a goblin with a torch](../design/2026-12-23-goblins-with-torches.md): it is bowled over, gets up and flees over the nearest wall. It must be harmless, out of every fight's count at once, never aimed at, and never stuck behind a wizard's glass.

**Decision.** The sim kills it, as it did the cinder (`hit.ts`, `putOut`). The view keeps the death for a few seconds (`view3d/torchbearers.ts`, `Off`) and draws the escape: `wayOut` tries twelve ways from where it fell and takes the nearest wall it can run on behind, but not one towards a wizard. Bodies3D draws it as a `guest`, a body the sim doesn't have.

**Why.** Every rule above then holds by itself, and nothing new goes into the world or its hashes. A rewind that takes the kill back takes the escape back too, since the list is kept by tick.

**Rejected.** A body with a "fleeing" tag in the sim: every fight's count, aim help, spell and wall would have needed to leave it out.

**Consequences.** Another wizard's screen can show it leaving by another way if the wizards stood differently there for a moment. Nothing hangs on it.

- **Places round a flame** (`enemies.ts`, `placeRound`): each stands on the ring at the flame's edge, and steps along it away from a neighbour closer than 1 u. Fixed places (by body number) put some behind the well, where they couldn't see a newer flame.
- **Trap: a body's `speedMult` of exactly 1.5** is read by the battery's waves as their own rush, and set back to 1 near a wizard. The three at the cart run at 1.55.
