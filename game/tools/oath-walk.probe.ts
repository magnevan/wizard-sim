/** Fifty random parties round the king's ring, with walls thrown in its way (npm run probe -- tools/oath-walk.probe.ts): how long it ever stands when it should walk, and whatever was odd. Then parties of one, two and four who play the bridge and the round on three seeds. About three minutes. */
import { it } from 'vitest';
import { OATH_PHASE, createWorld, loadRoom, oathNow } from '../packages/sim/src';
import { oathOnce, harmOf, party } from '../packages/sim/test/oath-party';
import { walkAbout } from '../packages/sim/test/oath-walk';

it('probe', async () => {
  await loadRoom('oath');
  const all = Array.from({ length: 50 }, (_, k) => walkAbout(k + 1, 45)), sum = (of: (a: (typeof all)[number]) => number): number => all.reduce((n, a) => n + of(a), 0);
  console.log(`longest stand ${Math.max(...all.map((a) => a.stuck)).toFixed(2)} s; ${sum((a) => a.walked).toFixed(0)} u walked, ${sum((a) => a.ins)} times somebody inside it, the longest ${Math.max(...all.map((a) => a.within)).toFixed(1)} s, ${sum((a) => a.shoves)} shoves, ${sum((a) => a.opened)} times open, ${sum((a) => a.walls)} walls`);
  console.log(all.flatMap((a) => a.odd));
  for (const at of ['start', 'king']) for (const players of [1, 2, 4]) for (const seed of [11, 12, 13]) {
    const w = createWorld(seed, players, { room: 'oath', checkpoint: at }), p = party();
    for (let s = 0; s < players; s++) { w.bodies.x[s] += (seed - 12) * 1.5; w.bodies.y[s] += seed - 12; }
    while (w.clock[0] < 60 * 260 && oathNow(w)!.phase !== OATH_PHASE.won) oathOnce(w, p);
    const o = oathNow(w)!;
    console.log(`${at}, ${players} wizards, seed ${seed}: ${o.phase === OATH_PHASE.won ? 'won' : 'NOT WON'} at ${(w.clock[0] / 60).toFixed(0)} s, open ${o.opened} times, shoved ${o.shoved}, falls ${p.falls}, health lost ${p.lost.slice(0, players).map((x) => x.toFixed(0)).join(' ')} (${harmOf(p)})`);
  }
});
