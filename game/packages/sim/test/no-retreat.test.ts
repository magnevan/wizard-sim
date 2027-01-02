/** Fights there is no walking away from: the villager goblins drag off (carried.ts), the dead who never run out while their necromancer stands (trip.ts, Crew.again binds), and those who take his wounds (Stop.warded). */
import { describe, expect, it } from 'vitest';
import { ARCH, EL, disruptEnemy, FIGHT_COINS, GATE, HAUL, HAUL_PHASE, KIND, MAX_SEATS, NO_INPUT, STOPS, STOP_PHASE, THORNS, WALL, bonds, gateNow, hashWorld, elementOf, haulPhase, lastStand, markerOf, moment, packHas, restore, sledgeNow, snapshot, step, stopPhase, stopsNow, thornPieces, thornsUp, tripMoves, wardedLine, type World } from '../src/index';
import { BRIDGED, GATED, RING, SLEDGE } from './no-retreat-rooms';
import { foes, room } from './trip-walk';

const still = (w: World, ticks: number, each = (): void => {}): void => { for (let t = 0; t < ticks; t++) { each(); do step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); while (moment(w)); } }; // (the world's own time: moments, moment.test.ts, pass within a tick)
const of = (w: World, id: string): number[] => foes(w).filter((i) => w.trip!.stop[i] === STOPS.findIndex((s) => s.id === id) + 1);
const stand = (w: World, x: number, y: number): void => { w.bodies.x[0] = x; w.bodies.y[0] = y; };
const whole = (w: World): void => { w.bodies.hp[0] = w.bodies.maxHp[0]; };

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
    expect(packHas(w, 'coin') - purse).toBe(0); // (they got away with somebody: that is no fight won)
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
    still(w, 60 * 10, () => fell(2)); // (those who come to help too; two are left, since a last one alone would give up)
    expect([haulPhase(w), of(w, 'carried').length]).toEqual([HAUL_PHASE.off, 2]);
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

describe('the necromancer in the village', () => {
  const met = (): { w: World; him: () => number } => {
    const w = room(1, undefined, 3, 'trip2'), mid = markerOf(w.def, 'besieged')!, him = (): number => of(w, 'besieged').find((i) => w.bodies.arch[i] === ARCH.necromancer) ?? -1;
    stand(w, mid.x - 40, mid.y); still(w, 2); stand(w, mid.x, mid.y + 7); still(w, 60 * 20, () => whole(w));
    return { w, him };
  };
  it('calls more each time, however many fall, and keeps his ground', () => {
    const { w, him } = met(), at = [w.bodies.x[him()], w.bodies.y[him()]];
    /** How many come in the s that follow, with all of the dead felled as they come. */
    const come = (secs: number): number => { const seen = new Set<number>(); let n = 0; still(w, secs * 60, () => { whole(w); for (const i of of(w, 'besieged')) if (w.bodies.arch[i] === ARCH.skeleton) { n++; w.bodies.hp[i] = 0; seen.add(i); } }); return n; };
    come(1);
    const first = come(18), later = come(18), last = (come(36), come(18));
    expect(later).toBeGreaterThan(first);
    expect(last).toBeGreaterThan(later);
    expect(stopsNow(w).find((s) => s.id === 'besieged')!.later).toBeGreaterThan(0);
    expect(Math.hypot(w.bodies.x[him()] - at[0], w.bodies.y[him()] - at[1])).toBeLessThan(3);
  });
  it('stops calling more once there is a crowd', () => {
    const { w } = met();
    let most = 0; still(w, 60 * 90, () => { whole(w); most = Math.max(most, of(w, 'besieged').length); });
    expect(most).toBeGreaterThan(14);
    expect(most).toBeLessThanOrEqual(19); // (18, and one for the wizard who is there)
  });
  it('takes all of the dead with him when he falls, and nobody more comes', () => {
    const { w, him } = met();
    expect(bonds(w).length).toBeGreaterThan(5);
    w.bodies.hp[him()] = 0; still(w, 3, () => whole(w));
    expect(of(w, 'besieged').filter((i) => w.bodies.arch[i] === ARCH.skeleton)).toEqual([]);
    expect(of(w, 'besieged').map((i) => w.bodies.arch[i])).toEqual([ARCH.deadKnight]); // (he stands by himself)
    for (const i of of(w, 'besieged')) w.bodies.hp[i] = 0;
    still(w, 60 * 12, () => whole(w));
    expect(of(w, 'besieged')).toEqual([]);
    expect(stopPhase(w, 'besieged')).toBe(STOP_PHASE.won);
  });
});

