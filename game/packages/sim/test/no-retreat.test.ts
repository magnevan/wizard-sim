/** Fights there is no walking away from: the villager goblins drag off (carried.ts), and the dead who never run out while their necromancer stands (trip.ts, Crew.again binds). */
import { describe, expect, it } from 'vitest';
import { ARCH, FIGHT_COINS, HAUL, HAUL_PHASE, KIND, MAX_SEATS, NO_INPUT, STOPS, STOP_PHASE, bonds, hashWorld, haulPhase, markerOf, packHas, registerRoom, restore, sledgeNow, snapshot, step, stopPhase, stopsNow, tripMoves, type World } from '../src/index';
import { foes, room } from './trip-walk';

const still = (w: World, ticks: number, each = (): void => {}): void => { for (let t = 0; t < ticks; t++) { each(); step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); } };
const of = (w: World, id: string): number[] => foes(w).filter((i) => w.trip!.stop[i] === STOPS.findIndex((s) => s.id === id) + 1);
const stand = (w: World, x: number, y: number): void => { w.bodies.x[0] = x; w.bodies.y[0] = y; };
const whole = (w: World): void => { w.bodies.hp[0] = w.bodies.maxHp[0]; };

/** The first prepared road with the stop laid on it: at `way-4`, dragged along to `way-5` and `way-6`, or back to `way-3` and `way-2`. (Only dealt wide lands have it.) */
const SLEDGE = 'trip-carried';
{
  const def = room(1).def, way = (n: number) => markerOf(def, `way-${n}`)!, mid = way(4), marks = [{ ...mid, id: 'carried' }, { ...way(3), id: 'before-carried' }, { ...way(5), id: 'behind-carried' }];
  for (let n = 0; n < 7; n++) marks.push({ ...mid, id: `carried-${n}`, x: mid.x + 2 + (n >> 1), y: mid.y + (n % 2 ? 1.5 : -1.5) });
  [-1, 1].forEach((q, side) => { for (let n = 0; n < 8; n++) { const u = (n + 1) / 4, a = way(4 + q * Math.floor(u)), b = way(4 + q * Math.min(2, Math.floor(u) + 1)), k = u % 1; marks.push({ ...mid, id: `haul-${side}-${n}`, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }); } });
  registerRoom(SLEDGE, { ...def, id: SLEDGE, markers: [...def.markers.filter((m) => !/^(cutters|camp|trap|fire|town|village)$/.test(m.id)), ...marks] });
}
const taken = (): World => { const w = room(1, undefined, 3, SLEDGE as never), m = markerOf(w.def, 'carried')!; stand(w, m.x - 30, m.y); still(w, 2); stand(w, m.x - 9, m.y); still(w, 30, () => whole(w)); return w; };

