// The journeys a browser keeps: what the party has, by name, and which journey is which.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ARCH, ITEMS, JEWELS, MAX_SEATS, NIGHT_PHASE, NS, N_EL, STOPS, createWorld, deedsBusy, keepRoad, onwardCarry, packHas, packTake, roadOf, roadShape, setTired, tiredness, type World } from '@wizard-sim/sim';
import { HOME_PHASE } from '../../sim/src/villagers';
import { STOP_SLOTS } from '../../sim/src/trip-stops';
import { spawnEnemy } from '../../sim/src/spawn';
import { tellOwns } from '../../sim/src/worn';
import { JourneyKeeper, partyFor } from '../src/journey-keeper';
import { MOST_JOURNEYS, addJourneys, journeyIn, journeyWords, journeys, keepJourney, moveJourneys, type Journey } from '../src/journeys';

const disk = new Map<string, string>();
beforeEach(() => { disk.clear(); vi.stubGlobal('localStorage', { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => { disk.set(k, v); } }); });
afterEach(() => vi.unstubAllGlobals());

const LAND = 'landb1000001';
/** A prepared road that says it is a dealt land, half a minute in. */
const land = (seats = 1, id = LAND): World => { const w = createWorld(3, seats, { room: 'trip' }); (w as { def: unknown }).def = { ...w.def, id }; w.clock[0] = 31 * 60; return w; };
const used = (seats = 1): World => {
  const w = land(seats);
  w.bodies.hp[0] = w.bodies.maxHp[0] / 4; w.seats.runes[0] = 0.5; packTake(w, 'provisions'); packTake(w, 'coin', 7); w.day!.pos[0] += 0.4; setTired(w, 0.5, 0);
  w.night!.gift[1] = 1; w.night!.fed[0] = 1; w.items!.spent[1] = 2; w.items!.chalked[0] = 1;
  return w;
};
const on = (j: Journey): World => createWorld(9, 1, { room: 'trip', party: partyFor(JSON.parse(JSON.stringify(j)) as Journey) });
const j = (id: string, at: string, l = LAND): Journey => ({ v: 1, id, at, land: l, me: 0, road: keepRoad(land()) });

