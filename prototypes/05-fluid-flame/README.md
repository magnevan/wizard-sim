# 05: fluid flame

1. **Question:** do the flamethrower, the Fire nova and burst, and the other elements' sprays and novas look better when a live fluid simulation moves them, and can the game afford that? Only the look: reach and hits stay the sim's own.
2. **Run:** check out commit a920f75 first, the last with both looks: since then the game draws its sprays with the fluid itself ([record](../../docs/decisions/design/2026-12-26-fluid-spells-are-the-look.md)), so on a later commit this page would draw them twice and has no "Today" to compare with. It needs `npm install` in `game/`. `node prototypes/05-fluid-flame/serve.mjs` and open http://localhost:5205. Drag to aim, WASD to walk, buttons for Today or Fluid, the element, the spell (spray, nova, burst, patch, fireball, campfire), letting go and the number of runes. `serve.mjs build` writes `dist/`, the page as an artifact takes it. `node film.mjs <out> "look=fluid"` makes stills while the server runs. Published: [Fluid flamethrower](https://claude.ai/artifact/Y2bftVQtm8Zr5vo3QhxQap).
3. **Findings:** yes, and adopted (2026-12-26). The user's first look, on a phone: "Visually it looks pretty good", but the flame didn't react to the enemies it hit, more runes could change its colour more, and it could leave smoke; 60 frames a second fell to 30 (2026-12-25). The second version answers those, and waits for a second look. What we know:
   - The flame is one body of fire: it bends and lags when the caster turns, wraps round goblins and tears into wisps when let go, then leaves smoke. The painted puffs of today's flame can't do that.
   - Today's flame still has the richer reds and the brighter start at the hand. A mix of the two is the likely best.
   - A solver alone doesn't look like fire. On its own grid (cells of 0.25 u of wind, 0.08 u of heat) it looked like melted cheese, then like orange liquid. What fixed it: rich and lean threads in the fuel, a carry step that smears less (MacCormack), and fine noise that drifts a little way with the wind and is then swapped for fresh.
   - Making goblins solid was not enough for the flame to seem to hit them: the jet kept pushing, and fuel kept appearing, behind them. Now a body shelters what is behind it, turns the flow aside and up, and the fire piles up brighter on its front.
   - Size and colour alone didn't set five runes apart from one (the user, 2026-12-25). Now the runes change how it burns: one is a slow, red lick with a little smoke (more of it swallowed the flame); three today's orange; four and five a fast jet that spins, burns clean, throws more sparks and has a blue-white lance down its middle. The user picked white for the hottest fire over gold and over blue that cools to gold (2026-12-25; a button on the page still shows all three). Blue mixed with orange goes violet, which is Arcane's colour, so it changes tongue by tongue instead of blending.
   - The user is "quite happy" with the flamethrower and asked for the nova and burst too (2026-12-25). They run on the same solver: a front of fuel and push runs out at the speed of today's wave, and the fire is left to roll, tear and smoke by itself. A big nova gets bigger cells (up to 0.36 u), so the box still reaches round it. Its fire burns longer than today's wave after the hit has landed, which could read as still dangerous; `blastLife` is the dial. Neither is timed yet.
   - The user liked the nova and burst ("a similar vibe to the nova but much better executed and it's more performant", on a phone, 2026-12-25), and asked for more places with fire and every other element with a spray and a nova. Not seen by the user yet, so these are the builder's own readings:
     - The user's verdict on the first versions (2026-12-25): fire, frost and steam are clear upgrades (frost read a bit like water to some), water was a downgrade ("too slow and not like a stream"), life "needs to be stronger".
     - Later versions: **Frost**, whiter and grainier with snowflakes for sparks, is liked. **Life**, golden so it isn't mistaken for poison, with a bright winding cord down its middle, "is good now too" (2026-12-26).
     - **Water** took four. Faster and drawn as racing threads, its edge was "too sharp"; frayed, it was "too much in a blob near the edges". The fault was the method: the air's density can only fade at its edge, like fog, where real water tears. The fourth version doesn't draw the air. Some 4,000 drops (2,300 on a phone) fly by their own weight, the air only leans on them, and they are drawn as one surface that splits into strands and then drops ([record](../../docs/decisions/code/2026-12-26-water-as-drops.md)). It "probably beats today's water now" (2026-12-26), but ended in large drops that vanished in the air. Now every drop is thrown so that it lands where the spell ends, thins out along its flight, and splashes on the floor. The user then asked for a little more white, for froth, and wants to iterate more later.
     - **Burning ground and burning goblins** look richer than today's: one fire that leans and joins up. The **fireball** gets a torn trail behind it.
     - The **campfire** is no better than today's, which has finer licks. A fire that small and still isn't worth a simulation.
   - A flat (2D) simulation would be cheaper, but it can't rise, or go round a body and over it at once. This one is 3D: a box of 16 x 4 x 16 u that follows the caster.
   - **Cost:** more than today's flame, and most of the difference is drawing it, not simulating it. On an AMD Radeon 780M at 1920 x 1080 (`node bench.mjs`, 2026-12-25, commit 0f8ec62, middle of 300 frames, two runs; runs differ by up to 2 ms):

     | ms a frame | run 1 | run 2 |
     |---|---|---|
     | today, 3 runes | 19.8 | 17.6 |
     | fluid, 3 runes | 21.6 | 22.5 |
     | the same with coarser heat | 20.5 | 21.3 |
     | the same drawn at full size | 32.0 | 32.1 |
     | today, 5 runes | 18.3 | 18.4 |
     | fluid, 5 runes | 24.6 | 24.6 |

     On the user's phone the same version ran at 29 frames a second against today's 43. Since then it is drawn smaller again (half size, 0.42 on a phone) and strides faster through empty air and smoke; not timed yet. All of this is for one flame: four wizards casting would each need a box of their own, or share one.
   - **Four wizards at once, in the game** (`npm run profile -- four-fires --warm`, the same laptop, commit f15c0bd, 2026-12-25; the graphics card waited on each frame, so compare the columns, they are not frame rates in play). The first 270 ticks, one round of sprays and novas, ms a frame:

     | | today | fluid | fluid, `fluidfine=2` |
     |---|---|---|---|
     | median | 32 | 36 | 31 |
     | 95th percentile | 125 | 53 | 41 |
     | sprays | 33 to 37 | 36 to 40 | 32 |
     | novas | 100 to 106 | 43 to 58 | 36 to 40 |

     Over 900 ticks both of these fluid runs fell to about half speed partway, in passes the fluid doesn't touch too. Five longer-watched runs the next day (commit 3cef114, clocks and temperature logged) didn't do it again: the fluid runs averaged 33 to 49 ms a frame by thirds against 46 to 52 for today's, and nothing in them grew. The one slow stretch hit the world's own pass as hard, with the processor busy elsewhere. So the laptop is the likelier cause; it isn't proven.
   - One step is 20 passes over 65,000 cells of wind and 3 over 1.8 million cells of heat (0.5 million on a phone, with 12 passes of wind), and stops early where the air is empty.

- The fire itself is the game's, `game/packages/client/src/view3d/fx/fluid.ts` (the game's own look since 2026-12-26): Stam's Stable Fluids (1999) with vorticity confinement, in WebGL2 passes, and the ray march that draws it. `LOOK` holds its dials; each can be set in the page's address (`?swirl=30&life=1`), and `?fluidfine=2` sets how fine the heat grid is.
- `page.ts` is the place: the game's own sim, wizard, goblins, camera, light and today's flame. The fluid look keeps today's glow on the floor and its drifting ash.
- A published page may not load `.glb` files, or fetch the `blob:` links three.js reads a model's pictures through. `serve.mjs build` works round both.
