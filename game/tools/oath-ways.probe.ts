/** The king's first round alone, over and over, with one answer to the doors at a time (npm run probe -- tools/oath-ways.probe.ts): how long each takes from the ring's first step, how often he comes to the way out, and how often he gets through. `SEEDS=8 PLAYERS=1` for more. About three minutes. */
import { it } from 'vitest';
import { OATH_PHASE, createWorld, loadRoom, oathNow } from '../packages/sim/src';
import { harmOf, oathOnce, party, type Style, type Way } from '../packages/sim/test/oath-party';

it('probe', async () => {
  await loadRoom('oath');
  const seeds = Number(process.env.SEEDS ?? 8), players = Number(process.env.PLAYERS ?? 1), most = 60 * 300;
  for (const [way, style] of [['fire'], ['earth'], ['frost'], ['spark'], [undefined], [undefined, 'dash'], [undefined, 'inside'], [undefined, 'still']] as [Way?, Style?][]) {
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(style ?? way ?? 'mixed')) continue;
    const all: number[] = [], notes: string[] = [];
    for (let seed = 1; seed <= seeds; seed++) {
      const w = createWorld(seed, players, { room: 'oath', checkpoint: 'king' }), p = party(way, style);
      for (let s = 0; s < players; s++) { w.bodies.x[s] += ((seed * 7) % 9) - 4; w.bodies.y[s] += (seed * 5) % 4; }
      let from = 0, shoved = 0, lost = 0, was: number = OATH_PHASE.waits;
      while (w.clock[0] < most && oathNow(w)!.phase !== OATH_PHASE.won) {
        oathOnce(w, p);
        const o = oathNow(w)!;
        if (!from && o.phase === OATH_PHASE.walks) from = w.clock[0];
        if (o.shoved > 0) shoved = Math.max(shoved, o.shoved);
        if (was !== o.phase && o.phase === OATH_PHASE.waits) lost++;
        was = o.phase;
      }
      const won = oathNow(w)!.phase === OATH_PHASE.won;
      all.push((w.clock[0] - from) / 60);
      notes.push(`${won ? '' : 'NOT WON '}${all[all.length - 1].toFixed(0)} s, open ${oathNow(w)!.opened}, shoved ${shoved}, over ${lost}, falls ${p.falls}, lost ${p.lost.reduce((a, x) => a + x, 0).toFixed(0)} (${harmOf(p)})${style ? `, in ${p.ins} times` : ''}, his health ${oathNow(w)!.hp.toFixed(2)}`);
    }
    all.sort((a, b) => a - b);
    console.log(`${style ?? way ?? 'mixed'}: middle ${((all[(seeds - 1) >> 1] + all[seeds >> 1]) / 2).toFixed(0)} s, mean ${(all.reduce((a, b) => a + b, 0) / seeds).toFixed(0)} s\n   ${notes.join('\n   ')}`);
  }
});
