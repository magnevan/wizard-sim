# 03: goblin movement

1. **Question:** which way of walking makes a group of goblins look alive rather than on rails, and what does it do to the fight?
2. **Run:** needs `npm install` in `game/`. `node prototypes/03-goblin-movement/build.mjs` writes `dist/`; serve that folder (any static server, such as `python3 -m http.server`) and open it. `node prototypes/03-goblin-movement/measure.mjs [still|fro|ring]` prints the numbers. Published: [Goblin movement trial](https://claude.ai/artifact/A5zzAyEJZVJ7iJvu89S7e9).
3. **Findings:** [how goblins walk at you](../../docs/explorations/2026-12-23-enemy-movement.md). Spreading round the wizard mattered most and is [in the game](../../docs/decisions/design/2026-12-23-goblins-fan-out.md).

It runs the game's real sim, unpatched, in four styles: as it was at first, spreading, spreading with room for six, and with skulkers too (now). `lab.ts` switches the newer rules off for the older ones. The first version tried six styles, skulking among them, by patching `enemies.ts`: see `gait.ts` at commit `cb8f1d7`.