describe('the necromancer at the stones', () => {
  const dead = (w: World): number[] => bonds(w).map(([, j]) => j), fell = (w: World): void => { for (const i of of(w, 'barrow')) if (w.bodies.arch[i] !== ARCH.necromancer) w.bodies.hp[i] = 0; };
  const met = (): { w: World; him: () => number } => {
    const w = room(1, undefined, 3, 'trip2'), mid = markerOf(w.def, 'barrow')!, him = (): number => of(w, 'barrow').find((i) => w.bodies.arch[i] === ARCH.necromancer) ?? -1;
    stand(w, mid.x - 40, mid.y); still(w, 2); stand(w, mid.x, mid.y + 7); still(w, 60 * 14, () => whole(w));
    return { w, him };
  };
  /** All round him felled, and so many s of what follows. */
  const beaten = (w: World, secs: number): void => { fell(w); still(w, secs * 60, () => whole(w)); };
  it('has the nearest of the dead take his wounds, whatever hits him', () => {
    const { w, him } = met(), hp = w.bodies.hp[him()], n = dead(w).length;
    expect(n).toBeGreaterThan(8);
    w.bodies.hp[him()] -= 100; still(w, 2, () => whole(w));
    expect(w.bodies.hp[him()]).toBe(hp);
    expect(dead(w).length).toBe(n - 1);
    w.bodies.hp[him()] = -50; still(w, 2, () => whole(w));
    expect(w.bodies.hp[him()]).toBe(hp);
  });
  it('calls two knights once those are beaten, then everybody who fell in two lots, and then stands alone', () => {
    const { w, him } = met(), kinds = (): number[] => dead(w).map((i) => w.bodies.arch[i]).sort((p, q) => p - q);
    beaten(w, 3); expect(dead(w)).toEqual([]);
    still(w, 60 * 4, () => whole(w)); expect(kinds()).toEqual([ARCH.deadKnight, ARCH.deadKnight]);
    beaten(w, 7); expect(kinds()).toEqual(Array(8).fill(ARCH.skeleton));
    dead(w).slice(2).forEach((i) => { w.bodies.hp[i] = 0; }); still(w, 60, () => whole(w)); // (with two of them left the others come, a knight before them)
    expect(kinds()).toEqual([...Array(7).fill(ARCH.skeleton), ARCH.deadKnight]);
    beaten(w, 30); expect(dead(w)).toEqual([]); expect(wardedLine(w, [0])).toBeUndefined(); expect(him()).toBeGreaterThan(0);
    w.bodies.hp[him()] = 0; still(w, 3, () => whole(w));
    expect(stopPhase(w, 'barrow')).toBe(STOP_PHASE.won);
  });
  it('calls two knights, up to two more for a road that went well, and one for each friend', () => {
    for (const [party, size, n] of [[1, 0, 2], [1, 1, 3], [1, 3, 4], [1, -2, 2], [3, 0, 4]]) {
      const w = room(party, undefined, 3, 'trip2'), mid = markerOf(w.def, 'barrow')!, all = (x: number, y: number, secs: number): void => still(w, 60 * secs, () => { for (let q = 0; q < party; q++) { w.bodies.hp[q] = w.bodies.maxHp[q]; w.bodies.x[q] = x + q; w.bodies.y[q] = y; } });
      tripMoves.scale(w, 'barrow', size); all(mid.x - 40, mid.y, 1); all(mid.x, mid.y + 7, 14);
      fell(w); all(mid.x, mid.y + 7, 7);
      expect(dead(w).map((i) => w.bodies.arch[i])).toEqual(Array(n).fill(ARCH.deadKnight));
    }
  });
  it('mends his knights with a beam of Life, slowly, until Arcane touches him, and mends nobody in the other rounds', () => {
    const { w, him } = met(), mid = markerOf(w.def, 'barrow')!, b = w.bodies, side = (secs: number): void => still(w, 60 * secs, () => { whole(w); stand(w, mid.x + 8, mid.y + 1); });
    const own = elementOf(w, him()); expect(own).not.toBe(EL.life);
    beaten(w, 7); const [one, two] = dead(w), all = (): number => b.hp[one] + b.hp[two]; b.hp[one] = 100; b.hp[two] = 200;
    const begins = (): void => { for (let t = 0; t < 60 * 12 && !w.magic!.cast[him()]; t++) side(1 / 60); expect(w.magic!.cast[him()]).toBeGreaterThan(0); };
    begins(); side(5); expect(all()).toBeGreaterThan(340); expect(all()).toBeLessThan(390); // (whoever steps into it gets it)
    begins(); const was = all(); expect(wardedLine(w, [0])!.text).toMatch(/Hold still/);
    disruptEnemy(w, him(), 1); expect(w.magic!.cast[him()]).toBe(0); side(8); expect(all() - was).toBeLessThan(1); begins(); // (and he takes it up again)
    beaten(w, 7); expect(elementOf(w, him())).toBe(own); expect(w.magic!.cast[him()]).toBe(0);
  });
  it('leaves his place once he is alone, and casts Fire and Cold in turn, which hurt', () => {
    const { w, him } = met(); beaten(w, 7); beaten(w, 7); beaten(w, 2); beaten(w, 8);
    stand(w, markerOf(w.def, 'barrow')!.x - 16, markerOf(w.def, 'barrow')!.y + 4); const at = [w.bodies.x[him()], w.bodies.y[him()]], cast = new Set<number>(); let off = 0, hurt = 0;
    expect([dead(w), lastStand(w, him())]).toEqual([[], true]);
    still(w, 60 * 20, () => { if (w.magic!.cast[him()]) cast.add(elementOf(w, him())); hurt += w.bodies.maxHp[0] - w.bodies.hp[0]; whole(w); off = Math.max(off, Math.hypot(w.bodies.x[him()] - at[0], w.bodies.y[him()] - at[1])); });
    expect(cast).toEqual(new Set([EL.fire, EL.cold])); expect(off).toBeGreaterThan(1); expect(hurt).toBeGreaterThan(20);
  });
  it('begins anew without the spell he was at when everybody fell', () => {
    for (const el of [EL.fire, EL.cold]) { // (one of them is his own, which he keeps)
      const { w, him } = met(), m = w.magic!; beaten(w, 7); beaten(w, 7); beaten(w, 2); beaten(w, 3);
      expect(lastStand(w, him())).toBe(true); m.el[him()] = el;
      let t = 0; for (; t < 60 * 30 && lastStand(w, him()); t++) { m.cast[him()] = 30; if (t % 15 === 0 && !w.bodies.downed[0]) w.bodies.hp[0] = 0; still(w, 1); }
      expect(t).toBeLessThan(60 * 30); still(w, 2); expect(m.cast[him()], `element ${el}`).toBe(0);
    }
  });
  it('can be hurt between them, but only so far, and calls the next at once', () => {
    const { w, him } = met(), all = w.bodies.maxHp[him()];
    beaten(w, 1); w.bodies.hp[him()] -= 20; still(w, 30, () => whole(w));
    expect(w.bodies.hp[him()]).toBe(all - 20); expect(dead(w)).toEqual([]);
    w.bodies.hp[him()] = -10; still(w, 3, () => whole(w));
    expect(w.bodies.hp[him()]).toBeCloseTo(all * 0.8); expect(dead(w)).toHaveLength(2);
  });
  it('has them up again when everybody walks off, and not while somebody stays', () => {
    const { w } = met(), mid = markerOf(w.def, 'barrow')!; let left: number;
    beaten(w, 7); w.bodies.hp[dead(w)[0]] = 0; still(w, 60 * 12, () => whole(w));
    expect(left = dead(w).length).toBe(1);
    const away = (secs: number, chased: boolean): void => still(w, 60 * secs, () => { whole(w); stand(w, mid.x - 46, mid.y); if (chased) { w.bodies.x[dead(w)[0]] = mid.x - 40; w.bodies.y[dead(w)[0]] = mid.y; } });
    away(14, true); expect(dead(w).length).toBe(left); // (one of them is still after you)
    w.bodies.x[dead(w)[0]] = mid.x + 12; away(11, false); // (too far behind to catch up in that time)
    expect(dead(w).length).toBeGreaterThan(left);
  });
  it('is the whole round again once everybody has gone, with friends too: the wounded mend, and the last round comes back', () => {
    const w = room(4, undefined, 3, 'trip2'), mid = markerOf(w.def, 'barrow')!, all = (x: number, y: number, secs: number): void => still(w, 60 * secs, () => { for (let q = 0; q < 4; q++) { w.bodies.hp[q] = w.bodies.maxHp[q]; w.bodies.x[q] = x + q; w.bodies.y[q] = y; } });
    all(mid.x - 40, mid.y, 1); all(mid.x, mid.y + 7, 14);
    for (const second of [0, 10]) { // (the last round's second lot comes as the first falls: with the one left, and one for each friend)
      fell(w); all(mid.x, mid.y + 7, 7); const n = dead(w).length;
      expect(n).toBeGreaterThan(2);
      dead(w).slice(1).forEach((i) => { w.bodies.hp[i] = 0; }); w.bodies.hp[dead(w)[0]] = 5; w.bodies.x[dead(w)[0]] = mid.x; all(mid.x - 75, mid.y, 11);
      expect(dead(w)).toHaveLength(second || n); for (const i of dead(w)) expect(w.bodies.hp[i]).toBe(w.bodies.maxHp[i]);
    }
    fell(w); all(mid.x, mid.y + 7, 5); fell(w); all(mid.x, mid.y + 7, 20); expect(dead(w)).toEqual([]);
    all(mid.x - 90, mid.y, 11); expect(dead(w).length).toBeGreaterThan(8); // (he comes after you now, but slower than you walk)
  });
  it('can not be hurt before the graves open either, and is as strong the second time', () => {
    const w = room(1, undefined, 3, 'trip2'), mid = markerOf(w.def, 'barrow')!, him = (): number => of(w, 'barrow').find((i) => w.bodies.arch[i] === ARCH.necromancer)!;
    stand(w, mid.x - 40, mid.y); still(w, 2); stand(w, mid.x, mid.y + 7); still(w, 20, () => whole(w));
    const hp = w.bodies.maxHp[him()]; fell(w); w.bodies.hp[him()] = -80; still(w, 2, () => whole(w));
    expect(w.bodies.hp[him()]).toBe(hp);
    for (let q = 0; q < 3; q++) { stand(w, mid.x, mid.y + 7); still(w, 60, () => whole(w)); w.bodies.hp[0] = -500; still(w, 60 * 12); }
    expect(w.bodies.maxHp[him()] / hp).toBeGreaterThan(0.7);
  });
  it('plays on the same from a snapshot', () => {
    const { w } = met(); beaten(w, 2); const s = snapshot(w);
    still(w, 600); const once = hashWorld(w);
    restore(w, s); still(w, 600);
    expect(hashWorld(w)).toBe(once);
  });
});

