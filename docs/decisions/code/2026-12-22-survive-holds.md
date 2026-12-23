---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# Survive's altars move between holds on a big map

**Context.** Magne asked for a bigger Survive map. Survive had no 3D scene since the pixel game was retired, and its old arena (48 x 34 u) is little more than one screen. A bigger map with the altars in one place would still be fought in that one place.

**Decision.**
- The altar spots come from the scene (`altar-N` markers), three to a **hold**. After each wave the altars rise at a hold other than the last one, so the run walks round the map. The next wave's gates are picked by distance from that hold: far enough to see them coming, not from the map's other end (`GATE_FAR` in `survive.ts`).
- The altars rise before the gates open, so the gates suit the new hold.
- With one hold nothing is drawn from the random stream and the gates are chosen as before. The old arena stays as the sim's `survive` room for the tests, its pinned hashes unchanged. The game's Survive scenario opens the new room, `crossing`, which runs the same mode.
- Enemies path over the whole room (`Mode.navRoom`), not the 64 x 48 u window round the party that the opening uses: a wave can come from a gate outside that window. The room is small enough for that (124 x 92 u); a much bigger one should not set it.
- `crossing` is a stand-in from existing ground and buildings until the place is chosen; the rules carry over to any scene with the markers.

**Known gap.** The river's edge is solid rock to the sim, so it stops shots as well as feet.
