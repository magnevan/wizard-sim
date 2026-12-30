/** Making camp in the wilds (night-camp.ts): a place picked for it, agreed to, prepared, and slept in. */
import { describe, expect, it } from 'vitest';
import { applyCheat, cook, jewelOf, WEAR, WEARS, wears } from '../src';
import { dimmed, dimming } from '../src/worn';
import { AIM_UNIT, ARCH, BTN, CAMPING, CAMP_ACT, CAMP_NO, CAMP_PRESS, CAMP_SAY, DEVICE, EL, fireOut, hashWorld, heldLaid, HOLD, HOUR, isDark, KIND, markerOf, MAX_SEATS, NIGHT, NIGHT_PHASE, NIGHT_VISITOR, N_EL, NO_INPUT, NS, campAhead, campAsker, nightBed, nightBring, nightCarry, nightFire, nightLeave, nightLets, nightPhase, nightSeat, packHas, restore, runeMax, setsHere, SINK, SIT, snapshot, step, staysUp, stopFights, T, TIRED, trapAt, trapBy, TRAPS, WARD, type PlayerInput, type Room, type World } from '../src';
import { aurasOn, putAura } from '../src/auras';
import { wayTo } from '../src/nav';
import { BIND, bindingSlots } from '../src/structures';
import { nightLost } from '../src/night-camp';
import { TRIP } from '../src/trip';
import { dealt } from '../src/trip-stops';
import { kept } from './kept-land';
import { foes as everybody, room as roomOf } from './trip-walk';

const ROADS: Room[] = ['trip', 'trip2', 'trip3', 'trip4', 'trip5', 'trip6'];
type Inputs = Partial<Record<number, Partial<PlayerInput>>>;
type Spot = { x: number; y: number };
/** The night's visitors: the road's own are laid near the camp too. */
const foes = (w: World): number[] => everybody(w).filter((i) => w.trip!.stop[i] === NIGHT_VISITOR);
const go = (w: World, ticks: number, by: Inputs = {}): void => { for (let t = 0; t < ticks; t++) step(w, Array.from({ length: MAX_SEATS }, (_, s) => ({ ...NO_INPUT, aimX: 1, ...by[s] }))); };
const say = (w: World, s: number, press1: number = CAMP_SAY.key): void => go(w, 1, { [s]: { press0: CAMP_PRESS, press1 } });
const off = (w: World, i: number, m: Spot): number => Math.hypot(w.bodies.x[i] - m.x, w.bodies.y[i] - m.y);
/** Seat s points `x, y` u from themselves and clicks. */
const click = (w: World, s: number, x: number, y: number, buttons: number = BTN.force): void => { const aim = { aimX: Math.round(x / AIM_UNIT), aimY: Math.round(y / AIM_UNIT) }; go(w, 2, { [s]: aim }); go(w, 1, { [s]: { ...aim, buttons } }); go(w, 1, { [s]: aim }); };
/** A party standing together at a marker, or `off` u beside it, for long enough to know the ways round them. */
function stand(w: World, id: string, seats: number, dx = 0, dy = 0): void {
  const m = markerOf(w.def, id)!;
  for (let t = 0; t < T(0.5); t++) { for (let s = 0; s < seats; s++) { w.bodies.x[s] = m.x + dx + s * 1.5; w.bodies.y[s] = m.y + dy; } go(w, 1); }
}
/** A land with a story that needs the dark. */
const LAMPS_LAND = 'landb18fe3d9' as Room;
const FADE = T(NIGHT.fades) + 1, LIGHT = T(NIGHT.made + NIGHT.fades) + 2;
/** Seat 0 puts a camp 4 u up the screen, and everybody agrees. */
function make(w: World, seats: number, away = -1): boolean {
  say(w, 0); click(w, 0, 0, -4); if (away >= 0) w.wilds!.idle[away] = T(NIGHT.absent);
  if (away >= 0) go(w, 1);
  if (campAsker(w) < 0 && nightPhase(w) === NIGHT_PHASE.cold) { say(w, 0); return false; }
  for (let s = 1; s < seats; s++) say(w, s);
  go(w, FADE + LIGHT);
  return nightPhase(w) === NIGHT_PHASE.lit;
}
/** A camp just made, its party of `seats` standing about the fire. */
function camp(seats = 2, road: Room = 'trip4', seed = 3): World {
  const w = roomOf(seats, undefined, seed, road);
  for (const id of ['way-3', 'way-15', 'way-1', 'way-5', 'way-9']) { stand(w, id, seats); if (make(w, seats)) return w; }
  throw new Error(`no camp on ${road}`);
}
/** Seat s settles down by the fire. */
const settle = (w: World, s: number): void => { if (!w.night!.sit[s]) say(w, s); for (let t = 0; t < T(4) && w.night!.sit[s] !== SIT.sits; t++) go(w, 1); expect(w.night!.sit[s]).toBe(SIT.sits); };
const does = (w: World, s: number, what: number): void => { settle(w, s); say(w, s, what); };
const sleep = (w: World, seats = 2): void => { for (let s = 0; s < seats; s++) { settle(w, s); say(w, s, CAMP_SAY.sleep); } go(w, T(NIGHT.falls + NIGHT.black) + 3); };
/** Something put down by hand in the pools, wherever: for what a night does with it. */
const lay = (w: World, k: number, what: number, m: Spot): void => {
  const n = w.night!, f = nightFire(w) ?? { x: m.x + 1, y: m.y }, dx = m.x - f.x, dy = m.y - f.y, l = Math.hypot(dx, dy), half = what === HOLD.bell ? NIGHT.longest / 2 : 0;
  n.trap[k] = what; n.trapAt[k * 2] = m.x; n.trapAt[k * 2 + 1] = m.y; n.trapHalf[k * 2] = (dy / l) * half; n.trapHalf[k * 2 + 1] = (-dx / l) * half; // (a cord as long as they come, across the way to the fire)
};
/** Seat s presses at one place and lets go at another, each `x, y` u from themselves. */
const draw = (w: World, s: number, from: [number, number], to: [number, number], end: number = 0): void => {
  const aim = ([x, y]: [number, number]) => ({ aimX: Math.round(x / AIM_UNIT), aimY: Math.round(y / AIM_UNIT) });
  go(w, 2, { [s]: aim(from) }); go(w, 2, { [s]: { ...aim(from), buttons: BTN.force } }); go(w, 5, { [s]: { ...aim(to), buttons: BTN.force } }); go(w, 1, { [s]: { ...aim(to), buttons: end } }); go(w, 1, { [s]: aim(to) });
};
const nearest = (w: World): number => Math.min(...foes(w).map((i) => off(w, i, nightFire(w)!)));
const kill = (w: World): void => { for (const i of foes(w)) w.bodies.hp[i] = 0; };
const DAWN = T(NIGHT.calm + NIGHT.falls + NIGHT.black) + 5;

