/** Parties of one, two and four who play each round of "The supper bell"'s last fight (npm run probe -- tools/bell.probe.ts): how long it takes, how often somebody falls, and to what. SEEDS=n plays each n times. EL=1 also has them play with one element each. */
import { it } from 'vitest';
import { BELL_PHASE, EL, createWorld, loadRoom } from '../packages/sim/src';
import { bellRound, harmOf, party } from '../packages/sim/test/bell-party';

const ROUNDS = [['gate', BELL_PHASE.gate], ['yard', BELL_PHASE.yard], ['larder', BELL_PHASE.larder], ['larder-fed', BELL_PHASE.larder]] as const, NAMES: Record<number, string> = Object.fromEntries(Object.entries(EL).map(([k, v]) => [v, k]));
it('probe', async () => {
  await loadRoom('bell');
  const only = process.env.ROUND, els = process.env.EL ? [EL.water, EL.cold, EL.lightning, EL.arcane, EL.fire, EL.earth] : [0];
  for (const [at, phase] of ROUNDS) if (!only || only === at) for (const el of els) for (const players of process.env.EL ? [1, 4] : [1, 2, 4]) {
    const out: string[] = []; let falls = 0; const harm: Record<string, number> = {};
    for (const seed of process.env.EL ? [11] : Array.from({ length: +(process.env.SEEDS ?? 3) }, (_, k) => 11 + k)) {
      const w = createWorld(seed, players, { room: 'bell', checkpoint: at }), p = party(el);
      for (let s = 0; s < players; s++) w.bodies.x[s] += (seed - 12) * 0.8;
      const t = bellRound(w, p, phase, 240);
      out.push(t < 0 ? 'NOT WON' : `${t.toFixed(0)} s`); falls += p.falls; for (const [k, v] of Object.entries(p.harm)) harm[k] = (harm[k] ?? 0) + v;
    }
    console.log(`${at}, ${el ? NAMES[el] + ' only' : 'all elements'}, ${players}: ${out.join(', ')}; falls ${falls} (${harmOf({ ...party(), harm })})`);
  }
}, 600000);
