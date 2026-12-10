---
status: accepted
date: 2026-12-10
topic: Content pipeline
---
# Placed buildings reach the game through the kit compile: one instance each, their outlines for the room, the building code loaded only where needed

**Context.** Buildings from building mode were drawn only by the map editor, which added their instances itself after the compile ([placement](2026-12-07-building-placement.md)). The game needed them drawn, solid in the sim, and walkable on their landings ([the design call](../design/2026-12-10-buildings-solid-walk-up-steps.md)). CI never runs Python, so whatever the game reads is compiled and committed.

**Decision.**
- `tools/kit/compile.py` `buildings()` turns each `building` object into one instance `building.<name>` and an entry in the result's `buildings`: each volume's outline in scene u (wound counter-clockwise like `model.ts` `wound()`, so a landing's `steps` wall indices still apply), its role (`block`, `landing`, `above`) and each colonnade column's square (`columns_at`, a line-for-line port of `columns.ts` `columnsAt`). It refuses a building not wholly on one flat terrace.
- `tools/kit/room.py` `building_walls()` walls the union of the `block` volumes as one outline set in by half a wall with rows across its inside (as a deep set-piece footprint), each column as a closed square, and each landing's walls without steps, except where they lie against the body.
- The game (`view3d/kit-buildings.ts`) registers the `building` maker with `setPieceMaker` and loads the building code, the files (`import.meta.glob` over `tools/kit/buildings`), the shared mouldings and the surfaces through dynamic imports, only for a scene that stands a building. `KitScene.load` waits for the surface pictures, so the first frame isn't bare. A building's landing volume groups (`userData.vol`) are walk pieces: `heightAt` raycasts them, steps included.
- A building group is marked `noBatch`, and `kit-batch.ts` leaves it whole: its shaders read the mesh's own space (the stone's foot darkens toward the mesh's y 0, corners round on its own edge attribute), which merging into world space would lose.
- The map editor drops the compiled building instances and keeps its own, which follow a drag even while the compile refuses a placement.
- `client/test/building-in-game.test.ts` holds the compiled buildings yard to the building files: every outline, and the columns against `columnsAt` itself.

**Rejected.**
- Computing the collision in TypeScript at load: the sim's rooms are compiled data with hashes (`sceneHash`, `content:check`), and the client can't feed the sim's walls.
- Per-volume walls in the room: overlapping volumes would leave walls inside the building and corners where they meet. The union is one outline.
- Batching the building's meshes with the rest of the scene: fewer draw calls, but the foot shade and corner rounding would be lost.

**Consequences.** A building edited in building mode is stale in the game until `python tools/kit/compile.py <scene> --room` and `npm run content:build` run again. The test catches it for the buildings yard. The Python column rule must change with `columnsAt`, and the same test catches a drift. The building code is its own chunk, loaded by the buildings yard only.

**Record.** [Map editor README, Buildings in scenes](../../../tools/map-editor/README.md#buildings), [the thread](../../threads/building-kit.md).
