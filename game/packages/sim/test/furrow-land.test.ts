/** The land of the long furrow (furrow-land.ts, furrow-tale.ts): the bell goes from goblin to goblin with the ox after it, whoever takes it leads him home, his yoke is fought for in the yard there, and the land's story ends as he sleeps at his door. On the road of the ox's own room, with the story's markers put on it. */
import { beforeAll, describe, expect, it } from 'vitest';
import { AIM_UNIT, ARCH, BTN, EL, KIND, isOx, LONG_FURROW, MAX_ADDED, MAX_SEATS, NIGHT_VISITOR, NO_INPUT, OX, STOPS, STOP_PHASE, THING, GOT, YOKE, YOKE_GIFT, YOKE_PHASE, YOKE_SAYS, giftWaits, moment, seatHas, wearNo, wears, bellLine, bellTaken, byMerchant, carriedBy, createWorld, floorDisc, farmSite, folkLine, hashWorld, hooks, layOx, loadBurnt, moveThing, logFences, markerOf, onLoad, oxByHook, oxHome, oxNow, quantize, restore, snapshot, step, stopLine, stopPhase, stopsNow, taleEnded, thingOf, yokeLine, yokeHolds, yokeNow, yokeOn, yokeSite, type PlayerInput, type Room, type World } from '../src';
import { ROOMS, SURF, registerRoom } from '../src/world';
import { startYoke } from '../src/furrow-yard';
import { spawnEnemy } from '../src/spawn';
import { surfAt } from '../src/surfaces';
import { kept } from './kept-land';
import { wayAt } from '../src/trip';
import { bellAt, breakYoke, leadHome, tick } from './furrow-walk';

