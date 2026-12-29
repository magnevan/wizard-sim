// The infirmary's camp (camp.ts): one Life's cast for each group, what a wizard is shown and when, and nobody lost.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BTN, CAMP, CAMP_IS, CAMP_SIZE, CP, CROWD, EL, KIND, MAX_SEATS, NO_INPUT, N_EL, OLD, PATIENT, PATIENTS, PT, ROWS, T, TAUGHT, campCall, campWell, castHint, createWorld, hashWorld, infirmaryWell, quantize, restore, ringMissed, rowLit, sleeperOf, snapshot, springFinds, step, type World } from '../src';
import { IS } from '../src/infirmary';
import { lateCamp } from '../src/camp';

const NONE = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const run = (w: World, ticks: number) => { for (let i = 0; i < ticks; i++) step(w, NONE); };
const group = (r: number): number[] => CAMP.flatMap((p, k) => (p.row === r ? [k] : []));
const phases = (w: World, r: number): number[] => group(r).map((k) => w.inf!.campPhase[k]);
/** The infirmary with its well just free and `n` wizards south of it. */
function freed(n = 1, room = 'infirmary', checkpoint = 'free'): World {
  const w = createWorld(7, n, { room, checkpoint });
  for (let s = 0; s < n; s++) put(w, s, -3 + s * 2, 6);
  run(w, 1);
  return w;
}
function put(w: World, s: number, x: number, y: number): void {
  const at = infirmaryWell(w.def)!, b = w.bodies;
  b.x[s] = at.x + x; b.y[s] = at.y + y; b.vx[s] = b.vy[s] = 0;
}
const spot = (w: World, i: number): [number, number] => [w.bodies.x[i], w.bodies.y[i]];
/** Seat `s` casts one Life: `button` let go (or, for the beam, held) at (x, y) or on itself; it holds still `after` s more. */
function cast(w: World, s: number, button: number, at: readonly [number, number] | undefined, after: number): void {
  const b = w.bodies, aim = at ? { aimX: Math.round((at[0] - b.x[s]) * 32), aimY: Math.round((at[1] - b.y[s]) * 32) } : {}, inp = (o: object) => NONE.map((n, i) => (i === s ? quantize({ ...NO_INPUT, ...aim, ...o }) : n));
  w.seats.runes[s * N_EL + EL.life - 1] = 1;
  step(w, inp({ press0: EL.life }));
  const hold = button === BTN.force ? T(3) : 12;
  for (let t = 0; t < hold; t++) step(w, inp({ buttons: t > 2 ? button : 0 }));
  for (let t = 0; t < T(after); t++) step(w, inp({}));
}
const mendAll = (w: World, r: number, s = 0): void => { for (const k of group(r)) { w.bodies.hp[w.inf!.campSlot[k]] = w.bodies.maxHp[w.inf!.campSlot[k]]; w.inf!.campBy[k] = s; } };
const mendBram = (w: World, s = 0): void => { const i = w.inf!.slot[OLD]; w.bodies.hp[i] = w.bodies.maxHp[i]; w.inf!.by[OLD] = s; };

describe('who lies where', () => {
  it('every sleeper is on a cot of the scene, turned as it is', () => {
    const src = JSON.parse(readFileSync(new URL('../../../../tools/kit/scenes/infirmary.scene.json', import.meta.url), 'utf8')) as { objects: { id?: string; at?: number[]; turn?: number }[] };
    const cot = new Map(src.objects.filter((o) => o.id?.startsWith('cot-')).map((o) => [o.id!, o]));
    const well = src.objects.find((o) => o.id === 'well')!.at!;
    for (const p of CAMP) {
      if (!p.cot) continue;
      const it = cot.get(p.cot)!;
      expect(p.bed![0]).toBeCloseTo((it.at![0] - well[0]) * 2, 1); expect(p.bed![1]).toBeCloseTo((it.at![1] - well[1]) * 2, 1);
      expect(p.face).toBeCloseTo(0.25 + (it.turn ?? 0) / 360, 6);
    }
    // the nurse's own cots, for those who sink, are left free
    for (const p of PATIENTS) if (p.cot) expect(CAMP.map((c) => c.cot)).not.toContain(p.cot);
  });

  it('they are there before the well is free, stay put, and are nobody\'s to heal from their bodies being gone', () => {
    const w = createWorld(7, 1, { room: 'infirmary' }), at = infirmaryWell(w.def)!;
    put(w, 0, -4, 8);
    run(w, T(4));
    for (let k = 0; k < CAMP.length; k++) {
      const i = w.inf!.campSlot[k];
      expect(sleeperOf(w, i)).toBe(k);
      expect(w.inf!.campPhase[k]).toBe(CP.hurt);
      expect(Math.hypot(w.bodies.x[i] - at.x - CAMP[k].at[0], w.bodies.y[i] - at.y - CAMP[k].at[1])).toBeLessThan(0.05);
    }
    w.seats.active[0] = 0;
    run(w, 2);
    expect(Array.from(w.inf!.campSlot).every((i) => i < 0)).toBe(true);
    w.seats.active[0] = 1; w.bodies.kind[0] = KIND.wizard;
    run(w, 2);
    expect(Array.from(w.inf!.campSlot).every((i) => i >= 0)).toBe(true);
  });
});

