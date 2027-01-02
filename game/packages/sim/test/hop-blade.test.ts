// The guardless hop's safe window (hands.ts retreat) and the plain blade's own row (ARMS.*.blade).
import { describe, expect, it } from 'vitest';
import {
  AIM_UNIT, ARMS, BTN, EL, KIND, NO_INPUT, ROUTE, T, TEAM, createWorld, hopSafe, quantize, spawnBody, step, unlock,
  type PlayerInput, type World,
} from '../src';
import { applyHit, addKnock } from '../src/hit';
import { drum, aimAt, conjure as drumConjure, inputs, put, run } from './drum-play';
import { friendlyFire } from './friendly-fire';

const HOP: Partial<PlayerInput> = { buttons: BTN.weapon, aimX: Math.round(3 / AIM_UNIT) };
const HURT = new Uint8Array(11);
HURT[EL.arcane - 1] = 1;
const blow = (w: World): number => applyHit(w, 0, HURT, 0, { scale: 1, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0 });
/** Press the hop once, and say for each of the next `n` ticks (the press's first) whether a blow and a shove are refused. */
function hop(w: World, n: number): string {
  let out = '';
  for (let t = 0; t < n; t++) {
    step(w, inputs(t === 0 ? { 0: HOP } : {}));
    const hp = w.bodies.hp[0], kx = w.bodies.kx[0];
    const hurt = blow(w);
    addKnock(w, 0, 0, 1, 5);
    const safe = hurt === 0 && w.bodies.ky[0] === 0;
    expect(safe).toBe(hopSafe(w, 0));
    out += safe ? 'S' : '.';
    w.bodies.hp[0] = hp; w.bodies.kx[0] = kx; w.bodies.ky[0] = 0;
  }
  return out;
}

/** Ticks from pressing Strike to the plain blade landing on a wizard beside you. */
function landing(): number {
  const w = createWorld(1, 2, { room: 'sanctum', dummies: false });
  step(w, inputs({}));
  put(w, 0, 0, 0); put(w, 1, -1.2, 0);
  w.seats.weapon[1] = EL.sigil; w.seats.weaponUses[1] = 999;
  for (let t = 0; t < 40; t++) {
    const hp = w.bodies.hp[0], aim = aimAt(w, 1, 0, 0);
    step(w, inputs({ 1: t === 0 ? { buttons: BTN.force, ...aim } : aim }));
    if (w.bodies.hp[0] < hp) return t;
  }
  return -1;
}

describe('the hop', () => {
  it('nothing lands for hopSafe s; a hop inside the gap after it only moves you; after the gap it protects again', () => {
    const w = createWorld(1, 1, { room: 'sanctum', dummies: false });
    step(w, inputs({}));
    expect(hop(w, 30)).toBe('S'.repeat(T(ARMS.hopSafe)) + '.'.repeat(30 - T(ARMS.hopSafe)));
    const x = w.bodies.x[0];
    expect(hop(w, 20)).not.toContain('S');
    expect(w.bodies.x[0]).toBeLessThan(x - 1.5);
    run(w, T(ARMS.hopSafe) + T(ARMS.hopGap) - 50);
    expect(hop(w, 30).startsWith('S'.repeat(T(ARMS.hopSafe)))).toBe(true);
  });

  it('carries you about 2 u away from the cursor, and walking into it does not cancel it', () => {
    for (const moveX of [0, 127]) {
      const w = createWorld(1, 1, { room: 'sanctum', dummies: false });
      step(w, inputs({}));
      put(w, 0, 0, 0);
      step(w, inputs({ 0: { ...HOP, moveX } }));
      for (let t = 1; t < T(ARMS.hopSafe); t++) step(w, inputs({ 0: { moveX } }));
      expect(w.bodies.x[0]).toBeLessThan(-1.8);
      expect(w.bodies.x[0]).toBeGreaterThan(-2.2);
    }
  });

  it("a partner's blade goes past a hopping wizard, and cuts one who stands there", () => { friendlyFire();
    const hurt = (hops: boolean): number => {
      const w = createWorld(1, 2, { room: 'sanctum', dummies: false });
      step(w, inputs({}));
      put(w, 0, 0, 0); put(w, 1, -1.2, 0);
      w.seats.weapon[1] = EL.sigil; w.seats.weaponUses[1] = 999;
      const hp = w.bodies.hp[0];
      // the blow lands after its wind-up: hop on the tick before it, so the wizard is still in reach
      const before = landing() - 1;
      for (let t = 0; t < 20; t++) {
        const aim = aimAt(w, 1, w.bodies.x[0], w.bodies.y[0]);
        // the cursor is on the far side, so the hop comes toward the blade and can't leave its reach
        step(w, inputs({ 0: hops && t === before ? HOP : {}, 1: t === 0 ? { buttons: BTN.force, ...aim } : aim }));
      }
      return hp - w.bodies.hp[0];
    };
    expect(hurt(false)).toBeGreaterThan(0);
    expect(hurt(true)).toBe(0);
  });
});