describe('the ring of stones that closes', () => {
  const thorns = (w: World): number[] => [...w.walls.type].flatMap((t, k) => (t === WALL.rock && w.walls.owner[k] < 0 ? [k] : []));
  const inside = (): { w: World; mid: { x: number; y: number } } => { const w = room(1, undefined, 3, RING as never), mid = markerOf(w.def, 'stones')!; stand(w, mid.x - 40, mid.y); still(w, 2); stand(w, mid.x - 12, mid.y); still(w, 60, () => whole(w)); return { w, mid }; };
  it('stays open and empty until somebody walks to its middle, then the dead come up and it closes, last behind them', () => {
    const { w, mid } = inside();
    expect([of(w, 'stones').length, thorns(w).length, thornsUp(w), stopPhase(w, 'stones')]).toEqual([0, 0, false, STOP_PHASE.laid]);
    stand(w, mid.x - 6, mid.y); still(w, 20, () => whole(w));
    expect(of(w, 'stones').length).toBeGreaterThan(3);
    const first = thorns(w); expect(first.length).toBeGreaterThan(0);
    for (const k of first) expect(w.walls.x1[k]).toBeGreaterThan(mid.x); // (the far side)
    still(w, 60 * THORNS.closes + 10, () => whole(w));
    expect(thorns(w).length).toBe(thornPieces(w.def).length);
  });
  it('holds whoever runs or blinks at it, and a burnt gap grows again', () => {
    const { w, mid } = inside(); stand(w, mid.x - 6, mid.y); still(w, 60 * 5, () => whole(w));
    let far = 0;
    still(w, 60 * 6, () => { whole(w); for (const i of of(w, 'stones')) { w.bodies.x[i] = mid.x + 5; w.bodies.y[i] = mid.y; } w.bodies.x[0] -= 0.09; far = Math.max(far, mid.x - w.bodies.x[0]); });
    expect(far).toBeLessThan(22.5);
    const all = thorns(w).length, k = thorns(w)[0]; w.walls.type[k] = WALL.none; stand(w, mid.x, mid.y); still(w, 60, () => whole(w));
    expect(thorns(w).length).toBe(all - 1);
    still(w, 60 * THORNS.again, () => whole(w));
    expect(thorns(w).length).toBe(all);
  });
  it('opens if the last of the dead stand outside it, so nobody is shut in with nobody to fight', () => {
    const { w, mid } = inside(); stand(w, mid.x - 6, mid.y); still(w, 60 * 5, () => whole(w));
    let left = 0;
    for (let n = 0; n < 60 && thornsUp(w); n++) still(w, 60, () => { whole(w); const all = of(w, 'stones'); all.slice(1).forEach((i) => { w.bodies.hp[i] = 0; }); if (all.length) { w.bodies.x[all[0]] = mid.x + 26; w.bodies.y[all[0]] = mid.y; w.bodies.hp[all[0]] = 50; } left = all.length; });
    expect([thornsUp(w), thorns(w).length, left, stopPhase(w, 'stones')]).toEqual([false, 0, 1, STOP_PHASE.fight]);
  });
  it('has all of them come up inside, however many there are', () => {
    const { w, mid } = inside(); w.trip!.stops.fill(0); tripMoves.scale(w, 'stones', 3);
    stand(w, mid.x - 40, mid.y); still(w, 2); stand(w, mid.x - 6, mid.y);
    let out = 0;
    still(w, 60 * 12, () => { whole(w); stand(w, mid.x - 6, mid.y); out = Math.max(out, ...of(w, 'stones').map((i) => Math.hypot(w.bodies.x[i] - mid.x, w.bodies.y[i] - mid.y))); });
    expect(of(w, 'stones').length).toBeGreaterThan(8); expect(out).toBeLessThan(22);
  });
  it('withers once the dead are beaten, or once the party has fallen', () => {
    const { w, mid } = inside(); stand(w, mid.x - 6, mid.y); still(w, 60 * 5, () => whole(w));
    still(w, 60 * 60, () => { whole(w); for (const i of of(w, 'stones')) w.bodies.hp[i] = 0; });
    expect([stopPhase(w, 'stones'), thorns(w).length]).toEqual([STOP_PHASE.won, 0]);
    const again = inside(); stand(again.w, mid.x - 6, mid.y); still(again.w, 60 * 5, () => whole(again.w));
    for (let n = 0; n < 80 && thornsUp(again.w); n++) { if (!again.w.bodies.downed[0]) again.w.bodies.hp[0] = 0; still(again.w, 15); }
    expect([thornsUp(again.w), thorns(again.w).length, of(again.w, 'stones').length]).toEqual([false, 0, 0]);
    expect(Math.hypot(again.w.bodies.x[0] - mid.x, again.w.bodies.y[0] - mid.y)).toBeGreaterThan(22);
  });
});

