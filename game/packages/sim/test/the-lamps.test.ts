/** The lamps' story (land-tales.ts `lamps`, lamps.ts, stag.ts): the town by day and by night, the shaman who wears the antlers, the stag that turns on nobody without them, and how it ends. On a land dealt with it. */
import { describe, expect, it } from 'vitest';
import { EL, N_EL, WATCH, watchFires, watchShade, WOLF_PHASE, WOLVES, isGreyWolf, wolfPhase, wolvesNow, ECHO, HUNTER, echoWays, echoesNow, FOLK_DOES, folkDoes,
  ARCH, BTN, CARTER, CARTER_PHASE, carterDeer, carterLight, carterNow, carterPhase, DEER, DEER_COUNT, DEER_DOES, HOUR, KIND, MAX_BODIES, MAX_SEATS, NO_INPUT, STAG, STAG_PHASE, STOPS, STOP_PHASE, T, TALES, THING, antlered, carriedBy, deerNow, folkLine, herdOut, byStag, tooSoon, moment, MOMENTS, isDark, isStag, markerOf, opensNow, restore, ROAD_DEER, roadDeerNow, longShadow, shadowless, snapshot,
  elementId, looksHome, quantize, stagPhase, stagRound, step, stopLine, stopPhase, stonesNow, taleEnded, thingOf, toldOf, walking, type PlayerInput, type Room, type World,
} from '../src';
import { tickWolves } from '../src/wolves';
import { animalSet, startStag } from '../src/stag';
import { stonesFight } from '../src/trip';
import { STOP_SLOTS } from '../src/trip-stops';
import { kept } from './kept-land';
import { room } from './trip-walk';

const ID = 'landb18fe3d9' as Room;
const land = (): World => { kept(ID); return room(1, undefined, 3, ID); };
const k = (id: string) => STOPS.findIndex((s) => s.id === id) * STOP_SLOTS, mid = (w: World, id: string) => markerOf(w.def, STOPS.find((s) => s.id === id)!.at)!;
const X: PlayerInput = { ...NO_INPUT, buttons: BTN.use };
const inputs = (press = false): PlayerInput[] => Array.from({ length: MAX_SEATS }, (_, s) => (s || !press ? NO_INPUT : X));
function hold(w: World, at: { x: number; y: number }, secs: number, press = false): string[] {
  const said: string[] = [], b = w.bodies;
  for (let t = 0; t < Math.round(secs * 60); t++) {
    b.hp[0] = b.maxHp[0]; b.x[0] = at.x; b.y[0] = at.y; step(w, inputs(press && !t)); if (moment(w)) t--;
    const l = folkLine(w, [0]) ?? stopLine(w, [0]), text = l && `${l.who}: ${l.text}`; if (text && !said.includes(text)) said.push(text);
  }
  return said;
}
const comes = (w: World, m: { x: number; y: number }, secs: number): string[] => { hold(w, { x: m.x, y: m.y + 45 }, 2.5); return hold(w, m, secs); };
/** How many of a kind of body are within `near` u of seat 0. */
const count = (w: World, arch: number, kind: number = KIND.enemy, near = 60): number => { const b = w.bodies; let n = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === kind && b.arch[i] === arch && Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < near) n++; return n; };
/** It is night from here on, as at the end of a long day's walk. */
const night = (w: World): void => { w.trip!.far[0] = 0.8; w.day!.pos[0] = HOUR.late; };
/** The camp is beaten and seat 0 has the antlers. */
function antlers(w: World): void {
  w.trip!.stops[k('camp')] = STOP_PHASE.won; const f = markerOf(w.def, 'fire')!; hold(w, { x: f.x, y: f.y + 60 }, 0.1);
  const t = thingOf(w, THING.antlers)!; hold(w, t, 0.1); hold(w, t, 0.1, true);
}
const place = (w: World, x: number, y: number): void => { w.bodies.hp[0] = w.bodies.maxHp[0]; w.bodies.x[0] = x; w.bodies.y[0] = y; };
/** The whole fight, by somebody who stands before a stone until the stag has run into it, and then hurts it for all of a round. */
function beats(w: World): void {
  const m = mid(w, 'oldstones'), b = w.bodies;
  hold(w, { x: m.x, y: m.y + 4 }, 0.2);
  for (let r = 0; r < 6 && stagPhase(w) === STAG_PHASE.fight; r++) {
    const s = stonesNow(w)[5]; let x = m.x + (s.x - m.x) * 0.81, y = m.y + (s.y - m.y) * 0.81, ux = 0, uy = 0;
    for (let t = 0; t < T(40) && deerNow(w, 0).does !== DEER_DOES.lies; t++) {
      const g = deerNow(w, 0), aside = g.does === DEER_DOES.charges ? 3.4 : 0;
      if (g.does === DEER_DOES.paws) { const d = Math.hypot(s.x - g.x, s.y - g.y); ux = (s.x - g.x) / d; uy = (s.y - g.y) / d; x = s.x - ux * 2.6; y = s.y - uy * 2.6; }
      place(w, x - uy * aside, y + ux * aside); step(w, inputs());
    }
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && isStag(w, i)) b.hp[i] = 1;
    hold(w, m, 4);
  }
}
/** And gives it back what is its own. */
const gives = (w: World): void => { const g = deerNow(w, 0); hold(w, { x: g.x, y: g.y + 3 }, 1); hold(w, { x: g.x, y: g.y + 3 }, 0.2, true); };

