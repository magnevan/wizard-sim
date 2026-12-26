/** Making camp for the night (night-camp.ts), in the clearing of the roads that have one. */
import { describe, expect, it } from 'vitest';
import { ARCH, BTN, CAMP_ACT, EL, hashWorld, HOUR, KIND, markerOf, MAX_SEATS, NIGHT, NIGHT_PHASE, NIGHT_SIDES, NIGHT_VISITOR, NO_INPUT, NS, nightPhase, packHas, restore, runeMax, snapshot, step, stopFights, T, type PlayerInput, type Room, type World } from '../src';
import { wayTo } from '../src/nav';
import { foes as everybody, room as roomOf } from './trip-walk';

const ROADS: Room[] = ['trip2', 'trip3', 'trip4', 'trip5', 'trip6'];
/** The night's visitors: the road's own are laid near the camp too. */
const foes = (w: World): number[] => everybody(w).filter((i) => w.trip!.stop[i] === NIGHT_VISITOR);
type Inputs = Partial<Record<number, Partial<PlayerInput>>>;
const go = (w: World, ticks: number, by: Inputs = {}): void => { for (let t = 0; t < ticks; t++) step(w, Array.from({ length: MAX_SEATS }, (_, s) => ({ ...NO_INPUT, aimX: 1, ...by[s] }))); };
const at = (w: World, id: string): { x: number; y: number } => markerOf(w.def, id)!;
const put = (w: World, s: number, id: string): void => { const m = at(w, id); w.bodies.x[s] = m.x; w.bodies.y[s] = m.y; };
/** Seat s walks up to a thing and uses it. */
const use = (w: World, s: number, id: string): void => { put(w, s, id); go(w, 2); go(w, 1, { [s]: { buttons: BTN.use } }); go(w, 1); };
/** A lit camp, its party of `seats` at the fire, and the way in they will take set to `side`. */
function camp(seats = 2, side = 0, road: Room = 'trip4', seed = 3): World {
  const w = roomOf(seats, undefined, seed, road);
  for (let s = 0; s < seats; s++) put(w, s, `night-bed-${s}`);
  use(w, 0, 'night-fire');
  w.night!.state[NS.side] = side + 1;
  return w;
}
const sleep = (w: World, seats = 2): void => { for (let s = 0; s < seats; s++) if (w.night!.act[s] !== CAMP_ACT.watch) use(w, s, `night-bed-${s}`); go(w, T(1 + NIGHT.falls + NIGHT.black) + 2); };
const nearest = (w: World): number => { const f = at(w, 'night-fire'); return Math.min(...foes(w).map((i) => Math.hypot(w.bodies.x[i] - f.x, w.bodies.y[i] - f.y))); };
const kill = (w: World): void => { for (const i of foes(w)) w.bodies.hp[i] = 0; };

describe('a camp for the night', () => {
  for (const road of ROADS) it(`${road}: everything at the camp can be walked up to from its path`, () => {
    const w = roomOf(1, undefined, 3, road), b = w.bodies;
    for (const id of ['fire', 'stone', 'lookout', 'bed-0', 'bed-1', 'bed-2', 'bed-3', ...Array.from({ length: NIGHT_SIDES }, (_, k) => `side-${k}`)]) {
      const from = at(w, 'night-from'), spot = at(w, `night-${id}`), to = id === 'fire' ? { x: spot.x, y: spot.y + 2 } : spot; // (beside its logs)
      b.x[0] = from.x; b.y[0] = from.y;
      for (let n = 0; n < 200; n++) { const [x, y] = wayTo(w, 0, to.x, to.y), dx = x - b.x[0], dy = y - b.y[0], d = Math.hypot(dx, dy); if (d < 0.05) break; b.x[0] += dx * Math.min(1, 0.5 / d); b.y[0] += dy * Math.min(1, 0.5 / d); }
      expect(Math.hypot(b.x[0] - to.x, b.y[0] - to.y), id).toBeLessThan(1);
    }
  });

  it('takes provisions to light, and nothing happens until everybody lies down or keeps watch', () => {
    const w = camp();
    expect(nightPhase(w)).toBe(NIGHT_PHASE.lit);
    expect(packHas(w, 'provisions')).toBe(1);
    use(w, 0, 'night-bed-0'); go(w, T(20));
    expect(nightPhase(w)).toBe(NIGHT_PHASE.lit);
    go(w, 3, { 0: { moveX: 127 } });
    expect(w.night!.bed[0]).toBe(0);
    use(w, 0, 'night-lookout'); use(w, 1, 'night-bed-1'); go(w, T(1.5));
    expect(nightPhase(w)).toBe(NIGHT_PHASE.falls);
  });

  it('gives back what an evening’s change of mind frees, and one pot is one meal', () => {
    const w = camp();
    use(w, 0, 'night-fire');
    expect([w.night!.act[0], packHas(w, 'provisions')]).toEqual([CAMP_ACT.cook, 0]);
    use(w, 1, 'night-fire');
    expect(w.night!.act[1]).toBe(CAMP_ACT.none);
    use(w, 0, 'night-lookout');
    expect([w.night!.act[0], packHas(w, 'provisions')]).toEqual([CAMP_ACT.watch, 1]);
    const has = (): number[] => [packHas(w, 'bell'), packHas(w, 'snare')], start = has();
    use(w, 1, 'night-side-1'); use(w, 1, 'night-side-1');
    expect(has()).toEqual([start[0] - 1, start[1] - 1]);
    use(w, 1, 'night-side-1');
    expect(has()).toEqual(start);
  });

  it('is as hard a night as the camp was left open', () => {
    const night = (set: (w: World) => void): World => { const w = camp(); set(w); sleep(w); expect(nightPhase(w)).toBe(NIGHT_PHASE.fight); return w; };
    const open = night(() => {}), wrong = night((w) => use(w, 0, 'night-side-2')), bell = night((w) => use(w, 0, 'night-side-0')), watch = night((w) => use(w, 0, 'night-lookout')), both = night((w) => { use(w, 0, 'night-side-0'); use(w, 0, 'night-side-0'); });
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
    use(w, 1, 'night-fire'); put(w, 0, 'night-stone');
    go(w, 1, { 0: { press0: EL.fire } }); go(w, 2);
    use(w, 0, 'night-stone');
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
    use(w, 0, 'night-side-0'); sleep(w);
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
    use(w, 0, 'night-side-1'); use(w, 0, 'night-bed-0'); use(w, 1, 'night-bed-1');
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
    use(w, 0, 'night-bed-0'); go(w, T(1 + NIGHT.falls + NIGHT.black) + 2);
    expect(nightPhase(w)).toBe(NIGHT_PHASE.fight);
    expect(w.bodies.downed[1]).toBe(0);
  });

  it('has a cooked meal fill you up for the night', () => {
    const w = camp(1); use(w, 0, 'night-fire'); sleep(w, 1);
    expect(w.bodies.maxHp[0]).toBeCloseTo(100 * (1 + NIGHT.meal)); expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]);
  });

  it('sends whoever the road is about', () => {
    const kinds = (road: Room): Set<number> => { const w = camp(2, 0, road); sleep(w); return new Set(foes(w).map((i) => w.bodies.arch[i])); };
    expect(kinds('trip4').has(ARCH.swarmer)).toBe(true);
    expect(kinds('trip3').has(ARCH.cultist)).toBe(true);
    expect(roomOf(1, undefined, 3, 'trip4').bodies.kind.includes(KIND.wizard)).toBe(true);
  });
});