type Pt = [number, number];
const ID = 'landb1000009' as Room, FIELDS = 'landb1000008' as Room, WHOLE = 'landb1046f2f' as Room;
const at = (w: World, id: string): Pt => { const m = markerOf(w.def, id)!; return [m.x, m.y]; };
beforeAll(() => {
  const def = ROOMS['furrow' as Room], m = (id: string): Pt => { const q = def.markers.find((k) => k.id === id)!; return [q.x, q.y]; };
  const road = ['ox-0', 'way-0', 'way-1', 'way-2', 'way-3', 'way-4'].map(m), hook = m('hook-0');
  const along = (pts: Pt[], each: number): Pt[] => pts.flatMap((p, n) => { const q = pts[n + 1]; if (!q) return [p]; const k = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / each)); return Array.from({ length: k }, (_, i): Pt => [p[0] + ((q[0] - p[0]) * i) / k, p[1] + ((q[1] - p[1]) * i) / k]); });
  const put = (id: string, [x, y]: Pt, dx = 0, dy = 0) => ({ id, x: x + dx, y: y + dy });
  const walk = along(road.slice(0, 2), 4).slice(4), mid = walk[walk.length >> 1], logs = m('log-0-a'), end = walk[walk.length - 1];
  registerRoom(ID, { ...def, id: ID, markers: [
    ...def.markers.filter((q) => !/^(wait|way|bell|ox|yard|door|from|to|turid)-/.test(q.id)), put('tale-furrow', mid), ...along(road, 10).map((p, n) => put(`way-${n}`, p)),
    ...along([...road].reverse(), 6).map((p, n) => put(`furrow-${n}`, p)), ...walk.map((p, n) => put(`bell-walk-${n}`, p)), put('bell', mid), put('bell-end-0', walk[0], 0, 3), put('bell-end-1', end, 0, -3),
    put('farm', road[5], -3), put('roadhome', logs, 0, 3), ...Array.from({ length: 7 }, (_, n) => put(`roadhome-${n}`, logs, 7 + (n % 3) * 1.6, 1 + (n % 4) * 1.3)),
    put('turid', road[2]), put('turid-0', road[2], 2), ...([['farm-yard-0', 'yard-0'], ['farm-door-0', 'door-0'], ['farm-from-0', 'from-0'], ['farm-from-1', 'from-1'], ['farm-to-0', 'to-0'], ['farm-to-1', 'to-1'], ['farm-turid-0', 'turid-0']] as const).map(([id, was]) => put(id, m(was))), put('farm-held-0', m('door-0'), 0, 11), put('sleeper', end), put('sleeper-0', end, 0, 3.4),
    put('loading', walk[1], 0, 2), put('loading-load', walk[1], 0, -2), ...Array.from({ length: 7 }, (_, n) => put(`loading-${n}`, walk[1], (n - 3) * 1.4, n < 2 ? -2 : 3)),
  ] });
  // the same with a field, a well and a wallow each on a stretch of its own
  const land = ROOMS[ID], by = (id: string, p: Pt, spots: Pt[]) => [put(id, p), ...spots.map(([x, y], n) => put(`${id}-${n}`, p, x, y))];
  registerRoom(FIELDS, { ...land, id: FIELDS, markers: [...land.markers.filter((q) => !/^(loading|bell-end|roadhome)/.test(q.id) || q.id.startsWith('bell-end')),
    ...by('oatfield', road[3], [[-3, 0], [-1, 0], [1, 0], [3, 0]]), ...by('springwell', road[4], [[-3, -1], [3, -1], [-2, 2], [2, 2]]), put('springwell-from-0', road[4], -30), put('springwell-from-1', road[4], 30), ...by('eivind', road[4], [[0, 0]]), ...by('wallow', road[2], [[0, 0], [-3, 1], [3, 1], [-5, 0]]),
  ] });
});
const land = (seats = 1, room = ID): World => createWorld(3, seats, { room, dummies: false });
/** The party stands there; what it hears. */
function hold(w: World, [x, y]: Pt, secs: number, each = (): void => {}): string[] {
  const said: string[] = [];
  for (let t = 0; t < secs * 60; t++) { w.bodies.x[0] = x; w.bodies.y[0] = y; tick(w, NO_INPUT); each(); const l = folkLine(w, [0]) ?? stopLine(w, [0]), text = l && `${l.who}: ${l.text}`; if (text && !said.includes(text)) said.push(text); }
  return said;
}
const holder = (w: World): number => thingOf(w, THING.bell)!.by;
const use = (w: World): void => { tick(w, NO_INPUT); tick(w, quantize({ ...NO_INPUT, buttons: BTN.use })); };
/** The bell in the hands of seat 0, wherever it is. */
const take = (w: World): void => { for (let q = 0; q < 40 && !carriedBy(w, 0); q++) { for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.hp[i] = 0; hold(w, bellAt(w), 0.1); use(w); } expect(carriedBy(w, 0)?.kind).toBe(THING.bell); };

