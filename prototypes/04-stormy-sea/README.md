# 04: stormy sea

1. **Question:** how wild should the harbor's sea be, can a player see the wave that hits a full second ahead, and what does such a sea cost to draw?
2. **Run:** needs `npm install` in `game/`. `node prototypes/04-stormy-sea/build.mjs` once, then serve this folder (any static server, such as `python3 -m http.server`) and open it. Published: [Stormy sea at the harbor](https://claude.ai/artifact/J3AQpmq64HyFAXBKXXn6T3). `node prototypes/04-stormy-sea/run-bench.mjs` times it against the game's water on the graphics card (`--soft` without one).
3. **Findings:** the look is open. The user picked the wild take, C, all the way. How tall the waves are and how far the water runs inland are still to be tuned in play, so the page has a slider for each (`wHigh`, `wReach`); the rolling take (A) stays in the shader as `wWild` 0. The first sea was one row of like ridges, each with foam and colour painted on, and the user found it too uniform and its waves not part of the water. The water that hits and runs over the floor was liked, and is unchanged. The cost is not a problem so far: on an AMD Radeon 780M at 1920 x 1080 this sea takes about a quarter of the time of today's water (2026-12-23, middle values averaged over whole waves, this scene only). The card was also busy with another program, so trust the ratio, not the milliseconds:

   | ms a frame | run 1 | run 2 |
   |---|---|---|
   | the place without water | 1.4 | 1.4 |
   | today's water | 23.0 | 26.8 |
   | calm | 3.5 | 5.8 |
   | A | 4.4 | 6.1 |
   | 60% towards C | 4.9 | 6.5 |
   | C | 4.7 | 6.4 |

   On a quiet card, the first version of this sea took 1.6 to 1.8 ms and today's water 8.1 to 8.2. Baking the waves takes about 0.7 s at load on the laptop. Expect the sea to cost more in the game: today's water is lit by the game's own material, and this one has no game lights, shadows or fog yet. The cost of the hit alone was not measured. These times are from before the foam had bubbles; since then only a software run in the cloud, with C at about 0.85 and calm at about half of today's water.

- `waves.js` bakes the open sea and the foam's bubbles at load (about a second in all): a sum of waves of many sizes and directions by inverse FFT (Tessendorf's method, which Sea of Thieves builds on), kept as two looping films of 48 pictures of 128 x 128, one of big waves and one of chop. A frame only reads textures. Foam is born where the surface folds and stays on that water, which needs a past, so it is baked too. A live FFT was left out: it would cost passes every frame and still have to remember its foam.
- `bakeFoam` in `waves.js` is what foam is made of: a picture of round holes in three sizes that says which spots open first as foam thins. Foam drawn from smooth noise looked wrong to the user: flat paint where thick, smoke where thin.
- `storm-sea.js` is the sea as GLSL, written so it can move into the game's `kit-water.ts`: it reads the same kind of shore field. The wave that hits is one more swell added to the baked sea and shaded by the same rules. Its place comes from outside (`wCrest`), so that every screen can agree on it; the splash and the sheet of water on the floor follow from it.
- `sea.js` is the place, the camera (the game's) and the clock. The floor, posts and wizards are one real frame of the game (`plate.jpg`, cut out by `mask.png`) laid over simple shapes.
