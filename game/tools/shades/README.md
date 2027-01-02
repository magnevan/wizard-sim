# The shades on a bare field

A page for a phone: you steer a dot among the three shades (`packages/sim/src/shades.ts`), drawn as shapes. They move and strike by the game's own rules; the wizard's shot, burst and Blink are the page's own.

`node tools/shades/build.mjs`, from `game/`, writes `index.html` and `shades.js` to `shots/shades`, ready to publish as an artifact. `--try shades,all` has four scripted wizards play those fights and prints what they cost.

`probe.ts` counts the blows that a wizard who never casts takes in 30 s, by how they move: `node tools/shades/build.mjs --probe smoke.up=3 steps.pace=7` tries other numbers of `SHADE`.