describe('the long furrow', () => {
  it('has room for every stop there is, with their people', () => { expect(STOPS.length + MAX_ADDED).toBeLessThan(1000); });
  it('has no bell, no ox and no yoke on any other land', () => { const w = createWorld(3, 1, { room: 'trip' as Room, dummies: false }); expect([w.furrow, w.ox, w.carry, w.yoke].every((q) => !q)).toBe(true); expect(yokeSite(w)).toBeUndefined(); });
  it('has a goblin walk to and fro with the bell and hand it on, the ox after him, and nobody hurt by it', () => {
    const w = land(), b = w.bodies, [x, y] = bellAt(w), who = new Set<number>(); let far = 0, xs: number[] = [];
    hold(w, [x, y + 36], 60, () => { const h = holder(w); if (h >= 0) who.add(h); const o = oxNow(w)!, p = bellAt(w); far = Math.max(far, Math.hypot(o.chest[0] - p[0], o.chest[1] - p[1])); xs.push(o.chest[0]); });
    expect(who.size).toBeGreaterThanOrEqual(2); expect(far).toBeLessThan(OX.loses); expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(10);
    expect(stopPhase(w, 'bell')).toBe(STOP_PHASE.laid); expect(bellTaken(w)).toBe(false);
    for (const i of who) expect(b.hp[i]).toBe(b.maxHp[i]);
  });
  it('looks for the road by the bell where the bell is now, whatever was asked before', () => {
    const w = land(), k = STOPS.findIndex((s) => s.id === 'bell'), ways: Pt[] = [];
    for (let m = markerOf(w.def, 'way-0'); m; m = markerOf(w.def, `way-${ways.length}`)) ways.push([m.x, m.y]);
    const here = wayAt(w, k), far = ways.reduce((a, p, n) => (Math.hypot(p[0] - ways[here][0], p[1] - ways[here][1]) > Math.hypot(ways[a][0] - ways[here][0], ways[a][1] - ways[here][1]) ? n : a), here);
    moveThing(w, thingOf(w, THING.bell)!.k, ...ways[far]);
    expect(far).not.toBe(here); expect(Math.hypot(ways[wayAt(w, k)][0] - ways[far][0], ways[wayAt(w, k)][1] - ways[far][1])).toBeLessThan(0.01); // (the road passes a spot twice)
  });
  it('has him drop it when he is beaten, with a word, and the next pick it up', () => {
    const w = land(), [x, y] = bellAt(w); hold(w, [x, y + 30], 3);
    const h = holder(w); expect(h).toBeGreaterThanOrEqual(MAX_SEATS); w.bodies.hp[h] = 0;
    const said = hold(w, [x, y + 24], 1); expect(said).toContain("Goblin: Take it! Don't stop walking!");
    let next = -1; hold(w, [x, y + 36], 25, () => { if (next < 0 && holder(w) >= 0) next = holder(w); }); expect(next).toBeGreaterThanOrEqual(MAX_SEATS); expect(next).not.toBe(h);
  });
  it('says how the bell goes round: one hands it on aloud, and the last of them has nobody to call to', () => {
    const w = land(), b = w.bodies, [x, y] = bellAt(w); hold(w, [x, y + 30], 1);
    const first = holder(w), said: string[] = [];
    for (let s = 0; s < 90 && (holder(w) === first || holder(w) < 0); s++) { const [bx, by] = bellAt(w); hold(w, [bx, by + 24], 1); }
    { const [bx, by] = bellAt(w); said.push(...hold(w, [bx, by + 24], 1)); } expect(holder(w)).not.toBe(first); expect(said).toContain('Goblin: Your turn! Keep him walking!'); expect(bellLine(w, [0])?.body, 'the one who gave it').toBe(first);
    const now = holder(w); for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && i !== now && !isOx(w, i)) b.hp[i] = 0;
    { const [bx, by] = bellAt(w); hold(w, [bx, by + 24], 5); } b.hp[now] = 0; const [bx, by] = bellAt(w);
    expect(hold(w, [bx, by + 24], 1)).toContain('Goblin: Nobody left... to walk him...');
  }, 60000);
  /** The yoke's round with the ox in the yard and the party beside him, the bell in seat 0's hands. */
  const inYard = (seats: number, round: number, room = ID): World => {
    const w = land(seats, room), y = farmSite(w); take(w); layOx(w, y.mid.x, y.mid.y, 0.75); for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.kind[i] = KIND.none;
    for (let s = 0; s < seats; s++) { w.bodies.x[s] = y.mid.x + 6 + s; w.bodies.y[s] = y.mid.y + 4; } startYoke(w, y, round); return w;
  };
  it('goes through the log fence with him to the yard, for two', () => { // (the fight for the bell and the long way there, on dealt lands: scripts/deal-lands.mjs; what comes after: below, and furrow-yard.test.ts)
    const w = land(2), b = w.bodies; expect(stopPhase(w, 'roadhome')).toBe(STOP_PHASE.ahead); take(w); expect(bellTaken(w)).toBe(true); expect(taleEnded(w)).toBe(false);
    // some way before the fence, on the bell's side of it, the ox behind them
    const m = at(w, 'roadhome'), from = at(w, 'bell'), d = Math.hypot(from[0] - m[0], from[1] - m[1]), ux = (from[0] - m[0]) / d, uy = (from[1] - m[1]) / d;
    for (let s = 0; s < 2; s++) { b.x[s] = m[0] + ux * 16 + uy * s * 2; b.y[s] = m[1] + uy * 16 - ux * s * 2; } layOx(w, m[0] + ux * 26, m[1] + uy * 26, Math.atan2(-uy, -ux) / (Math.PI * 2));
    let met = false; const led = leadHome(w, 240, (u) => { met ||= [...u.bodies.arch.keys()].some((i) => u.bodies.kind[i] === KIND.enemy && u.bodies.arch[i] === ARCH.boltcart); });
    expect(led.why).toBe(''); expect(met, 'the bolt cart').toBe(true); expect(led.shoves).toBe(0); expect(taleEnded(w)).toBe(false); expect(stopPhase(w, 'farm')).not.toBe(STOP_PHASE.won);
    expect(logFences(w)[0].broke).toBeGreaterThan(0); expect(yokeOn(w)).toBe(true);
  }, 60000);
  it('has those of the log fence fight the friend who is there while the bell is far away', () => {
    const w = land(2), b = w.bodies, m = at(w, 'roadhome'), far = [m[0] > 0 ? 3 - w.dims.w / 2 : w.dims.w / 2 - 3, m[1]] as const; take(w); expect(holder(w)).toBe(0);
    const foes = (): number[] => [...b.kind.keys()].filter((i) => b.kind[i] === KIND.enemy && b.hp[i] > 0 && w.trip!.stop[i] === STOPS.findIndex((s) => s.id === 'roadhome') + 1), hurt = b.hp[1];
    for (let t = 0; t < 60 * 15; t++) { b.x[0] = far[0]; b.y[0] = far[1]; b.x[1] = m[0] + 9; b.y[1] = m[1]; step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); if (b.hp[1] < hurt) break; }
    expect(foes().length).toBeGreaterThan(3); expect(b.hp[1]).toBeLessThan(hurt);
  });
  it('is over when he sleeps at his door', () => {
    const w = inYard(1, 2); expect(taleEnded(w)).toBe(false); expect(breakYoke(w).why).toBe('');
    for (let q = 0; q < 5; q++) tick(w, NO_INPUT);
    expect(oxHome(w)).toBe(true); expect(stopPhase(w, 'farm')).toBe(STOP_PHASE.won); expect(taleEnded(w)).toBe(true);
    const o = oxNow(w)!, d = farmSite(w).door; expect(Math.hypot(o.chest[0] - d.x, o.chest[1] - d.y)).toBeLessThan(1.5);
  }, 60000);
  it('has the yoke wake only once they have the bell, with him in the yard and nobody else in it', () => {
    const w = land(), y = farmSite(w); hold(w, [y.mid.x, y.mid.y], 2); expect(yokeNow(w)!.phase).toBe(YOKE_PHASE.waits);
    layOx(w, y.mid.x, y.mid.y, 0); hold(w, [y.mid.x, y.mid.y + 5], 1); expect(yokeNow(w)!.phase).toBe(YOKE_PHASE.waits);
    take(w); w.bodies.x[0] = y.mid.x; w.bodies.y[0] = y.mid.y + 5; for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.kind[i] = KIND.none; layOx(w, y.mid.x, y.mid.y, 0);
    let late = -1; const alone = (): void => { for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && i !== late) w.bodies.kind[i] = KIND.none; }; // (those of the log fence, which is close by in this room)
    late = spawnEnemy(w, ARCH.swarmer, y.mid.x + 12, y.mid.y); hold(w, [y.mid.x, y.mid.y + 5], 0.3, alone); expect(yokeNow(w)!.phase).toBe(YOKE_PHASE.waits);
    late = -1; hold(w, [y.mid.x, y.mid.y + 5], 0.3, alone); expect(yokeOn(w)).toBe(true);
  });
  it('hangs the bell up in the last round and never before, when the key puts it down there as anywhere', () => {
    for (const [round, does] of [[0, undefined], [1, undefined], [2, 'hangs']] as const) {
      const w = inYard(1, round), h = at(w, 'hook-0'); hold(w, [farmSite(w).mid.x + 6, farmSite(w).mid.y + 4], 4); if (!carriedBy(w, 0)) { moveThing(w, thingOf(w, THING.bell)!.k, w.bodies.x[0], w.bodies.y[0]); use(w); }
      w.bodies.x[0] = h[0]; w.bodies.y[0] = h[1] + 1.2; tick(w, NO_INPUT); expect(hooks(w, 0), `round ${round}`).toBe(does); use(w); expect(thingOf(w, THING.bell)!.fixed).toBe(round === 2); expect(carriedBy(w, 0)).toBeFalsy(); expect(taleEnded(w)).toBe(false);
    }
  });
  it('begins the round again in the yard when all of them fall there, and sends nobody back along the road', () => {
    const w = inYard(2, 1), y = farmSite(w); hold(w, [y.mid.x + 6, y.mid.y + 4], 3); expect(yokeNow(w)!.phase).toBe(YOKE_PHASE.fights);
    const nothing = Array.from({ length: MAX_SEATS }, () => NO_INPUT); for (let s = 0; s < 2; s++) { w.bodies.hp[s] = 0; w.bodies.x[s] = y.mid.x + 8; w.bodies.y[s] = y.mid.y + 6 + s; }
    let lay = false; for (let t = 0; t < 60 * 6; t++) { step(w, nothing); lay ||= w.bodies.downed[0] > 0 && w.bodies.downed[1] > 0; }
    expect(lay).toBe(true); expect([w.bodies.downed[0], w.bodies.downed[1]]).toEqual([0, 0]); expect(yokeNow(w)!.round).toBe(1); expect(yokeOn(w)).toBe(true); expect(Math.hypot(w.bodies.x[0] - y.mid.x, w.bodies.y[0] - y.mid.y)).toBeLessThan(y.r + 4);
  });
  it('gives the road its own rules back once everybody has walked away from the yoke', () => {
    const w = inYard(2, 1, FIELDS), y = farmSite(w), b = w.bodies, idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT), fight = (): number => w.enc.state[1];
    const both = (x: number, y: number): void => { for (let s = 0; s < 2; s++) { b.x[s] = x + s; b.y[s] = y; } };
    hold(w, [y.mid.x + 6, y.mid.y + 4], 3); expect([yokeHolds(w), fight()]).toEqual([true, 1]);
    // off to a corner where nobody is, and then to a stop where somebody is
    for (let t = 0; t < 60 * 8; t++) { both(y.mid.x > 0 ? 3 - w.dims.w / 2 : w.dims.w / 2 - 3, y.mid.y > 0 ? 3 - w.dims.h / 2 : w.dims.h / 2 - 3); tick(w, NO_INPUT); }
    expect([yokeNow(w)!.phase, yokeOn(w), yokeHolds(w), fight()]).toEqual([YOKE_PHASE.gathers, true, false, 0]);
    const k = STOPS.findIndex((s) => s.id === 'oatfield'), m = at(w, 'oatfield'); both(m[0], m[1] + 3); for (let t = 0; t < 600 && stopPhase(w, 'oatfield') !== STOP_PHASE.fight; t++) tick(w, NO_INPUT);
    expect(stopPhase(w, 'oatfield')).toBe(STOP_PHASE.fight); expect(w.trip!.stop.includes(k + 1)).toBe(true);
    b.hp[0] = b.hp[1] = 0; let lay = 0; for (let t = 0; t < 60 * 12 && (t < 60 || b.downed[0]); t++) { step(w, idle); if (b.downed[0] && b.downed[1]) lay++; }
    expect(lay).toBeGreaterThan(60 * YOKE.down + 5); expect([b.downed[0], b.downed[1]]).toEqual([0, 0]); expect(stopPhase(w, 'oatfield')).toBe(STOP_PHASE.laid); expect(yokeNow(w)!.round).toBe(1);
  });
  it('is not over at the hook without the ox: the bell stays in hand until he comes', () => {
    const w = land(), h = at(w, 'hook-0'); take(w); expect(bellTaken(w)).toBe(true); const [x, y] = [h[0], h[1] + 1.2];
    // (straight to the farm, and the bell with him, faster than any ox)
    w.bodies.x[0] = x; w.bodies.y[0] = y; tick(w, NO_INPUT); expect(oxByHook(w)).toBe(false);
    expect(hooks(w, 0)).toBe('alone'); use(w); expect(carriedBy(w, 0)?.kind).toBe(THING.bell); expect(taleEnded(w)).toBe(false);
  });
  it('keeps the bell in hand by the merchant, where the key is his', () => {
    const w = land(), def = w.def, [x, y] = at(w, 'turid'); take(w); w.def = { ...def, markers: [...def.markers.filter((m) => m.id !== 'merchant'), { id: 'merchant', x, y }] };
    w.bodies.x[0] = x; w.bodies.y[0] = y + 2; tick(w, NO_INPUT); expect(byMerchant(w, 0)).toBe(true); use(w); expect(carriedBy(w, 0)?.kind).toBe(THING.bell);
    w.bodies.x[0] = x + 40; tick(w, NO_INPUT); use(w); expect(carriedBy(w, 0)).toBeFalsy();
  });
  it('has nobody at the log fence for a party that comes to the farm first, and nothing to do at the hook', () => {
    const w = land(), h = at(w, 'hook-0'); hold(w, at(w, 'roadhome'), 6); hold(w, [h[0], h[1] + 2], 4); use(w);
    expect(stopPhase(w, 'roadhome')).toBeLessThan(STOP_PHASE.fight); expect(stopPhase(w, 'farm')).not.toBe(STOP_PHASE.won); expect(yokeOn(w)).toBe(false); expect(taleEnded(w)).toBe(false);
    // (and the bell is still to be had afterwards)
    take(w); expect(leadHome(w, 300).why).toBe(''); expect(yokeOn(w)).toBe(true);
  });
  it('has Turid ask by the road until the bell is taken, and speak from the yard after that, one Turid at a time', () => {
    const w = land(), t = at(w, 'turid-0'); hold(w, [t[0] + 45, t[1]], 2.5); expect(hold(w, [t[0], t[1] + 1.5], 8)).toContain('Turid: Have you seen an ox? Brown. Quite small.');
    const y = farmSite(w), says = (secs: number, p: Pt): string[] => { const said: string[] = []; hold(w, p, secs, () => { const l = yokeLine(w)?.text; if (l && !said.includes(l)) said.push(l); }); return said; };
    expect(says(6, [y.turid.x, y.turid.y + 3])).toEqual([]);
    take(w); hold(w, [y.mid.x, y.mid.y], 1); expect(hold(w, [t[0], t[1] + 1.5], 6).filter((l) => l.startsWith('Turid'))).toEqual([]);
    layOx(w, y.mid.x, y.mid.y, 0.75); w.bodies.x[0] = y.mid.x + 6; w.bodies.y[0] = y.mid.y + 4; startYoke(w, y, 2); expect(breakYoke(w).why).toBe('');
    const end = says(16, [y.turid.x, y.turid.y + 3]); expect(end).toEqual([YOKE_SAYS[10], YOKE_SAYS[2], YOKE_SAYS[YOKE_GIFT]]);
    expect(stopsNow(w).some((s) => s.id === 'bell' && s.phase === STOP_PHASE.fight)).toBe(false);
  }, 60000);
  it.each([1, 2])('has Turid hand the stone over once he sleeps, once, to all of them, for %i', (seats) => {
    const w = inYard(seats, 2), y = farmSite(w), k = wearNo('stone'), given = (): number => w.items!.got[GOT.count], by: Pt = [y.turid.x, y.turid.y + 3];
    expect(breakYoke(w).why).toBe(''); expect(giftWaits(w)).toBe(false); // (the land's story ends a tick later)
    // (nobody by her: it waits)
    const stand = (secs: number, p: Pt): string[] => { const seen: string[] = []; hold(w, p, secs, () => { for (let s = 1; s < seats; s++) { w.bodies.x[s] = p[0] + 1.5 * s; w.bodies.y[s] = p[1] + 1; } const m = moment(w), l = yokeLine(w)?.text; for (const q of [m && `${m.name} ${m.by}`, l]) if (q && !seen.includes(q)) seen.push(q); }); return seen; };
    expect(stand(12, [y.turid.x + 24, y.turid.y + 14])).not.toContain(YOKE_SAYS[YOKE_GIFT]); expect([given(), giftWaits(w)]).toEqual([0, true]);
    const seen = stand(20, by); expect(seen.slice(-2)).toEqual([YOKE_SAYS[YOKE_GIFT], 'gift 0']);
    for (let s = 0; s < MAX_SEATS; s++) expect(seatHas(w, s, k) > 0, `seat ${s}`).toBe(s < seats);
    expect([given(), giftWaits(w), wears(w, 0, 'stone') > 0]).toEqual([1, false, true]);
    // (and not again, whoever comes back)
    stand(3, [y.turid.x + 24, y.turid.y + 14]); expect(stand(20, by).filter((q) => q === YOKE_SAYS[YOKE_GIFT] || q.startsWith('gift'))).toEqual([]); expect(given()).toBe(1);
  }, 60000);
  it('brings two archers down off the load when it burns under them, and they run', () => {
    const w = land(), m = at(w, 'loading-load'); hold(w, [m[0], m[1] + 14], 3);
    const up = [...w.bodies.kind.keys()].filter((i) => onLoad(w, i)); expect(up.length).toBe(2); expect(loadBurnt(w)).toBe(-1);
    const hp = up.map((i) => w.bodies.hp[i]); floorDisc(w, m[0], m[1], 2.6, EL.fire, 2, 0); hold(w, [m[0], m[1] + 14], LONG_FURROW.catches + 0.4);
    expect(loadBurnt(w)).toBeGreaterThan(0); up.forEach((i, n) => expect(w.bodies.hp[i]).toBeLessThan(hp[n])); expect(up.some((i) => onLoad(w, i))).toBe(false);
    // and then they run for it, till nobody sees them: nobody has to go after them for the fight to end
    const from = up.map((i) => w.bodies.y[i]); hold(w, [m[0], m[1] + 14], 3); up.forEach((i, n) => { if (w.bodies.kind[i] === KIND.enemy) expect(Math.hypot(w.bodies.x[i] - m[0], w.bodies.y[i] - from[n])).toBeGreaterThan(4); });
    hold(w, [m[0], m[1] + 14], 20); expect(up.filter((i) => w.bodies.kind[i] === KIND.enemy && STOPS[w.trip!.stop[i] - 1]?.id === 'loading')).toEqual([]);
  });
  it('is hit where he is seen, up on the cart: whoever burns there burns the load under him', () => {
    // (on a whole land, where the cart is solid)
    kept(WHOLE); const w = land(1, WHOLE), m = at(w, 'loading-load'), from: Pt = [m[0], m[1] + 6]; hold(w, from, 1);
    const up = [...w.bodies.kind.keys()].filter((i) => onLoad(w, i)); expect(up.length).toBe(2);
    for (const i of up) expect(Math.hypot(w.bodies.x[i] - m[0], w.bodies.y[i] - m[1])).toBeLessThan(1);
    const hp = up.map((i) => w.bodies.hp[i]), go = (n: number, p: Partial<PlayerInput>): void => { for (let t = 0; t < n; t++) { w.bodies.x[0] = from[0]; w.bodies.y[0] = from[1]; w.bodies.stun[0] = 0; tick(w, quantize({ ...NO_INPUT, aimX: 0, aimY: (m[1] - from[1]) / AIM_UNIT, ...p })); } };
    go(1, { press0: EL.fire }); go(1, {}); go(1, { press0: EL.fire }); go(1, {}); let hit = false;
    for (let t = 0; t < 90 && loadBurnt(w) < 0; t++) { go(1, { buttons: BTN.force }); hit ||= up.every((i, n) => w.bodies.hp[i] < hp[n]); }
    expect(hit).toBe(true); expect(loadBurnt(w)).toBeGreaterThan(0); // (the spray reached them before the load went up)
    // one of them burning is enough, with no fire on the ground
    const v = land(1, WHOLE); hold(v, from, 1); const [i] = [...v.bodies.kind.keys()].filter((q) => onLoad(v, q)); let threw = false;
    hold(v, from, 5, () => { for (let k = 0; k < v.missiles.alive.length; k++) threw ||= !!v.missiles.alive[k] && v.missiles.owner[k] === i; }); expect(threw).toBe(true); expect(loadBurnt(v)).toBe(-1);
    hold(v, from, LONG_FURROW.catches + 0.2, () => { v.bodies.burn[i] = 30; }); expect(loadBurnt(v)).toBeGreaterThan(0);
  });
  /** Those of a stop who stand, by kind. */
  const those = (w: World, stop: string, arch: number): number[] => [...w.bodies.kind.keys()].filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 && w.bodies.arch[i] === arch && STOPS[w.trip!.stop[i] - 1]?.id === stop);
  it('has a rootwalker that falls in a field leave pods, which count until they are beaten, and one at the well none', () => {
    const w = createWorld(3, 1, { room: FIELDS, dummies: false });
    for (const [stop, pods] of [['oatfield', 3], ['springwell', 0]] as const) {
      const [x, y] = at(w, stop); hold(w, [x, y + 9], 3); const all = those(w, stop, ARCH.rootwalker); expect(all.length).toBeGreaterThanOrEqual(4);
      w.bodies.hp[all[0]] = 0; hold(w, [x, y + 12], 0.5); expect(those(w, stop, ARCH.pod).length, stop).toBe(pods);
    }
  });
  it('has the walkers at the well go for its arms past a wizard, until one of them is struck', () => {
    const w = createWorld(3, 1, { room: FIELDS, dummies: false }), [x, y] = at(w, 'springwell'), b = w.bodies; hold(w, [x, y + 14], 2); hold(w, [x, y + 1.2], 40);
    const all = those(w, 'springwell', ARCH.rootwalker); expect(all.length).toBeGreaterThan(4); expect(b.hp[0]).toBe(b.maxHp[0]);
    for (const i of all) { const n = w.trip!.place[i] % 4, p = at(w, `springwell-${n}`); expect(Math.hypot(b.x[i] - p[0], b.y[i] - p[1]), `walker ${i}`).toBeLessThan(4.5); }
    b.hp[all[0]] -= 5; let hurt = false; for (let t = 0; t < 600 && !hurt; t++) { b.x[0] = x; b.y[0] = y + 1.2; step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); hurt = b.hp[0] < b.maxHp[0]; } expect(hurt).toBe(true);
  });
  it('has one great boar and two others in a wet wallow for one wizard', () => {
    const w = createWorld(3, 1, { room: FIELDS, dummies: false }), p = at(w, 'wallow-0'); hold(w, [p[0], p[1] + 14], 3);
    expect([those(w, 'wallow', ARCH.greatBoar).length, those(w, 'wallow', ARCH.boar).length]).toEqual([1, 2]); expect(surfAt(w, p[0] + 1, p[1])).toBe(SURF.water);
  });
  it('runs the same again from a kept moment', () => {
    const w = land(); hold(w, bellAt(w), 2); const kept = snapshot(w), on = (): number => { for (let q = 0; q < 240; q++) step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); return hashWorld(w); };
    const once = on(); restore(w, kept); expect(on()).toBe(once);
  });
});