describe('a journey', () => {
  it('comes back as it was: what is carried by name is what is carried from land to land', () => {
    const w = used(), k = new JourneyKeeper(); k.frame(w, 0, false, 1);
    const n = on(journeys()[0]);
    expect(roadOf(keepRoad(w)).map((l) => l.length).slice(0, 5)).toEqual(roadShape(w));
    expect(onwardCarry(n).slice(0, 4)).toEqual(onwardCarry(w).slice(0, 4));
    expect([packHas(n, 'coin'), packHas(n, 'provisions'), Math.round(tiredness(n, 0) * 100)]).toEqual([13, 1, 50]);
    tellOwns(n, 0, 0); // (their page says what they own: the jewels used today stay used)
    expect([n.items!.spent[1], n.items!.chalked[0]]).toEqual([2, 1]);
  });
  it('is not kept in a fight, with somebody down, at a camp\'s fire, or in the first half minute; in the morning it is', () => {
    const k = new JourneyKeeper(), w = land(); w.clock[0] = 60;
    k.frame(w, 0, false, 1); expect(journeys()).toEqual([]);
    w.clock[0] = 31 * 60; const foe = spawnEnemy(w, ARCH.swarmer, w.bodies.x[0] + 4, w.bodies.y[0], 0);
    k.frame(w, 0, false, 10_000); expect(journeys()).toEqual([]);
    w.bodies.kind[foe] = 0; w.bodies.downed[0] = 1; k.frame(w, 0, false, 20_000); expect(journeys()).toEqual([]);
    w.bodies.downed[0] = 0; w.night!.state[NS.phase] = NIGHT_PHASE.lit; k.frame(w, 0, false, 30_000); expect(journeys()).toEqual([]);
    w.night!.state[NS.phase] = NIGHT_PHASE.morning; k.frame(w, 0, false, 40_000); expect(journeys()).toHaveLength(1);
  });
  it('goes on from land to land, and a land from the menu begins another', () => {
    const k = new JourneyKeeper(); k.frame(land(), 0, false, 1);
    k.begin(true); k.frame(land(1, 'landb1000002'), 0, false, 10_000);
    expect(journeys().map((x) => x.land)).toEqual(['landb1000002']);
    k.begin(false); k.frame(land(1, 'landb1000003'), 0, false, 20_000);
    expect(journeys()).toHaveLength(2);
    k.begin(true, journeyIn('landb1000002')!.id); k.frame(used(), 0, false, 30_000);
    expect(journeys().map((x) => x.land).sort()).toEqual([LAND, 'landb1000003']);
  });
  it('from a friend\'s match goes on alone with your own wizard', () => {
    const w = land(2); w.bodies.hp[0] = 1; w.bodies.hp[1] = w.bodies.maxHp[1] / 2;
    const n = on({ ...j('a', '2026-12-30T10:00:00Z'), me: 1, road: keepRoad(w) });
    expect(n.bodies.hp[0] / n.bodies.maxHp[0]).toBeCloseTo(0.5, 2);
  });
  it('of a guest is their own: a host\'s party doesn\'t go on in it, nor the host\'s wizard after they left', () => {
    const k = new JourneyKeeper(); k.frame(land(), 0, false, 1);
    const mine = journeys()[0];
    k.match({ name: 's1' }, true, false); k.frame(land(2, 'landb1000002'), 1, true, 10_000);
    expect(journeys().map((x) => [x.land, x.me]).sort()).toEqual([[LAND, 0], ['landb1000002', 1]]);
    k.match({ name: 's1' }, true, false); k.frame(land(2, 'landb1000003'), 1, true, 20_000); // (on to the next land with them)
    expect(journeys().map((x) => x.land).sort()).toEqual([LAND, 'landb1000003']);
    const kept = disk.get('wizard-sim-journeys-v1');
    k.frame(used(2), 0, false, 30_000); k.frame(used(2), 0, false, 40_000);
    expect(disk.get('wizard-sim-journeys-v1')).toBe(kept);
    expect(journeys().find((x) => x.id === mine.id)).toEqual(mine);
  });
  it('that a host leads goes on in the match, and tells what the party has for it', () => {
    const told: unknown[] = [], k = new JourneyKeeper((p) => told.push(p)); k.frame(land(), 0, false, 1);
    k.match(k.callsIt(true), true, true); k.frame(land(2, 'landb1000002'), 0, true, 10_000);
    expect([journeys().map((x) => x.land), told.length]).toEqual([['landb1000002'], 2]);
  });
  it('played together is one journey to everybody: each has one copy, whoever leads the next match, and whoever loses it and comes in again', () => {
    const host = new JourneyKeeper(), guest = new JourneyKeeper(), theirs = new Map<string, string>();
    /** In the guest's browser. */
    const there = <T>(f: () => T): T => { const mine = new Map(disk); disk.clear(); theirs.forEach((v, k) => disk.set(k, v)); const out = f(); theirs.clear(); disk.forEach((v, k) => theirs.set(k, v)); disk.clear(); mine.forEach((v, k) => disk.set(k, v)); return out; };
    host.frame(land(), 0, false, 1);
    const [mine] = journeys(), first = host.callsIt(true, mine.id);
    host.match(first, true, true, mine.id); host.frame(land(2), 0, true, 10_000);
    there(() => { guest.match(first, true, false); guest.frame(land(2), 1, true, 10_000); });
    // into the next land; the guest's page is loaded again there
    const next = host.callsIt(true); expect(next.was).toBe(first.name);
    host.match(next, true, true); host.frame(land(2, 'landb1000002'), 0, true, 20_000);
    there(() => { const again = new JourneyKeeper(); again.match(next, true, false); again.frame(land(2, 'landb1000002'), 1, true, 20_000); expect(journeys().map((x) => [x.land, x.me])).toEqual([['landb1000002', 1]]); });
    // another evening, and the guest leads
    const later = there(() => { const k = new JourneyKeeper(), m = k.callsIt(true, journeys()[0].id); k.match(m, true, true, journeys()[0].id); return m; });
    const k = new JourneyKeeper(); k.match(later, true, false); k.frame(land(2, 'landb1000003'), 1, true, 30_000);
    expect(journeys().map((x) => [x.id, x.land])).toEqual([[mine.id, 'landb1000003']]);
    expect(k.callsIt(false).was).toBeUndefined();
  });
  it('that somebody has taken further without the others stays theirs, and the others\' goes next to it', () => {
    const k = new JourneyKeeper(); k.match({ name: 's1' }, true, false); k.frame(land(2), 1, true, 1);
    const [copy] = journeys(); expect([copy.shared, copy.alone]).toEqual(['s1', undefined]);
    // alone, in a match that the others have left as well as from the menu
    const later = (s: number): World => { const u = used(2); u.clock[0] += s * 60; packTake(u, 'coin', s > 60 ? 1 : 0); return u; };
    k.frame(later(20), 1, false, 10_000); const near = new JourneyKeeper(); near.match({ name: 's2', was: 's1', wasAt: 31 * 60 }, true, false);
    expect([journeys().length, near['id']]).toEqual([1, copy.id]); // (whoever leaves last and looks round still has the one copy)
    k.frame(later(200), 1, false, 20_000); expect(journeys().map((x) => [x.id, x.alone])).toEqual([[copy.id, 200 * 60]]);
    const back = { name: 's2', was: 's1', wasAt: 31 * 60 };
    const n = new JourneyKeeper(); n.match(back, true, false); n.frame(land(2, 'landb1000003'), 1, true, 20_000);
    expect(journeys().map((x) => x.land).sort()).toEqual([LAND, 'landb1000003']);
    // with a third friend: that match went on past where these come from
    disk.clear(); const w = land(2); w.clock[0] += 5 * 60 * 60; const m = new JourneyKeeper(); m.match({ name: 's1' }, true, false); m.frame(w, 1, true, 1);
    const q = new JourneyKeeper(); q.match(back, true, false); q.frame(land(2, 'landb1000003'), 1, true, 20_000); expect(journeys()).toHaveLength(2);
  });
  it('a long fight together, before the others leave, is no time alone', () => {
    const k = new JourneyKeeper(); k.match({ name: 's1' }, true, false); k.frame(land(2), 1, true, 1);
    const w = used(2); w.clock[0] += 200 * 60; w.bodies.downed[1] = 1; k.frame(w, 1, true, 10_000); // (nothing is kept meanwhile)
    const v = used(2); v.clock[0] += 210 * 60; packTake(v, 'coin', 1); k.frame(v, 1, false, 20_000);
    expect(journeys().map((x) => x.alone)).toEqual([10 * 60]);
  });
  it('a file with something else in it doesn\'t stop one that was only just begun again', () => {
    const k = new JourneyKeeper(); k.begin(false); k.frame(land(), 0, false, 1); const [j] = journeys();
    const n = new JourneyKeeper(); n.begin(true, j.id); expect(n.cameIn()).toBe(false);
  });
  it('that another match is on doesn\'t end up in the one they were on', () => {
    const k = new JourneyKeeper(); k.match({ name: 's1' }, true, false); k.frame(land(2), 1, true, 1);
    k.match({ name: 's2' }, true, false); k.frame(land(2, 'landb1000002'), 1, true, 10_000);
    expect(journeys()).toHaveLength(2);
  });
  it('that comes in from a file while they are on it stays as it came', () => {
    const k = new JourneyKeeper(); k.frame(land(), 0, false, 1); const [mine] = journeys();
    expect(k.cameIn()).toBe(false); k.frame(used(), 0, false, 10_000); expect(journeys()).toHaveLength(1);
    addJourneys([{ ...mine, at: '2099-01-01T00:00:00Z', land: 'landb1000002' }]); expect(k.cameIn()).toBe(true); k.frame(land(), 0, false, 20_000);
    expect(journeys().map((x) => x.land)).toEqual(['landb1000002']);
  });
  it('from a file goes next to those that are here; of one that is in both the later stays, and the next new one lets the oldest go', () => {
    for (const n of [1, 2, 3]) keepJourney(j(`j${n}`, `2026-12-3${n % 2}T1${n}:00:00Z`));
    expect(addJourneys([j('j1', '2026-12-29T00:00:00Z'), j('f', '2026-12-28T00:00:00Z'), { v: 9 }, null])).toBe(1);
    expect(journeys().map((x) => x.id)).toEqual(['j3', 'j1', 'j2', 'f']);
    keepJourney(j('f', '2027-01-01T00:00:00Z')); expect(journeys()).toHaveLength(4);
    keepJourney(j('new', '2027-01-02T00:00:00Z')); expect(journeys()).toHaveLength(4);
    expect([addJourneys('x'), addJourneys(undefined)]).toEqual([0, 0]);
  });
  it('is the one this tab is on where two are in one land', () => {
    keepJourney(j('a', '2026-12-30T10:00:00Z')); keepJourney(j('b', '2026-12-30T11:00:00Z'));
    expect(journeyIn(LAND)?.id).toBe('b');
    vi.stubGlobal('sessionStorage', { getItem: () => 'a' }); expect(journeyIn(LAND)?.id).toBe('a');
  });
  it('of which there are more than fit lets the oldest go, and another land takes the place of one that is gone', () => {
    for (let n = 0; n <= MOST_JOURNEYS; n++) keepJourney(j(`j${n}`, `2026-12-3${n % 2}T1${n}:00:00Z`, `landb100000${n}`));
    expect(journeys()).toHaveLength(MOST_JOURNEYS); expect(journeyIn('landb1000000')).toBeUndefined();
    moveJourneys('landb1000002', 'landb1000009');
    expect([journeyIn('landb1000002'), journeyIn('landb1000009')?.id]).toEqual([undefined, 'j2']);
  });
  it('that can\'t be read is laid aside, and the others stay', () => {
    const raw = JSON.stringify([{ v: 7 }, j('a', '2026-12-30T10:00:00Z')]); disk.set('wizard-sim-journeys-v1', raw);
    expect(journeys().map((x) => x.id)).toEqual(['a']);
    expect(disk.get('wizard-sim-journeys-unread')).toBe(raw);
    disk.set('wizard-sim-journeys-v1', '{broken'); expect(journeys()).toEqual([]);
  });
  it('goes on where you stood, with what was done there, and in another land with none of that', () => {
    const w = land(); w.trip!.stops[0] = 3; w.bodies.x[0] += 30; const [x] = w.bodies.x;
    const k = new JourneyKeeper(); k.frame(w, 0, false, 1);
    const n = on(journeys()[0]); expect(Math.abs(n.bodies.x[0] - x)).toBeLessThan(3); expect(n.trip!.stops[0]).toBe(3);
    moveJourneys(LAND, 'landb1000009'); expect(journeyIn('landb1000009')!.road.done).toBeUndefined();
    const m = on(journeyIn('landb1000009')!); expect(Math.abs(m.bodies.x[0] - x)).toBeGreaterThan(20); expect(m.trip!.stops[0]).toBe(0);
  });
  it('is not kept while somebody is telling you something: what they hand over comes once', () => {
    const w = land(), k = new JourneyKeeper(); w.folk!.state[0] = HOME_PHASE.talks; const talks = deedsBusy(w);
    k.frame(w, 0, false, 1); expect([talks, journeys().length]).toEqual([true, 0]);
  });
  it('says when it was, and what is in the pack', () => {
    const now = new Date(2026, 11, 30, 12), at = (d: number): string => new Date(2026, 11, d, 21, 5).toISOString();
    expect(journeyWords(j('a', at(29)), now)).toEqual({ name: 'A wide land', blurb: 'Yesterday at 21:05, with 20 coins.' });
  });
});

