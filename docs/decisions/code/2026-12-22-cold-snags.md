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

**Why.** The sim has to stay deterministic and the same for everyone, so screen questions are answered by distances. From the graduation star he stops well south of the picture, so the 3 s limit is the usual case there, and the client slides the box along the edge until its arrow points at nobody else.

**Rejected.** Working out from the map which clumps close the way: one name is enough for one road. Running the guard further up to the wizards: it changes his walk, which the brief did not ask for.
