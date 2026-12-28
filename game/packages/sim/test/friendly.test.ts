import { afterEach, describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { ARCH, BTN, FRIENDLY, NO_INPUT, createWorld, elementId, hashWorld, quantize, resetTuning, spawnEnemy, step, type World } from '../src';

afterEach(() => resetTuning());

/** Two wizards 2 u apart, the first facing the second; spell shaping is off, so nothing spares a friend. */
function pair(): World {
  const w = createWorld(7, 2, { dummies: false }), b = w.bodies;
  b.x[0] = 0; b.y[0] = 0; b.x[1] = 2; b.y[1] = 0;
  w.mode = { ...w.mode, shaping: undefined };
  return w;
}
const FORCE = (k: number): number => (k < 60 ? BTN.force : 0);
/** What happened to body t: the health lost, the furthest it was from where it stood, and whether chill, stun, floor, freeze or a pin ever held it. */
interface Took { hurt: number; moved: number; held: boolean }
function cast(w: World, els: readonly Element[], way: (k: number) => number, t = 1, ticks = 200, bare = false): Took {
  const b = w.bodies, x = b.x[t], y = b.y[t], out: Took = { hurt: 0, moved: 0, held: false };
  const aim = { aimX: 2 * 32, aimY: 0 };
  for (const e of els) step(w, [quantize({ ...NO_INPUT, ...aim, press0: elementId(e) }), NO_INPUT]);
  for (let k = 0; k < ticks; k++) {
    step(w, [quantize({ ...NO_INPUT, ...aim, buttons: way(k) }), NO_INPUT]);
    if (bare) w.surf.kind.fill(0); // nothing on the floor outlives the tick
    out.hurt = Math.max(out.hurt, b.maxHp[t] - b.hp[t]);
    out.moved = Math.max(out.moved, Math.hypot(b.x[t] - x, b.y[t] - y));
    out.held ||= b.chill[t] > 0 || b.stun[t] > 0 || b.down[t] > 0 || b.frozen[t] > 0 || b.root[t] > 0;
  }
  return out;
}

describe('friendly fire', () => {
  it('each share scales its own part and leaves the others', () => {
    const full = cast(pair(), ['water'], FORCE), fire = cast(pair(), ['fire'], FORCE), cold = cast(pair(), ['cold'], FORCE);
    expect(full.moved).toBeGreaterThan(0.5); expect(fire.hurt).toBeGreaterThan(5); expect(cold.held).toBe(true);
    FRIENDLY.push = 0;
    expect(cast(pair(), ['water'], FORCE).moved).toBeLessThan(0.01);
    expect(cast(pair(), ['fire'], FORCE).hurt).toBeCloseTo(fire.hurt, 5);
    FRIENDLY.push = 1; FRIENDLY.damage = 0.5;
    expect(cast(pair(), ['fire'], FORCE).hurt).toBeCloseTo(fire.hurt / 2, 1);
    expect(cast(pair(), ['cold'], FORCE).held).toBe(true);
    FRIENDLY.damage = 0;
    expect(cast(pair(), ['fire'], FORCE).hurt).toBe(0);
    expect(cast(pair(), ['water'], FORCE).moved).toBeCloseTo(full.moved, 5);
    FRIENDLY.damage = 1; FRIENDLY.control = 0;
    expect(cast(pair(), ['cold'], FORCE).held).toBe(false);
    expect(cast(pair(), ['cold'], FORCE).hurt).toBeCloseTo(cold.hurt, 5);
  });

  it('enemies take the same whatever the shares', () => {
    const at = (): number => {
      const w = pair(); w.bodies.x[1] = -20;
      const g = spawnEnemy(w, ARCH.brute, 2, 0); w.bodies.speedMult[g] = 0;
      cast(w, ['fire', 'earth'], FORCE, g); return hashWorld(w);
    };
    const before = at();
    FRIENDLY.damage = FRIENDLY.push = FRIENDLY.control = 0;
    expect(at()).toBe(before);
  });

  it('with all three at 0 no spell, weapon or wall hurts, moves or holds a friend, but for the ground it leaves', () => {
    const els: Element[] = ['fire', 'water', 'cold', 'lightning', 'arcane', 'earth', 'ice'];
    const mixes: Element[][] = [...els.map((e) => [e]), ...els.map((e) => ['shield', e] as Element[]), ...els.map((e) => ['sigil', e] as Element[]), ['water', 'fire'], ['earth', 'fire'], ['arcane', 'lightning']];
    // what is held on which tick: a held cast, a tapped and a held area, and a weapon conjured, then struck, swung heavy and used for its Special
    const ways: Record<string, (k: number) => number> = {
      force: (k) => (k < 60 ? BTN.force : 0), tap: (k) => (k < 2 ? BTN.area : 0), hold: (k) => (k < 60 ? BTN.area : 0),
      weapon: (k) => (k < 2 ? BTN.weapon : k < 40 ? 0 : k < 42 ? BTN.force : k < 80 ? 0 : k < 125 ? BTN.force : k < 170 ? 0 : k < 200 ? BTN.area : 0),
    };
    const touched = (): string[] => mixes.flatMap((m) => Object.entries(ways).filter(([, way]) => {
      const t = cast(pair(), m, way, 1, 230, true);
      return t.hurt > 1e-6 || t.moved > 0.05 || t.held;
    }).map(([name]) => `${m.join('+')}/${name}`));
    expect(touched().length).toBeGreaterThan(40); // (at full shares most of them do)
    FRIENDLY.damage = FRIENDLY.push = FRIENDLY.control = 0;
    expect(touched()).toEqual(['fire/tap', 'fire/hold', 'sigil+cold/weapon']); // the floor they light or frost (the javelin's), underfoot for the one tick it lasts here
  });
});
