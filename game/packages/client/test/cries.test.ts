import { ARCH, KIND, MAX_SEATS, type World } from '@wizard-sim/sim';
import { describe, expect, it } from 'vitest';
import { CRY, Cries, type Cry } from '../src/audio/cries';
import { seeded } from '../src/audio/variation';

const N = MAX_SEATS + 60, DT = 1 / 60;
const world = (): World => ({ magic: { from: new Uint8Array(N), x: [5], y: [0] }, bodies: { kind: new Uint8Array(N), hp: new Float64Array(N), arch: new Uint8Array(N), x: new Float64Array(N), y: new Float64Array(N) } }) as unknown as World;
const comes = (w: World, i: number, arch: number = ARCH.swarmer): void => { const b = w.bodies; b.kind[i] = KIND.enemy; b.hp[i] = 10; b.arch[i] = arch; w.magic!.from[i] = 1; };
const cries = (seed = 1): Cries => new Cries(seeded(seed), (a) => (a === ARCH.swarmer ? 4 : a === ARCH.brute ? 1 : 0), (a) => a === ARCH.brute);
/** One goblin through every `every` s for `s` s: when each cry came. */
function pour(every: number, s: number, seed = 1): (Cry & { t: number })[] {
  const w = world(), c = cries(seed), out: (Cry & { t: number })[] = [];
  let i = MAX_SEATS;
  c.step(w, DT);
  for (let n = 0; n * DT < s; n++) {
    if (n % Math.round(every / DT) === 0 && i < N) comes(w, i++);
    for (const k of c.step(w, DT)) out.push({ ...k, t: n * DT + k.wait });
  }
  return out;
}

describe('charge cries', () => {
  it('the first one out cries at once', () => { expect(pour(0.5, 0.1)[0].t).toBe(0); });
  it('a crowd cries now and then, not each of them', () => {
    const own = pour(0.5, 25).filter((k) => k.gain === 1);
    expect(own.length).toBeGreaterThan(5);
    expect(own.length).toBeLessThan(18);
    for (let n = 1; n < own.length; n++) expect(own[n].t - own[n - 1].t).toBeGreaterThanOrEqual(CRY.rest[0] - DT);
  });
  it('never the same cry twice running, and never quite the same pitch', () => {
    for (const seed of [1, 2, 3]) {
      const all = pour(0.5, 25, seed);
      for (let n = 1; n < all.length; n++) { expect(all[n].take).not.toBe(all[n - 1].take); expect(all[n].rate).not.toBe(all[n - 1].rate); }
    }
  });
  it('a brute is heard soon after a goblin, and before one coming with him', () => {
    const w = world(), c = cries();
    c.step(w, DT); comes(w, MAX_SEATS);
    expect(c.step(w, DT).length).toBeGreaterThan(0);
    for (let t = 0; t < CRY.big; t += DT) c.step(w, DT);
    comes(w, MAX_SEATS + 1); comes(w, MAX_SEATS + 2, ARCH.brute);
    expect(c.step(w, DT)[0]?.arch).toBe(ARCH.brute);
  });
  it('those already there when you arrive are silent, and so is one with no voice', () => {
    const w = world(), c = cries();
    comes(w, MAX_SEATS);
    expect(c.step(w, DT)).toEqual([]);
    comes(w, MAX_SEATS + 1, ARCH.caster);
    expect(c.step(w, DT)).toEqual([]);
  });
});
