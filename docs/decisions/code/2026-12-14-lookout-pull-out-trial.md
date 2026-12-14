---
status: accepted
date: 2026-12-14
topic: 3D view
---
# The lookout pull-out is a client-only trial, off unless asked for, placed by tagged markers

**Context.** [The camera may pull out at some lookouts](../design/2026-12-10-camera-pulls-out-at-lookouts.md), but how far, whether it leads and where it happens are open, and the opening thread asks for one test before a stop relies on it. The pixel game's `vista` and `landmark` camera code went with it on 2026-11-30, so the 3D camera had nothing to test with.

**Decision.** `client/src/view3d/lookout.ts`: near a marker tagged `lookout` (within `LOOKOUT_R`, 8 u, of the followed party's middle), the 3D camera eases its distance out to `?lookout=` times (`Camera3D.pull`; `span()` is what the ground cache sizes to) and moves its aim `?lookoutLead=` of the way (default 0.5) towards the marker `<the lookout's id>-at`, but never more than `LEAD_MAX` (a quarter) of the ground shown top to bottom, so the party stays on screen. In the first shots (2026-12-14), a lead of half the way to a spot 72 u or more off put the party past the top edge at the grey walk's infirmary and harbor lookouts. It eases over about 1.5 s, and a room's first frame starts settled, as the camera jumps, so a start or a shot at a lookout is already pulled out. With no `?lookout=` it does nothing. Lookouts stand on the courtyard's overlook bay (`lookout-plaza`, in `court.scene.json`) and at the grey walk's three spots (`greybox.py LOOKOUTS`). The map editor places the tag.

**Why.** It is drawn only, so the sim, rollback and the other peer are untouched, and the public game doesn't change until someone asks for it. The factor and the lead are URL options, so the user can try 2 against 3 and a lead against none on the same lookout without a build. Markers are how rooms already carry named spots (room.py exports them), so a lookout can be placed in the map editor like a gate.

**Rejected.**
- Reviving the `vista` tag (a one-shot pull back on the nearest landmark, then return): the decision asks for a view held while you stand at the lookout, not a timed beat, and `vista` would carry its old meaning in `tags.json`.
- A region per lookout: room.py exports no regions from kit scenes yet, and a radius answers the test.

**Consequences.** The shadow box and the fading walls aren't sized for a view three times as deep, so a pulled-out frame may lose shadows at its edges. Revisit when the user has tried it: the factor, the lead and the radius then become config and the option goes, or the trial is removed.

**Record.** [Opening thread](../../threads/opening.md).
