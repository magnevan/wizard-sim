/** Making camp in the wilds (night-camp.ts): asked for, agreed to, and set up wherever there is room. */
import { describe, expect, it } from 'vitest';
import { ARCH, BTN, CAMP_ACT, CAMP_NO, CAMP_PRESS, EL, hashWorld, HOUR, KIND, markerOf, MAX_SEATS, NIGHT, NIGHT_PHASE, NIGHT_SIDES, NIGHT_VISITOR, NO_INPUT, NS, campAsker, campNo, nightBed, nightFire, nightLookout, nightPhase, nightSide, nightStone, packHas, restore, runeMax, snapshot, step, stopFights, T, type PlayerInput, type Room, type World } from '../src';
import { wayTo } from '../src/nav';
import { foes as everybody, room as roomOf } from './trip-walk';

const ROADS: Room[] = ['trip', 'trip2', 'trip3', 'trip4', 'trip5', 'trip6'];
/** The night's visitors: the road's own are laid near the camp too. */
const foes = (w: World): number[] => everybody(w).filter((i) => w.trip!.stop[i] === NIGHT_VISITOR);
type Inputs = Partial<Record<number, Partial<PlayerInput>>>;
const go = (w: World, ticks: number, by: Inputs = {}): void => { for (let t = 0; t < ticks; t++) step(w, Array.from({ length: MAX_SEATS }, (_, s) => ({ ...NO_INPUT, aimX: 1, ...by[s] }))); };
const at = (w: World, id: string): { x: number; y: number } => (id === 'fire' ? nightFire(w)! : id === 'stone' ? nightStone(w) : id === 'lookout' ? nightLookout(w) : id.startsWith('bed') ? nightBed(w, +id.slice(-1)) : id.startsWith('side') ? nightSide(w, +id.slice(-1)) : markerOf(w.def, id)!);
const put = (w: World, s: number, id: string): void => { const m = at(w, id); w.bodies.x[s] = m.x; w.bodies.y[s] = m.y; };
/** Seat s walks up to a thing and uses it. */
const use = (w: World, s: number, id: string): void => { put(w, s, id); go(w, 2); go(w, 1, { [s]: { buttons: BTN.use } }); go(w, 1); };
const press = (w: World, s: number): void => go(w, 1, { [s]: { press0: CAMP_PRESS } });
/** A party standing together at a marker, or `off` u beside it, for long enough to know the ways round them. */
function stand(w: World, id: string, seats: number, dx = 0, dy = 0): void {
  const m = markerOf(w.def, id)!;
  for (let t = 0; t < T(0.5); t++) { for (let s = 0; s < seats; s++) { w.bodies.x[s] = m.x + dx + s * 1.5; w.bodies.y[s] = m.y + dy; } go(w, 1); }
}
const everybodyAgrees = (w: World, seats: number): void => { for (let s = 0; s < seats; s++) press(w, s); };
/** A camp just made, its party of `seats` at the beds, and the way in they will take set to `side`. */
function camp(seats = 2, side = 0, road: Room = 'trip4', seed = 3): World {
  const w = roomOf(seats, undefined, seed, road);
  stand(w, 'way-15', seats); if (campNo(w, 0)) stand(w, 'way-1', seats);
  everybodyAgrees(w, seats);
  expect(nightPhase(w)).toBe(NIGHT_PHASE.lit);
  for (let s = 0; s < seats; s++) put(w, s, `bed-${s}`);
  w.night!.state[NS.side] = side + 1;
  return w;
}
const sleep = (w: World, seats = 2): void => { for (let s = 0; s < seats; s++) if (w.night!.act[s] !== CAMP_ACT.watch) use(w, s, `bed-${s}`); go(w, T(1 + NIGHT.falls + NIGHT.black) + 2); };
const nearest = (w: World): number => { const f = at(w, 'fire'); return Math.min(...foes(w).map((i) => Math.hypot(w.bodies.x[i] - f.x, w.bodies.y[i] - f.y))); };
const kill = (w: World): void => { for (const i of foes(w)) w.bodies.hp[i] = 0; };

