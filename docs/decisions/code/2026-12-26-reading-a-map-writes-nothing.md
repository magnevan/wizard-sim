---
status: accepted
date: 2026-12-26
topic: Tools, checks and tests
---
# Reading a map writes nothing to the checkout

**Context.** The dev server laid a scene's paving again after every compile, and it compiles a scene the first time anything asks for it. F9 and the Claude prompt hook ask for the list of scenes, which loads them all, so just playing rewrote up to 18 committed files in `game/content/generated/layouts/` and blocked the next pull. The files also came out poorer: the stone worker was sent only the floors, so roundels, ribbons and everything the paving goes round were left out ([#913](https://github.com/magnevan/wizard-sim/issues/913)).

**Decision.** `SceneStore` tells the stone layer about a compile only when the scene changed: an edit, an undo, a discard, the scene file changed on disk while the server holds it, or unsaved edits found when it loads. A scene made with `POST new` is laid once, since it has no paving yet. The stone worker gets the whole compile, as `compile.py` gives it to `tess_layout.py`.

**Why.** The layouts are committed, and `compile.py` and `regen.mjs` keep them current, so a scene nobody has touched has nothing to lay. With the whole compile, the server and `compile.py` lay the same file: 17 of the 19 committed layouts come out byte for byte the same through the server's path. The other two, `patch-a` and `patch-b`, have compile errors, so `compile.py` never lays them again.

**Rejected.**
- Only sending the whole compile, and still laying on load: nearly clean, but a layout that is behind (`patch-a`, `patch-b`) would still change under somebody who is only playing.
- Laying into a folder outside git: the game reads the committed files, so an edit wouldn't show in the game until a compile by hand.

**Not covered.** An unsaved edit in the map editor still changes that scene's layout; discarding it puts the file back (`patch-a` and `patch-b` get the same stones under new keys). A scene file written by hand while the server was down isn't laid until its next edit, `compile.py` or `regen.mjs`. A pull that changes the paving's Python code while the server runs can lay changed scenes with the old code until the server is restarted.
