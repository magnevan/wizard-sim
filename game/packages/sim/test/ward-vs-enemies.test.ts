import { describe, expect, it } from 'vitest';
import { ARCH, ARCHETYPES, CASTING, EL, KIND, N_EL, NO_INPUT, STRUCT, WARD, createWorld, spawnBody, step, type World } from '../src';
import { spawnEnemy } from '../src/spawn';

/** Seat 1 in a ward seat 0 keeps on it (general, or of one element). */
const world = (ward?: 'plain' | 'fire' | 'arcane' | 'stone'): World => {
  const w = createWorld(1, 2, { dummies: false }), s = w.seats;
  w.bodies.hp[1] = w.bodies.maxHp[1] = 1000;
  if (ward) {
    s.ward[1] = ward === 'stone' ? WARD.stone : WARD.ward; s.wardBy[1] = 0; s.wardHp[1] = s.wardMax[1] = 60;
    if (ward === 'stone') s.wardEls[N_EL + EL.earth - 1] = 1;
    else if (ward !== 'plain') s.wardEls[N_EL + EL[ward] - 1] = 1;
  }
  return w;
};

/** What one hit of an enemy costs seat 1: health and the ward keeper's Concentration. */
type Cost = { hp: number; conc: number };
const cost = (w: World, hit: () => void): Cost => {
  const hp = w.bodies.hp[1], conc = w.seats.conc[0];
  hit();
  return { hp: hp - w.bodies.hp[1], conc: conc - w.seats.conc[0] };
};

/** An enemy of `arch` beside seat 1 winds up and hits it. `dies`: the archer is gone before its arrow lands. */
const struck = (arch: number, ward?: Parameters<typeof world>[0], dies = false): Cost => {
  const w = world(ward), b = w.bodies, a = ARCHETYPES[arch];
  const e = spawnEnemy(w, arch, b.x[1] + (a.bolt ? 6 : b.r[1] + a.radius + 0.3), b.y[1]);
  return cost(w, () => {
    const hp = b.hp[1];
    for (let t = 0; t < 600 && b.hp[1] === hp && !(ward === 'stone' && w.events.some((v) => v.text === 'Blocked')); t++) {
      step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]);
      if (dies && w.missiles.alive.some((v) => v)) b.kind[e] = KIND.none;
    }
  });
};

const ARROWS = [['arrow', ARCH.caster], ['shaman bolt', ARCH.shaman]] as const;
const BLOWS = [['goblin blow', ARCH.swarmer], ['shieldbearer blow', ARCH.shieldbearer], ['brute slam', ARCH.brute]] as const;

describe('every enemy hit against wards', () => {
  it.each([...ARROWS, ...BLOWS])('%s: a plain ward takes its share off', (_, arch) => {
    const bare = struck(arch), warded = struck(arch, 'plain');
    expect(bare.hp).toBeGreaterThan(0);
    expect(warded.hp).toBeCloseTo(bare.hp * (1 - STRUCT.wardSoftens), 4);
    expect(warded.conc).toBeGreaterThan(0);
  });

  it.each(BLOWS)('%s passes an elemental ward', (_, arch) => {
    for (const el of ['fire', 'arcane'] as const) expect(struck(arch, el).hp).toBeCloseTo(struck(arch).hp, 4);
  });

  it.each(ARROWS)('%s passes an elemental ward, though an Arcane one still answers its disruption', (_, arch) => {
    const fire = struck(arch, 'fire'), arcane = struck(arch, 'arcane');
    for (const x of [fire, arcane]) expect(x.hp).toBeCloseTo(struck(arch).hp, 4);
    expect(arcane.conc).toBeLessThan(fire.conc);
  });

  it.each(ARROWS)('%s is stopped by a stone slab', (_, arch) => {
    expect(struck(arch, 'stone').hp).toBeCloseTo(0, 4);
  });

  it('an arrow whose archer has died in the meantime still meets the ward', () => {
    expect(struck(ARCH.caster, 'plain', true).hp).toBeCloseTo(struck(ARCH.caster).hp * (1 - STRUCT.wardSoftens), 4);
  });

  it('a warded arrow costs a point of Concentration a point stopped, and disrupts by what got through', () => {
    const bare = struck(ARCH.caster), warded = struck(ARCH.caster, 'plain');
    expect(warded.conc).toBeGreaterThanOrEqual(CASTING.wardGeneral * (bare.hp - warded.hp));
    expect(warded.conc).toBeLessThan(CASTING.wardGeneral * bare.hp);
  });
});
