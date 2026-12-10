---
status: accepted
date: 2026-12-10
topic: Maps and content
---
# Buildings from the map editor stand in the game as solid walls, and their porch steps are walked up

**Decision.** A building made in building mode and placed in a kit scene is in the game as it is in the editor (the user, 2026-12-10: "I'm decently happy with the buildings now, so it feels like its time to bring it to main and the game"). In the game:
- Its body is solid: nobody walks into it, through it or over it. The porch's columns are solid too.
- A landing (a flat volume 0.75 m tall or less standing on the ground, like stone-demo's porch floor) is walked on: a wizard walks up its steps and stands on it at its height. A landing's walls without steps are walls.
- Doorways stay closed. There are no interiors yet.

The first map is a new test scene, the buildings yard (`#buildings`, in the Esc menu under Sandbox and tests), with stone-demo standing in it. The practice ground and the court are unchanged.

**Why.** The user chose "walk up the steps" over "solid only" (the landing would be a wall too) and over leaving buildings without collision for now. A porch you can climb is the first sign the building is a place and not a backdrop. A test scene of its own keeps the court and the practice ground as they were while the look and the collision are tried.

**Consequences.** The sim still has no heights: the landing is flat ground to it, and only the view lifts a wizard onto it. Spells and enemies see the landing as level ground. A building edited after its scene was compiled is stale in the game until the scene is compiled again. How it is built: [buildings in the game](../code/2026-12-10-buildings-in-the-game.md).

**Record.** [The building-kit thread](../../threads/building-kit.md), [procedural buildings](2026-12-06-procedural-buildings.md).