/** A wizard holding the plain blade (or the bare staff) and dummies at these spots, far from everything. */
function yard(armed: boolean, dummies: [number, number][]): { w: World; ids: number[] } {
  const w = createWorld(3, 1, { room: 'sanctum', dummies: false });
  unlock(w, EL.sigil, ROUTE.sigil);
  step(w, inputs({}));
  put(w, 0, 0, 0);
  if (armed) { w.seats.weapon[0] = EL.sigil; w.seats.weaponUses[0] = 999; }
  return { w, ids: dummies.map(([x, y]) => spawnBody(w, -1, KIND.dummy, TEAM.enemies, x, y, 4000, 0.3)) };
}
const ahead = (w: World): Partial<PlayerInput> => { const q = quantize({ ...NO_INPUT, aimX: 3 / AIM_UNIT, aimY: 0 }); return { aimX: q.aimX, aimY: q.aimY }; };
const taken = (w: World, i: number): number => 4000 - w.bodies.hp[i];
/** Damage from Strikes pressed as fast as they will go for 12 s. */
function spam(armed: boolean): { dps: number; first: number } {
  const { w, ids: [d] } = yard(armed, [[1.2, 0]]);
  let first = 0;
  for (let t = 0; t < T(12); t++) {
    w.bodies.x[d] = 1.2; w.bodies.y[d] = 0;
    step(w, inputs({ 0: { ...ahead(w), buttons: t % 4 < 2 ? BTN.force : 0 } }));
    if (!first) first = taken(w, d);
  }
  return { dps: taken(w, d) / 12, first };
}

describe('the plain blade', () => {
  it('does more a Strike than the bare staff, and clearly more a second', () => {
    const blade = spam(true), staff = spam(false);
    expect(blade.first).toBeCloseTo(ARMS.blowDmg.blade, 6);
    expect(staff.first).toBeCloseTo(ARMS.blowDmg.staff, 6);
    expect(blade.dps).toBeGreaterThan(staff.dps * 1.25);
  });

  it('a full Heavy is worth its charge: at least three Strikes', () => {
    const { w, ids: [d] } = yard(true, [[1.2, 0]]);
    for (let t = 0; t < 90; t++) step(w, inputs({ 0: { ...ahead(w), buttons: BTN.force } }));
    for (let t = 0; t < 30; t++) step(w, inputs({ 0: ahead(w) }));
    expect(taken(w, d)).toBeGreaterThanOrEqual(ARMS.blowDmg.blade * 3);
    expect(w.seats.weaponUses[0]).toBe(997);
  });

  it('two targets 3 u apart: no Strike from anywhere catches both, a Sweep from between them does', () => {
    let both = 0;
    for (let x = -2.4; x <= 2.4; x += 0.4) for (let y = 0.4; y <= 2.4; y += 0.2) for (const toward of [-0.6, 0, 0.6]) {
      const { w, ids: [a, b] } = yard(true, [[-1.5, 0], [1.5, 0]]);
      put(w, 0, x, y);
      step(w, inputs({ 0: { ...aimAt(w, 0, toward * 2, 0), buttons: BTN.force } }));
      for (let t = 0; t < 20; t++) step(w, inputs({ 0: aimAt(w, 0, toward * 2, 0) }));
      if (taken(w, a) && taken(w, b)) both++;
    }
    expect(both).toBe(0);
    const { w, ids: [a, b] } = yard(true, [[-1.5, 0], [1.5, 0]]);
    put(w, 0, 0, 0.8);
    step(w, inputs({ 0: { ...aimAt(w, 0, 0, 0), buttons: BTN.area } }));
    for (let t = 0; t < 40; t++) step(w, inputs({ 0: aimAt(w, 0, 0, 0) }));
    expect(taken(w, a) > 0 && taken(w, b) > 0).toBe(true);
  });
});
