# 04: stormy sea

1. **Question:** how wild should the harbor's sea be, can a player see the wave that hits a full second ahead, and what does such a sea cost to draw?
2. **Run:** needs `npm install` in `game/`. `node prototypes/04-stormy-sea/build.mjs` once, then serve this folder (any static server, such as `python3 -m http.server`) and open it. Published: [Stormy sea at the harbor](https://claude.ai/artifact/J3AQpmq64HyFAXBKXXn6T3). `node prototypes/04-stormy-sea/run-bench.mjs` times it against the game's water on the graphics card (`--soft` without one).
3. **Findings:** the look is open. The user wants it well towards the wild take (C); the page's slider goes there from the rolling one (A). The first sea was one row of like ridges, each with foam and colour painted on, and the user found it too uniform and its waves not part of the water. The water that hits and runs over the floor was liked, and is unchanged. The cost is not a problem so far (2026-12-23, AMD Radeon 780M, 1920 x 1080, averaged over whole waves, two runs, this scene only):

   | | ms a frame |
   |---|---|
   | the place without water | 0.6 |
   | today's water | 8.1 to 8.2 |
   | calm | 1.5 |
   | A | 1.6 to 1.7 |
   | 60% towards C | 1.7 to 1.8 |
   | C | 1.7 to 1.8 |

   The first version cost 1.5 times today's water without a graphics card, because it worked out its noise afresh for every pixel and ran the storm even when calm. The noise now comes from one small texture. Expect it to cost more in the game: today's water is lit by the game's own material, and this one has no game lights, shadows or fog yet. It is also drawn after the floor, which hides part of it; today's water isn't given that order here. The cost of the hit alone was not measured.

- `waves.js` bakes the open sea at load (about half a second): a sum of waves of many sizes and directions by inverse FFT (Tessendorf's method, which Sea of Thieves builds on), kept as two looping films of 48 pictures of 128 x 128, one of big waves and one of chop. A frame only reads textures. Foam is born where the surface folds and stays on that water, which needs a past, so it is baked too. A live FFT was left out: it would cost passes every frame and still have to remember its foam.
- `storm-sea.js` is the sea as GLSL, written so it can move into the game's `kit-water.ts`: it reads the same kind of shore field. The wave that hits is one more swell added to the baked sea and shaded by the same rules. Its place comes from outside (`wCrest`), so that every screen can agree on it; the splash and the sheet of water on the floor follow from it.
- `sea.js` is the place, the camera (the game's) and the clock. The floor, posts and wizards are one real frame of the game (`plate.jpg`, cut out by `mask.png`) laid over simple shapes.