describe('making a camp', () => {
  it('holds it where you point until you click, asks the others, and is there after a moment of dark, at dusk', () => {
    const w = roomOf(3, undefined, 3, 'trip4'), food = packHas(w, 'provisions'), b = w.bodies;
    stand(w, 'way-3', 3); w.day!.pos[0] = HOUR.clear;
    say(w, 1); go(w, 2, { 1: { aimX: 0, aimY: -6 / AIM_UNIT } });
    const ahead = campAhead(w)!;
    expect([ahead.fits, campAsker(w)]).toEqual([true, -1]);
    expect(Math.hypot(ahead.x - b.x[1], ahead.y - b.y[1] + 6)).toBeLessThan(3.1);
    click(w, 1, 0, -6);
    expect([campAsker(w), nightPhase(w), w.seats.queueLen[1]]).toEqual([1, NIGHT_PHASE.cold, 0]);
    say(w, 0); go(w, 5);
    expect(nightPhase(w)).toBe(NIGHT_PHASE.cold);
    say(w, 2);
    expect([campAsker(w), nightPhase(w)]).toEqual([-1, NIGHT_PHASE.made]);
    go(w, FADE);
    expect([w.night!.dark[0], nightPhase(w), w.day!.pos[0], packHas(w, 'provisions')]).toEqual([1, NIGHT_PHASE.lit, HOUR.dusk, food - 1]);
    const f = nightFire(w)!;
    expect([f.x, f.y]).toEqual([ahead.x, ahead.y]);
    for (const s of [0, 1, 2]) expect(off(w, s, nightSeat(w, s))).toBeLessThan(1);
    go(w, LIGHT);
    expect(w.night!.dark[0]).toBe(0);
  });

  it('is off once it is taken back, or not agreed to in time, and is no question for somebody alone or for one who is away', () => {
    const w = roomOf(2, undefined, 3, 'trip4');
    stand(w, 'way-3', 2);
    say(w, 0); click(w, 0, 0, -4, BTN.clear);
    expect([w.night!.hold[0], campAsker(w)]).toEqual([HOLD.none, -1]);
    say(w, 0); click(w, 0, 0, -4); say(w, 0); say(w, 1); click(w, 1, 0, -4);
    expect(campAsker(w)).toBe(1);
    go(w, T(NIGHT.asks) + 1);
    expect([campAsker(w), nightPhase(w)]).toEqual([-1, NIGHT_PHASE.cold]);
    expect(make(w, 1, 1)).toBe(true);
    const alone = roomOf(1, undefined, 3, 'trip4');
    stand(alone, 'way-3', 1);
    expect(make(alone, 1)).toBe(true);
  });

  it('keeps a wizard from casting while they pick a place, and until they have let go of the button that put it down', () => {
    const w = roomOf(2, undefined, 3, 'trip4'), aim = { aimX: 0, aimY: -4 / AIM_UNIT, buttons: BTN.force };
    stand(w, 'way-3', 2); w.seats.queue[0] = EL.fire; w.seats.queueLen[0] = 1;
    say(w, 0); go(w, 30, { 0: aim });
    expect([campAsker(w), w.seats.queueLen[0]]).toEqual([0, 1]);
    go(w, 2); go(w, 10, { 0: aim });
    expect(w.seats.queueLen[0]).toBe(0);
  });

  it('says why there can be none: houses, somebody about, no provisions, no room, or one that stands already', () => {
    const w = roomOf(1, undefined, 3, 'trip4'), why = (): number => { w.night!.state[NS.no] = 0; say(w, 0); return w.night!.state[NS.no]; };
    stand(w, 'way-3', 1);
    const e = MAX_SEATS + 40; w.bodies.kind[e] = KIND.enemy; w.bodies.arch[e] = ARCH.swarmer; w.bodies.hp[e] = 50; w.bodies.x[e] = w.bodies.x[0] + 20; w.bodies.y[e] = w.bodies.y[0];
    expect(why()).toBe(CAMP_NO.near);
    w.bodies.kind[e] = KIND.none;
    w.pack!.n.fill(0);
    expect(why()).toBe(CAMP_NO.food);
    stand(w, 'village', 1); w.pack!.n.fill(2); for (const i of everybody(w)) w.bodies.kind[i] = KIND.none;
    expect(why()).toBe(CAMP_NO.village);
    stand(w, 'way-14', 1); say(w, 0); click(w, 0, 0, 0);
    expect([w.night!.state[NS.no], campAhead(w)!.fits, nightPhase(w)]).toEqual([CAMP_NO.ground, false, NIGHT_PHASE.cold]); // (a cut through rock)
  });

  for (const road of ROADS) it(`${road}: finds room on the road and well off it, and every bed and seat can be walked up to`, () => {
    let tried = 0, made = 0;
    for (let k = 1; k < 24; k += 2) for (const dy of [0, 18]) {
      const w = roomOf(4, undefined, 3, road), b = w.bodies;
      stand(w, `way-${k}`, 4, 0, dy);
      say(w, 0); go(w, 1);
      if (w.night!.hold[0] !== HOLD.camp) continue; // (somebody about, or houses)
      tried++;
      if (!campAhead(w)!.fits) continue;
      click(w, 0, 1 * AIM_UNIT, 0); for (let s = 1; s < 4; s++) say(w, s);
      go(w, FADE + LIGHT);
      if (nightPhase(w) !== NIGHT_PHASE.lit) continue;
      made++;
      const f = nightFire(w)!, beds = [0, 1, 2, 3].map((s) => nightBed(w, s));
      for (const m of beds) { expect(Math.hypot(m.x - f.x, m.y - f.y)).toBeGreaterThan(3.8); for (const o of beds) if (o !== m) expect(Math.hypot(m.x - o.x, m.y - o.y)).toBeGreaterThan(2.5); }
      for (const to of beds) {
        b.x[0] = f.x + 1.5; b.y[0] = f.y + 1.5;
        for (let n = 0; n < 120; n++) { const [x, y] = wayTo(w, 0, to.x, to.y), dx = x - b.x[0], dy2 = y - b.y[0], d = Math.hypot(dx, dy2); if (d < 0.05) break; b.x[0] += dx * Math.min(1, 0.5 / d); b.y[0] += dy2 * Math.min(1, 0.5 / d); }
        expect(off(w, 0, to), `a bed at way-${k}, ${dy} off`).toBeLessThan(1);
      }
    }
    expect(tried).toBeGreaterThan(5);
    expect(made / tried).toBeGreaterThan(0.7);
  }, 60000);
});

