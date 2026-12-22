---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# Six snags from the cold playtest, and the choices made fixing them

**Decision.**
- Only one clump of thorns stops the orderly, named in `ROAD.shut`. Her route bends north round the other two, so she no longer walks through them.
- A clump's runners start at most `ROOTS` u from its nearest knot, whatever its `road-edge` marker says.
- The horn in the yard is a line in the yard's queue (`hornTwice`) that sets off the bugle as it begins, so it can't overlap what is said round it. "Two on the horn" follows in the same queue, and the orderly waits for it.
- "On screen" for the young guard's news is a box round each wizard in the sim (`TALK.picture`), since the sim has no camera. It is held `TALK.shown` s at most.

**Why.** The sim has to stay deterministic and the same for everyone, so screen questions are answered by distances. The guard runs up to the star's south edge, so whoever stands there sees him; the 3 s limit and the box sliding along the edge until its arrow points at nobody else are for a wizard who has walked off.

**Rejected.** Working out from the map which clumps close the way: one name is enough for one road. Only holding his line for him: he stopped below the picture, so the wait added a silence and nothing else.