describe('the villager carried off', () => {
  it('is dragged away from the wizard as soon as they are noticed, and gone for good if nobody follows', () => {
    const w = taken(), from = sledgeNow(w)!, who = from.who, purse = packHas(w, 'coin');
    expect(haulPhase(w)).toBe(HAUL_PHASE.off);
    still(w, 60 * 8, () => { whole(w); stand(w, markerOf(w.def, 'carried')!.x - 9, markerOf(w.def, 'carried')!.y); });
    const now = sledgeNow(w)!;
    expect(Math.hypot(now.x - from.x, now.y - from.y)).toBeGreaterThan(10);
    expect(Math.hypot(now.x - w.bodies.x[0], now.y - w.bodies.y[0])).toBeGreaterThan(15);
    expect([w.bodies.x[who], w.bodies.y[who]]).toEqual([now.x, now.y]);
    still(w, 60 * 25, () => { whole(w); stand(w, markerOf(w.def, 'carried')!.x - 9, markerOf(w.def, 'carried')!.y); });
    expect(haulPhase(w)).toBe(HAUL_PHASE.gone);
    expect(w.bodies.kind[who]).toBe(KIND.none);
    for (const i of of(w, 'carried')) w.bodies.hp[i] = 0;
    still(w, 400, () => { whole(w); for (const i of of(w, 'carried')) w.bodies.hp[i] = 0; });
    expect(stopPhase(w, 'carried')).toBe(STOP_PHASE.won);
    expect(packHas(w, 'coin') - purse).toBe(FIGHT_COINS);
  });

  it('lies still when the goblin with the rope falls, until the next one has run up and taken it', () => {
    const w = taken();
    still(w, 60 * 3, () => whole(w));
    const by = sledgeNow(w)!.by;
    expect(by).toBeGreaterThanOrEqual(MAX_SEATS);
    w.bodies.hp[by] = 0; still(w, 2, () => whole(w));
    const { x, y } = sledgeNow(w)!;
    still(w, Math.floor(60 * HAUL.lies) - 4, () => whole(w));
    expect([sledgeNow(w)!.x, sledgeNow(w)!.y, sledgeNow(w)!.by]).toEqual([x, y, -1]);
    let next = -1;
    still(w, 60 * 14, () => { whole(w); if (next < 0) next = sledgeNow(w)?.by ?? -1; });
    expect(next).toBeGreaterThanOrEqual(MAX_SEATS);
    expect(next).not.toBe(by);
  });

  it('is free with all of them beaten, and gives the party something', () => {
    const w = taken(), who = sledgeNow(w)!.who, purse = packHas(w, 'coin'), food = packHas(w, 'provisions');
    still(w, 60 * 10, () => { whole(w); for (const i of of(w, 'carried')) w.bodies.hp[i] = 0; });
    expect(haulPhase(w)).toBe(HAUL_PHASE.free);
    expect(stopPhase(w, 'carried')).toBe(STOP_PHASE.won);
    expect([w.bodies.kind[who], w.bodies.down[who]]).toEqual([KIND.ally, 0]);
    expect([packHas(w, 'coin') - purse, packHas(w, 'provisions') - food]).toEqual([FIGHT_COINS + HAUL.coins, HAUL.provisions]);
  });

  it('lies where it began once the party has fallen, and again when a game master lays the stop anew', () => {
    const w = taken(), mid = markerOf(w.def, 'carried')!;
    still(w, 60 * 3, () => whole(w));
    for (let n = 0; n < 60 && haulPhase(w) !== HAUL_PHASE.tied; n++) { if (!w.bodies.downed[0]) w.bodies.hp[0] = 0; still(w, 15); } // (alone, the first fall isn't the last)
    expect([haulPhase(w), sledgeNow(w)!.x, sledgeNow(w)!.y]).toEqual([HAUL_PHASE.tied, mid.x, mid.y]);
    expect(stopPhase(w, 'carried')).toBe(STOP_PHASE.laid);
    stand(w, mid.x - 60, mid.y); still(w, 2, () => whole(w));
    expect(tripMoves.reset(w, 'carried')).toBe(true);
    expect([haulPhase(w), w.bodies.kind.filter((k) => k === KIND.ally).length]).toEqual([HAUL_PHASE.none, 0]);
  });

  it('is free, not gone, when the last of them falls while every wizard is far off', () => {
    const w = taken(), fell = (but: number): void => { whole(w); for (const i of of(w, 'carried').slice(but)) w.bodies.hp[i] = 0; };
    still(w, 60 * 10, () => fell(1)); // (those who come to help too)
    expect([haulPhase(w), of(w, 'carried').length]).toEqual([HAUL_PHASE.off, 1]);
    for (const i of of(w, 'carried')) w.bodies.hp[i] = 0;
    stand(w, markerOf(w.def, 'carried')!.x - 60, markerOf(w.def, 'carried')!.y);
    still(w, 120, () => fell(0));
    expect(haulPhase(w)).toBe(HAUL_PHASE.free);
  });

  it('goes on past the end of its way only with no wizard near: with one there they stand and fight', () => {
    const w = taken(), beside = (): void => { whole(w); const s = sledgeNow(w); if (s) stand(w, s.x - 6, s.y); };
    still(w, 60 * 40, beside);
    expect(haulPhase(w)).toBe(HAUL_PHASE.off);
    const { x, y } = sledgeNow(w)!;
    still(w, 60 * 3, beside);
    expect(Math.hypot(sledgeNow(w)!.x - x, sledgeNow(w)!.y - y)).toBeLessThan(0.5);
    stand(w, x - HAUL.slips - 6, y); still(w, 5, () => whole(w));
    expect(haulPhase(w)).toBe(HAUL_PHASE.gone);
  });

  it('is taken back to where it began when the party falls at the far end, with the villager unhurt', () => {
    const w = taken(), beside = (): void => { const s = sledgeNow(w); if (s && !w.bodies.downed[0]) stand(w, s.x - 5, s.y); };
    still(w, 60 * 30, () => { whole(w); beside(); });
    const far = sledgeNow(w)!.x;
    for (let n = 0; n < 60 && sledgeNow(w)!.x === far; n++) { if (!w.bodies.downed[0]) w.bodies.hp[0] = 0; still(w, 15); }
    const s = sledgeNow(w)!, mid = markerOf(w.def, 'carried')!;
    expect([s.x, s.y, w.bodies.hp[s.who]]).toEqual([mid.x, mid.y, w.bodies.maxHp[s.who]]);
  });

  it('plays on the same from a snapshot, as a rollback needs', () => {
    const w = taken(), s = snapshot(w);
    still(w, 300); const once = hashWorld(w);
    restore(w, s); still(w, 300);
    expect(hashWorld(w)).toBe(once);
  });
});