describe('one Life finishes one job', () => {
  it('a beam mends Bram', () => {
    const w = freed();
    put(w, 0, PATIENTS[OLD].spot[0] + 6, PATIENTS[OLD].spot[1]);
    cast(w, 0, BTN.force, spot(w, w.inf!.slot[OLD]), 0);
    expect(w.inf!.phase[OLD]).toBe(PT.safe);
    expect(w.inf!.taught[0] & TAUGHT.beam).toBeTruthy();
  });

  it.each([0, 1, 2])('a spring at one end of row %i mends all of it while you walk on', (r) => {
    const w = freed();
    run(w, T(4));
    expect(rowLit(w, r)).toBe(true);
    const ks = group(r), first = w.inf!.campSlot[ks[0]], [x, y] = spot(w, first), at = infirmaryWell(w.def)!;
    put(w, 0, x - at.x, y - at.y + 5);
    cast(w, 0, BTN.area, [x, y + 1], 0.6);
    put(w, 0, 0, 7);
    run(w, T(8));
    expect(phases(w, r)).toEqual(ks.map(() => CP.well));
    expect(w.inf!.taught[0] & TAUGHT.spring).toBeTruthy();
  });

  it('a ring mends the walking hurt, once they are round you, and you with them', () => {
    const w = freed();
    mendBram(w); mendAll(w, 0);
    put(w, 0, -15, 6);
    run(w, T(6));
    expect(phases(w, CROWD)).toEqual(group(CROWD).map(() => CP.round));
    for (const k of group(CROWD)) expect(Math.hypot(w.bodies.x[w.inf!.campSlot[k]] - w.bodies.x[0], w.bodies.y[w.inf!.campSlot[k]] - w.bodies.y[0])).toBeLessThan(3);
    w.bodies.hp[0] *= 0.8;
    const own = w.bodies.hp[0];
    cast(w, 0, BTN.weapon, undefined, 0.5);
    expect(phases(w, CROWD)).toEqual(group(CROWD).map(() => CP.well));
    expect(w.bodies.hp[0]).toBeGreaterThan(own);
    expect(w.inf!.taught[0] & TAUGHT.ring).toBeTruthy();
  });

  it('the palm at one of them is not the ring: the prompt stays and shows where the cursor goes, till the ring is cast', () => {
    const w = freed();
    mendBram(w); mendAll(w, 0);
    put(w, 0, -15, 6);
    run(w, T(6));
    const one = w.inf!.campSlot[group(CROWD)[0]];
    const [ox, oy] = spot(w, one), [mx, my] = spot(w, 0), far = 2.8 / Math.hypot(ox - mx, oy - my);
    cast(w, 0, BTN.weapon, [mx + (ox - mx) * far, my + (oy - my) * far], 0.5); // (aimed nearer than SHAPES.selfBurst it is the ring)
    expect(ringMissed(w, 0)).toBe(true);
    expect(w.inf!.taught[0] & TAUGHT.ring).toBeFalsy();
    expect(castHint(w, 0)).toBe('ring');
    cast(w, 0, BTN.weapon, undefined, 0.5);
    expect(w.inf!.taught[0] & TAUGHT.ring).toBeTruthy();
    expect(castHint(w, 0)).not.toBe('ring');
  });

  it('the walking hurt go round what is in their way', () => {
    const w = freed();
    mendBram(w); mendAll(w, 0);
    put(w, 0, -14.6, 3.3);   // a crate of bandages stands between
    run(w, T(8));
    for (const k of group(CROWD)) expect(Math.hypot(w.bodies.x[w.inf!.campSlot[k]] - w.bodies.x[0], w.bodies.y[w.inf!.campSlot[k]] - w.bodies.y[0])).toBeLessThan(3);
  });

  it('a spring finds a lit row by any of its beds, and nobody past its own circle anywhere else', () => {
    const w = freed();
    const ks = group(0), at = infirmaryWell(w.def)!, [bx, by] = CAMP[ks[0]].at, x = at.x + bx, y = at.y + by + 1;
    expect(springFinds(w, x, y, 2.2).length).toBeLessThan(ks.length);   // its line is still dark
    run(w, T(3));
    expect(springFinds(w, x, y, 2.2).sort()).toEqual(ks.map((k) => w.inf!.campSlot[k]).sort());
    expect(springFinds(w, x, y + 8, 2.2)).toEqual([]);
  });
});

