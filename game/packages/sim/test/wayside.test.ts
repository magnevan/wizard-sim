// The hurt on the road up (wayside.ts): when they are there, healing them, their line, and what holds for a wizard who
// passes by or walks away, one who joins late, and a rollback.
import { beforeAll, describe, expect, it } from 'vitest';
import { KIND, LINES, MAX_SEATS, NO_INPUT, PATIENT, T, setOff, WAY, WAYSIDE, BTN, EL, createWorld, hashWorld, infirmaryWell, loadRoom, quantize, restore, savedPatients, snapshot, step, wayfarerOf, wellSince, hears, spokenIn, lineId, OLD, type PlayerInput, type World } from '../src';
import { lateWayside } from '../src/wayside';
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

  /** Seat 0 at (dx, dy) from wayfarer k casts Life at where they are drawn, until they are mended or `s` s are up. */
  function beam(w: World, k: number, dx: number, dy: number, s = 4): void {
    const b = w.bodies, i = slot(w, k), p = WAYSIDE[k], at = infirmaryWell(w.def)!;
    b.x[0] = at.x + p.at[0] + dx; b.y[0] = at.y + p.at[1] + dy;
    const aim = () => ({ aimX: Math.round((at.x + p.at[0] + (p.seat?.[0] ?? 0) - b.x[0]) * 16), aimY: Math.round((at.y + p.at[1] + (p.seat?.[1] ?? 0) - b.y[0]) * 16) });
    for (let t = 0; t < T(s) && !w.inf!.wayT[k]; t++) {
      const ready = w.seats.queueLen[0] > 0 || w.seats.phase[0] !== 0;
      step(w, [quantize({ ...NO_INPUT, press0: !ready && t % 8 === 0 ? EL.life : 0, buttons: ready ? BTN.force : 0, ...aim() }), NO_INPUT, NO_INPUT, NO_INPUT]);
    }
    expect([k, dx, dy, b.hp[i]]).toEqual([k, dx, dy, b.maxHp[i]]);
  }

  it('a Life beam aimed at the one on the bench finds him from all over the ledge', () => {
    for (const [dx, dy] of [[4, 0], [4, -1], [3, -4], [0, -5], [-1.2, -5], [-3.5, -4]]) beam(by(0), 0, dx, dy);
  });

  it('mended, they turn to whoever healed them and thank them once, the two when both are well', () => {
    const w = by(0), b = w.bodies;
    beam(w, 0, 4, 0);
    run(w, T(1));
    expect(Math.cos(b.face[slot(w, 0)] * Math.PI * 2)).toBeGreaterThan(0.95); // the healer stands east of him
    expect([said(w, 'benchThanks'), said(w, 'pairThanks')]).toEqual([true, false]);
    expect(savedPatients(w)).toEqual([]);
    expect([...w.inf!.hasHealed.slice(0, 2)]).toEqual([1, 0]);
    const two = by(1);
    beam(two, 1, -5, 3);
    run(two, T(2));
    expect([said(two, 'pairThanks'), wellSince(two, 1)]).toEqual([false, 0]); // she stays with him, who is still hurt
    beam(two, 2, 3, 5);
    run(two, T(1));
    expect(said(two, 'pairThanks')).toBe(true);
  });

  it('remember which wizard has healed one of the hurt, and nothing else healed counts', () => {
    const w = by(0, 2), healed = (who: number) => {
      w.events.length = 0;
      w.events.push({ tick: w.clock[0], kind: 'heal', who, src: 1, x: 0, y: 0, amount: 1 });
      lateWayside(w);
      return [...w.inf!.hasHealed.slice(0, 2)];
    };
    w.inf!.slot[OLD] = 60;
    expect(healed(61)).toEqual([0, 0]);
    expect(healed(60)).toEqual([0, 1]);
    w.inf!.hasHealed[1] = 0;
    expect(healed(slot(w, 0))).toEqual([0, 1]);
  });

  it('their thanks, and the nurse by the well, are heard only near them', () => {
    const w = by(1, 2), b = w.bodies, at = infirmaryWell(w.def)!;
    b.x[1] = at.x + WAYSIDE[0].at[0] + 4; b.y[1] = at.y + WAYSIDE[0].at[1];
    expect([hears(w, 0, 'benchThanks'), hears(w, 1, 'benchThanks')]).toEqual([false, true]);
    expect([hears(w, 0, 'pairThanks'), hears(w, 1, 'pairThanks')]).toEqual([true, false]);
    expect([hears(w, 0, 'himFirst'), hears(w, 0, 'haveThis'), hears(w, 0, 'dangerous')]).toEqual([false, false, false]);
    b.x[0] = at.x - 3; b.y[0] = at.y + 6;
    expect(hears(w, 0, 'himFirst')).toBe(true);
  });

  it('well again, they walk on down to the camp, the two together, and are gone once out of sight', () => {
    for (const [k, all] of [[0, [0]], [1, [1, 2]]] as const) {
      const w = by(k), b = w.bodies, at = infirmaryWell(w.def)!;
      for (const j of all) b.hp[slot(w, j)] = b.maxHp[slot(w, j)];
      run(w, T(WAY.thanks) - 5);
      expect(Math.hypot(b.x[slot(w, k)] - at.x - WAYSIDE[k].at[0], b.y[slot(w, k)] - at.y - WAYSIDE[k].at[1])).toBeLessThan(1);
      // a wizard who walks down behind them sees them all the way to the camp
      let t = 0;
      const [cx, cy] = [at.x + 22, at.y + 26];
      for (; t < T(200); t++) {
        const i = slot(w, k);
        expect(i).toBeGreaterThanOrEqual(0);
        for (const j of all) expect(Math.hypot(b.x[slot(w, j)] - b.x[i], b.y[slot(w, j)] - b.y[i])).toBeLessThan(5);
        if (Math.hypot(b.x[i] - cx, b.y[i] - cy) < 4) break;
        b.x[0] = b.x[i] + 6; b.y[0] = b.y[i];
        run(w, 1);
      }
      expect(t).toBeLessThan(T(200));
      b.x[0] = at.x - 40; b.y[0] = at.y;
      run(w, 2);
      for (const j of all) expect(slot(w, j)).toBe(-1);
      b.x[0] = at.x + WAYSIDE[k].at[0] + 4; b.y[0] = at.y + WAYSIDE[k].at[1];
      run(w, 2);
      for (const j of all) expect(slot(w, j)).toBe(-1);
    }
  });

  it('with only one of the two on screen, neither goes, and they still set off together', () => {
    const w = by(1), b = w.bodies, at = infirmaryWell(w.def)!;
    for (const k of [1, 2]) b.hp[slot(w, k)] = b.maxHp[slot(w, k)];
    // the screen's edge between them
    b.x[0] = at.x + WAYSIDE[1].at[0] + 0.7 - PATIENT.offX; b.y[0] = at.y + WAYSIDE[1].at[1];
    run(w, T(3));
    expect(slot(w, 1)).toBeGreaterThanOrEqual(0);
    expect(slot(w, 2)).toBeGreaterThanOrEqual(0);
    b.x[0] += 20;
    run(w, T(WAY.thanks));
    expect([setOff(w, 1), setOff(w, 2)]).toEqual([true, true]);
  });

  it('nobody healing: they wait as they were, and thank nobody', () => {
    const w = by(1);
    run(w, T(20));
    expect(w.bodies.hp[slot(w, 1)]).toBeCloseTo(WAY.hurt * w.bodies.maxHp[slot(w, 1)]);
    expect(said(w, 'pairThanks')).toBe(false);
  });

  it('they call out as they come into view, once, and only while they are hurt', () => {
    for (const [k, key] of [[1, 'pairCall'], [0, 'benchCall']] as const) {
      const w = by(k, 4), b = w.bodies, at = infirmaryWell(w.def)!, x = at.x + WAYSIDE[k].at[0], y = at.y + WAYSIDE[k].at[1];
      const far = (d: number) => { for (let s = 0; s < 4; s++) { b.x[s] = x - (k ? 0 : d); b.y[s] = y + (k ? d + s : s); } };
      w.talk!.told.fill(0); w.talk!.state.fill(0); w.talk!.queue.fill(0);
      far(24);
      run(w, T(2));
      expect(said(w, key), 'out of view').toBe(false);
      far(k ? 11 : 18);
      run(w, T(1));
      expect(spokenIn(w, 'road')?.key).toBe(key);
      const told = w.talk!.told[lineId(key)];
      run(w, T(20));
      expect(w.talk!.told[lineId(key)]).toBe(told);
      // already well, nobody calls
      const o = by(k), c = o.bodies;
      for (let j = 0; j < WAYSIDE.length; j++) if (slot(o, j) >= 0) c.hp[slot(o, j)] = c.maxHp[slot(o, j)];
      o.talk!.told.fill(0); o.talk!.state.fill(0); o.talk!.queue.fill(0);
      run(o, T(2));
      expect(said(o, key)).toBe(false);
    }
  });

  it('blows neither kill them nor move them from their place', () => {
    for (const k of [0, 1]) {
      const w = by(k), b = w.bodies, i = slot(w, k), at = infirmaryWell(w.def)!, x = at.x + WAYSIDE[k].at[0], y = at.y + WAYSIDE[k].at[1];
      let hits = 0;
      b.hp[i] = 1;
      for (let t = 0; t < T(8); t++) {
        const dx = b.x[i] - b.x[0], dy = b.y[i] - b.y[0], d = Math.hypot(dx, dy), go = d > 1.6 ? 127 / d : 0;
        step(w, [quantize({ ...NO_INPUT, moveX: Math.round(dx * go), moveY: Math.round(dy * go), buttons: t % 12 < 6 ? BTN.force : 0, aimX: Math.round(dx * 32), aimY: Math.round(dy * 32) }), NO_INPUT, NO_INPUT, NO_INPUT]);
        if (Math.hypot(b.kx[i], b.ky[i]) > 0) hits++;
        expect(Math.hypot(b.x[i] - x, b.y[i] - y)).toBeLessThan(0.5);
      }
      expect(hits).toBeGreaterThan(0);
      expect(b.hp[i]).toBeGreaterThan(0);
      expect(wayfarerOf(w, i)).toBe(k);
    }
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
    w.bodies.hp[slot(w, 1)] = w.bodies.maxHp[slot(w, 1)];
    run(w, T(9));
    const end = hashWorld(w), other = by(1);
    restore(other, snap);
    other.bodies.hp[slot(other, 1)] = other.bodies.maxHp[slot(other, 1)];
    run(other, T(9));
    expect(hashWorld(other)).toBe(end);
  });
});
