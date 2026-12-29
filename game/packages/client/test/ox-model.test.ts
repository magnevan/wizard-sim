/** How the ox's body lies over his trail and which move he is in (view3d/ox-model.ts), without drawing him. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OX, OX_DOES, T, type OxNow } from '@wizard-sim/sim';
import { backOver, oxMove } from '../src/view3d/ox-model';

const LONG = { walk: 1.2667, back: 1.8, stand: 6, shake: 0.9, bellow: 2 }, STRIDES = { walk: 3.55, back: -2.85 };
const ox = (o: Partial<OxNow>): OxNow => ({ does: OX_DOES.stands, t: 0, chest: [0, 0], middle: [0, 0], hind: [0, 0], face: 0, speed: 0, went: 0, shakes: 0, bodies: [], ...o });
const move = (o: Partial<OxNow>, since = 0): [string, number] => oxMove(ox(o), since, 1.15, STRIDES, LONG, 1);

describe('the ox as drawn', () => {
  it('lies straight on a straight trail, and bends both joints alike toward the way his chest went', () => {
    const s = backOver([4, 0], [2, 0], [0, 0]);
    expect(s.hips).toBeCloseTo(Math.PI / 2); expect(s.middle).toBeCloseTo(0);
    const r = OX.curve, on = (a: number): [number, number] => [Math.sin(a) * r, Math.cos(a) * r], b = backOver(on(OX.long / r), on(OX.long / 2 / r), on(0));
    // the tightest curve he walks is within what his back can do
    expect(Math.abs(b.middle)).toBeGreaterThan(0.2); expect(Math.abs(b.middle)).toBeLessThan(0.44);
    expect(backOver([0, 2], [2, 0], [0, 0]).middle).toBe(backOver([0.5, 2], [2, 0], [0, 0]).middle);   // (a corner: no more than that)
    expect(b.middle).toBe(b.chest);
  });

  it('takes one round of steps over the ground one covers, on and back', () => {
    const [m, s] = move({ does: OX_DOES.walks, went: 3.55 * 1.15 * 2.5 });
    expect(m).toBe('walk'); expect(s).toBeCloseTo(LONG.walk / 2);
    const a = move({ does: OX_DOES.backs, went: 10 })[1], b = move({ does: OX_DOES.backs, went: 9.9 })[1];
    expect(b - a).toBeCloseTo((0.1 / (2.85 * 1.15)) * LONG.back);
    // between two ticks he is between two steps
    expect(move({ does: OX_DOES.walks, went: 5, speed: 3 }, 1)[1]).toBeCloseTo(move({ does: OX_DOES.walks, went: 4.95 })[1]);
  });

  it('shakes his head before all else, and calls once each time the sim does', () => {
    expect(move({ does: OX_DOES.stands, shakes: T(OX.shakes) })).toEqual(['shake', 1 / 60]);
    expect(move({ does: OX_DOES.bellows, t: T(OX.bellows) + 30 })).toEqual(['bellow', 0.5]);
    expect(move({ does: OX_DOES.bellows, t: T(LONG.bellow) + 5 })[0]).toBe('stand');
  });

  it('lies down once and then sleeps, by the tick he lay down at, and treads slower than he walks while he strains', () => {
    const long = { ...LONG, 'lie-down': 3, sleep: 5 }, lies = (t: number): [string, number] => oxMove(ox({ does: OX_DOES.lies, t: t + 1, went: 7 }), 0, 1.15, STRIDES, long, 1);
    expect(lies(0)).toEqual(['lie-down', 0]); expect(lies(T(2))).toEqual(['lie-down', 2]);
    expect(lies(T(3))[0]).toBe('sleep'); expect(lies(T(3))[1]).toBeCloseTo(0); expect(lies(T(9))[1]).toBeCloseTo(1);
    const [m, s] = move({ does: OX_DOES.strains, went: 7 }); expect(m).toBe('walk'); expect(s).toBeGreaterThan(0); expect(s).toBeLessThan(1);
  });

  it('has the bones and moves in his model that the code asks for', () => {
    const f = readFileSync(new URL('../../../content/assets/ox/ox.glb', import.meta.url)), j = JSON.parse(f.subarray(20, 20 + f.readUInt32LE(12)).toString()) as { nodes: { name: string }[]; animations: { name: string }[]; asset: { extras: { scale: number; strides: object } } };
    expect(j.nodes.map((n) => n.name)).toEqual(expect.arrayContaining(['hind', 'middle', 'chest', 'neck', 'yoke']));
    expect(j.animations.map((a) => a.name)).toEqual(expect.arrayContaining([...Object.keys(LONG), 'lie-down', 'sleep']));
    expect(j.asset.extras).toEqual({ scale: 1.15, strides: STRIDES });
  });
});