describe('the crowd', () => {
  it('still come when one of them was mended where they sat, who gets up on their own', () => {
    const w = freed(), ks = group(CROWD), one = w.inf!.campSlot[ks[0]];
    w.bodies.hp[one] = w.bodies.maxHp[one];
    run(w, 2);
    expect(phases(w, CROWD)).toEqual([CP.well, CP.hurt, CP.hurt]);
    expect(w.inf!.campT[ks[0]]).toBeLessThan(0);
    mendAll(w, 0);
    run(w, T(1));
    expect(phases(w, CROWD)).toEqual([CP.well, CP.round, CP.round]);
  });

  it('never hold up the wizard they stand round, even one who cannot move aside', () => {
    const w = freed(), i = w.inf!.campSlot[group(CROWD)[0]], b = w.bodies, well = infirmaryWell(w.def)!;
    w.inf!.campPhase[group(CROWD)[0]] = CP.well;
    put(w, 0, -4, 14);
    for (let t = 0; t < 60; t++) {
      b.x[i] = well.x - 6; b.y[i] = well.y + 14; // as if wedged there
      step(w, [{ ...NO_INPUT, moveX: -127 }, ...NONE.slice(1)]);
    }
    expect(b.x[0]).toBeLessThan(well.x - 7);
  });
});

describe('what a wizard is shown', () => {
  it('each cast once, by the people who need it, and each wizard for themselves', () => {
    const w = freed(2);
    put(w, 0, -14, 4); put(w, 1, 4, 6);
    run(w, T(3));
    expect([castHint(w, 0), castHint(w, 1)]).toEqual(['beam', undefined]);
    mendBram(w); run(w, 1);
    put(w, 0, -26, 8);
    expect(castHint(w, 0)).toBe('spring');
    const i = w.inf!.campSlot[group(0)[1]];
    cast(w, 0, BTN.area, spot(w, i), 1);
    expect(castHint(w, 0)).toBeUndefined();
    run(w, T(7));
    // the crowd come to whoever began on the row
    run(w, T(2));
    expect(castHint(w, 0)).toBe('ring');
    cast(w, 0, BTN.weapon, undefined, 0.5);
    put(w, 0, -26, 10); put(w, 1, -26, 11);
    run(w, 1);
    expect([castHint(w, 0), castHint(w, 1)]).toEqual([undefined, 'spring']);   // the second row: one has done it, the other has not
  });

  it('the beam no longer once theirs is on him, and again if they let go too soon', () => {
    const w = freed(), I = w.inf!;
    put(w, 0, -12, 4);
    run(w, 1);
    expect(castHint(w, 0)).toBe('beam');
    I.heldT[OLD] = 20; I.by[OLD] = 0;
    expect(castHint(w, 0)).toBeUndefined();
    run(w, 30);
    expect(castHint(w, 0)).toBe('beam');
  });

  it('until a cast has done the job: a ring that clips two cots teaches no spring', () => {
    const w = freed(), I = w.inf!;
    for (const k of group(0).slice(0, 2)) w.events.push({ tick: 0, kind: 'heal', who: I.campSlot[k], src: 0, x: 0, y: 0, amount: 25 });
    lateCamp(w);
    expect(I.taught[0]).toBe(0);
    mendAll(w, 0); run(w, 1);
    expect(I.taught[0]).toBe(TAUGHT.spring);
  });

  it('never yourself while there is somebody at the well to spend the one Life on', () => {
    const w = freed();
    w.bodies.hp[0] = w.bodies.maxHp[0] * 0.3;
    put(w, 0, 0, 7);
    run(w, 1);
    expect(castHint(w, 0)).toBeUndefined();
    w.inf!.state[IS.road] = 1;
    put(w, 0, 70, 35);
    w.bodies.hp[0] = w.bodies.maxHp[0] * 0.3;
    expect(castHint(w, 0)).toBe('self');
    w.inf!.taught[0] |= TAUGHT.self;
    expect(castHint(w, 0)).toBeUndefined();
  });

  it('idle wizards are called to different groups, and nobody who is busy', () => {
    const w = freed(3);
    mendBram(w);
    run(w, T(CAMP_IS.idle) + 2);
    const at = [0, 1, 2].map((s) => campCall(w, s)!);
    expect(new Set(at.map((p) => p.join())).size).toBe(3);
    w.inf!.idleT[1] = 0;
    expect(campCall(w, 1)).toBeUndefined();
    expect(ROWS).toHaveLength(3);
  });
});

