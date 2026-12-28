---
status: accepted
date: 2026-12-28
topic: 3D view
---
# The game itself finds where high water has no wall, and draws a cliff there

**Decision.** `kit-water-wall.ts` looks for edges where a generated land's water stands 2 m or more over dry ground beside it, and hands them to the scene as cliff faces. It runs when a land is built for drawing, on open country only.

**Why.** Before a tall fall the river runs level while the land beside it steps down, so the water ends in a drop up to 8 m high. The compiler (`compile.py`) gives an edge to the ground on its upper side, and there that is water, so the drop was left as a flat brown side.

**Instead of.** A rule in the compiler would have written the faces into every land's file, and into the hand-made rooms, where water over low ground stands in masonry. All of those would have had to be laid again. The sim needs nothing: it already walls that edge, and the rock stands no further out than any inland cliff's.