describe('the evening', () => {
  it('has bells and snares lie wherever they are put, but in reach and off the hearth, and gives them back', () => {
    const w = camp(), f = nightFire(w)!, bells = packHas(w, 'bell');
    w.bodies.x[1] = f.x; w.bodies.y[1] = f.y + 4;
    go(w, T(0.4));
    say(w, 1, CAMP_SAY.bell); click(w, 1, 0, -3);
    expect([setsHere(w, 1), packHas(w, 'bell')]).toEqual([false, bells]);
    draw(w, 1, [-2, 4], [2, 4]);
    expect([w.night!.hold[1], packHas(w, 'bell'), trapAt(w, 0)?.bell]).toEqual([HOLD.none, bells - 1, true]);
    expect(trapAt(w, 0)!.y).toBeCloseTo(w.bodies.y[1] + 4, 1);
    say(w, 1, CAMP_SAY.snare); click(w, 1, 0, 7);
    expect([trapAt(w, 1)?.bell, packHas(w, 'snare')]).toEqual([false, 0]);
    w.bodies.y[1] += 4; go(w, 2); go(w, 1, { 1: { buttons: BTN.use } });
    expect([trapAt(w, 0), packHas(w, 'bell')]).toEqual([undefined, bells]);
  });

  it('has what was set taken up again, beside you or where you point, and in hand to put elsewhere', () => {
    const w = camp(), f = nightFire(w)!, b = w.bodies, at = (x: number, y: number): Partial<PlayerInput> => ({ aimX: Math.round(x / AIM_UNIT), aimY: Math.round(y / AIM_UNIT) });
    b.x[0] = f.x; b.y[0] = f.y + 4; go(w, T(0.4));
    say(w, 0, CAMP_SAY.snare); click(w, 0, 0, 7);
    const n = packHas(w, 'snare');
    go(w, 2, { 0: at(-7, 0) }); expect(trapBy(w, 0)).toBe(-1); // (neither beside it nor pointing at it)
    go(w, 2, { 0: at(0.5, 7) }); expect(trapBy(w, 0)).toBe(0);
    go(w, 1, { 0: { ...at(0.5, 7), buttons: BTN.use } });
    expect([trapAt(w, 0), packHas(w, 'snare'), w.night!.hold[0]]).toEqual([undefined, n + 1, HOLD.snare]);
    click(w, 0, 2, 5);
    expect([packHas(w, 'snare'), w.night!.hold[0]]).toEqual([n, HOLD.none]);
    expect(trapAt(w, 0)!.x - b.x[0]).toBeCloseTo(2, 1);
    say(w, 0, CAMP_SAY.key); expect(trapBy(w, 0)).toBe(-1); // (not from your seat)
  });

  it('is spent by the fire: you sit down, choose, and nothing happens until everybody is ready', () => {
    const w = camp();
    does(w, 0, CAMP_SAY.watch); say(w, 0, CAMP_SAY.sleep); go(w, T(20), { 1: { aimX: 3 } });
    expect(nightPhase(w)).toBe(NIGHT_PHASE.lit);
    go(w, 3, { 0: { moveX: 127 } });
    expect([w.night!.sit[0], w.night!.ready[0], w.night!.act[0]]).toEqual([SIT.up, 0, CAMP_ACT.watch]);
    does(w, 0, CAMP_SAY.sleep); does(w, 1, CAMP_SAY.sleep); go(w, 2);
    expect(nightPhase(w)).toBe(NIGHT_PHASE.falls);
  });

  it('gives back what a change of mind frees, and one pot is one meal', () => {
    const w = camp();
    does(w, 0, CAMP_SAY.cook);
    expect([w.night!.act[0], packHas(w, 'provisions')]).toEqual([CAMP_ACT.cook, 0]);
    does(w, 1, CAMP_SAY.cook);
    expect(w.night!.act[1]).toBe(CAMP_ACT.none);
    say(w, 0, CAMP_SAY.watch);
    expect([w.night!.act[0], packHas(w, 'provisions')]).toEqual([CAMP_ACT.watch, 1]);
    say(w, 0, CAMP_SAY.watch);
    expect(w.night!.act[0]).toBe(CAMP_ACT.none);
  });

  it('lets one without a pointer go through what there is to do, and to put down, with one button', () => {
    const w = camp(1), use = (): void => { go(w, 1, { 0: { buttons: BTN.use } }); go(w, 1); };
    use(); expect(w.night!.hold[0]).toBe(HOLD.bell);
    use(); expect(w.night!.hold[0]).toBe(HOLD.snare);
    use(); expect(w.night!.hold[0]).toBe(HOLD.none);
    settle(w, 0); const seen = new Set<string>();
    for (let k = 0; k < 14; k++) { use(); seen.add(`${w.night!.act[0]}/${w.night!.el[0]}`); }
    expect(seen.has(`${CAMP_ACT.cook}/0`) && seen.has(`${CAMP_ACT.watch}/0`) && seen.has(`${CAMP_ACT.attune}/${EL.fire}`) && seen.has('0/0')).toBe(true);
  });
});

