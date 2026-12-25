# 05: fluid flame

1. **Question:** does the flamethrower look better when a live fluid simulation moves it, and can the game afford that? Only the look: reach and hits stay the sim's own.
2. **Run:** needs `npm install` in `game/`. `node prototypes/05-fluid-flame/serve.mjs` and open http://localhost:5205. Drag to aim, WASD to walk, buttons for Today or Fluid, letting go and the number of runes. `serve.mjs build` writes `dist/`, the page as an artifact takes it. `node film.mjs <out> "look=fluid"` makes stills while the server runs. Published: [Fluid flamethrower](https://claude.ai/artifact/Y2bftVQtm8Zr5vo3QhxQap).
3. **Findings:** waiting for the user's verdict on how it moves. So far, from stills only:
   - The flame is one body of fire: it bends and lags when the caster turns, wraps round goblins and tears into wisps when let go. The painted puffs of today's flame can't do that.
   - Today's flame still has the richer reds and the brighter start at the hand. A mix of the two is the likely best.
   - A solver alone doesn't look like fire. On its own grid (cells of 0.25 u of wind, 0.08 u of heat) it looked like melted cheese, then like orange liquid. What fixed it: rich and lean threads in the fuel, a carry step that smears less (MacCormack), and fine noise that drifts a little way with the wind and is then swapped for fresh.
   - A flat (2D) simulation would be cheaper, but it can't rise, or go round a body and over it at once. This one is 3D: a box of 16 x 4 x 16 u that follows the caster.
   - **Cost: not measured.** It was built on a machine without a graphics card. Each step runs 20 passes over 65,000 cells of wind and 3 over 1.8 million cells of heat (0.5 million on a phone), and the drawing walks up to 96 steps through the box for each pixel. That is for one flame; four wizards casting would each need a box. The page shows frames a second and, where the browser tells, the milliseconds the simulation takes.

- `fluid.ts` is the flame: Stam's Stable Fluids (1999) with vorticity confinement, in WebGL2 passes, and the ray march that draws it. `LOOK` holds its dials; each can be set in the address (`?swirl=30&life=1`), and `?fine=2` sets how fine the heat grid is.
- `page.ts` is the place: the game's own sim, wizard, goblins, camera, light and today's flame.
- A published page may not load `.glb` files, or fetch the `blob:` links three.js reads a model's pictures through. `serve.mjs build` works round both.
