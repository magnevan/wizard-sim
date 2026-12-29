/** The necromancer heard while the fight stands still (audio/moment-sounds.ts). */
import { MAX_SEATS, MOMENTS, newMoment, type World } from '@wizard-sim/sim';
import { describe, expect, it } from 'vitest';
import { BANK } from '../src/audio/bank.gen';
import { MomentSounds } from '../src/audio/moment-sounds';
import { composeGraveWave, composeMoment } from '../src/audio/recipes';

const DT = 1 / 60, HIM = MAX_SEATS;
/** As much of a world as it reads: `kind` on (0 none, else its id + 1), `t` steps in. */
function world(kind: number, t: number): World {
  const m = newMoment(MAX_SEATS), at = new Float64Array(MAX_SEATS + 1).fill(7);
  m.n.set([0, kind, t, HIM, 0]);
  return { moment: m, bodies: { x: at, y: at } } as unknown as World;
}
/** One heard from step `from` until `to`, then `after` steps of the fight: which recordings were asked for, how many steps the last went on, and what was played once. */
function hear(kind: number, from: number, to: number, after = 120): { ids: Set<string>; rang: number; once: string[] } {
  const s = new MomentSounds(), ids = new Set<string>(), once: string[] = [];
  let rang = 0;
  for (let k = from; k < to + after; k++) {
    for (const b of s.step(world(k < to ? kind : 0, k), DT)) once.push(b.make().name);
    const h = s.hums();
    for (const { id } of h) ids.add(id);
    if (k >= to && h.length) rang++;
  }
  return { ids, rang, once };
}
const whole = Math.round(MOMENTS.knights.s * 60);

describe('the necromancer is heard while the fight stands still', () => {
  it('one recording from the start, which rings on a little after it', () => {
    const { ids, rang, once } = hear(1, 0, whole);
    expect([...ids]).toEqual(['moment:0|call']);
    expect(rang * DT).toBeGreaterThan(0.9);
    expect(rang * DT).toBeLessThan(1.5);
    expect(once).toEqual([]);
  });
  it('a call cut short stops, and only the wave is heard', () => expect(hear(1, 0, 60)).toMatchObject({ rang: 0, once: ['moment:wave'] }));
  it('a call cut short as the wave runs already is heard out, and the wave comes once', () => {
    const { rang, once } = hear(1, 0, Math.round(2.9 * 60));
    expect(once).toEqual([]); expect(rang * DT).toBeGreaterThan(0.9);
  });
  it('one that was only foreseen, and gone before anybody could go on, has no wave', () => expect(hear(1, 0, 20)).toMatchObject({ rang: 0, once: [] }));
  it('asked for again in the middle, after a stall, it does not begin anew', () => {
    const s = new MomentSounds();
    for (let t = 0; t < 120; t++) { s.step(world(1, t), DT); if (t === 5) expect(s.hums()[0].plan().layers).toHaveLength(1); }
    expect(s.hums()[0].plan().layers).toEqual([]);
  });
  it('a pause for somebody else, such as the ox, has none of his sounds', () => expect(hear(MOMENTS.stirs.id + 1, 0, 60)).toMatchObject({ ids: new Set(), once: [] }));
  it('with nobody left, cut short is silent', () => expect(hear(3, 0, 60)).toMatchObject({ ids: new Set(['moment:0|alone']), rang: 0, once: [] }));
  it('whoever joins in the middle hears none of it', () => expect(hear(1, 90, whole)).toMatchObject({ ids: new Set(), once: [] }));
  it('a replay that steps back a little goes on with the same sound', () => {
    const s = new MomentSounds(), ids = new Set<string>();
    for (const t of [0, 1, 2, 3, 1, 2, 3, 4]) { s.step(world(1, t), DT); for (const h of s.hums()) ids.add(h.id); }
    expect(ids.size).toBe(1);
  });
  it('begins as late as the first sound comes, and every clip is in the bank', () => {
    expect(composeMoment(false, 0).layers[0].at).toBeCloseTo(0.785);
    expect(composeMoment(false, 0.2).layers[0].at).toBeCloseTo(0.585);
    const have = new Set(BANK.map((c) => c.id));
    for (const p of [composeMoment(false, 0), composeMoment(true, 0), composeGraveWave()]) for (const l of p.layers) expect(have.has(l.clip), l.clip).toBe(true);
  });
});