describe('a cord of bells', () => {
  const ends = (w: World, k: number): number[] => { const m = trapAt(w, k)!; return [m.x - m.hx - w.bodies.x[0], m.y - m.hy - w.bodies.y[0], m.x + m.hx - w.bodies.x[0], m.y + m.hy - w.bodies.y[0]]; };
  const near = (a: number[], b: number[]): void => { a.forEach((v, q) => expect(v).toBeCloseTo(b[q], 1)); };
  const ready = (): World => { const w = camp(1), f = nightFire(w)!; w.bodies.x[0] = f.x; w.bodies.y[0] = f.y + 4; go(w, T(0.4)); say(w, 0, CAMP_SAY.bell); return w; };

  it('runs from where you press to where you let go, no longer than it is; or a click sets its first post and the next one the other', () => {
    let w = ready();
    draw(w, 0, [-3, 4], [3, 5]); near(ends(w, 0), [-3, 4, 3, 5]);
    // (whichever way there is room for it)
    for (const [a, b] of [[[-6, 5], [6, 5]], [[-6, 3], [6, 3]], [[6, 2], [-5, 5]]] as [[number, number], [number, number]][]) { w = ready(); draw(w, 0, a, b); if (trapAt(w, 0)) break; }
    expect(Math.hypot(trapAt(w, 0)!.hx, trapAt(w, 0)!.hy) * 2).toBeCloseTo(NIGHT.longest, 1);
    w = ready(); const post = (): number[] => { const m = heldLaid(w, 0); return [m.x - w.bodies.x[0], m.y - w.bodies.y[0], m.hx, m.hy]; };
    go(w, 2, { 0: { aimX: Math.round(-3 / AIM_UNIT), aimY: Math.round(4 / AIM_UNIT) } }); near(post(), [-3, 4, 0, 0]);
    click(w, 0, -3, 4); click(w, 0, -3, 4); expect([trapAt(w, 0), w.night!.hold[0]]).toEqual([undefined, HOLD.bell]); near(post(), [-3, 4, 0, 0]);
    click(w, 0, 3, 5); near(ends(w, 0), [-3, 4, 3, 5]);
    // (a post where none can stand is not left there)
    w = ready(); click(w, 0, 0, -4); go(w, 2, { 0: { aimX: Math.round(3 / AIM_UNIT), aimY: Math.round(4 / AIM_UNIT) } }); near(post(), [3, 4, 0, 0]);
  });

  it('is not set through the fire or a bed of bells, and the other button lets go of it', () => {
    const w = ready(), bells = packHas(w, 'bell');
    draw(w, 0, [-1, 4], [0, -7]);
    expect([trapAt(w, 0), w.night!.hold[0], w.night!.drag[0]]).toEqual([undefined, HOLD.bell, 0]);
    draw(w, 0, [-3, 4], [3, 4], BTN.force | BTN.clear);
    expect([trapAt(w, 0), w.night!.hold[0], w.night!.drag[0], packHas(w, 'bell')]).toEqual([undefined, HOLD.none, 0, bells]);
    say(w, 0, CAMP_SAY.bell); draw(w, 0, [-3, 4], [3, 4]); say(w, 0, CAMP_SAY.bell); draw(w, 0, [0, 2], [0, 6]);
    expect([trapAt(w, 0)?.bell, trapAt(w, 1)]).toEqual([true, undefined]);
  });
});

