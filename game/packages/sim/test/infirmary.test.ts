// The infirmary (infirmary.ts): its gates, the vine knots you cut with the blade, their thorns, and Life when the well is free.
import { describe, expect, it } from 'vitest';
import { BTN, CAMPAIGN, EL, KIND, MAX_BODIES, MAX_SEATS, N_EL, NO_INPUT, T, createWorld, markerOf, newParty, partyOf, quantize, runeMax, step, type PlayerInput, type World } from '../src';
import { remaining } from '../src/encounter';
import { INF, IS, infirmaryWell, knotHint, lineLit, vineGroups, vineLevels, vineSceneId, wellFree, wellKnots } from '../src/infirmary';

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
  const b = w.bodies, well = infirmaryWell(w.def)!;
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
    expect(knots(w, 'tents-nw')).toHaveLength(1);
    expect(knots(w, 'greenhouse')).toHaveLength(0); // it relights by itself
    const lv = vineLevels(w);
    expect(lv['well']).toBe(1);
    expect(lv['glyph-greenhouse']).toBe(1);
    expect(wellFree(w)).toBe(false);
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
    expect(lineLit(w, 'tents-ne')).toBe(false);
    for (const k of knots(w, 'tents-ne')) w.bodies.hp[k] = 0;
    run(w, 3);
    expect(lineLit(w, 'tents-ne')).toBe(true);
    expect(vineLevels(w)['glyph-tents-ne']).toBe(0);
  });

  it('starts part-way from its checkpoints: the well just freed, or every line cleared', () => {
    const free = createWorld(7, 1, { room: 'infirmary', checkpoint: 'free' });
    run(free, 2);
    expect(wellFree(free)).toBe(true);
    expect(runeMax(free, 0, EL.life)).toBe(CAMPAIGN.life);
    expect(knots(free, 'well')).toHaveLength(0);
    expect(knots(free, 'tents-ne')).toHaveLength(1);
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

/** The two places the lesson runs: its own room, and the opening's one world, where the party walks up to it. */
const ROOMS_WITH_IT = [
  ['its own room', (players: number) => createWorld(7, players, { room: 'infirmary' })],
  ['the opening', (players: number) => createWorld(7, players, { room: 'opening', checkpoint: 'infirmary' })],
] as const;

describe.each(ROOMS_WITH_IT)('cutting the vines, in %s', (_, make) => {
  it('every knot of the well stands on the camera\'s side of it', () => {
    const w = make(1), well = infirmaryWell(w.def)!;
    expect(wellKnots(w).map((k) => k.left)).toEqual([1, 1, 1, 1]);
    for (const k of wellKnots(w)) expect(k.y - well.y).toBeGreaterThan(2);
  });

  it('a thick arm of the vines falls with its own knot, while the well still holds', () => {
    const w = make(1), arm = vineSceneId(w.def, 'greenhouse'), other = vineSceneId(w.def, 'tents-e');
    run(w, 2);
    const at = wellKnots(w)[2], k = knots(w, 'well').find((i) => w.bodies.x[i] === at.x)!;
    w.bodies.hp[k] = INF.knotHp / 2;
    expect(vineLevels(w)[arm]).toBe(0.5);
    w.bodies.hp[k] = 0;
    run(w, 2);
    expect([vineLevels(w)[arm], vineLevels(w)[other], lineLit(w, 'greenhouse')]).toEqual([0, 1, false]);
  });

  it('after a while without a blow each wizard at the well is shown the nearest knot left, until one lands', () => {
    const w = make(1), b = w.bodies, well = infirmaryWell(w.def)!;
    run(w, 2);
    b.x[0] = well.x - 8; b.y[0] = well.y + 4;
    run(w, T(INF.hint) - 5);
    expect(knotHint(w, 0)).toBeUndefined();
    run(w, 10);
    expect(knotHint(w, 0)).toMatchObject({ x: wellKnots(w)[2].x });
    const k = knots(w, 'well').find((i) => b.x[i] === wellKnots(w)[2].x)!;
    b.hp[k] = 0;
    run(w, 1);
    expect(knotHint(w, 0)).toMatchObject({ x: wellKnots(w)[1].x }); // that one is gone: the next nearest
    strike(w, knots(w, 'well')[0]);
    expect(knotHint(w, 0)).toBeUndefined();
    b.x[0] = well.x; b.y[0] = well.y + INF.hintNear + 5;
    run(w, T(INF.hint) + 5);
    expect(knotHint(w, 0)).toBeUndefined(); // gone off: the clock waits
  });

  it('the blade cuts a knot, and its thorns scratch you', () => {
    const w = make(1);
    run(w, 2);
    const k = knots(w, 'well')[0], hp0 = w.bodies.hp[0];
    strike(w, k);
    expect(w.bodies.hp[k]).toBeLessThan(INF.knotHp);
    expect(w.bodies.hp[0]).toBe(hp0 - INF.scratch);
    for (let n = 0; n < 6 && w.bodies.kind[k] === KIND.enemy; n++) strike(w, k);
    expect(knots(w, 'well')).toHaveLength(3);
    expect(vineLevels(w)[vineSceneId(w.def, 'well')]).toBeCloseTo(0.75);
  });

  it('a line knot costs what the well\'s do until there is Life to heal it, then more', () => {
    const early = make(1);
    run(early, 2);
    const whole = early.bodies.hp[0];
    strike(early, knots(early, 'tents-ne')[0]);
    expect(early.bodies.hp[0]).toBe(whole - INF.scratch);
    const w = make(1);
    run(w, 2);
    w.inf!.state[IS.life] = 1;
    const hp0 = w.bodies.hp[0];
    strike(w, knots(w, 'tents-ne')[0]);
    expect(w.bodies.hp[0]).toBe(hp0 - INF.thorn);
  });

  it('the well\'s last knot brings Life to everyone, and a cleared line relights', () => {
    const w = make(2);
    run(w, 2);
    expect(vineGroups(w.def)).toEqual(expect.arrayContaining(['well', 'greenhouse', 'purifier', 'tents-nw', 'tents-ne', 'tents-e']));
    expect(knots(w, 'well')).toHaveLength(4);
    for (const k of knots(w, 'well')) w.bodies.hp[k] = 0;
    run(w, 3);
    expect(wellFree(w)).toBe(true);
    for (const seat of [0, 1]) expect(w.seats.runes[seat * N_EL + EL.life - 1]).toBe(runeMax(w, seat, EL.life));
    expect(lineLit(w, 'tents-ne')).toBe(false);
    for (const k of knots(w, 'tents-ne')) w.bodies.hp[k] = 0;
    run(w, 3);
    expect(lineLit(w, 'tents-ne')).toBe(true);
    expect(vineLevels(w)[vineSceneId(w.def, 'tents-ne')]).toBe(0);
  });
});

describe('the lines with no knots', () => {
  it('relight by themselves once the well is free, one after another, and the tents\' two wait for you', () => {
    const w = createWorld(7, 1, { room: 'infirmary', checkpoint: 'free' }), at: Record<string, number> = {};
    for (let t = 0; t < T(20); t++) { run(w, 1); for (const g of vineGroups(w.def)) if (g !== 'well' && lineLit(w, g)) at[g] ??= t; }
    expect(Object.keys(at).sort()).toEqual(['greenhouse', 'purifier', 'tents-e']);
    const times = Object.values(at).sort((a, b) => a - b);
    expect(times[1] - times[0]).toBe(T(INF.relight.gap));
    expect(times[2] - times[1]).toBe(T(INF.relight.gap));
  });
});

describe('the infirmary in the opening', () => {
  it('lays no knots, and frees nothing, until someone comes near the well', () => {
    const w = createWorld(7, 1, { room: 'opening' });
    run(w, 5);
    expect(knots(w, 'well')).toHaveLength(0);
    expect(wellFree(w)).toBe(false);
    expect(vineLevels(w)['infirmary.well']).toBe(1);
    put(w, 0, 'infirmary--start-0');
    run(w, 1);
    expect(knots(w, 'well')).toHaveLength(4);
    expect(wellFree(w)).toBe(false);
  });

  it('freeing the well grants a party Life', () => {
    const w = createWorld(7, 1, { room: 'opening', checkpoint: 'infirmary' });
    w.party = newParty();
    run(w, 2);
    for (const k of knots(w, 'well')) w.bodies.hp[k] = 0;
    run(w, 3);
    expect(partyOf(w)?.pools.life).toBe(CAMPAIGN.life);
  });

  it('starts from its checkpoints: the well just freed, or every line cleared', () => {
    const free = createWorld(7, 1, { room: 'opening', checkpoint: 'infirmary-free' });
    run(free, 2);
    expect(wellFree(free)).toBe(true);
    expect(knots(free, 'well')).toHaveLength(0);
    expect(knots(free, 'tents-ne')).toHaveLength(1);
    const lit = createWorld(7, 1, { room: 'opening', checkpoint: 'infirmary-lit' });
    run(lit, 2);
    expect(vineGroups(lit.def).every((g) => g === 'well' || lineLit(lit, g))).toBe(true);
    const m = markerOf(lit.def, 'infirmary--start-0')!;
    expect([lit.bodies.x[0], lit.bodies.y[0]]).toEqual([m.x, m.y]);
  });

  it("vines left uncut don't hold up the battery's fight", () => {
    const w = createWorld(7, 1, { room: 'opening', checkpoint: 'infirmary-free' });
    run(w, 2);
    expect(knots(w, 'tents-ne')).toHaveLength(1);
    expect(remaining(w)).toBe(0);
  });

  it('thorns down nobody there, even with a fight begun', () => {
    const w = createWorld(7, 1, { room: 'opening', checkpoint: 'infirmary' });
    run(w, 2);
    w.enc.state[0] = 1;
    w.bodies.hp[0] = 0;
    run(w, 1);
    expect(w.bodies.downed[0]).toBe(0);
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]);
  });
});
