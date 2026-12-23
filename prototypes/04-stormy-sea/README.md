# 04: stormy sea

1. **Question:** how wild should the harbor's sea be, can a player see the wave that hits a full second ahead, and what does such a sea cost to draw?
2. **Run:** needs `npm install` in `game/`. `node prototypes/04-stormy-sea/build.mjs` once, then serve this folder (any static server, such as `python3 -m http.server`) and open it. Published: [Stormy sea at the harbor](https://claude.ai/artifact/J3AQpmq64HyFAXBKXXn6T3). `node prototypes/04-stormy-sea/run-bench.mjs` times it against the game's water on the graphics card (`--soft` without one).
3. **Findings:** open. The user wants it between the rolling take (A) and the wild one (C); the page's slider goes from one to the other.

- `storm-sea.js` is the sea as GLSL, written so it can move into the game's `kit-water.ts`: it reads the same kind of shore field. The place of the wave that hits comes from outside (`wCrest`), so that every screen can agree on it; the splash and the sheet of water on the floor follow from it.
- `sea.js` is the place, the camera (the game's) and the clock. The floor, posts and wizards are one real frame of the game (`plate.jpg`, cut out by `mask.png`) laid over simple shapes.