describe('the night', () => {
  for (const road of ROADS) it(`${road}: everybody who comes has room of their own and can get to the party, whatever was set`, () => {
    for (let seed = 1; seed < 6; seed++) {
      const w = camp(4, road, seed), b = w.bodies, f = nightFire(w)!;
      if (seed === 1) say(w, 0, CAMP_SAY.watch); else if (seed < 4) lay(w, 0, HOLD.bell, { x: f.x + 11, y: f.y + 3 - seed * 2 });
      if (seed === 1) does(w, 0, CAMP_SAY.watch);
      sleep(w, 4);
      const far = new Set(foes(w));
      expect(far.size).toBeGreaterThan(4);
      let tight = 0;
      for (const i of far) for (const j of far) if (i < j && off(w, i, { x: b.x[j], y: b.y[j] }) < 0.9) tight++;
      expect(tight, `standing in each other, ${seed}`).toBeLessThan(2);
      for (let t = 0; t < T(24) && (far.size || w.night!.state[NS.later]); t++) {
        const more = w.night!.state[NS.later];
        for (let s = 0; s < 4; s++) { const m = nightBed(w, s); b.x[s] = m.x; b.y[s] = m.y; b.hp[s] = b.maxHp[s]; }
        go(w, 1);
        if (more && !w.night!.state[NS.later]) for (const i of foes(w)) far.add(i);
        for (const i of far) if (b.kind[i] !== KIND.enemy || off(w, i, f) < 13) far.delete(i);
      }
      expect([...far].map((i) => [b.arch[i], b.x[i] - f.x, b.y[i] - f.y]), `seed ${seed}`).toEqual([]);
    }
  }, 60000);

  it('is as hard as the camp was left open', () => {
    const night = (set: (w: World, f: Spot) => void): World => { const w = camp(); set(w, nightFire(w)!); sleep(w); expect(nightPhase(w)).toBe(NIGHT_PHASE.fight); return w; };
    // (a bell in the wrong place, then bells all round)
    const round = (what: number) => (w: World, f: Spot): void => { for (let k = 0; k < TRAPS; k++) lay(w, k, what, { x: f.x + Math.cos(k * Math.PI / 3) * 12, y: f.y + Math.sin(k * Math.PI / 3) * 12 }); };
    const open = night(() => {}), missed = night((w, f) => lay(w, 0, HOLD.snare, { x: f.x + 0.5, y: f.y - 5 })), bells = night(round(HOLD.bell)), watch = night((w) => does(w, 0, CAMP_SAY.watch));
    expect(nearest(open)).toBeLessThan(nearest(missed));
    expect(nearest(missed)).toBeLessThan(nearest(bells));
    expect(bells.night!.sprung.some((v) => v)).toBe(true);
    expect(open.seats.runes[EL.fire - 1]).toBeLessThan(bells.seats.runes[EL.fire - 1]);
    expect(foes(watch).length).toBeLessThan(foes(bells).length);
    // (the others come in after the first)
    for (let t = 0; t < T(NIGHT.rest); t++) { watch.bodies.hp.fill(100, 0, 2); go(watch, 1); }
    expect(foes(watch).length).toBe(foes(bells).length);
    // a snare on their way holds two of them
    const w = night(round(HOLD.snare)), i = foes(w).slice(0, 3), m = trapAt(w, 0)!;
    for (const k of i) { w.bodies.x[k] = m.x; w.bodies.y[k] = m.y; w.bodies.root[k] = 0; }
    w.night!.sprung.fill(0); go(w, 1);
    expect([i.filter((k) => w.bodies.root[k] > 0).length, w.night!.sprung[0]]).toEqual([NIGHT.holds, NIGHT.holds]);
  });

  it('lets you wake and look round when a bell or the watch wakes you, unless you strike first', () => {
    const still = T(NIGHT.rings + NIGHT.stirs + NIGHT.startles);
    const night = (set: (w: World, f: Spot) => void): World => { const w = camp(); set(w, nightFire(w)!); sleep(w); return w; };
    const all = (w: World): number[] => foes(w).flatMap((i) => [w.bodies.x[i], w.bodies.y[i]]), moved = (a: number[], b: number[]): number => Math.max(...a.map((v, q) => Math.abs(v - b[q])));
    const bells = (w: World, f: Spot): void => { for (let k = 0; k < TRAPS; k++) lay(w, k, HOLD.bell, { x: f.x + Math.cos(k * Math.PI / 3) * 12, y: f.y + Math.sin(k * Math.PI / 3) * 12 }); };
    for (const set of [bells, (w: World): void => does(w, 0, CAMP_SAY.watch)]) {
      const w = night(set), was = all(w);
      expect(w.night!.dark[0]).toBe(1);
      go(w, still - w.night!.state[NS.t] - 1); expect([w.night!.dark[0], moved(was, all(w)) < 0.5]).toEqual([0, true]);
      go(w, T(1.5)); expect(moved(was, all(w))).toBeGreaterThan(2);
    }
    const w = night(bells), was = all(w); go(w, 5); w.bodies.hp[foes(w)[0]] -= 5; go(w, T(1.5)); expect(moved(was, all(w))).toBeGreaterThan(2);
    const x = night(bells), rest = all(x).slice(2); go(x, 5); x.bodies.hp[foes(x)[0]] = 0; go(x, T(1.5)); expect(moved(rest, all(x))).toBeGreaterThan(2);
    const unheard = night((x, f) => lay(x, 0, HOLD.snare, { x: f.x + 0.5, y: f.y - 5 })), from = all(unheard); go(unheard, T(1.5)); expect(moved(from, all(unheard))).toBeGreaterThan(2);
  });

  it('leaves nothing of last night\'s magic on you in the morning, and every Binding free', () => {
    const w = camp(1), s = w.seats;
    does(w, 0, CAMP_SAY.watch); sleep(w, 1);
    putAura(w, 0, 0, new Uint8Array(N_EL).fill(1, 7, 8), T(60)); s.ward[0] = WARD.ward; s.wardHp[0] = 50; s.wardBy[0] = 0; s.motes[0] = 3; go(w, 1); s.bindCool[1] = T(20);
    expect([s.aura[0] > 0, s.ward[0]]).toEqual([true, WARD.ward]);
    for (let q = 0; q < 6 && nightPhase(w) !== NIGHT_PHASE.morning; q++) { kill(w); go(w, DAWN); }
    expect(nightPhase(w)).toBe(NIGHT_PHASE.morning);
    expect([s.aura[0], s.ward[0], s.motes[0], bindingSlots(w, 0).every(([kind]) => kind === BIND.free)]).toEqual([0, WARD.none, 0, true]);
    for (let e = 1; e <= N_EL; e++) expect(s.runes[e - 1]).toBeCloseTo(runeMax(w, 0, e), 1);
  });

  it('is won, and a morning comes with a rune and a meal until you fall, and a fire burnt out', () => {
    const w = camp(), b = w.bodies, had = runeMax(w, 0, EL.fire), whole = b.maxHp[0];
    does(w, 1, CAMP_SAY.cook); does(w, 0, CAMP_SAY.attune + EL.fire);
    expect([w.night!.act[0], w.night!.el[0]]).toEqual([CAMP_ACT.attune, EL.fire]);
    sleep(w); go(w, 2);
    expect(runeMax(w, 0, EL.fire)).toBe(had + 1);
    expect(b.maxHp[0]).toBeCloseTo(whole * (1 + NIGHT.meal));
    expect([w.day!.pos[0], fireOut(w)]).toEqual([HOUR.night, false]);
    kill(w); go(w, DAWN);
    expect([nightPhase(w), fireOut(w)]).toEqual([NIGHT_PHASE.morning, true]);
    expect(b.hp[0]).toBeCloseTo(whole * (1 + NIGHT.meal));
    expect(w.day!.pos[0]).toBeGreaterThanOrEqual(HOUR.sunrise);
    expect(runeMax(w, 0, EL.fire)).toBe(had + 1);
    b.hp[0] = 0; go(w, 3);
    expect(b.maxHp[0]).toBeCloseTo(whole);
  });

  it('adds a rune however many you have, in place of the one from the last night; a night lost gives that one back', () => {
    const w = camp(1); w.cheats.runes[EL.fire - 1] = 9;
    const most = (): number[] => [EL.fire, EL.cold].map((e) => runeMax(w, 0, e)), [fire, cold] = most();
    w.night!.gift[EL.cold - 1] = 1;
    expect(most()).toEqual([fire, cold + 1]);
    does(w, 0, CAMP_SAY.attune + EL.fire); sleep(w, 1);
    expect(most()).toEqual([fire + 1, cold]);
    for (let q = 0; q < 600 && nightPhase(w) !== NIGHT_PHASE.lit; q++) { w.bodies.hp[0] = -200; go(w, 5); }
    expect(nightPhase(w)).toBe(NIGHT_PHASE.lit);
    expect(most()).toEqual([fire, cold + 1]);
  });

  it("lights a crown's jewels again, and an attuned rune comes on top", () => {
    const w = camp(1), k = WEARS.findIndex((x) => x.id === 'crown') * 4 + 1, most = runeMax(w, 0, EL.fire);
    applyCheat(w, { do: 'wear', who: 0, arg: k });
    for (let k = 0; k < WEAR.jewelUses; k++) { dimming(w, 0, EL.fire, true); dimming(w, 0, EL.cold, true); dimmed(w, 0); }
    expect([runeMax(w, 0, EL.fire), jewelOf(w, 0, EL.lightning)]).toEqual([most, 'lit']);
    does(w, 0, CAMP_SAY.attune + EL.fire);
    expect(jewelOf(w, 0, EL.fire)).toBe('dark');
    sleep(w, 1);
    expect([jewelOf(w, 0, EL.fire), jewelOf(w, 0, EL.cold), runeMax(w, 0, EL.fire)]).toEqual(['lit', 'lit', most + 1 + NIGHT.attunes]);
  });

  it('changes what they wear, and turns the rod, only by the fire', () => {
    const w = camp(1), k = WEARS.findIndex((x) => x.id === 'rod'), pick = (x: number, y = 0) => go(w, 1, { 0: { press0: CAMP_PRESS, press1: CAMP_SAY.wear, aimX: x, aimY: y } });
    w.items!.own[k] = 1; pick(k); expect(wears(w, 0, 'rod')).toBe(0);
    settle(w, 0); pick(k); expect([wears(w, 0, 'rod'), runeMax(w, 0, EL.water)]).toEqual([1, 2]);
    pick(0, EL.earth); expect([runeMax(w, 0, EL.water), runeMax(w, 0, EL.earth)]).toEqual([1, 2]);
    pick(0, EL.lightning); expect(runeMax(w, 0, EL.earth)).toBe(2);
    pick(k); expect(wears(w, 0, 'rod')).toBe(0);
  });
  it('with the ladle, the cook has the evening for something else as well, and a perfect one keeps the meal through one fall', () => {
    const ladle = WEARS.findIndex((x) => x.id === 'ladle');
    for (const level of [1, 2]) {
      const w = camp(2), food = packHas(w, 'provisions'), most = w.bodies.maxHp[0];
      w.items!.own[ladle] = level;
      does(w, 1, CAMP_SAY.cook); say(w, 1, CAMP_SAY.attune + EL.fire);
      expect([cook(w), w.night!.act[1], packHas(w, 'provisions')]).toEqual([1, CAMP_ACT.attune, food - 1]);
      say(w, 1, CAMP_SAY.cook); expect([cook(w), packHas(w, 'provisions')]).toEqual([-1, food]); say(w, 1, CAMP_SAY.cook);
      sleep(w);
      expect(w.bodies.maxHp[0]).toBeCloseTo(most * (1 + NIGHT.meal)); expect(w.night!.gift[N_EL + EL.fire - 1]).toBe(NIGHT.attunes);
      const falls = (): number => { w.bodies.downed[0] = 1; go(w, 3); w.bodies.downed[0] = 0; w.bodies.hp[0] = 30; go(w, 3); return w.night!.fed[0]; };
      expect([falls() > 0, falls() > 0]).toEqual([level === 2, false]);
    }
  });
  it('gives supper back once, wherever it was put on, when the ladle goes or the cook of a lost night is exhausted', () => {
    const ladle = WEARS.findIndex((x) => x.id === 'ladle');
    const w = camp(2), food = packHas(w, 'provisions');
    does(w, 1, CAMP_SAY.cook); w.items!.own[ladle] = 1; // (cooking as their evening when the ladle comes)
    say(w, 1, CAMP_SAY.cook); expect([cook(w), packHas(w, 'provisions')]).toEqual([-1, food]);
    say(w, 1, CAMP_SAY.cook); w.items!.own[ladle] = 0; // (in the pot when it goes)
    say(w, 1, CAMP_SAY.cook); expect([cook(w), packHas(w, 'provisions')]).toEqual([-1, food]);
    w.items!.own[ladle] = 1; say(w, 1, CAMP_SAY.cook); sleep(w);
    expect(nightPhase(w)).toBe(NIGHT_PHASE.fight);
    w.items!.pot[0] = 2; w.tired!.k[1] = 1; const had = packHas(w, 'provisions'); nightLost(w);
    expect([cook(w), packHas(w, 'provisions') - had]).toEqual([-1, 1]);
  });
  it('ends the last attunement for somebody who does something else with their evening', () => {
    const w = camp(1), had = runeMax(w, 0, EL.fire);
    w.night!.gift[EL.fire - 1] = 1;
    does(w, 0, CAMP_SAY.cook); sleep(w, 1);
    expect(runeMax(w, 0, EL.fire)).toBe(had);
  });

  it('ends the magic of sleepers in a party of three, not of two, and never that of whoever keeps watch', () => {
    const left = (seats: number, away = -1): boolean[] => {
      const w = camp(seats), s = w.seats, f = nightFire(w)!;
      does(w, 0, CAMP_SAY.watch);
      for (let i = 0; i < seats; i++) {
        putAura(w, i, i, new Uint8Array(N_EL).fill(1, 7, 8), T(90)); s.ward[i] = WARD.ward; s.wardHp[i] = 50; s.wardBy[i] = i;
        const dv = w.devices; dv.type[i] = DEVICE.glyph; dv.owner[i] = i; dv.x[i] = f.x + 6; dv.y[i] = f.y + i * 2; dv.timer[i] = T(90);
      }
      if (away < 0) sleep(w, seats);
      else { for (let i = 0; i < away; i++) { settle(w, i); say(w, i, CAMP_SAY.sleep); } w.wilds!.idle[away] = T(NIGHT.absent); go(w, T(NIGHT.falls + NIGHT.black) + 3, { [away]: { aimX: 0 } }); }
      expect(nightPhase(w)).toBe(NIGHT_PHASE.fight);
      return Array.from({ length: seats }, (_, i) => [s.ward[i] === WARD.ward, aurasOn(w, i).length > 0, w.devices.type[i] !== DEVICE.none]).map((had) => { expect(had).toEqual(Array(3).fill(had[0])); return had[0]; });
    };
    expect(left(2)).toEqual([true, true]);
    expect(left(3)).toEqual([true, false, false]);
    expect(left(3, 2), 'the third is away').toEqual([true, true, true]);
    CAMPING.keeps = 4; try { expect(left(3)).toEqual([true, true, true]); } finally { CAMPING.keeps = 2; }
  });

  it('lost, is the same evening again, as it was left, with fewer of them, and no rune yet', () => {
    const w = camp(2), b = w.bodies, f = nightFire(w)!, had = runeMax(w, 0, EL.cold);
    lay(w, 0, HOLD.bell, { x: f.x + 10, y: f.y }); does(w, 0, CAMP_SAY.attune + EL.cold); sleep(w);
    const came = foes(w).length;
    for (let t = 0; t < T(5) && nightPhase(w) === NIGHT_PHASE.fight; t++) { b.hp[0] = b.hp[1] = Math.min(0, b.hp[0]); w.wilds!.falls.fill(3); go(w, 1); }
    expect([nightPhase(w), foes(w).length]).toEqual([NIGHT_PHASE.lit, 0]);
    expect([trapAt(w, 0)?.sprung, w.night!.act[0], b.downed[0], runeMax(w, 0, EL.cold)]).toEqual([false, CAMP_ACT.attune, 0, had]);
    go(w, LIGHT); sleep(w);
    expect(foes(w).length).toBe(came - NIGHT.fewer);
  });

  it('has only sleep for the exhausted, and rests whoever kept watch by half', () => {
    const w = camp(2); w.tired!.k[0] = 1; w.tired!.k[1] = 0.8;
    does(w, 0, CAMP_SAY.cook); does(w, 0, CAMP_SAY.attune + EL.fire); does(w, 1, CAMP_SAY.watch);
    expect([w.night!.act[0], w.night!.act[1]]).toEqual([CAMP_ACT.none, CAMP_ACT.watch]);
    sleep(w); kill(w); go(w, T(NIGHT.rest) + 5); kill(w); go(w, DAWN); // (with a watch they come in two lots)
    expect(nightPhase(w)).toBe(NIGHT_PHASE.morning);
    expect([w.tired!.k[0], w.tired!.k[1]]).toEqual([0, expect.closeTo(0.8 * (1 - TIRED.watch), 2)]);
  });

  it('takes a rune attuned to only once, and leaves only sleep, when its night is lost exhausted', () => {
    const w = camp(1), b = w.bodies, had = runeMax(w, 0, EL.cold);
    does(w, 0, CAMP_SAY.attune + EL.cold); sleep(w, 1);
    w.night!.gift.fill(0); w.tired!.k[0] = 1; // (as becoming exhausted does)
    for (let t = 0; t < T(5) && nightPhase(w) === NIGHT_PHASE.fight; t++) { b.hp[0] = Math.min(0, b.hp[0]); w.wilds!.falls.fill(3); go(w, 1); }
    expect([nightPhase(w), runeMax(w, 0, EL.cold)]).toEqual([NIGHT_PHASE.lit, had]);
    expect(w.night!.act[0]).toBe(CAMP_ACT.none);
  });

  it('is the same night again after a rollback', () => {
    const w = camp(2);
    say(w, 0, CAMP_SAY.bell); draw(w, 0, [-2, 7], [2, 7]); expect(trapAt(w, 0)?.bell).toBe(true);
    for (const s of [0, 1]) does(w, s, CAMP_SAY.sleep);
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
    sleep(w, 1);
    expect(nightPhase(w)).toBe(NIGHT_PHASE.fight);
    expect(w.bodies.downed[1]).toBe(0);
  });

  it('sends whoever the road is about', () => {
    const kinds = (road: Room): Set<number> => { const w = camp(2, road); sleep(w); return new Set(foes(w).map((i) => w.bodies.arch[i])); };
    expect(kinds('trip4').has(ARCH.swarmer)).toBe(true);
    expect(kinds('trip3').has(ARCH.cultist)).toBe(true);
  });

  it('is packed up once everybody has left it, and the next can be made, with a day of its own before it', () => {
    const w = camp(2), f = nightFire(w)!, start = [packHas(w, 'bell'), packHas(w, 'snare')];
    lay(w, 0, HOLD.bell, { x: f.x + 10, y: f.y }); lay(w, 1, HOLD.snare, { x: f.x, y: f.y + 10 }); w.pack!.n[2]--; w.pack!.n[3]--;
    w.tired!.k.fill(0.7);
    sleep(w); w.night!.sprung[1] = 1; kill(w); go(w, DAWN);
    expect(nightPhase(w)).toBe(NIGHT_PHASE.morning);
    expect([...w.tired!.k.slice(0, 2)]).toEqual([0, 0]); // (slept off)
    expect([packHas(w, 'bell'), packHas(w, 'snare')]).toEqual([start[0], start[1] - 1]); // (the snare that held somebody is done for)
    say(w, 0);
    expect(w.night!.state[NS.no]).toBe(CAMP_NO.slept);
    stand(w, 'way-19', 2);
    expect([nightPhase(w), nightFire(w)]).toEqual([NIGHT_PHASE.cold, undefined]);
    go(w, T(NIGHT.day) + 5);
    expect(w.day!.pos[0]).toBeGreaterThanOrEqual(HOUR.clear);
    expect(w.day!.pos[0]).toBeLessThan(HOUR.sunset);
    for (const i of everybody(w)) w.bodies.kind[i] = KIND.none;
    expect(make(w, 2)).toBe(true);
    // a friend who has dropped out keeps no camp up, and left before anybody slept, the day goes on
    go(w, T(60));
    expect(w.day!.pos[0]).toBe(HOUR.dusk);
    w.night!.since[0] = w.trip!.far[0]; // (as if this day had only begun)
    for (let t = 0; t < T(NIGHT.absent) + 2; t++) { const m = markerOf(w.def, 'way-3')!; w.bodies.x[0] = m.x; w.bodies.y[0] = m.y; go(w, 1, { 1: { aimX: 0 } }); }
    expect(nightPhase(w)).toBe(NIGHT_PHASE.cold);
    go(w, T(25));
    expect(w.day!.pos[0]).toBeLessThan(HOUR.sunset);
  });

  it('waits for nobody who drops out, sitting by the fire or picking a place', () => {
    const gone: Inputs = { 1: { aimX: 0 } }, w = camp(2);
    settle(w, 0); settle(w, 1); say(w, 0, CAMP_SAY.sleep);
    go(w, T(SINK.awayAfter) + T(NIGHT.falls + NIGHT.black) + 5, gone);
    expect(nightPhase(w)).toBe(NIGHT_PHASE.fight);
    const o = roomOf(2, undefined, 3, 'trip4');
    stand(o, 'way-3', 2); say(o, 1);
    expect(o.night!.hold[1]).toBe(HOLD.camp);
    go(o, T(NIGHT.drops) + 3, gone);
    expect(o.night!.hold[1]).toBe(HOLD.none);
    say(o, 0);
    expect(o.night!.hold[0]).toBe(HOLD.camp);
  });

  it('gets everybody to their seat, whatever stands in the way', () => {
    const w = camp(2), at = nightSeat(w, 0), f = nightFire(w)!;
    w.bodies.x[0] = f.x + 9; w.bodies.y[0] = f.y; say(w, 0);
    for (let t = 0; t < T(NIGHT.walks) + 2; t++) { if (w.night!.sit[0] === SIT.goes) { w.bodies.x[0] = f.x + 9; w.bodies.y[0] = f.y; } go(w, 1); }
    expect([w.night!.sit[0], off(w, 0, at) < 0.1]).toEqual([SIT.sits, true]);
  });
});