describe('the necromancer at the stones', () => {
  const met = (): { w: World; him: () => number } => {
    const w = room(1, undefined, 3, 'trip2'), mid = markerOf(w.def, 'barrow')!, him = (): number => of(w, 'barrow').find((i) => w.bodies.arch[i] === ARCH.necromancer) ?? -1;
    stand(w, mid.x - 40, mid.y); still(w, 2); stand(w, mid.x, mid.y + 7); still(w, 60 * 10, () => whole(w));
    return { w, him };
  };
  it('calls more each time, however many fall, and keeps his ground', () => {
    const { w, him } = met(), at = [w.bodies.x[him()], w.bodies.y[him()]];
    /** How many come in the s that follow, with all of the dead felled as they come. */
    const come = (secs: number): number => { const seen = new Set<number>(); let n = 0; still(w, secs * 60, () => { whole(w); for (const i of of(w, 'barrow')) if (w.bodies.arch[i] === ARCH.skeleton) { n++; w.bodies.hp[i] = 0; seen.add(i); } }); return n; };
    come(1);
    const first = come(18), later = come(18), last = (come(36), come(18));
    expect(later).toBeGreaterThan(first);
    expect(last).toBeGreaterThan(later);
    expect(stopsNow(w).find((s) => s.id === 'barrow')!.later).toBeGreaterThan(0);
    expect(Math.hypot(w.bodies.x[him()] - at[0], w.bodies.y[him()] - at[1])).toBeLessThan(3);
  });
  it('stops calling more once there is a crowd', () => {
    const { w } = met();
    let most = 0; still(w, 60 * 90, () => { whole(w); most = Math.max(most, of(w, 'barrow').length); });
    expect(most).toBeGreaterThan(14);
    expect(most).toBeLessThanOrEqual(19); // (18, and one for the wizard who is there)
  });
  it('takes all of the dead with him when he falls, and nobody more comes', () => {
    const { w, him } = met();
    expect(bonds(w).length).toBeGreaterThan(5);
    w.bodies.hp[him()] = 0; still(w, 3, () => whole(w));
    expect(of(w, 'barrow').filter((i) => w.bodies.arch[i] === ARCH.skeleton)).toEqual([]);
    still(w, 60 * 12, () => whole(w));
    expect(of(w, 'barrow')).toEqual([]);
    expect(stopPhase(w, 'barrow')).toBe(STOP_PHASE.won);
  });
});
