# 03: goblin movement

1. **Question:** which way of walking makes a group of goblins look alive rather than on rails, and what does it do to the fight?
2. **Run:** needs `npm install` in `game/`. `node prototypes/03-goblin-movement/build.mjs` writes `dist/`; serve that folder (`any static server, such as `python3 -m http.server`) and open it. `node prototypes/03-goblin-movement/measure.mjs [still|fro|ring]` prints the numbers. Published: [Goblin movement trial](https://claude.ai/artifact/A5zzAyEJZVJ7iJvu89S7e9).
3. **Findings:** [how goblins walk at you](../../docs/explorations/2026-12-23-enemy-movement.md). Spreading round the wizard matters most; the user's pick is pending.

It runs the game's real sim: `build.mjs` patches one call into `enemies.ts` as it bundles (and stops with an error if that file has changed), and `gait.ts` holds every style. The game itself is untouched.
