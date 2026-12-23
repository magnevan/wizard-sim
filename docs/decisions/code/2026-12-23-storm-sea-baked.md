---
status: accepted
date: 2026-12-23
topic: 3D view
---
# The harbor's sea is baked at load and drawn as one sheet under the view

**Context.** The lighthouse stop needs a stormy open sea south of the ice, with the rest of the game's water as it is, the same waves on every screen of a match, and no dearer than today's water in the same view. It was tried out first in [prototypes/04-stormy-sea](../../../prototypes/04-stormy-sea/README.md), which Magne approved in motion.

**Decision.**
- **The waves are baked** (`world/sea-bake.ts`): an inverse FFT over a wind spectrum (Tessendorf's method), worked out once as two looping films of 48 frames, big waves and chop. A frame reads two textures, and foam can linger where a crest folded, which needs a past. A worker makes them once the view comes within 220 u of the store, well before any of this sea is in it, and the textures go to the graphics card one a frame. Until then the kit's water is there. The mesh itself is made with the room, so that its shader is ready.
- **They play by the sim's clock**, so screens agree without a message. Nothing in the sim reads them.
- **It is all of the harbor's water**, the calm bay too. The kit's water isn't drawn inside the map's box (`world/storm.ts`), whose edges lie on land or further out than any view from the harbor reaches. The first try faded from the storm into the kit's water, and it looked like two seas glued together.
- **One map says how wild it is**, from the bay's own cells (`iceSite`), so the ice's edge can move: small swells at the ice, growing over 15 u, faster along the quay's south side and its outer landing, where the storm comes right up to the stone. Flat under the ice and round ice a wizard has laid (its cells are flat and people stand on it), and calmer at the outer landing while goblins swim to it.
- **One number**, `harborStorm(w)` in the sim, 0 to 1. At 0 the same sea is calm everywhere.
- **One sheet rides under the view** (`view3d/storm-sea.ts`), in blocks of 4 u that lie still in the world so that it doesn't swim, twice as wide when the view pulls out, and only those that have water in them and are on screen. Its cost follows the water you see, and it is one instanced mesh.
- **It is painted, not lit.** The shader works out the colour it should have on screen and undoes the tone map. Its whites are made bluer than they should look, because the golden grade turns white to cream.

**Rejected.** The storm inside today's water shader: every stream and basin would carry it. A live FFT: several passes a frame for one place in the game, and no lingering foam without more. Rows of worked-out swells with foam painted on: Magne found them too uniform and not part of the water.

**Consequences.** The stormy sea takes no shadows and no haze. A mood other than the opening's golden one would need its colours looked at again. The floor of a trough can't be deep beside a wall, as it would bare the ground the wall stands on; and no crest may stand at the outer landing's steps, as they go down into the water and a tall one cuts through them like glass.

**Numbers** (the laptop's Radeon 780M, 1920 x 1080, whole frames of 31 to 59 ms). These runs can't tell the sea's cost from noise, which is about 3 ms, so a cost of 1 or 2 ms could still hide in it. With the kinds of water in turn, each starting a round, its median frame was 2.8 ms under to 1.6 ms over the kit's water in three views and two runs, and hiding it altogether moved the frame just as little. An earlier test had it 1.0 to 3.1 ms dearer at the outer quay in six runs of six, but there the storm was always timed first. That laptop's speed shifts between runs and within them, so compare kinds in a changing order.
