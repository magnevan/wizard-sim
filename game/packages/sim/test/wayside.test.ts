// The hurt on the road up (wayside.ts): when they are there, healing them, their line, and what holds for a wizard who
// passes by or walks away, one who joins late, and a rollback.
import { beforeAll, describe, expect, it } from 'vitest';
import { KIND, LINES, MAX_SEATS, NO_INPUT, T, WAY, WAYSIDE, BTN, EL, createWorld, hashWorld, infirmaryWell, loadRoom, quantize, restore, savedPatients, snapshot, step, wayfarerOf, type PlayerInput, type World } from '../src';
import { terrainNear } from '../src/terrain';

const NONE: PlayerInput[] = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const run = (w: World, ticks: number) => { for (let i = 0; i < ticks; i++) step(w, NONE); };
/** The one world with n wizards by wayfarer k, the infirmary's well free or not. */
function by(k: number, n = 1, checkpoint = 'infirmary-free'): World {
  const w = createWorld(7, n, { room: 'opening', checkpoint }), at = infirmaryWell(w.def)!;
  for (let s = 0; s < n; s++) { w.bodies.x[s] = at.x + WAYSIDE[k].at[0] + (k ? -5 : 4); w.bodies.y[s] = at.y + WAYSIDE[k].at[1] - s; }
  run(w, 2);
  return w;
}
const slot = (w: World, k: number): number => w.inf!.waySlot[k];
const said = (w: World, key: string): boolean => w.talk!.told[LINES.findIndex((l) => l.key === key)] > 0;

describe('the hurt on the road up', () => {
  beforeAll(async () => { await loadRoom('opening'); });

  it('they are there once the well is free, on open ground, one hurt on the ledge and two at the ramp', () => {
    expect(slot(by(1, 1, 'infirmary'), 1)).toBe(-1);
    for (let k = 0; k < WAYSIDE.length; k++) {
      const w = by(k), i = slot(w, k), b = w.bodies, at = infirmaryWell(w.def)!;
      expect(b.kind[i]).toBe(KIND.ally);
      expect(b.hp[i]).toBeCloseTo(WAY.hurt * b.maxHp[i]);
      run(w, T(3));
      expect(Math.hypot(b.x[i] - at.x - WAYSIDE[k].at[0], b.y[i] - at.y - WAYSIDE[k].at[1])).toBeLessThan(0.1);
    }
  });

  it('the one on the bench is beside the ledge\'s bench, and his seat is on it', () => {
    const w = by(0), p = WAYSIDE[0], at = infirmaryWell(w.def)!;
    expect(terrainNear(w.terrain, at.x + p.at[0] + p.seat![0], at.y + p.at[1] + p.seat![1], 1)).toBeGreaterThan(0);
  });

  it('a Life beam mends them; they turn to whoever healed them and thank them once', () => {
    const w = by(0), b = w.bodies, i = slot(w, 0);
    for (let t = 0; t < T(8) && !w.inf!.wayT[0]; t++) {
      const ready = w.seats.queueLen[0] > 0 || w.seats.phase[0] !== 0;
      step(w, [quantize({ ...NO_INPUT, press0: !ready && t % 8 === 0 ? EL.life : 0, buttons: ready ? BTN.force : 0, aimX: -128, aimY: 0 }), NO_INPUT, NO_INPUT, NO_INPUT]);
    }
    expect(b.hp[i]).toBe(b.maxHp[i]);
    run(w, T(1));
    expect(Math.cos(b.face[i] * Math.PI * 2)).toBeGreaterThan(0.95); // the healer stands east of him
    expect(said(w, 'benchThanks')).toBe(true);
    expect(said(w, 'pairThanks')).toBe(false);
    expect(savedPatients(w)).toEqual([]);
  });

  it('nobody healing: they wait as they were, and say nothing', () => {
    const w = by(1);
    run(w, T(20));
    expect(w.bodies.hp[slot(w, 1)]).toBeCloseTo(WAY.hurt * w.bodies.maxHp[slot(w, 1)]);
    expect(said(w, 'pairThanks')).toBe(false);
  });

  it('nothing takes their last health', () => {
    const w = by(1), b = w.bodies, i = slot(w, 1);
    b.hp[i] = 1;
    for (let t = 0; t < T(6); t++) step(w, [quantize({ ...NO_INPUT, buttons: t % 12 < 6 ? BTN.weapon : 0, aimX: 128, aimY: 0 }), NO_INPUT, NO_INPUT, NO_INPUT]);
    expect(b.hp[i]).toBeGreaterThan(0);
    expect(wayfarerOf(w, i)).toBe(1);
  });

  it('a wizard who walks away and back finds them as they left them', () => {
    const w = by(1), b = w.bodies, at = infirmaryWell(w.def)!;
    b.hp[slot(w, 1)] = b.maxHp[slot(w, 1)];
    run(w, 2);
    b.x[0] = at.x; b.y[0] = at.y + 6;
    run(w, 2);
    expect([slot(w, 1), slot(w, 2)]).toEqual([-1, -1]);
    b.x[0] = at.x + WAYSIDE[1].at[0] - 5; b.y[0] = at.y + WAYSIDE[1].at[1];
    run(w, 2);
    expect(b.hp[slot(w, 1)]).toBe(b.maxHp[slot(w, 1)]);
    expect(b.hp[slot(w, 2)]).toBeLessThan(b.maxHp[slot(w, 2)]);
  });

  it('a late joiner changes nothing for them, and a rollback gets the same world', () => {
    const w = by(1);
    step(w, [NO_INPUT, quantize({ ...NO_INPUT, buttons: BTN.join }), NO_INPUT, NO_INPUT]);
    expect(w.bodies.hp[slot(w, 1)]).toBeCloseTo(WAY.hurt * w.bodies.maxHp[slot(w, 1)]);
    w.bodies.hp[slot(w, 2)] = w.bodies.maxHp[slot(w, 2)];
    const snap = snapshot(w);
    run(w, T(4));
    const end = hashWorld(w), other = by(1);
    restore(other, snap);
    run(other, T(4));
    expect(hashWorld(other)).toBe(end);
  });
});
