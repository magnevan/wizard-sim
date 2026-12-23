---
status: accepted
date: 2026-12-23
topic: 3D view
---
# A crowd's falls are planned together, from the tick's deaths alone

**Area:** `game/packages/client/src/art/death-falls.ts`, `view3d/bodies-track.ts` (`sendFalls`), `view3d/bodies.ts` (`drawPlanned`)

**Context.** Magne, 2026-12-23: goblins killed together by a nova "all die in the exact same way with synchronized animations". Every model had one fall clip, started on the tick of the death, at one speed, where the body stood. The sim already recorded the killing blow's direction and the view didn't read it.

**Decision.** The deaths of one tick are planned as a group. Each body gets the fall, among those that fit how it was struck, whose like is furthest away; its back turns the way it is thrown; the throw's length goes by how the hit was delivered; it starts up to 0.16 s late, nearer the burst first; its speed and how long it lies there vary. A lone kill starts at once, so a single blow still answers the hand. The three new clips (`fallover`, `fallface`, `fallside`) are Meshy library falls on the five smaller goblins, played from where they are already off balance. The chieftain and the ally soldier keep their one clip, thrown less.

**Why.** Everything comes from the tick's death events and a hash of body and tick, so the same deaths fall the same way on every co-op player's screen, with nothing in the sim's state. A death that only comes out in a rollback's replay is still drawn with no fall at all, as before.

**Rejected.** Ragdolls: a physics engine in the view, different on each screen, for bodies seen for three seconds. Varying only the timing: a delay long enough to break up one clip reads as lag. A random number from the sim: it would put a look in the netcode.

**Consequences.** A body is out of the sim the moment it dies, so its throw is only drawn: a wall or a bank stops it (`clipRay`), other bodies don't. What it held stays where the hand let go. A body killed while knocked down is already falling and keeps its own path ([record](2026-12-22-knockdown-get-up.md)). One that burned away long after its last blow isn't thrown.
