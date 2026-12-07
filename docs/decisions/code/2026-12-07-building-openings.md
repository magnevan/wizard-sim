---
status: accepted
date: 2026-12-07
topic: 3D view
---
# Openings are cut in the wall's own plane: the wall becomes convex pieces round each hole

**Context.** Step 3 of the building kit ([thread](../../threads/building-kit.md)) needs windows and doors that are real holes with a reveal, a pane set back and a frame, on the walls of [the volume model](2026-12-06-building-volumes.md). The mesh code draws convex faces only, and each wall of a convex footprint is convex in its own plane.

**Decision.** In `game/packages/client/src/lab/building/openings.ts` (the panel is in `src/lab/editor/building.ts`; `mesh.ts` draws the result):
- Each wall is worked in its own plane: `t` metres along it, `z` up. An opening's outline is a list of points there (sill, up the right side, over a flat, round or pointed head, down the left).
- The wall face is replaced, one opening at a time, by convex pieces: what lies beside it, below it, and one strip above each straight stretch of its head. The pieces come from clipping convex polygons against lines, so no polygon with holes is triangulated.
- An opening that does not fit its wall (any outline point outside the wall's face, with a small margin; a door may stand on the wall's foot), overlaps one already placed on that wall, or faces into another volume is left out, not clipped. Openings one above another are fine.
- Sets are placed evenly per wall, `count` to a wall centred in equal shares (as dormers and piers are), optionally in `rows` up the wall and moved along it by `shift`.
- Each set is its own mesh `o:<id>`, in three materials: the stone round it (reveal, hood moulding, sill), the frame with its mullions and transom, and the pane or door leaf. The pane glows warm in the coloured view and is dark grey in clay; the frame is gold and the leaf brown.

**Why.** A wall is convex in its plane, so clipping keeps every piece convex and needs no new kind of face. Working in the wall's plane makes round and pointed heads the same code as flat ones. Leaving a bad opening out shows the problem at once, as for dormers; the numbers can then be changed.

**Rejected.**
- Triangulating the wall as a polygon with holes: the mesh code would need concave or triangle faces.
- Clipping an opening to the wall: a half window with its frame cut is wrong more often than a missing one.
- A hand-placed list of openings: sets evenly per wall match how piers and dormers are placed, and a row up the wall is one set.

**Consequences.** Changing the count, width or height can drop openings without a message. Courses still run across an opening (a band at window height crosses the window). Not done: tracery in the head, a lit room set back behind the glass, panels under windows.

**Record.** [The thread](../../threads/building-kit.md).