describe('the gate that opens slowly', () => {
  const start = (): { w: World; m: { x: number; y: number } } => { const w = room(1, undefined, 3, GATED as never), m = markerOf(w.def, 'hold')!; stand(w, m.x - 25, m.y); still(w, 5); return { w, m }; };
  const kill = (w: World): void => { for (const i of of(w, 'hold')) w.bodies.hp[i] = 0; };
  const doors = (w: World): number => [...w.walls.type].filter((ty, k) => ty === WALL.rock && w.walls.owner[k] === -2).length;
  const holds = (w: World, m: { x: number; y: number }, secs: number): void => still(w, secs * 60, () => { whole(w); kill(w); stand(w, m.x, m.y + 2); });

  it('waits, shut and with nobody there, until a wizard goes up to its stone', () => {
    const { w, m } = start();
    still(w, 120, () => { whole(w); stand(w, m.x - 7, m.y); });
    expect([of(w, 'hold').length, doors(w), gateNow(w)!.lit, stopPhase(w, 'hold')]).toEqual([0, 1, 0, STOP_PHASE.laid]);
    still(w, 60, () => { whole(w); stand(w, m.x, m.y + 2); });
    expect(of(w, 'hold').length).toBeGreaterThan(2);
    expect(gateNow(w)!.lit).toBeGreaterThan(0);
  });
  it('loses its light faster than it won it when nobody stands there, and more keep coming until it is full', () => {
    const { w, m } = start(); holds(w, m, 12);
    const lit = gateNow(w)!.lit; let came = 0;
    expect(lit).toBeGreaterThan(0.3);
    still(w, 60 * 5, () => { whole(w); stand(w, m.x - 9, m.y); });
    expect(gateNow(w)!.lit).toBeCloseTo(lit - (4 * GATE.back) / GATE.secs, 1);
    still(w, 60 * 20, () => { whole(w); if (of(w, 'hold').length && w.clock[0] % 300 === 0) { came++; kill(w); } stand(w, m.x - 9, m.y); });
    expect(came).toBeGreaterThan(1); expect(gateNow(w)!.lit).toBe(0); expect(stopPhase(w, 'hold')).toBe(STOP_PHASE.fight);
  });
  it('opens once the light is full: nobody more comes, and the chest gives once', () => {
    const { w, m } = start(), purse = packHas(w, 'coin'), food = packHas(w, 'provisions'), c = markerOf(w.def, 'hold-chest')!;
    holds(w, m, GATE.secs - 2); expect([doors(w), gateNow(w)!.opened]).toEqual([1, -1]);
    holds(w, m, 4);
    expect([doors(w), stopPhase(w, 'hold'), packHas(w, 'coin') - purse]).toEqual([0, STOP_PHASE.won, FIGHT_COINS]);
    still(w, 60 * 12, () => { whole(w); stand(w, m.x, m.y + 2); }); expect(of(w, 'hold').length).toBe(0);
    still(w, 60, () => stand(w, c.x, c.y));
    expect([packHas(w, 'coin') - purse, packHas(w, 'provisions') - food]).toEqual([FIGHT_COINS + GATE.coins, GATE.provisions]);
  });
  it('keeps half its light when the party falls', () => {
    const { w, m } = start(); holds(w, m, 10);
    // (a wizard alone gets up again the first time)
    for (let n = 0; n < 80 && Math.hypot(w.bodies.x[0] - m.x, w.bodies.y[0] - m.y) < 15; n++) { if (!w.bodies.downed[0]) w.bodies.hp[0] = 0; still(w, 15); }
    still(w, 30, () => whole(w)); const left = gateNow(w)!;
    expect([left.held, left.opened, doors(w), of(w, 'hold').length]).toEqual([false, -1, 1, 0]);
    expect(left.lit).toBeGreaterThan(0.1); expect(left.lit).toBeLessThan((10 + 15) / GATE.secs / 2);
  });
  it('is won even if the party falls to those still there when it opens', () => {
    const { w, m } = start(), purse = packHas(w, 'coin'); holds(w, m, GATE.secs - 12);
    still(w, 60 * 13, () => { whole(w); stand(w, m.x, m.y + 2); });
    expect(gateNow(w)!.opened).toBeGreaterThan(0); expect(stopPhase(w, 'hold')).toBe(STOP_PHASE.fight);
    for (let n = 0; n < 80 && stopPhase(w, 'hold') === STOP_PHASE.fight; n++) { if (!w.bodies.downed[0]) w.bodies.hp[0] = 0; still(w, 15); }
    expect([stopPhase(w, 'hold'), packHas(w, 'coin') - purse, of(w, 'hold').length]).toEqual([STOP_PHASE.won, FIGHT_COINS, 0]);
  });
  it('keeps the light in a snapshot', () => {
    const { w, m } = start(); holds(w, m, 6); const s = snapshot(w), on = (): number => { holds(w, m, 5); return hashWorld(w); }, a = on(); restore(w, s); expect(on()).toBe(a);
  });
});

