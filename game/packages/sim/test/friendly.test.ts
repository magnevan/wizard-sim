import { afterEach, describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { ARCH, BTN, FRIENDLY, GUARD, KIND, N_EL, NO_INPUT, createWorld, elementId, hashWorld, quantize, resetTuning, spawnEnemy, step, type World } from '../src';
import { applyHit } from '../src/hit';
import { wardsOn } from '../src/wards';
import { friendlyFire } from './friendly-fire';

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
function cast(w: World, els: readonly Element[], way: (k: number) => number, t = 1, ticks = 200, bare = false, far = 2, friend = NO_INPUT): Took {
  const b = w.bodies, x = b.x[t], y = b.y[t], out: Took = { hurt: 0, moved: 0, held: false };
  const aim = { aimX: far * 32, aimY: 0 };
  for (const e of els) step(w, [quantize({ ...NO_INPUT, ...aim, press0: elementId(e) }), NO_INPUT]);
  for (let k = 0; k < ticks; k++) {
    step(w, [quantize({ ...NO_INPUT, ...aim, buttons: way(k) }), friend]);
    if (bare) w.surf.kind.fill(0); // nothing on the floor outlives the tick
    out.hurt = Math.max(out.hurt, b.maxHp[t] - b.hp[t]);
    out.moved = Math.max(out.moved, Math.hypot(b.x[t] - x, b.y[t] - y));
    out.held ||= b.chill[t] > 0 || b.stun[t] > 0 || b.down[t] > 0 || b.frozen[t] > 0 || b.root[t] > 0;
  }
  return out;
}

describe('friendly fire', () => {
  it('each share scales its own part and leaves the others', () => {
    friendlyFire();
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
    friendlyFire();
    const at = (): number => {
      const w = pair(); w.bodies.x[1] = -20;
      const g = spawnEnemy(w, ARCH.brute, 2, 0); w.bodies.speedMult[g] = 0;
      cast(w, ['fire', 'earth'], FORCE, g); return hashWorld(w);
    };
    const before = at();
    FRIENDLY.damage = FRIENDLY.push = FRIENDLY.control = 0;
    expect(at()).toBe(before);
  });

  it('what a ward or stone armour stops of a shove or a soak does not hang on the damage, and at 0 they pay nothing', () => {
    const NAMES = ['water', 'earth', 'arcane+water', 'arcane+earth'], bad: string[] = [];
    for (const ward of [['shield'], ['shield', 'earth'], ['shield', 'water']] as Element[][]) for (const name of NAMES) for (const scale of [0.5, 40]) {
      const at = (damage: number): { land: string; paid: number } => {
        FRIENDLY.damage = damage;
        const w = pair(), b = w.bodies, s = w.seats, els = new Uint8Array(N_EL);
        for (const e of ward) step(w, [NO_INPUT, quantize({ ...NO_INPUT, press0: elementId(e) })]);
        for (let k = 0; k < 60; k++) step(w, [NO_INPUT, quantize({ ...NO_INPUT, buttons: k < 2 ? BTN.self : 0 })]);
        for (const e of name.split('+')) els[elementId(e as Element) - 1] = 1;
        if (!wardsOn(w, 1).length) bad.push(`${ward.join('+')}: no ward`);
        const held = (): number => s.conc[1] + s.wardHp.reduce((n, v) => n + v, 0), before = held();
        applyHit(w, 1, els, 0, { scale, heal: false, scald: false, freeze: false, spell: true, source: 0, dirX: 1, dirY: 0, push: 6 });
        return { land: [b.kx[1], b.soak[1], b.down[1] > 0].join(' '), paid: before - held() };
      };
      const full = at(1), none = at(0);
      if (full.land !== none.land || none.paid !== 0) bad.push(`${ward.join('+')} against ${name} x${scale}: ${JSON.stringify([full, none])}`);
    }
    expect(bad).toEqual([]);
  });

  it('as the game is, no spell, weapon or wall hurts, moves or holds a friend, but for the ground it leaves', () => {
    const els: Element[] = ['fire', 'water', 'cold', 'lightning', 'arcane', 'earth', 'ice'];
    const mixes: Element[][] = [...els.map((e) => [e]), ...els.map((e) => ['shield', e] as Element[]), ...els.map((e) => ['sigil', e] as Element[]), ['water', 'fire'], ['earth', 'fire'], ['arcane', 'lightning']];
    // what is held on which tick: a held cast, a tapped and a held area, and a weapon conjured, then struck, swung heavy and used for its Special
    const ways: Record<string, (k: number) => number> = {
      force: (k) => (k < 60 ? BTN.force : 0), tap: (k) => (k < 2 ? BTN.area : 0), hold: (k) => (k < 60 ? BTN.area : 0),
      weapon: (k) => (k < 2 ? BTN.weapon : k < 40 ? 0 : k < 42 ? BTN.force : k < 80 ? 0 : k < 125 ? BTN.force : k < 170 ? 0 : k < 200 ? BTN.area : 0),
    };
    const touched = (only?: string): string[] => mixes.flatMap((m) => Object.entries(ways).filter(([name, way]) => {
      if (only && name !== only) return false;
      const t = cast(pair(), m, way, 1, 230, true);
      return t.hurt > 1e-6 || t.moved > 0.05 || t.held;
    }).map(([name]) => `${m.join('+')}/${name}`));
    friendlyFire(); expect(touched('force').length).toBeGreaterThan(10); // (at full shares they do)
    resetTuning();
    expect(touched()).toEqual(['fire/tap', 'fire/hold']); // the floor they light, underfoot for the one tick it lasts here
  });

  /** What an enemy `at` u off loses to `els`, with the friend 1.5 u ahead, in the way, pressing `friend`; `before` changes the friend first. */
  const past = (els: Element[], way: (k: number) => number, at = 4, before?: (w: World) => void, friend = NO_INPUT): { friend: number; foe: number; w: World } => {
    const w = pair(), b = w.bodies, g = spawnEnemy(w, ARCH.brute, at, 0);
    b.speedMult[g] = 0; b.stun[g] = 9999; b.x[1] = 1.5; before?.(w);
    const hurt = cast(w, els, way, 1, 150, false, at, friend).hurt;
    return { friend: hurt, foe: b.maxHp[g] - b.hp[g], w };
  };
  const SHOTS: [string, Element[], (k: number) => number][] = [
    ['beam', ['arcane'], FORCE], ['beam that bursts', ['arcane', 'fire'], FORCE], ['rock', ['earth'], FORCE], ['rock with fire', ['earth', 'fire'], FORCE],
    ['wand', ['sigil', 'arcane'], (k) => (k < 2 ? BTN.weapon : k < 60 ? 0 : k < 63 ? BTN.force : 0)],
    ['dash', ['sigil', 'cold'], (k) => (k < 2 ? BTN.weapon : k < 60 ? 0 : k < 110 ? BTN.force : 0)],
  ];

  it('shots, beams and the dash go through a friend, unless the knob is off or friendly fire on', () => {
    const lost = (): number[] => SHOTS.map(([, els, way]) => past(els, way).foe);
    expect(SHOTS.filter(([, els, way]) => past(els, way).friend > 1e-6)).toEqual([]);
    const through = lost();
    FRIENDLY.through = 0; const off = lost();
    resetTuning(); friendlyFire(); const on = lost();
    // (a splash reaches it all the same; Ice and a charged wand bolt go through bodies anyway, so they aren't here)
    expect(SHOTS.flatMap(([name], k) => (through[k] > off[k] && through[k] > on[k] ? [] : [`${name}: ${through[k]}, off ${off[k]}, friendly fire ${on[k]}`]))).toEqual([]);
  });

  it('a spray loses nothing to a friend it goes through', () => {
    const alone = past(['fire'], FORCE, 3, (w) => { w.bodies.y[1] = 15; }).foe;
    expect(alone).toBeGreaterThan(0);
    expect(past(['fire'], FORCE, 3).foe).toBeCloseTo(alone, 5);
    FRIENDLY.through = 0;
    expect(past(['fire'], FORCE, 3).foe).toBeLessThan(alone);
  });

  it('a shot still stops at a friend it thaws or puts out, and at a guard held up to it', () => {
    const thawed = past(['earth', 'fire'], FORCE, 8, (w) => { w.bodies.frozen[1] = 9999; });
    expect([thawed.w.bodies.frozen[1], thawed.foe]).toEqual([0, 0]);
    const out = past(['earth', 'water'], FORCE, 8, (w) => { w.bodies.burn[1] = 9999; });
    expect([out.w.bodies.burn[1], out.foe]).toEqual([0, 0]);
    const warmed = past(['earth', 'fire'], FORCE, 8, (w) => { w.bodies.chill[1] = 0.03; }), iced = past(['earth', 'cold'], FORCE, 8, (w) => { w.bodies.burn[1] = 9999; });
    expect([warmed.w.bodies.chill[1], iced.w.bodies.burn[1]]).toEqual([0, 0]);
    // an allied soldier is a friend like a wizard
    const ally = past(['earth'], FORCE, 8, (w) => { w.bodies.kind[1] = KIND.ally; }).foe;
    expect(ally).toBeGreaterThan(0);
    const held = (aimX: number): number => past(['earth'], FORCE, 8, (w) => { w.seats.guard[1] = GUARD.bulwark; w.seats.guardHp[1] = 500; }, quantize({ ...NO_INPUT, buttons: BTN.self, aimX, aimY: 0 })).foe;
    expect(held(-64)).toBe(0);
    expect(held(64)).toBeGreaterThan(0); // (facing the enemy, as they fight)
  });

  it('lightning passes friends by and jumps between enemies only, whoever it jumped from', () => {
    const ways: [string, Element[], (k: number) => number][] = [
      ['spray', ['lightning'], FORCE], ['burst', ['lightning'], (k) => (k < 30 ? BTN.weapon : 0)], ['beam', ['arcane', 'lightning'], FORCE], ['rock', ['earth', 'lightning'], FORCE],
      ['whip', ['sigil', 'lightning'], (k) => (k < 2 ? BTN.weapon : k < 60 ? 0 : k < 120 ? BTN.force : 0)],
    ];
    /** An enemy 1.6 u ahead, and the friend 1.5 u past it (or, `first`, nearer than it): the health each lost. */
    const lost = (els: Element[], way: (k: number) => number, first: boolean): [number, number] => {
      const w = pair(), b = w.bodies, g = spawnEnemy(w, ARCH.brute, first ? 2.4 : 1.6, 0.2);
      b.speedMult[g] = 0; b.stun[g] = 9999; b.x[1] = first ? 1.2 : 3.1; b.y[1] = first ? 0.5 : 0;
      return [cast(w, els, way, 1, 200).hurt, b.maxHp[g] - b.hp[g]];
    };
    const bad: string[] = [];
    let chained = 0;
    for (const first of [false, true]) for (const [name, els, way] of ways) {
      const [friend, foe] = lost(els, way, first);
      if (friend > 1e-6 || (!first && foe <= 0) || (first && name !== 'beam' && name !== 'rock' && foe <= 0)) bad.push(`${name}${first ? ', friend nearer' : ''}: friend ${friend}, enemy ${foe}`);
    }
    friendlyFire(); for (const [, els, way] of ways) if (lost(els, way, false)[0] > 0) chained++;
    expect(bad).toEqual([]);
    expect(chained).toBeGreaterThanOrEqual(3); // (at full shares it jumps on to them)
  });
});