describe('on to another land', () => {
  it('takes the hour, the meal and the attuned runes along, and leaves the camp', () => {
    const w = camp(2), bells = packHas(w, 'bell'), food = packHas(w, 'provisions');
    does(w, 0, CAMP_SAY.cook); does(w, 1, CAMP_SAY.attune + EL.fire);
    sleep(w); expect(nightLets(w)).toBe(false);
    nightLeave(w); expect(nightPhase(w)).toBe(NIGHT_PHASE.fight);
    kill(w); go(w, DAWN);
    expect([nightPhase(w), nightLets(w)]).toEqual([NIGHT_PHASE.morning, true]);
    nightLeave(w);
    const list = nightCarry(w), on = roomOf(2, undefined, 5, 'trip5'), most = runeMax(on, 1, EL.fire), health = on.bodies.maxHp[0], hour = w.day!.pos[0];
    expect([nightPhase(w), packHas(w, 'bell'), packHas(w, 'provisions')]).toEqual([NIGHT_PHASE.cold, bells, food - 1]);
    expect(list.every((v) => Number.isInteger(v) && v >= 0 && v <= 65535)).toBe(true);
    nightBring(on, JSON.parse(JSON.stringify(list)));
    expect([runeMax(on, 1, EL.fire) - most, on.night!.gift[EL.fire - 1], on.night!.fed[0], nightPhase(on)]).toEqual([NIGHT.attunes, 0, 1, NIGHT_PHASE.cold]);
    expect(on.day!.pos[0]).toBeCloseTo(hour, 2);
    go(on, 1);
    expect([on.bodies.hp[0], on.bodies.maxHp[0] > health]).toEqual([on.bodies.maxHp[0], true]);
    expect(on.seats.runes[N_EL + EL.fire - 1]).toBe(runeMax(on, 1, EL.fire));
  });

  it('packs up a camp that nobody has slept at, with all that was laid and put in the pot', () => {
    const w = camp(1), food = packHas(w, 'provisions'), bells = packHas(w, 'bell');
    expect(w.day!.pos[0]).toBe(HOUR.dusk);
    does(w, 0, CAMP_SAY.cook); lay(w, 0, HOLD.bell, { x: 0, y: 0 });
    expect(packHas(w, 'provisions')).toBe(food - 1);
    nightLeave(w);
    expect([nightPhase(w), packHas(w, 'provisions'), packHas(w, 'bell')]).toEqual([NIGHT_PHASE.cold, food, bells + 1]);
    expect(w.day!.pos[0]).toBeLessThan(HOUR.dusk);
  });

  it('is never earlier there than the hour they came with, until they have slept', () => {
    const w = roomOf(1, undefined, 3, 'trip4'), on = roomOf(1, undefined, 3, 'trip4');
    w.day!.pos[0] = HOUR.dusk; nightBring(on, nightCarry(w));
    stand(on, 'way-1', 1); go(on, T(15));
    expect(on.day!.pos[0]).toBe(HOUR.dusk);
    expect(make(on, 1)).toBe(true);
    sleep(on, 1); kill(on); go(on, DAWN + T(NIGHT.day * 3) + 5);
    expect(on.day!.pos[0]).toBeLessThan(HOUR.sunset);
  });

  it("keeps to a road's own hours until a night or another land has given them a day of their own", () => {
    const w = roomOf(1, undefined, 3, 'trip4');
    let id = 0; while (dealt(`land${id}`, 'hours') % TRIP.hours.length !== 1) id++;
    (w as { def: World['def'] }).def = { ...w.def, id: `land${id}`, markers: w.def.markers!.filter((m) => m.id !== 'town') };
    const [first] = TRIP.hours[1];
    w.day!.pos[0] = first[1]; go(w, T(20));
    expect(w.day!.pos[0]).toBeLessThan(HOUR.sunrise);
    nightBring(w, nightCarry(w)); go(w, T(NIGHT.day * 4));
    expect(Math.floor(w.day!.pos[0])).toBe(HOUR.clear);
  });

  it('leaves out a list that is none', () => {
    const w = roomOf(1, undefined, 3, 'trip4'), was = hashWorld(w), good = nightCarry(w);
    for (const bad of [[], [1], good.slice(1), good.map(() => -1), good.map(() => 0.5), good.map(() => NaN), new Array(good.length), null, 'x'.repeat(good.length), { length: good.length }]) nightBring(w, bad);
    expect([hashWorld(w), good.length]).toEqual([was, 1 + MAX_SEATS * (1 + N_EL)]);
  });

  it('is left for the night by a party that walks off, where the land has something for them in it: dark, and nobody comes', () => {
    kept(LAMPS_LAND); const w = roomOf(1, undefined, 3, LAMPS_LAND); expect(staysUp(w)).toBe(true); expect(staysUp(roomOf(1))).toBe(false);
    expect(['way-3', 'before-camp', 'signe-0'].some((id) => { stand(w, id, 1); return make(w, 1); })).toBe(true);
    expect(isDark(w)).toBe(false);
    const m = markerOf(w.def, 'before-oldstones')!; for (let t = 0; t < T(120) && !isDark(w); t++) { w.bodies.x[0] = m.x; w.bodies.y[0] = m.y; go(w, 1); }
    expect([nightPhase(w), foes(w).length]).toEqual([NIGHT_PHASE.cold, 0]); expect(isDark(w)).toBe(true);
  });
});