describe('the road\'s turn, and whoever is left', () => {
  it('comes once half the camp is well, or somebody heads east', () => {
    const half = freed();
    mendBram(half); mendAll(half, 0);
    run(half, 2);
    expect(half.inf!.care[0]).toBe(0);
    mendAll(half, 1);
    run(half, 3);
    expect(campWell(half) * 2).toBeGreaterThanOrEqual(CAMP_SIZE);
    expect(half.inf!.care[0]).toBe(1);
    const east = freed();
    run(east, 5);
    expect(east.inf!.care[0]).toBe(0);
    put(east, 0, 24, 29);
    run(east, 2);
    expect(east.inf!.care[0]).toBe(1);
  });

  it('nobody is lost: once the road up is open the well\'s light mends the rest, and blows only nudge them', () => {
    const w = freed(), b = w.bodies, i = w.inf!.campSlot[0];
    b.hp[i] = -20; b.kx[i] = 40;
    run(w, 2);
    expect(b.kind[i]).toBe(KIND.ally);
    expect(b.hp[i]).toBeGreaterThan(0);
    w.inf!.state[IS.road] = 1;
    run(w, T(CAMP_IS.wellMends));
    expect(campWell(w)).toBe(CAMP_SIZE);
    expect(w.party?.saved[OLD]).toBe(0);   // the light did it, not the party
  });

  it('a late joiner changes nothing, and a rollback gets the same world', () => {
    const w = freed(2);
    mendBram(w); mendAll(w, 0);
    run(w, T(2));
    const snap = snapshot(w), before = Array.from(w.inf!.campPhase);
    step(w, [NO_INPUT, NO_INPUT, quantize({ ...NO_INPUT, buttons: BTN.join }), NO_INPUT]);
    expect(w.seats.active[2]).toBe(1);
    expect(Array.from(w.inf!.campPhase)).toEqual(before);
    restore(w, snap);
    run(w, T(8));
    const end = hashWorld(w), other = freed(2);
    restore(other, snap);
    run(other, T(8));
    expect(hashWorld(other)).toBe(end);
  });

  it('is the same in the one world', () => {
    const w = freed(1, 'opening', 'infirmary-free');
    run(w, T(4));
    expect(Array.from(w.inf!.campSlot).every((i) => i >= 0)).toBe(true);
    expect(PATIENT.setOut).toBeGreaterThan(CAMP_IS.crowdLatest);
  });

  it('is mended though they were sinking, once nobody is near', () => {
    const w = freed(), k = PATIENTS.findIndex((p) => p.sinking);
    w.inf!.state[IS.free] = T(PATIENT.setOut);
    for (let t = 0; t < T(60) && w.inf!.phase[k] !== PT.down; t++) run(w, 1);
    expect(w.inf!.phase[k]).toBe(PT.down);
    const i = w.inf!.slot[k];
    w.inf!.state[IS.road] = 1;
    put(w, 0, w.bodies.x[i] - infirmaryWell(w.def)!.x + 4, w.bodies.y[i] - infirmaryWell(w.def)!.y);
    let hp = w.bodies.hp[i]; run(w, 30);
    expect(w.bodies.hp[i]).toBeCloseTo(hp);          // a wizard is there to do it
    put(w, 0, -30, 0); hp = w.inf!.health[k]; run(w, 30);
    expect(w.inf!.health[k]).toBeGreaterThan(hp);
  });

  it('is found well by a save picked up past them', () => {
    const w = createWorld(7, 1, { room: 'opening', checkpoint: 'infirmary' }), k = PATIENTS.findIndex((p) => p.sinking);
    w.party!.saved[k] = 1;
    const at = infirmaryWell(w.def)!; w.bodies.x[0] = at.x; w.bodies.y[0] = at.y + 8;
    run(w, 3);
    expect(CAMP.every((_, c) => w.inf!.campPhase[c] === CP.well)).toBe(true);
  });
});
