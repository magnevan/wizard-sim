/** The land of the long furrow (furrow-land.ts, furrow-tale.ts): the bell goes from goblin to goblin with the ox after it, whoever takes it leads him home, and the land's story ends at the farm's hook. On the road of the ox's own room, with the story's markers put on it. */
import { beforeAll, describe, expect, it } from 'vitest';
import { ARCH, BTN, EL, KIND, LONG_FURROW, MAX_ADDED, MAX_SEATS, NO_INPUT, OX, STOPS, STOP_PHASE, THING, bellHung, bellTaken, carriedBy, createWorld, floorDisc, folkLine, hashWorld, loadBurnt, markerOf, onLoad, oxNow, quantize, restore, snapshot, step, stopLine, stopPhase, stopsNow, taleEnded, thingOf, type Room, type World } from '../src';
import { ROOMS, registerRoom } from '../src/world';
import { bellAt, leadHome, takeBell, tick } from './furrow-walk';

type Pt = [number, number];
const ID = 'landb1000009' as Room;
const at = (w: World, id: string): Pt => { const m = markerOf(w.def, id)!; return [m.x, m.y]; };
beforeAll(() => {
  const def = ROOMS['furrow' as Room], m = (id: string): Pt => { const q = def.markers.find((k) => k.id === id)!; return [q.x, q.y]; };
  const road = ['ox-0', 'way-0', 'way-1', 'way-2', 'way-3', 'way-4'].map(m), hook = m('hook-0');
  const along = (pts: Pt[], each: number): Pt[] => pts.flatMap((p, n) => { const q = pts[n + 1]; if (!q) return [p]; const k = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / each)); return Array.from({ length: k }, (_, i): Pt => [p[0] + ((q[0] - p[0]) * i) / k, p[1] + ((q[1] - p[1]) * i) / k]); });
  const put = (id: string, [x, y]: Pt, dx = 0, dy = 0) => ({ id, x: x + dx, y: y + dy });
  const walk = along(road.slice(0, 2), 4).slice(4), mid = walk[walk.length >> 1], logs = m('log-0-a'), end = walk[walk.length - 1];
  registerRoom(ID, { ...def, id: ID, markers: [
    ...def.markers.filter((q) => !/^(wait|way|bell|ox)-/.test(q.id)), put('tale-furrow', mid), ...along(road, 10).map((p, n) => put(`way-${n}`, p)),
    ...along([...road].reverse(), 6).map((p, n) => put(`furrow-${n}`, p)), ...walk.map((p, n) => put(`bell-walk-${n}`, p)), put('bell', mid), put('bell-end-0', walk[0], 0, 3), put('bell-end-1', end, 0, -3),
    put('farm', road[5], -3), put('roadhome', logs, 0, 3), ...Array.from({ length: 7 }, (_, n) => put(`roadhome-${n}`, logs, 7 + (n % 3) * 1.6, 1 + (n % 4) * 1.3)),
    put('turid', road[2]), put('turid-0', road[2], 2), put('turid-home', road[5], -6), put('turid-home-0', road[5], -6, 3), put('sleeper', end), put('sleeper-0', end, 0, 3.4),
    put('loading', walk[1], 0, 2), put('loading-load', walk[1], 0, -2), ...Array.from({ length: 7 }, (_, n) => put(`loading-${n}`, walk[1], (n - 3) * 1.4, n < 2 ? -2 : 3)),
  ] });
});
const land = (seats = 1): World => createWorld(3, seats, { room: ID, dummies: false });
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
  it('has room in a byte for every stop there is, with their people', () => { expect(STOPS.length + MAX_ADDED).toBeLessThan(84); });
  it('has no bell and no ox on any other land', () => { const w = createWorld(3, 1, { room: 'trip' as Room, dummies: false }); expect([w.furrow, w.ox, w.carry].every((q) => !q)).toBe(true); });
  it('has a goblin walk to and fro with the bell and hand it on, the ox after him, and nobody hurt by it', () => {
    const w = land(), b = w.bodies, [x, y] = bellAt(w), who = new Set<number>(); let far = 0, xs: number[] = [];
    hold(w, [x, y + 36], 60, () => { const h = holder(w); if (h >= 0) who.add(h); const o = oxNow(w)!, p = bellAt(w); far = Math.max(far, Math.hypot(o.chest[0] - p[0], o.chest[1] - p[1])); xs.push(o.chest[0]); });
    expect(who.size).toBeGreaterThanOrEqual(2); expect(far).toBeLessThan(OX.loses); expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(10);
    expect(stopPhase(w, 'bell')).toBe(STOP_PHASE.laid); expect(bellTaken(w)).toBe(false);
    for (const i of who) expect(b.hp[i]).toBe(b.maxHp[i]);
  });
  it('has him drop it when he is beaten, with a word, and the next pick it up', () => {
    const w = land(), [x, y] = bellAt(w); hold(w, [x, y + 30], 3);
    const h = holder(w); expect(h).toBeGreaterThanOrEqual(MAX_SEATS); w.bodies.hp[h] = 0;
    const said = hold(w, [x, y + 24], 1); expect(said).toContain("Goblin: Take it! Don't stop walking!");
    let next = -1; hold(w, [x, y + 36], 25, () => { if (next < 0 && holder(w) >= 0) next = holder(w); }); expect(next).toBeGreaterThanOrEqual(MAX_SEATS); expect(next).not.toBe(h);
  });
  it('goes from the fight for the bell through the log fence to the hook, and is over there', () => {
    const w = land(); expect(stopPhase(w, 'roadhome')).toBe(STOP_PHASE.ahead);
    expect(takeBell(w)).toBeGreaterThan(-1); expect(bellTaken(w)).toBe(true); expect(taleEnded(w)).toBe(false);
    let met = false; const led = leadHome(w, 300, (u) => { met ||= [...u.bodies.arch.keys()].some((i) => u.bodies.kind[i] === KIND.enemy && u.bodies.arch[i] === ARCH.boltcart); });
    expect(led.why).toBe(''); expect(met, 'the bolt cart').toBe(true); expect(led.shoves).toBe(0);
    for (let q = 0; q < 5; q++) tick(w, NO_INPUT);
    expect(bellHung(w)).toBe(true); expect(stopPhase(w, 'farm')).toBe(STOP_PHASE.won); expect(taleEnded(w)).toBe(true);
  });
  it('has nobody at the log fence for a party that comes to the farm first, and nothing to do at the hook', () => {
    const w = land(), h = at(w, 'hook-0'); hold(w, at(w, 'roadhome'), 6); hold(w, [h[0], h[1] + 2], 4); use(w);
    expect(stopPhase(w, 'roadhome')).toBeLessThan(STOP_PHASE.fight); expect(stopPhase(w, 'farm')).not.toBe(STOP_PHASE.won); expect(bellHung(w)).toBe(false); expect(taleEnded(w)).toBe(false);
    // (and the bell is still to be had afterwards)
    take(w); expect(leadHome(w, 300).why).toBe(''); expect(bellHung(w)).toBe(true);
  });
  it('has Turid ask at the start, and wait at the farm once he is home', () => {
    const w = land(), t = at(w, 'turid-0'); hold(w, [t[0] + 45, t[1]], 2.5); expect(hold(w, [t[0], t[1] + 1.5], 8)).toContain('Turid: Have you seen an ox? Brown. Quite small.');
    take(w); expect(leadHome(w, 300).why).toBe('');
    const g = at(w, 'turid-home-0'); hold(w, [g[0] - 45, g[1]], 2.5); const said = hold(w, [g[0], g[1] + 1.5], 12);
    expect(said).toContain("Turid: Well. You're late."); expect(said).toContain('Turid: He was small when he left.');
    expect(stopsNow(w).some((s) => s.id === 'bell' && s.phase === STOP_PHASE.fight)).toBe(false);
  });
  it('brings two archers down off the load when it burns under them', () => {
    const w = land(), m = at(w, 'loading-load'); hold(w, [m[0], m[1] + 14], 3);
    const up = [...w.bodies.kind.keys()].filter((i) => onLoad(w, i)); expect(up.length).toBe(2); expect(loadBurnt(w)).toBe(-1);
    const hp = up.map((i) => w.bodies.hp[i]); floorDisc(w, m[0], m[1], 2.6, EL.fire, 2, 0); hold(w, [m[0], m[1] + 14], LONG_FURROW.catches + 0.4);
    expect(loadBurnt(w)).toBeGreaterThan(0); up.forEach((i, n) => expect(w.bodies.hp[i]).toBeLessThan(hp[n])); expect(up.some((i) => onLoad(w, i))).toBe(false);
  });
  it('runs the same again from a kept moment', () => {
    const w = land(); hold(w, bellAt(w), 2); const kept = snapshot(w), on = (): number => { for (let q = 0; q < 240; q++) step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); return hashWorld(w); };
    const once = on(); restore(w, kept); expect(on()).toBe(once);
  });
});
