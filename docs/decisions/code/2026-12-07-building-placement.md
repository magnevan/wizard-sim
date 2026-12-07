---
status: accepted
date: 2026-12-07
topic: 3D view
---
# Buildings stand in scenes by reference and are drawn in the editor from their files, past the compiler

**Context.** Step 4 of the building plan is prefabs: a building made in building mode should stand in a map ([thread](../../threads/building-kit.md)). A scene is compiled by `tools/kit/compile.py` into placed pieces, and rooms are exported by `tools/kit/room.py`.

**Decision.** A scene object `{kind: "building", building: "<name>", at, front, name}` names a file in `tools/kit/buildings` (without `.building.json`). The scene stores only the name.
- `game/packages/client/map-editor/ops.ts` validates it; `add` with kind `building` mints ids `b1`, `b2` and so on.
- `compile.py` takes no notice of `building` objects. The editor (`src/lab/editor/main.ts`) adds one instance per building (`p: "building.<name>"`) after the compiled instances.
- `kit-render.ts` draws a class it does not know through a maker registered with `setPieceMaker`. The maker (`src/lab/building/place.ts`) builds the whole building as one group, so building code stays out of the game's bundle.
- The footprint's middle sits on `at`, the building stands on the terrace under `at`, and its plan +y side is its front. It is drawn in stand-in colours.
- The editor redraws every scene view when the building, or the shared mouldings, change.

**Why.** The building stays one source that every scene follows: change the file and each place it stands follows. The compiler and the room export would need the building's footprint and walls to give collision, walkability and checks. That is the next step, not this one.

**Rejected.**
- Baking a building to a GLB set piece: loses the live link to the file and the procedural parts.
- Teaching `compile.py` first: a large piece of work with nothing to look at until it is done.

**Consequences.** No collision, walkability or compile checks for a placed building, so it can overlap anything. The game does not load placed buildings; `room.py` ignores them. No per-placement style or material swap yet (named style slots). Next: footprint and walls into `compile.py` and `room.py`.

**Record.** [The thread](../../threads/building-kit.md), [the editor's README](../../../tools/map-editor/README.md#buildings).