describe('the lamps', () => {
  it('begins with Signe, who sends you to the town, and the town to whoever has the antlers', () => {
    const w = land(); expect(opensNow(w) * STOP_SLOTS).toBe(k('calm-signe'));
    expect(comes(w, markerOf(w.def, 'signe-0')!, 14).join('\n')).toMatch(/It isn't the oil![^]*That's the town/);
    const t = mid(w, 'town'), said = comes(w, t, 40).join('\n');
    expect(said).toMatch(/Halvard: It was one night![^]*Per: Somebody shot it[^]*Their shaman wears them/); expect(toldOf(w).map((q) => STOPS[q].id)).toContain('camp');
  });
  it('has a town of people by day, none with a shadow, and of shades after dark', () => {
    const w = land(), t = mid(w, 'town'); comes(w, t, 3);
    expect(stopPhase(w, 'town')).toBe(STOP_PHASE.ahead); expect(count(w, ARCH.shade)).toBe(0); expect([...w.trip!.lamps].some((v) => v > 0)).toBe(false);
    const folk = [...w.bodies.kind.keys()].filter((i) => w.bodies.kind[i] === KIND.ally); expect(folk.length).toBeGreaterThanOrEqual(5); expect(folk.every((i) => shadowless(w, i))).toBe(true);
    // (those who stood there by day are the same who wait by the lamp: never both)
    night(w); hold(w, { x: t.x, y: t.y + 60 }, 1); comes(w, t, 2);
    expect(stopPhase(w, 'town')).toBe(STOP_PHASE.fight); expect(count(w, ARCH.shade)).toBeGreaterThan(5); expect(count(w, ARCH.bystander, KIND.ally)).toBe(0); expect(count(w, ARCH.patient, KIND.ally)).toBe(4);
    // and in the morning it all begins again
    w.trip!.far[0] = 0; w.day!.pos[0] = HOUR.clear; hold(w, { x: t.x, y: t.y + 60 }, 1); comes(w, t, 2);
    expect(count(w, ARCH.shade) + count(w, ARCH.patient, KIND.ally)).toBe(0); expect(stopPhase(w, 'town')).toBe(STOP_PHASE.ahead);
  });
  it('has the shaman wear the antlers wherever he goes, and drop them where he falls', () => {
    const w = land(), f = markerOf(w.def, 'fire')!, b = w.bodies; expect(thingOf(w, THING.antlers)!.fixed).toBe(true);
    comes(w, { x: f.x, y: f.y + 20 }, 1);
    const i = antlered(w); expect(b.arch[i]).toBe(ARCH.shaman);
    hold(w, thingOf(w, THING.antlers)!, 0.1, true); expect(carriedBy(w, 0)).toBeNull();
    hold(w, { x: f.x, y: f.y + 20 }, 1); const t = thingOf(w, THING.antlers)!; expect([t.x, t.y]).toEqual([b.x[i], b.y[i]]);
    const at = { x: b.x[i], y: b.y[i] }; b.hp[i] = 0; hold(w, { x: f.x, y: f.y + 20 }, 0.5);
    expect(antlered(w)).toBe(-1); expect(thingOf(w, THING.antlers)!.fixed).toBe(false); expect(Math.hypot(thingOf(w, THING.antlers)!.x - at.x, thingOf(w, THING.antlers)!.y - at.y)).toBeLessThan(1.5);
    hold(w, thingOf(w, THING.antlers)!, 0.1, true); expect(carriedBy(w, 0)?.kind).toBe(THING.antlers);
  });
  it('has nothing at the old stones by day, and by night a herd that hurts nobody until the antlers are there', () => {
    const w = land(), m = mid(w, 'oldstones'), b = w.bodies;
    hold(w, { x: m.x, y: m.y + 5 }, 2); expect(herdOut(w)).toBe(false); expect(stagPhase(w)).toBe(STAG_PHASE.quiet);
    night(w); hold(w, { x: m.x, y: m.y + 5 }, 1); expect(herdOut(w)).toBe(true);
    const was = deerNow(w, 0); for (let t = 0; t < T(12); t++) { b.x[0] = m.x; b.y[0] = m.y + 9; step(w, inputs()); }
    expect(b.hp[0]).toBe(b.maxHp[0]); expect(stagPhase(w)).toBe(STAG_PHASE.quiet); expect(Math.hypot(deerNow(w, 0).x - was.x, deerNow(w, 0).y - was.y)).toBeGreaterThan(1);
    // by day they do not make it come
    const u = land(); antlers(u); hold(u, { x: m.x, y: m.y + 5 }, 2); expect(stagPhase(u)).toBe(STAG_PHASE.quiet);
    night(u); hold(u, { x: m.x, y: m.y + 5 }, 1); expect(stagPhase(u)).toBe(STAG_PHASE.fight); expect(stopPhase(u, 'oldstones')).toBe(STOP_PHASE.fight);
  });
  it('leaves nothing of the stones in the world for a party far off, and begins the round anew when they are back', () => {
    const w = land(), m = mid(w, 'oldstones'); antlers(w); night(w); hold(w, { x: m.x, y: m.y + 5 }, 1); expect(count(w, ARCH.lamp)).toBe(5);
    hold(w, { x: m.x, y: m.y + 90 }, 0.2); expect(count(w, ARCH.lamp, KIND.enemy, 200) + count(w, ARCH.wolf, KIND.enemy, 200) + count(w, ARCH.herd, KIND.ally, 200)).toBe(0); expect(stagPhase(w)).toBe(STAG_PHASE.quiet);
    hold(w, { x: m.x, y: m.y + 5 }, 1); expect(stagPhase(w)).toBe(STAG_PHASE.fight);
  });
  it('stands a party that fell there outside the ring, with the antlers left where they fell', () => {
    const w = land(), m = mid(w, 'oldstones'), b = w.bodies; antlers(w); night(w); hold(w, { x: m.x, y: m.y + 4 }, 1);
    // (alone they get back up where they lie the first time)
    for (let n = 0; n < 2; n++) { b.hp[0] = -200; for (let t = 0; t < T(16) && (!t || b.downed[0]); t++) step(w, inputs()); }
    expect(b.downed[0]).toBe(0); expect(Math.hypot(b.x[0] - m.x, b.y[0] - m.y)).toBeGreaterThan(25);
    const t = thingOf(w, THING.antlers)!; expect(t.fixed).toBe(false); expect(t.by).toBe(-1); expect(Math.hypot(t.x - m.x, t.y - m.y)).toBeLessThan(8);
  });
  it('ends when the stag has its antlers: the town is lit for good, its people have their shadows, and the innkeeper hangs up coats', () => {
    const w = land(), m = mid(w, 'oldstones'), t = mid(w, 'town'), inn = markerOf(w.def, 'inn')!; antlers(w); night(w); beats(w); expect(stagPhase(w)).toBe(STAG_PHASE.kneels); expect(taleEnded(w)).toBe(false);
    gives(w); expect(stagPhase(w)).toBe(STAG_PHASE.over); expect(taleEnded(w)).toBe(true); expect(herdOut(w)).toBe(true);
    // whole again, all of them turn to the town, where they walk next
    const g = deerNow(w, 0); expect(looksHome(w)).toBe(false); hold(w, { x: g.x, y: g.y + 3 }, 8); expect(looksHome(w)).toBe(true);
    for (let n = 0; n < STAG.herd; n++) { const q = deerNow(w, n), a = Math.atan2(t.y - q.y, t.x - q.x) - q.face * 2 * Math.PI; expect(Math.cos(a)).toBeGreaterThan(0.99); }
    for (const id of TALES.lamps.over) if (markerOf(w.def, STOPS.find((s) => s.id === id)!.at)) expect(stopPhase(w, id), id).toBe(STOP_PHASE.won);
    hold(w, { x: m.x, y: m.y + 95 }, 1); expect([herdOut(w), looksHome(w)]).toEqual([false, false]);
    // the animals walk through the dark street, past whoever stands in it: nobody says a word, and shadows and lamps come back one after the other
    const lit = (): number => [0, 1, 2, 3, 4].filter((n) => w.trip!.lamps[n]).length, none = (): number => { let n = 0; for (let i = 0; i < MAX_BODIES; i++) if (shadowless(w, i)) n++; return n; };
    expect(comes(w, t, 0.5)).toEqual([]); expect([walking(w), herdOut(w), lit()]).toEqual([true, true, 0]); expect(none()).toBeGreaterThanOrEqual(4);
    const from = deerNow(w, 0), hp = w.bodies.hp[0], all = none(); let least = Infinity, some = false, few = false; expect(Math.hypot(from.x - t.x, from.y - t.y)).toBeGreaterThan(35);
    for (let q = 0; q < 30; q++) { expect(hold(w, t, 1)).toEqual([]); for (let n = 0; n < STAG.herd; n++) { const g = deerNow(w, n); least = Math.min(least, Math.hypot(g.x - t.x, g.y - t.y)); } some ||= lit() > 0 && lit() < 5; few ||= none() > 0 && none() < all; }
    expect([some, few, none(), w.bodies.hp[0]]).toEqual([true, true, 0, hp]); expect(least).toBeGreaterThan(1.9); expect(least).toBeLessThan(3.5);
    const said = hold(w, t, 25).join('\n'); expect(said).toMatch(/Signe: They're staying lit![^]*Halvard: One night a year. I've had it put on a sign.[^]*Signe: Take my can/); expect(w.items!.prize[0]).toBeGreaterThan(0); expect(count(w, ARCH.shade)).toBe(0); expect([0, 1, 2, 3, 4].every((n) => w.trip!.lamps[n] > 0)).toBe(true);
    for (let i = 0; i < MAX_BODIES; i++) expect(shadowless(w, i)).toBe(false);
    expect(Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => longShadow(w, i)).length).toBe(1);   // Per's
    hold(w, { x: t.x, y: t.y + 95 }, 1); expect(herdOut(w)).toBe(false); comes(w, t, 1); expect(walking(w)).toBe(false); expect(lit()).toBe(5);
    expect(hold(w, { x: inn.x, y: inn.y + 2 }, 25).join('\n')).toMatch(/hooks are for coats/);
    hold(w, { x: m.x, y: m.y + 5 }, 1); expect(herdOut(w)).toBe(false); expect(stagPhase(w)).toBe(STAG_PHASE.over);
  });
  it('takes no antlers while it only lies there stunned, and nobody puts them down by asking', () => {
    const w = land(); night(w); antlers(w); const m = mid(w, 'oldstones'); comes(w, m, 1); startStag(w, 0); animalSet(w, 0, m.x + 4, m.y + 6, 1, 0, DEER_DOES.lies);
    const by = { x: m.x + 4, y: m.y + 8 }; hold(w, by, 0.1); expect([tooSoon(w, 0), byStag(w, 0)]).toEqual([true, false]);
    hold(w, by, 0.1, true); expect([thingOf(w, THING.antlers)?.by, stagPhase(w)]).toEqual([0, STAG_PHASE.fight]);
  });
  it('stands still as the stag calls, as it strikes the ground and as it is whole again, each once, and it is on its feet when that is over', () => {
    const w = land(); night(w); antlers(w); comes(w, mid(w, 'oldstones'), 1);
    const seen = (): string[] => (['calls', 'strikes', 'whole'] as const).filter((n) => w.moment!.n[4] & (1 << MOMENTS[n].id)), m = mid(w, 'oldstones'); expect(seen()).toEqual([]);
    startStag(w, 0); w.stag!.at[1] = 2 / 3; animalSet(w, 0, m.x + 4, m.y + 6, 1, 0, DEER_DOES.lies);
    for (let t = 0; t < 5 && !moment(w); t++) step(w, inputs());
    expect([moment(w)?.name, stagRound(w)]).toEqual(['calls', 1]); const clock = w.clock[0], at = deerNow(w, 0); while (moment(w)) step(w, inputs());
    expect([w.clock[0], deerNow(w, 0)]).toEqual([clock, at]); step(w, inputs()); expect(deerNow(w, 0).does).toBe(DEER_DOES.runs);
    // (the same round fought again is not stopped again: it gets up by itself)
    startStag(w, 0); w.stag!.at[1] = 2 / 3; animalSet(w, 0, m.x + 4, m.y + 6, 1, 0, DEER_DOES.lies); for (let t = 0; t < 5; t++) step(w, inputs());
    expect([moment(w), deerNow(w, 0).does]).toEqual([undefined, DEER_DOES.rises]);
    beats(w); expect(seen()).toEqual(['calls', 'strikes']); gives(w); expect([seen(), stagPhase(w)]).toEqual([['calls', 'strikes', 'whole'], STAG_PHASE.over]);
  });
  it('has the animals gone by already for a party that comes to the town by day, and hurries nobody who leaves', () => {
    const over = (): World => { const w = land(), m = mid(w, 'oldstones'); antlers(w); night(w); beats(w); gives(w); hold(w, { x: m.x, y: m.y + 95 }, 1); return w; };
    const w = over(), t = mid(w, 'town'); w.trip!.far[0] = 0; w.day!.pos[0] = HOUR.clear;
    expect(comes(w, t, 25).join('\n')).toMatch(/It walked right down the middle/); expect([walking(w), herdOut(w), w.trip!.lamps[0]]).toEqual([false, false, 1]);
    const u = over(); comes(u, t, 3); expect(walking(u)).toBe(true); const s = snapshot(u), go = (): string => { hold(u, t, 5); return JSON.stringify([u.stag, u.trip, u.folk]); }, one = go(); restore(u, s); expect(go()).toBe(one);
    hold(u, { x: t.x, y: t.y + 120 }, 0.2); expect([walking(u), herdOut(u), u.trip!.lamps[0]]).toEqual([false, false, 1]);
  });
  it('walks through the town for whoever comes there, also with a friend still at the old stones', () => {
    const w = land(), m = mid(w, 'oldstones'), t = mid(w, 'town'), b = w.bodies; antlers(w); night(w); beats(w); gives(w);
    w.seats.active[1] = 1; b.kind[1] = KIND.wizard; b.hp[1] = b.maxHp[1] = 100; let lit = -1, said = 0;
    const both = (at: { x: number; y: number }, secs: number): void => { for (let q = 0; q < secs * 60; q++) { b.x[1] = m.x + 6; b.y[1] = m.y; b.hp[1] = 100; said += hold(w, at, 1 / 60).length; } };
    both({ x: t.x, y: t.y + 45 }, 2.5); both(t, 1); lit = w.trip!.lamps.filter((v) => v > 0).length; expect([walking(w), lit, said]).toEqual([true, 0, 0]);
    both(t, 55); expect([w.trip!.lamps[0], said > 0]).toEqual([1, true]);
  });
  it('has deer beside the roads that watch you by day, charge as smoke after dark and leave off, and run from you once it is over', () => {
    const w = land(), b = w.bodies, d = w.deer!, away = (): number => DEER_COUNT - [...Array(DEER_COUNT).keys()].filter((n) => d.state[20 + n * 4] !== ROAD_DEER.away).length;
    expect(d.state[0]).toBeGreaterThanOrEqual(3);
    const home = { x: d.at[7], y: d.at[8] }, by = { x: home.x + 5, y: home.y + 4 };
    hold(w, by, 6); expect(b.hp[0]).toBe(b.maxHp[0]); let now = roadDeerNow(w); expect(now.length).toBe(3); expect(now.every((n) => n.does === ROAD_DEER.stands && !n.smoke && n.watched)).toBe(true);
    // after dark whoever stands there is run down, a few times, and then they are gone
    night(w); let hurt = 0, runs = 0, was = -1; const seen = new Set<number>();
    for (let t = 0; t < T(20); t++) { b.hp[0] = b.maxHp[0]; b.x[0] = by.x; b.y[0] = by.y; b.kx[0] = b.ky[0] = 0; step(w, inputs()); if (b.hp[0] < b.maxHp[0]) hurt++; for (const n of roadDeerNow(w)) seen.add(n.does); const c = [0, 1, 2].findIndex((n) => d.state[20 + n * 4] === ROAD_DEER.charges); if (c >= 0 && was !== c) runs++; was = c; }
    expect(runs).toBe(DEER.runs); expect(hurt).toBeGreaterThanOrEqual(3); expect(seen.has(ROAD_DEER.starts) && seen.has(ROAD_DEER.flees)).toBe(true); expect(away()).toBe(3); expect(count(w, ARCH.herd, KIND.ally, 400)).toBe(0);
    // whoever steps aside as one starts to run isn't touched
    hold(w, { x: home.x, y: home.y + 70 }, 1); expect(away()).toBe(0); let [x, y] = [by.x, by.y]; b.hp[0] = b.maxHp[0];
    for (let t = 0; t < T(14); t++) {
      const c = roadDeerNow(w).find((n) => n.does === ROAD_DEER.charges || (n.does === ROAD_DEER.starts && n.t > T(DEER.starts * DEER.tracks))), l = c && Math.hypot(x - c.x, y - c.y);
      if (c && l) { x -= ((y - c.y) / l) * 0.09; y += ((x - c.x) / l) * 0.09; } else { x += Math.max(-0.05, Math.min(0.05, by.x - x)); y += Math.max(-0.05, Math.min(0.05, by.y - y)); }
      b.x[0] = x; b.y[0] = y; step(w, inputs());
    }
    expect(b.hp[0]).toBe(b.maxHp[0]); expect(away()).toBe(3);
    // with everybody down they stay where they are, and are off without another run
    hold(w, { x: home.x, y: home.y + 70 }, 1); hold(w, by, 3); b.downed[0] = 1; b.hp[0] = -50; let jump = 0;
    for (let t = 0, old = roadDeerNow(w); t < T(2); t++) { b.x[0] = by.x; b.y[0] = by.y; step(w, inputs()); const next = roadDeerNow(w); for (const n of next) { const o = old.find((q) => q.n === n.n); if (o) jump = Math.max(jump, Math.hypot(o.x - n.x, o.y - n.y)); } old = next; }
    expect(jump).toBeLessThan(0.5); b.downed[0] = 0; b.hp[0] = b.maxHp[0];
    // over: they run before anybody is near
    w.trip!.stops[k('oldstones')] = STOP_PHASE.won; hold(w, { x: home.x, y: home.y + 70 }, 1); b.hp[0] = b.maxHp[0]; hold(w, { x: home.x, y: home.y + 6 }, 0.5); now = roadDeerNow(w); expect(now.some((n) => n.does === ROAD_DEER.flees)).toBe(true); expect(now.every((n) => !n.smoke)).toBe(true);
    const s = snapshot(w), go = (): string => { hold(w, { x: home.x, y: home.y + 6 }, 4); return JSON.stringify([w.deer, [...b.x]]); }, one = go(); restore(w, s); expect(go()).toBe(one);
  });
  it('gets dark on the way there', () => {
    const w = land(), hours: number[] = []; for (const far of [0, 0.3, 0.45, 0.6, 1]) { w.trip!.far[0] = far; hold(w, { x: w.bodies.x[0], y: w.bodies.y[0] }, 130); hours.push(w.day!.pos[0]); }
    expect(hours).toEqual([...hours].sort((a, b) => a - b)); expect(hours[0]).toBe(HOUR.clear); expect(hours[4]).toBe(HOUR.late); expect(isDark(w)).toBe(true);
  }, 90_000); // (eleven minutes of play)
  it('plays the same after a rollback, at the camp, in the fight and at the end', () => {
    const w = land(), m = mid(w, 'oldstones'); antlers(w); night(w); hold(w, { x: m.x, y: m.y + 4 }, 6);
    const s = snapshot(w), go = (): string => { for (let t = 0; t < 300; t++) step(w, inputs()); return JSON.stringify([w.stag!.state, w.carry, w.trip, w.folk, [...w.bodies.x], w.day]); };
    const one = go(); restore(w, s); expect(go()).toBe(one);
  });
  it('is no fight for a party that has left the stones, and by day the lost rounds are forgotten before anybody sees them', () => {
    const w = land(), m = mid(w, 'oldstones'); antlers(w); night(w); hold(w, { x: m.x, y: m.y + 4 }, 1); startStag(w, 1); hold(w, { x: m.x, y: m.y + 4 }, 1);
    expect(stopPhase(w, 'oldstones')).toBe(STOP_PHASE.fight); expect(stonesFight(w, m.x + 20, m.y)).toBe(true);
    hold(w, { x: m.x, y: m.y + 90 }, 1); expect([stopPhase(w, 'oldstones'), stagRound(w), w.enc.state[1]]).toEqual([STOP_PHASE.ahead, 1, 0]);
    w.trip!.far[0] = 0; w.day!.pos[0] = HOUR.clear; hold(w, { x: m.x, y: m.y + 60 }, 0.2); expect([herdOut(w), stagPhase(w), stagRound(w)]).toEqual([false, STAG_PHASE.quiet, 0]);
  });
  it('lets go of a town that everybody has left at night, and lets Halvard finish when it gets dark as he talks', () => {
    const w = land(), t = mid(w, 'town'); night(w); comes(w, t, 2); expect(stopPhase(w, 'town')).toBe(STOP_PHASE.fight);
    hold(w, { x: t.x + 130, y: t.y }, 1); expect([stopPhase(w, 'town'), count(w, ARCH.shade, KIND.enemy, 400), w.enc.state[1]]).toEqual([STOP_PHASE.ahead, 0, 0]);
    const u = land(); comes(u, t, 2.5); u.trip!.far[0] = 0.8; u.day!.pos[0] = HOUR.late; hold(u, t, 40); expect(stopPhase(u, 'town')).toBe(STOP_PHASE.fight);
  });

  /** Bo has told seat 0 all he has to, by night, and they are about to go. */
  const withBo = (): { w: World; said: string[] } => { const w = land(); night(w); return { w, said: comes(w, markerOf(w.def, 'bo-0')!, 24) }; };
  /** Seat 0 at the cart's side, u off it and u ahead, for so many s or until `till`. */
  const beside = (w: World, secs: number, off = 3, on = 0, till = (): boolean => false): void => { for (let t = 0; t < T(secs) && !till(); t++) { const c = carterNow(w); if (!c) return; const a = c.face * Math.PI * 2; place(w, c.x + Math.cos(a) * on - Math.sin(a) * off, c.y + Math.sin(a) * on + Math.cos(a) * off); step(w, inputs()); } };

  it('has Bo by the road after dark, who goes on only with somebody in his light, and gets there', () => {
    const day = land(); comes(day, markerOf(day.def, 'bo-0')!, 3); expect(carterPhase(day)).toBe(CARTER_PHASE.none);
    const { w, said } = withBo(), from = carterNow(w)!;
    expect(said[0]).toMatch(/^Bo: Quick, in here/); expect(carterPhase(w)).toBe(CARTER_PHASE.walks);
    hold(w, { x: from.x + 16, y: from.y }, 2); const at = carterNow(w)!; hold(w, { x: at.x + 16, y: at.y }, 3);
    expect(Math.hypot(carterNow(w)!.x - at.x, carterNow(w)!.y - at.y)).toBeLessThan(0.1);
    // (whoever stands in their way meets the deer first)
    let shades = 0, inside = 0, deer = 0;
    for (let t = 0; t < T(100) && carterPhase(w) === CARTER_PHASE.walks; t++) {
      const c = carterNow(w)!, q = carterDeer(w), d = q ? Math.hypot(q.x - c.x, q.y - c.y) : 1; place(w, c.x + (q ? ((q.x - c.x) / d) * 3.4 : 3.4), c.y + (q ? ((q.y - c.y) / d) * 3.4 : 0)); step(w, inputs());
      const l = carterLight(w), b = w.bodies; deer += carterDeer(w)?.t === 1 ? 1 : 0;
      for (let i = MAX_SEATS; l && i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.shade && b.hp[i] > 0) { shades++; if (Math.hypot(b.x[i] - l.x, b.y[i] - l.y) < l.r - 1) inside++; }
    }
    expect(carterPhase(w)).toBe(CARTER_PHASE.there); expect(deer).toBeGreaterThan(4); expect(shades).toBeGreaterThan(100); expect(inside / shades).toBeLessThan(0.03);
    const end = carterNow(w)!;
    expect(hold(w, { x: end.x, y: end.y + 3 }, 14).join(' ')).toMatch(/Some turnips/);
    hold(w, { x: end.x, y: end.y + 70 }, 1); expect(carterPhase(w)).toBe(CARTER_PHASE.gone);
  });

  it("loses his lamp to the deer when nobody is in their way, and has it back by Fire", () => {
    const { w } = withBo(); beside(w, 60, 3, -3, () => !carterLight(w));
    expect(carterLight(w)).toBeUndefined(); expect(folkLine(w, [0])?.text).toMatch(/out! Fire!/);
    const at = carterNow(w)!; beside(w, 2); expect(Math.hypot(carterNow(w)!.x - at.x, carterNow(w)!.y - at.y)).toBe(0);
    const b = w.bodies; let i = -1; for (let q = MAX_SEATS; q < MAX_BODIES; q++) if (b.kind[q] === KIND.enemy && b.arch[q] === ARCH.lamp && Math.hypot(b.x[q] - at.x, b.y[q] - at.y) < 0.1) i = q;
    expect(i).toBeGreaterThan(0);
    for (let t = 0; t < T(CARTER.catches) + 2; t++) { b.burn[i] = 5; place(w, at.x + 3, at.y); step(w, inputs()); }
    expect(carterLight(w)?.r).toBe(CARTER.light);
    // everybody gone: he is where he was
    const m = markerOf(w.def, 'bo')!; hold(w, { x: m.x, y: m.y + 120 }, 1); expect(carterPhase(w)).toBe(CARTER_PHASE.none);
  });

  it('stops where he is when it gets light, and stands still far from where he began', () => {
    const { w } = withBo(), b = w.bodies, far = (): number => { const m = markerOf(w.def, 'bo')!, c = carterNow(w)!; return Math.hypot(c.x - m.x, c.y - m.y); };
    for (let t = 0; t < T(100) && carterPhase(w) === CARTER_PHASE.walks && far() < 74; t++) { const c = carterNow(w)!, q = carterDeer(w), d = q ? Math.hypot(q.x - c.x, q.y - c.y) : 1; place(w, c.x + (q ? ((q.x - c.x) / d) * 3.4 : 3.4), c.y + (q ? ((q.y - c.y) / d) * 3.4 : 0)); step(w, inputs()); }
    const c = carterNow(w)!, i = b.arch.findIndex((q, k) => q === ARCH.bystander && b.kind[k] === KIND.ally && Math.hypot(b.x[k] - c.x, b.y[k] - c.y) < 3);
    expect(folkDoes(w, i)?.does).toBe(FOLK_DOES.goes);
    hold(w, { x: c.x + 16, y: c.y }, 1); expect(folkDoes(w, i)?.does).not.toBe(FOLK_DOES.goes);
    w.day!.pos[0] = HOUR.clear; beside(w, 3); expect(carterPhase(w)).toBe(CARTER_PHASE.none); expect(carterDeer(w)).toBeUndefined();
    for (let k = MAX_SEATS; k < MAX_BODIES; k++) expect(b.kind[k] === KIND.enemy && b.arch[k] === ARCH.shade && b.hp[k] > 0 && !w.trip!.stop[k]).toBe(false);
  });

  it('is the same after a rollback on the way', () => {
    const { w } = withBo(); beside(w, 9); const snap = snapshot(w); beside(w, 8); const a = JSON.stringify([carterNow(w), carterDeer(w)]); restore(w, snap); beside(w, 8); expect(JSON.stringify([carterNow(w), carterDeer(w)])).toBe(a);
  });

  it('has the shadows act out that night after dark, from the inn all the way to the camp, and none of it in the town until its fight is won', () => {
    const w = land(), ways = echoWays(w)!, inn = markerOf(w.def, 'inn')!, fire = markerOf(w.def, 'fire')!, far = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
    expect(far(ways.run[0], inn)).toBe(0); expect(far(ways.run[ways.run.length - 1], fire)).toBeLessThan(60);
    // (no leap across the land)
    expect(Math.max(...ways.run.slice(1).map((m, n) => far(m, ways.run[n])))).toBeLessThan(30);
    expect(echoesNow(w, ways, 409)).toEqual([]);
    w.day!.pos[0] = HOUR.late;
    const town = markerOf(w.def, 'town')!, at = (t: number): string[] => echoesNow(w, ways, t).map((e) => e.who);
    expect(echoesNow(w, ways, 409).filter((e) => far(e, town) < ECHO.town)).toEqual([]); expect(at(409)).toContain('keeper');
    w.trip!.stops[STOPS.findIndex((s) => s.id === 'town') * STOP_SLOTS] = STOP_PHASE.won;
    expect(at(409)).toEqual(expect.arrayContaining(['stag', 'hunter'])); expect(at(422)).toEqual(expect.arrayContaining(['goblin', 'other', 'keeper'])); expect(at(422)).not.toContain('stag');
    // when it is over, one is left, and walks off the land
    for (let k = 0; k < STOPS.length; k++) w.trip!.stops[k * STOP_SLOTS] = STOP_PHASE.won;
    expect(at(40)).toEqual(['last']); expect(far(ways.last[0], town)).toBeLessThan(20);
    expect(Math.min(...w.def.markers.filter((m) => /^onward-\d+$/.test(m.id)).map((m) => far(m, ways.last[ways.last.length - 1])))).toBeLessThan(12);
  });

  it('has Egil up a tree beside the road, who says what the stag has to be before anybody can give it anything, and is still up there after', () => {
    const w = land(), tree = markerOf(w.def, 'egil')!, road = markerOf(w.def, 'before-calm-egil')!, b = w.bodies, off = { x: tree.x, y: tree.y + 50 };
    hold(w, off, 2); const said = hold(w, road, 32);
    expect(said.join(' ')).toMatch(/make it solid first/); expect(said.join(' ')).toMatch(/ran into a stone/); expect(said.join(' ')).toMatch(/old stones/);
    const his = Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => b.kind[i] === KIND.ally && b.arch[i] === ARCH.bystander && Math.hypot(b.x[i] - tree.x, b.y[i] - tree.y) < 0.1);
    expect(his).toHaveLength(1); expect(shadowless(w, his[0])).toBe(true);
    // (nobody walks through the trunk)
    b.x[0] = tree.x; b.y[0] = tree.y + 2.5; for (let n = 0; n < 120; n++) step(w, Array.from({ length: MAX_SEATS }, () => ({ ...NO_INPUT, moveY: -127 })));
    expect(Math.hypot(b.x[0] - tree.x, b.y[0] - tree.y)).toBeGreaterThan(HUNTER.r);
    for (let k = 0; k < STOPS.length; k++) w.trip!.stops[k * STOP_SLOTS] = STOP_PHASE.won;
    expect(taleEnded(w)).toBe(true); hold(w, off, 3);
    expect(hold(w, road, 5)).toContain('Egil: Are you sure?');
  });

  /** Somewhere on the open road, far from every stop, and one more wizard beside them. */
  const openRoad = (w: World): { x: number; y: number } => markerOf(w.def, 'road-0-6')!;
  const withFire = (w: World, seat = 0): void => { w.seats.weapon[seat] = EL.fire; w.seats.weaponUses[seat] = 30; w.seats.weaponEls[seat * N_EL + EL.fire - 1] = 1; };
  const gap = (w: World): number => Math.min(...wolvesNow(w).map((n) => Math.hypot(n.x - w.bodies.x[0], n.y - w.bodies.y[0])));

  it('has wolves go along with the party by day, at a distance, and run from whoever comes at them', () => {
    const w = land(), m = openRoad(w); w.day!.pos[0] = HOUR.clear;
    hold(w, m, WOLVES.first + 6); expect(wolfPhase(w)).toBe(WOLF_PHASE.follows); expect(wolvesNow(w)).toHaveLength(WOLVES.day);
    expect(gap(w)).toBeGreaterThan(WOLVES.shy); expect(gap(w)).toBeLessThan(20); expect(count(w, ARCH.greyWolf)).toBe(0);
    const [n] = wolvesNow(w), d = gap(w); hold(w, { x: m.x + (n.x - m.x) * 0.6, y: m.y + (n.y - m.y) * 0.6 }, 0.1); expect(wolfPhase(w)).toBe(WOLF_PHASE.off);
    hold(w, m, 2); expect(gap(w)).toBeGreaterThan(d); hold(w, m, 5); expect(wolvesNow(w)).toHaveLength(0);
    // (near a stop there are none)
    const near = land(), town = mid(near, 'town'); near.day!.pos[0] = HOUR.clear; hold(near, { x: town.x + 20, y: town.y }, WOLVES.first + 6); expect(wolfPhase(near)).toBe(WOLF_PHASE.none);
  });

  it('has them hunt after dark, but none comes into the light of a weapon with Fire in it', () => {
    const w = land(), m = openRoad(w), b = w.bodies; night(w);
    hold(w, m, WOLVES.first + 4); expect(wolfPhase(w)).toBe(WOLF_PHASE.hunts); expect(count(w, ARCH.greyWolf)).toBe(WOLVES.night);
    const snap = snapshot(w); let hurt = 0;
    const waits = (secs: number, fire: boolean): number => { hurt = 0; let least = Infinity; for (let t = 0; t < secs * 60; t++) { if (fire) withFire(w); b.hp[0] = b.maxHp[0]; place(w, m.x, m.y); step(w, inputs()); hurt += b.maxHp[0] - b.hp[0]; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (isGreyWolf(w, i)) least = Math.min(least, Math.hypot(b.x[i] - m.x, b.y[i] - m.y)); } return least; };
    waits(14, false); expect(hurt).toBeGreaterThan(10);
    restore(w, snap); expect(waits(14, true)).toBeGreaterThan(WOLVES.light); expect(hurt).toBe(0);
    // (with nobody to be had they give up)
    waits(WOLVES.bored + 6, true); expect(wolfPhase(w)).toBe(WOLF_PHASE.none); expect(count(w, ARCH.greyWolf)).toBe(0);
    // the same again from the same moment
    restore(w, snap); hold(w, m, 5); const a = JSON.stringify([...b.x]); restore(w, snap); hold(w, m, 5); expect(JSON.stringify([...b.x])).toBe(a);
  });

  it('leaves nobody bitten by themselves because of where somebody else is, and runs off from a party that is all down', () => {
    const w = land(), m = openRoad(w), town = mid(w, 'town'), b = w.bodies; night(w);
    w.seats.active[1] = 1; b.kind[1] = KIND.wizard; b.maxHp[1] = b.hp[1] = 100; b.downed[1] = 0;
    const both = (secs: number): void => { for (let t = 0; t < secs * 60; t++) { b.hp[0] = b.maxHp[0]; b.hp[1] = b.maxHp[1]; b.x[0] = town.x + 30; b.y[0] = town.y; b.x[1] = m.x; b.y[1] = m.y; step(w, inputs()); } };
    both(WOLVES.first + 10); expect(wolfPhase(w)).toBe(WOLF_PHASE.hunts);
    b.downed[0] = b.downed[1] = 1; tickWolves(w); expect(count(w, ARCH.greyWolf, KIND.enemy, 1e4)).toBeGreaterThan(0); expect(wolfPhase(w)).toBe(WOLF_PHASE.leaves);
  });

  it('has the last of a beaten pack run, and none of them hunt once the story is over', () => {
    const w = land(), m = openRoad(w), b = w.bodies; night(w);
    hold(w, m, WOLVES.first + 4); let n = 0;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (isGreyWolf(w, i) && n++ < 2) b.hp[i] = 0;
    hold(w, m, 0.5); expect(wolfPhase(w)).toBe(WOLF_PHASE.leaves); hold(w, m, 8); expect(wolvesNow(w)).toHaveLength(0); expect(count(w, ARCH.greyWolf)).toBe(0);
    const done = land(); night(done); for (let q = 0; q < STOPS.length; q++) done.trip!.stops[q * STOP_SLOTS] = STOP_PHASE.won;
    hold(done, m, WOLVES.first + 14); expect(count(done, ARCH.greyWolf)).toBe(0); expect(wolfPhase(done)).toBe(WOLF_PHASE.follows);
  });

  describe("the goblins' camp after dark", () => {
    const up = (w: World): number => w.trip!.stops[k('camp') + 1], lit = (w: World): number => watchFires(w).filter((f) => f.lit).length;
    /** Those of the camp's list with these numbers, by body. */
    const who = (w: World, ns: readonly number[]): number[] => ns.map((n) => w.bodies.kind.findIndex((q, i) => q === KIND.enemy && w.trip!.stop[i] === k('camp') / STOP_SLOTS + 1 && w.trip!.place[i] === n));
    const shades = (w: World): number[] => Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => watchShade(w, i) && w.bodies.hp[i] > 0);
    const from = (w: World, i: number, m: { x: number; y: number }): number => Math.hypot(w.bodies.x[i] - m.x, w.bodies.y[i] - m.y);

    it('has fires round it that burn only at night, some of its goblins out by them, and shades that stay outside', () => {
      const w = land(), f = mid(w, 'camp'), off = { x: f.x, y: f.y + 45 };
      expect(watchFires(w)).toHaveLength(WATCH.fires); hold(w, off, 6); expect(lit(w)).toBe(0); expect(shades(w)).toHaveLength(0);
      const n = land(); night(n); hold(n, off, 20); expect(lit(n)).toBe(WATCH.fires); expect(shades(n)).toHaveLength(WATCH.shades);
      const out = who(n, WATCH.feeders); for (const i of out) expect(Math.min(...watchFires(n).map((m) => from(n, i, m)))).toBeLessThan(9);
      let least = Infinity; for (let t = 0; t < 40; t++) { hold(n, off, 0.5); for (const i of shades(n)) least = Math.min(least, ...watchFires(n).map((m) => from(n, i, m))); }
      expect(least).toBeGreaterThan(WATCH.light); for (const i of out) expect(n.bodies.hp[i]).toBe(n.bodies.maxHp[i]);
      n.day!.pos[0] = HOUR.clear; n.trip!.far[0] = 0.2; hold(n, off, 1); expect(lit(n)).toBe(0); expect(shades(n)).toHaveLength(0);
    });
    it('lets you meet one by a fire without the others, who come in one after another once the camp is awake', () => {
      const w = land(), f = mid(w, 'camp'); night(w); hold(w, { x: f.x, y: f.y + 45 }, 3);
      const [i] = who(w, [WATCH.feeders[2]]), b = w.bodies, d = from(w, i, f); hold(w, { x: b.x[i] + ((b.x[i] - f.x) / d) * 8, y: b.y[i] + ((b.y[i] - f.y) / d) * 8 }, 0.1);
      expect(up(w) & (1 << 25)).toBeTruthy(); expect(up(w) & (2 | (1 << 23) | (1 << 24) | (1 << 26))).toBe(0); expect(stopPhase(w, 'camp')).toBe(STOP_PHASE.fight);
      const all = land(); night(all); hold(all, { x: f.x, y: f.y + 45 }, 3); all.trip!.stops[k('camp') + 1] = 1; const joined = (): number => WATCH.feeders.filter((_, q) => up(all) & (1 << (23 + q))).length;
      hold(all, { x: f.x, y: f.y + 45 }, WATCH.joins - 1); expect(joined()).toBe(0); hold(all, { x: f.x, y: f.y + 45 }, 2); expect(joined()).toBe(1); hold(all, { x: f.x, y: f.y + 45 }, WATCH.apart * 3); expect(joined()).toBe(4);
    });
    it('lets the shades in at a fire that Water has put out, who are at the goblins without waking them, until Fire or a goblin lights it', () => {
      const w = land(), f = mid(w, 'camp'), off = { x: f.x, y: f.y + 45 }, b = w.bodies; night(w); hold(w, off, 12);
      const calm = snapshot(w), [one] = watchFires(w), b0 = (over: Partial<PlayerInput>, n: number): void => { for (let q = 0; q < n; q++) step(w, [quantize({ ...NO_INPUT, aimX: (one.x - b.x[0]) * 32, aimY: (one.y - b.y[0]) * 32, ...over }), ...inputs().slice(1)]); };
      const sprays = (el: 'water' | 'fire'): void => { place(w, one.x + 4, one.y + 1); b0({ press0: elementId(el) }, 1); b0({ buttons: BTN.force }, 40); b0({}, 2); };
      sprays('water'); expect(lit(w)).toBe(WATCH.fires - 1); sprays('fire'); expect(lit(w)).toBe(WATCH.fires); restore(w, calm);
      const snap = snapshot(w), camp = Array.from({ length: 8 }, (_, n) => n), health = (): number => who(w, camp).reduce((s, i) => s + (i < 0 ? 0 : Math.max(0, b.hp[i])), 0), was = health();
      for (let t = 0; t < 60; t++) { w.watch!.out.fill(1, 1, 3); hold(w, off, 0.5); }
      expect(health()).toBeLessThan(was); expect(up(w)).toBe(0);
      const bitten = snapshot(w); w.day!.pos[0] = HOUR.clear; w.trip!.far[0] = 0.2; hold(w, off, 1.5); expect(isDark(w)).toBe(false); expect(up(w)).toBe(0); restore(w, bitten); const at = JSON.stringify([...b.x, ...b.hp]);
      restore(w, snap); for (let t = 0; t < 60; t++) { w.watch!.out.fill(1, 1, 3); hold(w, off, 0.5); } expect(JSON.stringify([...b.x, ...b.hp])).toBe(at);
      // (left alone, whoever feeds it lights it again)
      restore(w, snap); w.watch!.out[1] = 1; let most = 0; for (let t = 0; t < 25; t++) { hold(w, off, 1); most = Math.max(most, lit(w)); } expect(most).toBe(WATCH.fires);
      w.trip!.stops[k('camp')] = STOP_PHASE.won; hold(w, off, 1); expect(shades(w)).toHaveLength(0);
    });
  });
});
