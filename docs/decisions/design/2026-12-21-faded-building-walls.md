---
status: accepted
date: 2026-12-21
topic: Visuals and deaths
---
# A faded building leaves short walls round a dim floor

**Context.** A building that stands between the camera and a wizard fades away whole ([volume fade](../code/2026-12-15-building-volume-fade.md)), and the ground outside ran on where it had been. Its footprint couldn't be seen, so the spot read as more court to walk on (issue #319).

**Decision.** A faded building leaves a short solid wall round its footprint, about a third of a wizard high (`low`, 1 u), with a stone top and an inside face, and dim flagstones between the walls. The stone is one dark, shaded tone that takes no sun. Gate passages and arcades keep their ways clear. Where two volumes meet, the wall between them shows only while one of them still stands.

**Why.** The user picked the low wall from stills of two heights and asked for darker stone ("low wall is fine, but it's way too bright"). The wall is what says "you can't walk here"; a floor alone doesn't.

**Rejected.**
- A strip of the building's own wall with a black floor: "a bit too intense".
- A flat floor (flagstones, boards, or the ground outside darkened) with no wall: it "looks like you're supposed to be able to just walk there".
- The higher wall (1.5 u): it hides a wizard standing against it up to the beard.
- Keeping the foot of the building's own walls (the old `low` and `soft` knobs): they are a shell with no thickness, and those where volumes meet inside would cross the floor.

**Houses in a look** (2026-12-26). A house in a [look](../../../tools/kit/looks/README.md) is cut off in what its own walls are laid of: round logs crossing at the corners, squared beams, boards or rubble, in the walls' own colour. Height, dimness and floor stay as picked; only a log's rounded back stands 0.16 u over that height. Until then every house left the same plain brown frame, and a village street showed several at once.

**Consequences.** One more mesh and draw call for each building being faded, none otherwise (`view3d/fade-stub.ts`), built from the volumes' footprints when the fade starts. A wizard right against a back wall loses the feet and the hem of the robe behind it. The merged buildings carry one float a vertex less (`fadeKeep` is gone). A footing under a building on a slope stays standing as the ground its walls rise from.

**Record.** Issue #319.
