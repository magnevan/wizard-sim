// The infirmary (infirmary.ts): its gates, the vine knots you cut with the blade, their thorns, and Life when the well is free.
import { describe, expect, it } from 'vitest';
import { BTN, CAMPAIGN, EL, KIND, MAX_BODIES, MAX_SEATS, N_EL, NO_INPUT, createWorld, markerOf, partyOf, quantize, runeMax, step, type PlayerInput, type World } from '../src';
import { INF, lineLit, vineGroups, vineLevels, wellFree } from '../src/infirmary';

const NONE: PlayerInput[] = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const run = (w: World, ticks: number) => { for (let i = 0; i < ticks; i++) step(w, NONE); };
const put = (w: World, i: number, id: string) => { const m = markerOf(w.def, id)!; w.bodies.x[i] = m.x; w.bodies.y[i] = m.y; w.bodies.vx[i] = w.bodies.vy[i] = 0; };
/** The knots standing, by group name. */
const knots = (w: World, group: string): number[] => {
  const g = vineGroups(w.def).indexOf(group) + 1, out: number[] = [];
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && w.inf!.tag[i] === g) out.push(i);
  return out;
};
/** Seat 0 stands just outside knot k (away from the well) and Strikes it with the bare staff, then waits out the recovery. */
function strike(w: World, k: number): void {
  const b = w.bodies, well = markerOf(w.def, 'well')!;
  const dx = b.x[k] - well.x, dy = b.y[k] - well.y, d = Math.hypot(dx, dy) || 1;
  b.x[0] = b.x[k] + (dx / d) * 0.95; b.y[0] = b.y[k] + (dy / d) * 0.95; b.vx[0] = b.vy[0] = 0;
  const inp = (buttons: number): PlayerInput[] => [quantize({ ...NO_INPUT, buttons, aimX: (b.x[k] - b.x[0]) * 32, aimY: (b.y[k] - b.y[0]) * 32 }), NO_INPUT, NO_INPUT, NO_INPUT];
  step(w, inp(0));
  step(w, inp(BTN.force));
  for (let t = 0; t < 45; t++) step(w, inp(0));
}

describe('the infirmary', () => {
  it('starts on the road in, going nowhere, with its well and its tiers', () => {
    const w = createWorld(7, 1, { room: 'infirmary' });
    run(w, 2);
    expect(w.mode.id).toBe('infirmary');
    expect(w.mode.leaveTo?.(w)).toBeUndefined(); // the start is clear of both gates
    expect(markerOf(w.def, 'well')).toBeDefined();
    expect(w.def.height).toBeDefined(); // written from its plan, with tiers
  });

  it('the main gate leads back to the courtyard, the east road on to the battery', () => {
    const w = createWorld(7, 1, { room: 'infirmary' });
    put(w, 0, 'gate-court');
    run(w, 1);
    expect(w.mode.leaveTo?.(w)).toEqual({ room: 'court', arrive: 'gate-battery' });
    put(w, 0, 'gate-battery');
    run(w, 1);
    expect(w.mode.leaveTo?.(w)).toEqual({ room: 'battery' });
  });

  it('you arrive with no runes; the well and five lines are choked with knots', () => {
    const w = createWorld(7, 1, { room: 'infirmary' });
    run(w, 2);
    for (let id = 1; id <= 9; id++) expect(runeMax(w, 0, id)).toBe(0);
    expect(vineGroups(w.def)).toEqual(expect.arrayContaining(['well', 'greenhouse', 'purifier', 'tents-nw', 'tents-ne', 'tents-e']));
    expect(knots(w, 'well')).toHaveLength(4);
    expect(knots(w, 'greenhouse')).toHaveLength(2);
    const lv = vineLevels(w);
    expect(lv['well']).toBe(1);
    expect(lv['glyph-greenhouse']).toBe(1);
    expect(wellFree(w)).toBe(false);
  });

  it('the blade cuts a knot, and its thorns scratch you', () => {
    const w = createWorld(7, 1, { room: 'infirmary' });
    run(w, 2);
    const k = knots(w, 'well')[0], hp0 = w.bodies.hp[0];
    strike(w, k);
    expect(w.bodies.hp[k]).toBeLessThan(INF.knotHp);
    expect(w.bodies.hp[0]).toBe(hp0 - INF.scratch);
    for (let n = 0; n < 6 && w.bodies.kind[k] === KIND.enemy; n++) strike(w, k);
    expect(knots(w, 'well')).toHaveLength(3);
    expect(vineLevels(w).well).toBeCloseTo(0.75);
  });

  it('the line knots bite harder than the well\'s', () => {
    const w = createWorld(7, 1, { room: 'infirmary' });
    run(w, 2);
    const hp0 = w.bodies.hp[0];
    strike(w, knots(w, 'greenhouse')[0]);
    expect(w.bodies.hp[0]).toBe(hp0 - INF.thorn);
  });

  it('freeing the well gives everyone Life, which the party carries on; a cleared line relights', () => {
    const w = createWorld(7, 2, { room: 'infirmary' });
    run(w, 2);
    for (const k of knots(w, 'well')) w.bodies.hp[k] = 0;
    run(w, 3);
    expect(wellFree(w)).toBe(true);
    expect(runeMax(w, 0, EL.life)).toBe(CAMPAIGN.life);
    for (const seat of [0, 1]) expect(w.seats.runes[seat * N_EL + EL.life - 1]).toBe(CAMPAIGN.life); // it spills into everyone here, full
    expect(partyOf(w)?.pools.life).toBe(CAMPAIGN.life);
    expect(lineLit(w, 'purifier')).toBe(false);
    for (const k of knots(w, 'purifier')) w.bodies.hp[k] = 0;
    run(w, 3);
    expect(lineLit(w, 'purifier')).toBe(true);
    expect(vineLevels(w)['glyph-purifier']).toBe(0);
  });

  it('starts part-way from its checkpoints: the well just freed, or every line cleared', () => {
    const free = createWorld(7, 1, { room: 'infirmary', checkpoint: 'free' });
    run(free, 2);
    expect(wellFree(free)).toBe(true);
    expect(runeMax(free, 0, EL.life)).toBe(CAMPAIGN.life);
    expect(knots(free, 'well')).toHaveLength(0);
    expect(knots(free, 'greenhouse')).toHaveLength(2);
    expect(free.mode.reached?.(free)).toBe('free');
    const lit = createWorld(7, 1, { room: 'infirmary', checkpoint: 'lit' });
    run(lit, 2);
    expect(vineGroups(lit.def).every((g) => g === 'well' || lineLit(lit, g))).toBe(true);
    expect(lit.mode.reached?.(lit)).toBe('lit');
    const start = createWorld(7, 1, { room: 'infirmary' });
    run(start, 2);
    expect(start.mode.reached?.(start)).toBe('start');
  });
});
