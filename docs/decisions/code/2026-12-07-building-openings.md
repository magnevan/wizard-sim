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
- Where each opening stands is worked out once, by `placedOpenings`, and used by both the wall cutter and the courses (`trim.ts`). A set is spread along the whole wall (`place: 'wall'`, the default) or `count` in each bay between the wall's piers (`place: 'bays'`; `pierSpans` in `trim.ts` gives the pier stretches). An opening that would stand across a pilaster or buttress is left out.
- Courses (and brackets) stop either side of an opening in their way, using the opening's width at the course's height plus its hood moulding (`widthAt`), unless the course has `cross`.
- Each set is its own mesh `o:<id>`, in three materials: the stone round it (reveal, hood moulding, sill), the frame with its mullions and transom, and the pane or door leaf. The pane glows warm in the coloured view and is dark grey in clay; the frame is gold and the leaf brown.

- A window's own sill block gives way where an unbroken course tops out at its foot: that course is the sill.
- Tracery (`tracery`) is built from the same head outline as the opening, at each light's width, so it follows the head kind (pointed or round; none under a flat head).
- A lit room (`room`, windows only) is real geometry: the opening carried back about 1.1 m behind the pane to a bright end wall with shelves, and the pane is see-through in the coloured view.

**Why.** A wall is convex in its plane, so clipping keeps every piece convex and needs no new kind of face. Working in the wall's plane makes round and pointed heads the same code as flat ones. Leaving a bad opening out shows the problem at once, as for dormers; the numbers can then be changed.

The room is real geometry set back, rather than a painted pane or a shader trick, because it must read from the game camera (it parallaxes as the view moves) and costs only a few faces per window.

**Precedence.** Piers win over openings: an opening gives way (is left out), because the piers set the bays the openings are spread in. Openings win over courses: a course stops against an opening, unless told to cross with `cross`. One placement function serves both the hole in the wall and the gap in the course, so the two cannot disagree about where an opening stands.

**Rejected.**
- Triangulating the wall as a polygon with holes: the mesh code would need concave or triangle faces.
- Clipping an opening to the wall: a half window with its frame cut is wrong more often than a missing one.
- A hand-placed list of openings: sets evenly per wall match how piers and dormers are placed, and a row up the wall is one set.

**Consequences.** Changing the count, width or height can drop openings without a message. Pilasters do not stop at openings (the opening gives way instead). No setting lets a course pass behind a hood moulding. Not done: quatrefoils or other tracery patterns, panels under windows; neighbouring windows' rooms are separate boxes, and a room is not checked to stay inside the volume.

**Record.** [The thread](../../threads/building-kit.md).