describe('a save of an older game', () => {
  // One file for each shape a save has had. A new one is added when the shape changes; none is ever taken away or edited.
  const old = JSON.parse(readFileSync(join(__dirname, 'saves/journey-2026-12-30.json'), 'utf8')) as Journey;
  const done = JSON.parse(readFileSync(join(__dirname, 'saves/journey-2026-12-30-done.json'), 'utf8')) as Journey;
  it('still goes on, with names nobody knows any more in it and numbers past what the game allows', () => {
    disk.set('wizard-sim-journeys-v1', JSON.stringify([old]));
    const n = on(journeys()[0]);
    expect([packHas(n, 'coin'), packHas(n, 'bell')]).toEqual([31, ITEMS.find((t) => t.id === 'bell')!.cap]);
    expect(n.bodies.hp[0] / n.bodies.maxHp[0]).toBeCloseTo(0.6, 2);
    expect(n.items!.spent[JEWELS.length - 1]).toBe(0);
  });
  it('with what was done in the land: a stop it doesn\'t know is passed over', () => {
    disk.set('wizard-sim-journeys-v1', JSON.stringify([done]));
    const n = on(journeys()[0]);
    expect(n.trip!.far[0]).toBeCloseTo(0.4, 2); expect(STOPS.filter((s, q) => n.trip!.stops[q * STOP_SLOTS] === 3).map((s) => s.id)).toEqual(['cutters']);
  });
  it('that is nonsense gives a party like any that sets out', () => {
    const fresh = createWorld(9, 1, { room: 'trip' });
    for (const bad of [null, 3, [], {}, { seats: 'x', pack: { coin: 'a' }, hour: NaN }, { seats: [{ hp: 'x', runes: 4, jar: [3, 'toString', 'constructor'] }] }]) {
      const n = createWorld(9, 1, { room: 'trip', party: { v: 1, pools: {}, road: roadOf(bad) } });
      expect([n.bodies.hp[0], packHas(n, 'coin'), [...n.seats.runes.slice(0, N_EL * MAX_SEATS)]]).toEqual([fresh.bodies.hp[0], 20, [...fresh.seats.runes]]);
    }
  });
});
