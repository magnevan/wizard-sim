/** What was done in a land is still done when it is gone on with (deeds.ts, journey.ts): on the kept land of each finished story. */
import { describe, expect, it } from 'vitest';
import stories from '../../client/src/land-stories.json';
import { CARTER_PHASE, FOLK_DOES, KIND, MAX_BODIES, MAX_SEATS, NO_INPUT, STAG_PHASE, STOPS, STOP_PHASE, SUN_PHASE, THING, carterPhase, createWorld, folkDoes, keepRoad, knightsWon, markerOf, oathNow, oxHome, oxNow, packHas, roadOf, stagPhase, step, stopPhase, taleEnded, thingOf, toldOf, yokeNow, type KeptRoad, type Room, type World } from '../src';
import { landlordNow, landlordOver } from '../src/landlord';
import { chiefOf } from '../src/chair';
import { neighbourAt } from '../src/neighbours';
import { deedsBusy } from '../src/deeds';
import { cookOver, trollFed } from '../src/bell-land';
import { S } from '../src/bell';
import { classNow } from '../src/class';
import { sunNow } from '../src/sun';
import { warNow } from '../src/sledge';
import { crowdBody, crowdDone } from '../src/bystanders';
import { kept } from './kept-land';

type Done = Record<string, number | string>;
const made = (id: string, done: Done = {}, seats = 1): World => { kept(id as Room); return createWorld(5, seats, { room: id as Room, party: { v: 1, pools: {}, road: roadOf({ done }) } }); };
const go = (w: World, ticks: number): World => { for (let t = 0; t < ticks; t++) step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); return w; };
/** As a page keeps it and reads it again. */
const again = (w: World): World => { const road = JSON.parse(JSON.stringify(keepRoad(w))) as KeptRoad; return createWorld(9, 1, { room: w.def.id, party: { v: 1, pools: {}, road: roadOf(road) } }); };
const at = (w: World, marker: string): Done => { const m = markerOf(w.def, marker)!; return { x: Math.round(m.x * 10) + 32768, y: Math.round(m.y * 10) + 32768 }; };
/** How many of a stop's own stand there to fight. */
const foes = (w: World, stop: string): number => { const k = STOPS.findIndex((q) => q.id === stop) + 1; let n = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && w.trip!.stop[i] === k) n++; return n; };
/** What is kept, but for where they stand: one gets up a step beside where one stopped. */
const deeds = (w: World): Done => { const { x: _x, y: _y, ...rest } = keepRoad(w).done!; return rest; };
const id = (story: string): string => stories.find((s) => s.id === story)!.kept;