describe('asking for a camp', () => {
  it('sets it up where the one who asked stands, once everybody else has said yes', () => {
    const w = roomOf(3, undefined, 3, 'trip4'), food = packHas(w, 'provisions');
    stand(w, 'way-3', 3);
    press(w, 1);
    expect([campAsker(w), nightPhase(w)]).toEqual([1, NIGHT_PHASE.cold]);
    press(w, 0); go(w, 5);
    expect(nightPhase(w)).toBe(NIGHT_PHASE.cold);
    press(w, 2);
    expect([campAsker(w), nightPhase(w), packHas(w, 'provisions')]).toEqual([-1, NIGHT_PHASE.lit, food - 1]);
    const f = nightFire(w)!;
    expect(Math.hypot(f.x - w.bodies.x[1], f.y - w.bodies.y[1])).toBeLessThan(NIGHT.search + 1);
    expect(w.seats.queueLen[1]).toBe(0);
  });

  it('is off once it is taken back, or not agreed to in time, and is no question for somebody alone or for one who is away', () => {
    const w = roomOf(2, undefined, 3, 'trip4');
    stand(w, 'way-3', 2);
    press(w, 0); press(w, 0); press(w, 1);
    expect(campAsker(w)).toBe(1);
    go(w, T(NIGHT.asks) + 1);
    press(w, 0);
    expect([campAsker(w), nightPhase(w)]).toEqual([0, NIGHT_PHASE.cold]);
    go(w, T(NIGHT.asks) + 1);
    w.wilds!.idle[1] = T(NIGHT.absent); press(w, 0);
    expect(nightPhase(w)).toBe(NIGHT_PHASE.lit);
    const alone = roomOf(1, undefined, 3, 'trip4');
    stand(alone, 'way-3', 1); press(alone, 0);
    expect(nightPhase(alone)).toBe(NIGHT_PHASE.lit);
  });

  it('says why there can be none: houses, somebody about, no provisions, no room, or one that stands already', () => {
    const w = roomOf(1, undefined, 3, 'trip4'), why = (): number => { press(w, 0); return w.night!.state[NS.no]; };
    stand(w, 'way-3', 1);
    const e = MAX_SEATS + 40; w.bodies.kind[e] = KIND.enemy; w.bodies.arch[e] = ARCH.swarmer; w.bodies.hp[e] = 50; w.bodies.x[e] = w.bodies.x[0] + 20; w.bodies.y[e] = w.bodies.y[0];
    expect(why()).toBe(CAMP_NO.near);
    w.bodies.kind[e] = KIND.none;
    w.pack!.n.fill(0);
    expect(why()).toBe(CAMP_NO.food);
    stand(w, 'way-14', 1); w.pack!.n.fill(2);
    expect(why()).toBe(CAMP_NO.ground); // (a cut through rock)
    stand(w, 'village', 1); for (const i of everybody(w)) w.bodies.kind[i] = KIND.none;
    expect(why()).toBe(CAMP_NO.village);
    const c = camp(1); press(c, 0);
    expect(c.night!.state[NS.no]).toBe(CAMP_NO.camp);
  });

  for (const road of ROADS) it(`${road}: finds room on the road and well off it, and everything can be walked up to`, () => {
    let tried = 0, made = 0;
    for (let k = 1; k < 24; k += 2) for (const off of [0, 18]) {
      const w = roomOf(1, undefined, 3, road), b = w.bodies;
      stand(w, `way-${k}`, 1, 0, off);
      const no = campNo(w, 0);
      if (no !== CAMP_NO.yes && no !== CAMP_NO.ground) continue;
      tried++;
      if (no) continue;
      made++; press(w, 0);
      expect(nightPhase(w)).toBe(NIGHT_PHASE.lit);
      const from = [b.x[0], b.y[0]];
      for (const id of ['fire', 'stone', 'lookout', 'bed-0', 'bed-1', 'bed-2', 'bed-3', ...Array.from({ length: NIGHT_SIDES }, (_, n) => `side-${n}`)]) {
        const to = at(w, id);
        [b.x[0], b.y[0]] = from;
        for (let n = 0; n < 120; n++) { const [x, y] = wayTo(w, 0, to.x, to.y), dx = x - b.x[0], dy = y - b.y[0], d = Math.hypot(dx, dy); if (d < 0.05) break; b.x[0] += dx * Math.min(1, 0.5 / d); b.y[0] += dy * Math.min(1, 0.5 / d); }
        expect(Math.hypot(b.x[0] - to.x, b.y[0] - to.y), `${id} at way-${k}, ${off} off`).toBeLessThan(1);
      }
    }
    expect(tried).toBeGreaterThan(5);
    expect(made / tried).toBeGreaterThan(0.7);
  }, 60000);
});

