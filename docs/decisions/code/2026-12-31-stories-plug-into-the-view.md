---
status: accepted
date: 2026-12-31
topic: 3D view
---
# A land's story is a file and a line in a list, for the view and for what the sim exports

**Context.** Each of the eight land stories was wired by hand into the same places: `client/src/view3d/view3d.ts` (imports, a field, the chain that asks how a body moves, the camera's leans, the step hook, a line that draws or hides it, the start over) and `sim/src/index.ts`. `view3d.ts` changed in 66 of 240 commits, and stories built side by side met there every time.

**Decision.** A story is one file in `view3d/stories/` that says what it draws, how its people move and where the camera leans (`story.ts` has the shape), and a line in `stories/index.ts`. `view3d.ts` goes through the list. What a story's sim shows the rest is one file in `sim/src/stories/`, and a line in its `index.ts`. `exports.test.ts`, which fails when two modules export one name (TypeScript lets that pass), reads those files too.

**What stays by hand.** A few things that lean on the rest of the view: the goblins on the furrow's load (`furrow-fx.ts`, asked after everybody who comes first there), the lamps of the stag's town (`town-lamps.ts`, lit after the stag's own because they share a list of lights), the lake's bed under who wades, and where the Landlord's bar hangs as he climbs (`lordAt`). In the sim: a story's state in `World`, its mode and the numbers in `EV`, `ARCH` and `MOMENTS`; snapshots and recordings hang on their order, and tests catch doubles.

**Rejected.** Stories that find themselves by a file glob: the list's order decides who answers first for a body, and a list shows it.