describe('the bridge with goblins at both ends', () => {
  const start = (): { w: World; m: { x: number; y: number } } => { const w = room(1, undefined, 3, BRIDGED as never), m = markerOf(w.def, 'bridge')!; stand(w, m.x - 25, m.y); still(w, 5); return { w, m }; };
  it('is empty until a wizard is halfway over, and then they come from both ends at once', () => {
    const { w, m } = start();
    still(w, 120, () => { whole(w); stand(w, m.x - 6, m.y); });
    expect([of(w, 'bridge').length, stopPhase(w, 'bridge')]).toEqual([0, STOP_PHASE.laid]);
    still(w, 2, () => { whole(w); stand(w, m.x, m.y); });
    const [a, b] = ['bridge-from-0', 'bridge-from-1'].map((id) => { const p = markerOf(w.def, id)!; return of(w, 'bridge').filter((i) => Math.hypot(w.bodies.x[i] - p.x, w.bodies.y[i] - p.y) < 5); });
    expect(a.length).toBe(b.length); expect(a.length).toBeGreaterThan(2);
    for (const end of [a, b]) expect(end.some((i) => w.bodies.arch[i] === ARCH.shieldbearer)).toBe(true);
  });
  it('is won only when both later groups have come and fallen as well', () => {
    const { w, m } = start(); let most = 0;
    still(w, 60 * 8, () => { whole(w); stand(w, m.x, m.y); for (const i of of(w, 'bridge')) w.bodies.hp[i] = 0; });
    expect(stopPhase(w, 'bridge')).toBe(STOP_PHASE.fight);
    still(w, 60 * 24, () => { whole(w); stand(w, m.x, m.y); most = Math.max(most, of(w, 'bridge').length); for (const i of of(w, 'bridge')) w.bodies.hp[i] = 0; });
    expect(most).toBeGreaterThan(1); expect(stopPhase(w, 'bridge')).toBe(STOP_PHASE.won);
  });
});