describe('a camp for the night', () => {
  for (const road of ROADS) it(`${road}: everybody who comes can get to the party, whichever way they come`, () => {
    for (let side = 0; side < NIGHT_SIDES; side++) {
      const w = camp(4, side, road), b = w.bodies;
      use(w, 0, `side-${side}`); sleep(w, 4);
      const far = new Set(foes(w));
      expect(far.size).toBeGreaterThan(8);
      for (let t = 0; t < T(20) && far.size; t++) {
        for (let s = 0; s < 4; s++) { const m = nightBed(w, s); b.x[s] = m.x; b.y[s] = m.y; b.hp[s] = b.maxHp[s]; }
        go(w, 1);
        for (const i of far) if (b.kind[i] !== KIND.enemy || Math.hypot(b.x[i] - at(w, 'fire').x, b.y[i] - at(w, 'fire').y) < 13) far.delete(i);
      }
      expect([...far].map((i) => [b.arch[i], b.x[i], b.y[i]]), `way in ${side}`).toEqual([]);
    }
  }, 60000);

  it('takes provisions, and nothing happens until everybody lies down or keeps watch', () => {
    const w = camp();
    expect(nightPhase(w)).toBe(NIGHT_PHASE.lit);
    expect(packHas(w, 'provisions')).toBe(1);
    use(w, 0, 'bed-0'); go(w, T(20));
    expect(nightPhase(w)).toBe(NIGHT_PHASE.lit);
    go(w, 3, { 0: { moveX: 127 } });
    expect(w.night!.bed[0]).toBe(0);
    use(w, 0, 'lookout'); use(w, 1, 'bed-1'); go(w, T(1.5));
    expect(nightPhase(w)).toBe(NIGHT_PHASE.falls);
  });

  it('gives back what an evening’s change of mind frees, and one pot is one meal', () => {
    const w = camp();
    use(w, 0, 'fire');
    expect([w.night!.act[0], packHas(w, 'provisions')]).toEqual([CAMP_ACT.cook, 0]);
    use(w, 1, 'fire');
    expect(w.night!.act[1]).toBe(CAMP_ACT.none);
    use(w, 0, 'lookout');
    expect([w.night!.act[0], packHas(w, 'provisions')]).toEqual([CAMP_ACT.watch, 1]);
    const has = (): number[] => [packHas(w, 'bell'), packHas(w, 'snare')], start = has();
    use(w, 1, 'side-1'); use(w, 1, 'side-1');
    expect(has()).toEqual([start[0] - 1, start[1] - 1]);
    use(w, 1, 'side-1');
    expect(has()).toEqual(start);
  });

  it('keeps somebody lying down who still walks as they do, until they let go and walk off', () => {
    const w = camp(); put(w, 0, 'bed-0');
    go(w, 1, { 0: { moveX: 127, buttons: BTN.use } }); go(w, 20, { 0: { moveX: 127 } });
    expect(w.night!.bed[0]).toBe(1);
    go(w, 2); go(w, 3, { 0: { moveX: 127 } });
    expect(w.night!.bed[0]).toBe(0);
  });

  it('is as hard a night as the camp was left open', () => {
    const night = (set: (w: World) => void): World => { const w = camp(); set(w); sleep(w); expect(nightPhase(w)).toBe(NIGHT_PHASE.fight); return w; };
    const open = night(() => {}), wrong = night((w) => use(w, 0, 'side-2')), bell = night((w) => use(w, 0, 'side-0')), watch = night((w) => use(w, 0, 'lookout')), both = night((w) => { use(w, 0, 'side-0'); use(w, 0, 'side-0'); });
    expect(nearest(open)).toBeLessThan(nearest(wrong));
    expect(nearest(wrong)).toBeLessThan(nearest(bell));
    expect(open.seats.runes[EL.fire - 1]).toBeLessThan(bell.seats.runes[EL.fire - 1]);
    expect(foes(watch).length).toBeLessThan(foes(bell).length);
    expect(foes(both).filter((i) => both.bodies.root[i] > 0).length).toBe(NIGHT.holds);
    // (the others come in after the first)
    for (let t = 0; t < T(NIGHT.rest); t++) { watch.bodies.hp.fill(100, 0, 2); go(watch, 1); }
    expect(foes(watch).length).toBe(foes(bell).length);
  });

  it('is won, and a morning comes with a rune and a meal until you fall', () => {
    const w = camp(), b = w.bodies, had = runeMax(w, 0, EL.fire), whole = b.maxHp[0];
    use(w, 1, 'fire'); put(w, 0, 'stone');
    go(w, 1, { 0: { press0: EL.fire } }); go(w, 2);
    use(w, 0, 'stone');
    expect([w.night!.act[0], w.night!.el[0]]).toEqual([CAMP_ACT.attune, EL.fire]);
    sleep(w); go(w, 2);
    expect(runeMax(w, 0, EL.fire)).toBe(had + 1);
    expect(b.maxHp[0]).toBeCloseTo(whole * (1 + NIGHT.meal));
    expect(w.day!.pos[0]).toBe(HOUR.night);
    kill(w); go(w, T(NIGHT.calm + NIGHT.falls + NIGHT.black) + 5);
    expect(nightPhase(w)).toBe(NIGHT_PHASE.morning);
    expect(b.hp[0]).toBeCloseTo(whole * (1 + NIGHT.meal));
    expect(w.day!.pos[0]).toBeGreaterThanOrEqual(HOUR.sunrise);
    expect(runeMax(w, 0, EL.fire)).toBe(had + 1);
    b.hp[0] = 0; go(w, 3);
    expect(b.maxHp[0]).toBeCloseTo(whole);
  });

  it('lost, is the same evening again, from the same side, with fewer of them', () => {
    const w = camp(2, 1), b = w.bodies;
    use(w, 0, 'side-0'); sleep(w);
    const came = foes(w).length;
    for (let t = 0; t < T(5) && nightPhase(w) === NIGHT_PHASE.fight; t++) { b.hp[0] = b.hp[1] = Math.min(0, b.hp[0]); w.wilds!.falls.fill(3); go(w, 1); }
    expect(nightPhase(w)).toBe(NIGHT_PHASE.lit);
    expect(foes(w).length).toBe(0);
    expect([w.night!.set[0], w.night!.state[NS.side], b.downed[0]]).toEqual([1, 2, 0]);
    sleep(w);
    expect(foes(w).length).toBe(came - NIGHT.fewer);
  });

  it('is the same night again after a rollback', () => {
    const w = camp(2, 2);
    use(w, 0, 'side-1'); use(w, 0, 'bed-0'); use(w, 1, 'bed-1');
    const was = snapshot(w); go(w, T(8)); const h = hashWorld(w);
    expect(nightPhase(w)).toBe(NIGHT_PHASE.fight);
    restore(w, was); go(w, T(8));
    expect(hashWorld(w)).toBe(h);
  });

  it('is not held up by a fight left behind on the road, or by somebody past healing', () => {
    const w = camp(2);
    w.trip!.stops[0] = 2; // the first stop, far off, is still fighting
    expect(stopFights(w, 1)).toBe(true);
    w.bodies.downed[1] = 1; w.bodies.hp[1] = -100; w.wilds!.out[1] = 1;
    use(w, 0, 'bed-0'); go(w, T(1 + NIGHT.falls + NIGHT.black) + 2);
    expect(nightPhase(w)).toBe(NIGHT_PHASE.fight);
    expect(w.bodies.downed[1]).toBe(0);
  });

  it('has a cooked meal fill you up for the night', () => {
    const w = camp(1); use(w, 0, 'fire'); sleep(w, 1);
    expect(w.bodies.maxHp[0]).toBeCloseTo(100 * (1 + NIGHT.meal)); expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]);
  });

  it('sends whoever the road is about', () => {
    const kinds = (road: Room): Set<number> => { const w = camp(2, 0, road); sleep(w); return new Set(foes(w).map((i) => w.bodies.arch[i])); };
    expect(kinds('trip4').has(ARCH.swarmer)).toBe(true);
    expect(kinds('trip3').has(ARCH.cultist)).toBe(true);
    expect(roomOf(1, undefined, 3, 'trip4').bodies.kind.includes(KIND.wizard)).toBe(true);
  });

  it('is packed up once everybody has left it, and the next can be made, with a day of its own before it', () => {
    const w = camp(2), start = [packHas(w, 'bell'), packHas(w, 'snare')];
    use(w, 1, 'side-0'); use(w, 1, 'side-0');
    w.tired!.k.fill(0.7);
    sleep(w); kill(w); go(w, T(NIGHT.calm + NIGHT.falls + NIGHT.black) + 5);
    expect(nightPhase(w)).toBe(NIGHT_PHASE.morning);
    expect(w.tired!.k[0]).toBe(0); // (slept off)
    press(w, 0);
    expect(w.night!.state[NS.no]).toBe(CAMP_NO.slept);
    stand(w, 'way-19', 2);
    expect([nightPhase(w), nightFire(w)]).toEqual([NIGHT_PHASE.cold, undefined]);
    expect([packHas(w, 'bell'), packHas(w, 'snare')]).toEqual([start[0], start[1] - 1]); // (the snare that held somebody is done for)
    go(w, T(NIGHT.day) + 5);
    expect(w.day!.pos[0]).toBeGreaterThanOrEqual(HOUR.clear);
    expect(w.day!.pos[0]).toBeLessThan(HOUR.sunset);
    for (const i of everybody(w)) w.bodies.kind[i] = KIND.none;
    everybodyAgrees(w, 2);
    expect(nightPhase(w)).toBe(NIGHT_PHASE.lit);
    expect(w.night!.state[NS.side]).toBe(-1);
    // a friend who has dropped out keeps no camp up, and left before anybody slept, what was set comes along and the day goes on
    go(w, T(NIGHT.evening * 2));
    expect(w.day!.pos[0]).toBe(HOUR.dusk);
    use(w, 1, 'side-1');
    for (let t = 0; t < T(NIGHT.absent) + 2; t++) { const m = markerOf(w.def, 'way-3')!; w.bodies.x[0] = m.x; w.bodies.y[0] = m.y; go(w, 1, { 1: { aimX: 0 } }); }
    expect([nightPhase(w), packHas(w, 'bell')]).toEqual([NIGHT_PHASE.cold, start[0]]);
    go(w, T(25));
    expect(w.day!.pos[0]).toBeLessThan(HOUR.sunset);
  });
});