describe('what was done in a land', () => {
  for (const s of stories) it(`${s.name}: every beaten stop stays beaten, and nobody stands there again`, () => {
    const w = made(s.kept), here = STOPS.filter((q) => !q.id.startsWith('calm') && markerOf(w.def, q.at));
    expect(here.length).toBeGreaterThan(3);
    // (a story's own fight is won by its own deed)
    const own: Done = { 'sledge.won': 1, 'vidar.won': 1, 'sun.phase': SUN_PHASE.won, 'lake.won': 1, 'lamps.over': 1, 'oath.over': 1, 'oath.row': 1, 'bell.over': 1, 'bell.fed': 1, 'bell.pot': 3 };
    const n = made(s.kept, { ...own, ...Object.fromEntries(here.map((h) => [`road.won.${h.id}`, 2])) });
    for (const q of here) {
      const m = markerOf(w.def, q.at)!; n.bodies.x[0] = m.x; n.bodies.y[0] = m.y; go(n, 6);
      if (stopPhase(n, q.id) !== STOP_PHASE.won) throw new Error(`${q.id} is ${stopPhase(n, q.id)}`);
      expect([q.id, foes(n, q.id)]).toEqual([q.id, 0]);
    }
  });
  for (const s of stories) it(`${s.name}: kept twice it is the same, and the same for two who go on in it`, () => {
    const w = go(made(s.kept), 20), n = again(w), m = again(w);
    expect(deeds(n)).toEqual(deeds(w));
    go(n, 20); go(m, 20);
    expect(keepRoad(n)).toEqual(keepRoad(m));
  });
  it('the war: the warlord has given up, and nobody of his is at the gate', () => {
    const w = go(made(id('war'), { 'road.won.fort': 2, 'sledge.won': 1, ...at(made(id('war')), 'sledge-gate') }), 120);
    expect([warNow(w)!.phase, taleEnded(w)]).toEqual([4, true]);
    expect(go(made(id('war'), { 'sledge.round': 2 }), 5).sledge!.state).toEqual(again(go(made(id('war'), { 'sledge.round': 2 }), 5)).sledge!.state);
  });
  it('the evening class: Vidar is beaten, or waits with the round they left', () => {
    const near = at(made(id('class')), 'crystal-0');
    expect(classNow(go(made(id('class'), { 'vidar.won': 1, ...near }), 60))!.phase).toBe(4);
    const w = go(made(id('class'), { 'vidar.round': 2 }), 5); expect(keepRoad(again(w)).done!['vidar.round']).toBe(2);
  });
  it('the spare sun: the lid is on, and it is dark until they have been on the hill', () => {
    const w = go(made(id('sun'), { 'road.won.pit': 2, 'sun.phase': SUN_PHASE.won, 'sun.spade': 2, ...at(made(id('sun')), 'pit') }), 60);
    expect([sunNow(w)!.phase, taleEnded(w), keepRoad(w).done!['sun.spade']]).toEqual([SUN_PHASE.won, true, 2]);
  });
  it('the oath: whoever was beaten has gone up to the hill, and the king waits there with the round they left', () => {
    const w = go(made(id('oath'), { 'oath.won': 5, 'oath.began': 1, 'oath.round': 2, 'oath.row': 1, ...at(made(id('oath')), 'hollow') }), 60), n = go(again(w), 60);
    for (const q of [w, n]) expect([knightsWon(q), oathNow(q)!.round, oathNow(q)!.allies.length, stopPhase(q, 'doorbridge')]).toEqual([2, 2, 3, STOP_PHASE.won]);
    const done = go(made(id('oath'), { 'oath.won': 5, 'oath.over': 1, 'oath.given': 5, ...at(made(id('oath')), 'hollow') }), 60);
    expect([foes(done, 'hollow'), stopPhase(done, 'hollow'), keepRoad(again(done)).done!['oath.given']]).toEqual([0, STOP_PHASE.won, 5]);
  });
  it('the supper bell: the troll has had its supper, and the Cook waits with the wounds he had', () => {
    const w = go(made(id('bell'), { 'bell.fed': 1, 'bell.pot': 3, 'bell.began': 1, 'bell.round': 2, 'bell.share': 800, 'bell.store': 1, 'bell.burnt': 5, ...at(made(id('bell')), 'cook-gate') }), 60), n = go(again(w), 60);
    for (const q of [w, n]) expect([trollFed(q), stopPhase(q, 'trollhollow'), q.bell!.state[S.phase], keepRoad(q).done!['bell.share'], keepRoad(q).done!['bell.burnt']]).toEqual([true, STOP_PHASE.won, 2, 800, 5]);
    const done = go(made(id('bell'), { 'bell.over': 1, ...at(made(id('bell')), 'cook-gate') }), 60); expect([cookOver(done), stopPhase(done, 'stronghold')]).toEqual([true, STOP_PHASE.won]);
  });
  it('the lake: it has drawn back for good', () => {
    const w = go(made(id('lake'), { 'lake.won': 1 }), 60); expect([landlordOver(w), landlordOver(again(w))]).toEqual([true, true]);
  });
  it('the lamps: the antlers lie where they were left, and once the stag has them it is over and Bo has come home', () => {
    const p = at(made(id('lamps')), 'bo-way-0'), w = go(made(id('lamps'), { 'road.won.camp': 2, 'lamps.x': p.x ?? 0, 'lamps.y': p.y ?? 0 }), 30), t = thingOf(w, THING.antlers)!;
    expect([Math.round(t.x * 10) + 32768, t.fixed]).toEqual([p.x, false]);
    const n = go(made(id('lamps'), { 'lamps.over': 1, 'lamps.there': 1, ...at(made(id('lamps')), 'bo-there') }), 5); expect([stagPhase(n), carterPhase(n), carterPhase(again(n))]).toEqual([STAG_PHASE.over, CARTER_PHASE.there, CARTER_PHASE.there]);
  });
  it('the long furrow: the ox sleeps at his door, or stands where he stood with the bell', () => {
    const w0 = made(id('furrow')), door = markerOf(w0.def, 'farm-door-0')!, spot = { 'furrow.oxX': Math.round(door.x * 10) + 32768, 'furrow.oxY': Math.round(door.y * 10) + 32768, 'furrow.x': 32768, 'furrow.y': 32768 };
    const w = go(made(id('furrow'), { 'furrow.bell': 1, 'furrow.home': 1, 'furrow.gift': 1, 'furrow.small': 1, ...spot }), 60);
    expect([oxHome(w), taleEnded(w), yokeNow(w)!.phase]).toEqual([true, true, 5]); expect(oxNow(w)!.chest[0]).toBeCloseTo(door.x, 0);
    expect(oxHome(go(made(id('furrow'), { 'furrow.bell': 1, ...spot }), 5))).toBe(false);
  });
  // (a test for each story: all in one took over half a minute on GitHub's machines)
  for (const s of stories) it(`${s.name}: people who have said their piece don't say it again, and what they gave isn't given twice`, () => {
    const fresh = made(s.kept), stop = STOPS.find((q) => q.id.startsWith('calm') && markerOf(fresh.def, q.at) && crowdBody(go(made(s.kept, at(fresh, q.at)), 3), q.id) >= 0);
    if (!stop) return;
    const w = go(made(s.kept, { ...at(fresh, stop.at), [`folk.${stop.id}.stage`]: 1, [`folk.${stop.id}.said`]: 9 }), 60);
    expect([s.id, crowdBody(w, stop.id) >= 0, crowdDone(w, stop.id)]).toEqual([s.id, true, true]);
    const i = crowdBody(w, stop.id); expect(folkDoes(w, i)!.does).not.toBe(FOLK_DOES.gives); expect(packHas(w, 'coin')).toBe(20);
  });
  it('whoever sat there beaten still sits there, and the wagon lies where it broke', () => {
    const gang = made(id('gang')), camp = at(gang, 'fire'), g = go(made(id('gang'), { ...camp, 'road.won.camp': 2, 'chief.sulks': 1, 'chief.at': 'camp', 'chief.x': +camp.x + 30, 'chief.y': +camp.y, 'chief.face': 1, 'chief.way': 15001 }), 60);
    const round = (w: World): number => Array.from({ length: MAX_BODIES }, (_, i) => neighbourAt(w, i)).filter((n) => n >= 0).length;
    expect([chiefOf(g) >= 0, round(g), chiefOf(again(g)) >= 0, round(again(g))]).toEqual([true, 7, true, 7]);
    const sq = at(made(id('lake')), 'lake-0'), l = go(made(id('lake'), { ...sq, 'lake.won': 1, 'lake.x': +sq.x + 60, 'lake.y': +sq.y, 'lake.face': 25800, 'lake.sat': 1 }), 1);
    expect([landlordNow(l)!.sat, l.bodies.kind[landlordNow(l)!.body]]).toEqual([true, KIND.enemy]);
    const gate = at(made(id('war')), 'sledge-gate'), y = +gate.y - 60, w = go(made(id('war'), { 'road.won.fort': 2, 'sledge.won': 1, 'sledge.x': +gate.x, 'sledge.y': y, 'sledge.gate': 2, 'sledge.lord.x': +gate.x + 40, 'sledge.lord.y': y, 'sledge.lord.face': 15001, ...gate }), 60), q = warNow(again(w))!;
    expect([q.does, Math.round(q.y * 10) + 32768, q.gate, q.lord >= 0, w.bodies.hp[warNow(w)!.lord] > 0]).toEqual([warNow(w)!.does, y, 2, true, true]);
  });
  it('the shadow town gives what it owes, and once; nothing is kept while it does', () => {
    const s = 'trip', p = at(made(s), 'lamp-0'), had = { ...p, 'road.won.town': 2, 'folk.town.lit': 5 };
    const w = made(s, { ...had, 'folk.town.last': 6 }), coins = packHas(w, 'coin'); let busy = false;
    for (let t = 0; t < 600; t++) { go(w, 1); busy ||= deedsBusy(w); }
    expect([busy, deedsBusy(w), packHas(w, 'coin') - coins]).toEqual([true, false, 10]);
    expect(packHas(go(again(w), 600), 'coin')).toBe(packHas(w, 'coin'));
  });
  it('nothing is kept while the hay burns', () => {
    const w = made(id('gang')); w.trip!.rick[0] = 2; expect(deedsBusy(w)).toBe(true);
  });
  for (const s of stories) it(`${s.name}: a file edited by hand stops nobody`, () => {
    const names = Object.keys(keepRoad(go(made(s.kept), 5)).done!), more = STOPS.flatMap((q) => ['stage', 'said', 'told', 'owes'].map((n) => `folk.${q.id}.${n}`));
    const w = made(s.kept, Object.fromEntries([...more, ...names, 'chief.sulks', 'chief.at', 'furrow.bell'].slice(0, 199).map((n) => [n, n === 'x' || n === 'y' ? 32768 : 65535])));
    go(w, 30); toldOf(w);
  });
});
