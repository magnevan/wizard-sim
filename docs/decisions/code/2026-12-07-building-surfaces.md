---
status: accepted
date: 2026-12-07
topic: 3D view
---
# Building surfaces are the kit's painted tiles with normal and height maps derived from the painting, drawn with parallax over per-face metre UVs

**Context.** Buildings made in the map editor's building mode were plain colours. They need stone, slate and timber that read like the kit's painted places ([thread](../../threads/building-kit.md)).

**Decision.**
- Every face gets texture coordinates in metres on its own plane (`game/packages/client/src/lab/building/mesh.ts`). A wall's v is its height, so courses line up from wall to wall. A material repeats by its own tile size.
- `src/lab/building/surface.ts` makes the materials: `ashlar` on walls, `smooth-stone` on everything dressed, `slate` on roofs, `deck` (tinted) on doors. Each is the kit's painted tile plus a normal map and a height map.
- `tools/kit/relief.py` derives those two maps from the painted tile (joints are the thin dark lines; the slow tone of the paint is taken out first; a little grain stays; the maps wrap). They go in `game/content/generated/textures/relief/`. Run `python tools/kit/relief.py [name ...]`.
- The material is a `MeshStandardMaterial` with a parallax patch: the view ray is stepped down through the height map (6 steps, then refined), and the joints are darkened a little. It is skipped where the shift is under a pixel.
- `slate` is a new painted tile (Codex), installed by `tools/kit/textures.py`.
- A Show toggle, Texture (key X), turns it on and off; in clay the relief shows alone.

**Why.** The paint stays the one source (surfaces come from painted sources, not drawn in code), so the relief always matches the paint and a repainted tile is re-derived in one command. UVs rather than the kit's world triplanar mapping, because a normal map and parallax need a tangent frame, and courses must follow each wall and each roof slope.

**Rejected.**
- Asking Codex for a separate height map: it does not line up with the paint.
- Procedural stone drawn in code: against the art rule, and it would not match the kit's painted look.
- Displacement: needs dense geometry.
- A bump map only: no depth at glancing views.

**Consequences.** A per-pixel march, kept to 6 steps and skipped at distance; software rendering is about twice as slow with textures on. One fixed set of surfaces for every building for now. Parallax has no self-shadowing and flattens at silhouettes. These textures are editor-only: the game build ships only the textures named in `view3d/kit-art-for.ts`.

**Record.** [The thread](../../threads/building-kit.md).
