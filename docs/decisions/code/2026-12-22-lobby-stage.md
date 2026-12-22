---
status: accepted
date: 2026-12-22
topic: Client and UI
---
# The lobby's court is a photograph; only its wizards are live

**Context.** The approved look shows the game's wizards moving in the start court. The lobby has to be up within a second or two of opening a link, and the court needs the whole kit and the sim's world.

**Decision.**
- The court is one picture (`content/assets/lobby/court.webp`), taken in the game by `game/scripts/lobby-art.mjs`. The wizards are drawn over it on a see-through canvas (`lobby-scene.ts`) with the same camera and sun (`lobby-view.ts`), the golden mood and the game's grade, and a floor that shows only their shadows.
- `lobby-page.ts` never waits for the canvas: names, code and Start work before the wizards arrive, and without WebGL. The scene is thrown away, context and all, on Start, or as soon as it has loaded if Start came first; the page's grade is only the lobby's while a lobby frame is drawn (`drawGraded`).
- The idles are Meshy library clips on the wizard's own rig, bones and turns only (`tools/sprites-3d/idles.py`). The staff is in the right hand, so moves made with the right hand are mirrored as they load. The staff arm is held a little out on top of each pose, or the staff cuts through the wide brim, which only shows from the front; a full bow is halved, since from the front it is all hat.
- `gCut` in the grade shader (`view3d/fx/stage.ts`) grades a see-through frame by its own colours. It is 0 in the game.

**Rejected.**
- Drawing the court live: it brings the kit's art and the room compiler to a page whose point is to be light.
- A film of the wizards: it couldn't show who is here, in which robe.

**Consequences.** The picture doesn't follow the court by itself: run `lobby-art.mjs` again when the start court, its light or the camera changes.
