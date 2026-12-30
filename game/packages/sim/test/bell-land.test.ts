/** The land of the supper bell (bell-land.ts, bell-tale.ts): three slow knocks bring the troll, its supper has to be got back and guarded, each place asks its one thing, the Cook keeps his wounds, and it ends. On a land kept for good. */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  ARCH, BELL_LAND, BELL_PHASE, BELL_SPOT, EL, KIND, MAX_SEATS, NO_INPUT, N_EL, POT, STOPS, STOP_PHASE, TROLL, archesAll, bellLandLine, createWorld, devBell, folkLine, hashWorld, inBell, markerOf, potNow, quiltOff, step, stopLine, stopPhase, stopsNow, taleEnded, trollFed, trollNow, trollRests, watchmanLies,
  type Room, type World,
} from '../src';
import { applyHit } from '../src/hit';
import { playBell } from './bell-land-walk';
import { kept } from './kept-land';

const ID = 'landb1be0042' as Room;
beforeAll(() => kept(ID));
const land = (seats = 1): World => createWorld(3, seats, { room: ID, dummies: false });
const idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
/** The party stands at a spot for `secs` or till `till`, unhurt; what it hears. */
function at(w: World, x: number, y: number, secs: number, each: () => void = () => {}, till: () => boolean = () => false): string[] {
  const said: string[] = [], b = w.bodies;
  for (let n = 0; n < secs * 60 && !till(); n++) {
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) { b.x[s] = x + s; b.y[s] = y; b.vx[s] = b.vy[s] = b.kx[s] = b.ky[s] = 0; b.hp[s] = b.maxHp[s]; b.downed[s] = 0; }
    each(); step(w, idle);
    for (const l of [folkLine(w, [0]), stopLine(w, [0]), bellLandLine(w, [0])]) if (l && !said.includes(l.text)) said.push(l.text);
  }
  return said;
}
const by = (w: World, id: string, dx: number, dy: number, secs: number, each?: () => void, till?: () => boolean): string[] => { const m = markerOf(w.def, id)!; return at(w, m.x + dx, m.y + dy, secs, each, till); };
/** It stands by the hammer of place `id`, with whoever fights there gone if `alone`. */
const knock = (w: World, id: string, secs: number, till?: () => boolean, each?: () => void): string[] => { const a = archesAll(w).find((q) => q.id === id)!; return at(w, a.x + BELL_SPOT.x, a.y + BELL_SPOT.y, secs, each, till); };
const theirs = (w: World, id: string): number[] => { const k = STOPS.findIndex((s) => s.id === id) + 1; return [...w.bodies.kind].flatMap((q, i) => (i >= MAX_SEATS && q === KIND.enemy && w.trip!.stop[i] === k && w.bodies.hp[i] > 0 ? [i] : [])); };
const fell = (w: World, id: string) => (): void => { for (const i of theirs(w, id)) w.bodies.hp[i] = 0; };
/** Those with the pot are beaten, and nobody else has been met. */
function potHome(w: World): void { by(w, 'trollpot', 0, 5, 20, fell(w, 'trollpot'), () => stopPhase(w, 'trollpot') === STOP_PHASE.won); by(w, 'trollhollow-pot', 0, 20, 0.2); }

describe('the land of the supper bell', () => {
  it('is on no other road', () => { const w = createWorld(3, 1, { room: 'trip' as Room, dummies: false }); expect(w.bell).toBeNull(); expect(inBell(w)).toBe(false); });
  it('has somebody waiting at every fight the map shows', () => {
    const w = land(), ids = stopsNow(w).map((q) => STOPS[q.k]).filter((s) => !s.id.startsWith('calm')).map((s) => s.id);
    for (const id of ['quilt', 'goatroad', 'chainbridge', 'village', 'lastfold', 'fleeces', 'trollpot', 'trollhollow', 'dugin', 'watchgraves', 'stronghold']) expect(ids).toContain(id);
    const empty = ['quilt', 'goatroad', 'chainbridge', 'lastfold', 'fleeces', 'trollpot', 'dugin', 'watchgraves'].filter((id) => { const v = land(), s = STOPS.find((q) => q.id === id)!; by(v, s.at, 0, 30, 1); by(v, s.at, 0, 9, 1); return !theirs(v, id).length; });
    expect(empty).toEqual([]);
  });
  it('brings the troll to three slow knocks at any arch, and to no spell', () => {
    for (const id of ['chainbridge', 'dugin']) {
      const w = land(), a = archesAll(w).find((q) => q.id === id)!; knock(w, id, 25, () => !!trollNow(w), fell(w, id));
      expect(trollNow(w), id).toBeTruthy(); let near = Infinity;
      knock(w, id, 25, () => near < 8, () => { const t = trollNow(w); if (t) near = Math.min(near, Math.hypot(w.bodies.x[t.i] - a.x, w.bodies.y[t.i] - a.y)); fell(w, id)(); }); expect(near, id).toBeLessThan(8);
    }
    const w = land(); by(w, 'dugin', 0, 14, 12); expect(trollNow(w)).toBeNull();
  });
  it('has them pull the quilt off, and knock there once it is', () => {
    const w = land(); expect(quiltOff(w)).toBe(0); by(w, 'quilt', 3, 6, 14); expect(quiltOff(w)).toBeGreaterThan(0.3);
    by(w, 'quilt', 3, 6, 40, undefined, () => !!trollNow(w)); expect(quiltOff(w)).toBe(1); expect(trollNow(w)).toBeTruthy();
    const kept = land(); by(kept, 'quilt', 3, 6, 6, fell(kept, 'quilt'), () => stopPhase(kept, 'quilt') === STOP_PHASE.won); by(kept, 'quilt', 3, 6, 2); expect(quiltOff(kept)).toBeLessThan(1); expect(trollNow(kept)).toBeNull();
  });
  it('has the troll at the storehouse till somebody knocks across the green', () => {
    const w = land(); by(w, 'village', 0, 10, 6); expect(trollNow(w)?.does).toBe(TROLL.store);
    by(w, 'village', 0, 10, 12, fell(w, 'village')); expect(stopPhase(w, 'village')).not.toBe(STOP_PHASE.won);
    knock(w, 'village', 40, () => trollNow(w)?.does !== TROLL.store, fell(w, 'village')); by(w, 'village', 0, 10, 4, fell(w, 'village'), () => stopPhase(w, 'village') === STOP_PHASE.won); expect(stopPhase(w, 'village')).toBe(STOP_PHASE.won);
  });
  it('gives it its supper only once the pot is back, and only if nobody takes the pot', () => {
    const none = land(); knock(none, 'trollhollow', 40, () => trollNow(none)?.does === TROLL.eats); expect(potNow(none)!.is).toBe(POT.theirs);
    const w = land(); potHome(w); expect(potNow(w)!.is).toBe(POT.back);
    const hurry = (): boolean => potNow(w)!.is === POT.eaten; knock(w, 'trollhollow', 60, hurry); expect(hurry()).toBe(true);
    // left to them it is off again, and half of what it had counts
    by(w, 'trollhollow-pot', 0, 34, 40, undefined, () => potNow(w)!.is === POT.back); expect(potNow(w)!.is).toBe(POT.back); expect(trollFed(w)).toBe(false);
    by(w, 'trollhollow-pot', 0, 70, 60, undefined, () => !trollNow(w));
    knock(w, 'trollhollow', 90, () => trollFed(w), fell(w, 'trollhollow')); expect(trollFed(w)).toBe(true); at(w, 0, 0, 0.1); expect(stopPhase(w, 'trollhollow')).toBe(STOP_PHASE.won);
  }, 20000);
  it('has one watchman knock the other up again, till both lie there', () => {
    const w = land(), b = w.bodies; by(w, 'watchgraves', 0, 12, 1); by(w, 'watchgraves', 0, 5, 2);
    const men = theirs(w, 'watchgraves').filter((i) => b.arch[i] === ARCH.deadKnight); expect(men).toHaveLength(2);
    b.hp[men[0]] = 0.5; by(w, 'watchgraves', 0, 6, 0.2); expect(watchmanLies(w, men[0])).toBe(true);
    by(w, 'watchgraves', 0, 14, 25, undefined, () => !watchmanLies(w, men[0])); expect(watchmanLies(w, men[0])).toBe(false); expect(b.hp[men[0]]).toBeGreaterThan(b.maxHp[men[0]] * 0.4);
    by(w, 'watchgraves', 0, 6, 3, () => { for (const i of men) if (b.kind[i] === KIND.enemy) b.hp[i] = 0.5; }); expect(theirs(w, 'watchgraves').filter((i) => men.includes(i))).toEqual([]);
  });
  it("takes the Cook's people up when everybody leaves, and keeps the round and his wounds", () => {
    const w = land(), st = w.bell!.state, near = (n: number): string[] => by(w, 'cook-gate', 0, n, 2); expect(st[0]).toBe(BELL_PHASE.land);
    near(30); expect(st[0]).toBe(BELL_PHASE.waits); by(w, 'cook-gate', 0, 6, 12, undefined, () => st[0] !== BELL_PHASE.waits); const round = st[0]; expect(round).toBeGreaterThan(BELL_PHASE.waits);
    near(140); expect(st[0]).toBe(BELL_PHASE.land); near(30); expect(st[0]).toBeGreaterThanOrEqual(BELL_PHASE.gate);
  });
  it("leaves every other hammer alone, however near the Cook's gate it is", () => {
    const w = land(), gate = markerOf(w.def, 'cook-gate')!, near = archesAll(w).filter((a) => a.id !== 'quilt').sort((a, c) => Math.hypot(a.x - gate.x, a.y - gate.y) - Math.hypot(c.x - gate.x, c.y - gate.y))[0];
    at(w, near.x + (gate.x - near.x) * 0.2, near.y + (gate.y - near.y) * 0.2, 2, fell(w, near.id)); knock(w, near.id, 12, () => !!trollNow(w), fell(w, near.id)); expect(trollNow(w), near.id).toBeTruthy();
  });
  it('lets whoever wants to leave the last round, and takes nobody from far off into the yard', () => {
    const w = land(2), b = w.bodies, st = w.bell!.state, g = markerOf(w.def, 'cook-gate')!, v = markerOf(w.def, 'village')!; devBell(w, true, false); w.bell!.land[2] = BELL_PHASE.larder; w.bell!.land[1] = 1; w.bell!.land[3] = 900;
    const both = (y0: number, y1: number, secs: number): void => { for (let n = 0; n < secs * 60; n++) { b.x[0] = v.x; b.y[0] = v.y + 6; b.x[1] = g.x; b.y[1] = g.y + y0 + ((y1 - y0) * n) / (secs * 60); for (const s of [0, 1]) { b.hp[s] = b.maxHp[s]; b.downed[s] = 0; } step(w, idle); } };
    both(60, 60, 1); both(40, 40, 3); expect(st[0]).toBe(BELL_PHASE.larder); both(30, 60, 9);
    expect(Math.hypot(b.x[0] - v.x, b.y[0] - v.y)).toBeLessThan(9); expect(b.y[1] - g.y).toBeGreaterThan(50);
  });
  it('has the troll back at the storehouse for a party that left it there', () => {
    const w = land(); by(w, 'village', 0, 10, 3); expect(trollNow(w)?.does).toBe(TROLL.store); by(w, 'village', 0, 170, 2); by(w, 'village', 0, 10, 3); expect(trollNow(w)?.does).toBe(TROLL.store);
  });
  it('has watchmen who can be beaten while a friend is at another arch', () => {
    const w = land(2), b = w.bodies, m = markerOf(w.def, 'watchgraves')!, a = archesAll(w).find((q) => q.id === 'quilt')!; by(w, 'watchgraves', 0, 12, 1);
    for (let n = 0; n < 60 * 20 && stopPhase(w, 'watchgraves') !== STOP_PHASE.won; n++) { b.x[0] = a.x; b.y[0] = a.y + 1; b.x[1] = m.x; b.y[1] = m.y + 5; for (const s of [0, 1]) { b.hp[s] = b.maxHp[s]; b.downed[s] = 0; } for (const i of theirs(w, 'watchgraves')) b.hp[i] = Math.min(b.hp[i], 0); step(w, idle); }
    expect(stopPhase(w, 'watchgraves')).toBe(STOP_PHASE.won);
  });
  it('ends with the troll asleep by the washtub, whom nothing hurts, and the runaways and watchmen still there', () => {
    const w = land(), b = w.bodies; devBell(w, true); const said = by(w, 'thursday', -2, 60, 3); said.push(...by(w, 'thursday-0', 0, 2.4, 18)); expect(taleEnded(w)).toBe(true);
    const i = trollRests(w); expect(i).toBeGreaterThan(0); expect(b.arch[i]).toBe(ARCH.bellTroll); expect(said).toContain('Every Thursday. My turn until I die.');
    const e = new Uint8Array(N_EL), hp = b.hp[i], x = b.x[i]; e[EL.fire - 1] = 5; applyHit(w, i, e, 0, { scale: 1, heal: false, scald: false, freeze: false, source: 0, dirX: 1, dirY: 0, push: 9, spell: true }); by(w, 'thursday', -2, 5, 1); expect(b.hp[i]).toBe(hp); expect(b.x[i]).toBeCloseTo(x, 3);
    for (const id of ['quilt', 'goatroad', 'trollhollow']) expect(stopPhase(w, id), id).toBe(STOP_PHASE.won); for (const id of ['dugin', 'watchgraves']) expect(stopPhase(w, id), id).not.toBe(STOP_PHASE.won);
  });
  it('is won at its first place by a test wizard alone', () => { const r = playBell(ID, 1, { only: ['quilt'] }); expect(r.places.map((p) => [p.id, p.won])).toEqual([['quilt', true]]); }, 30000);
  it('is the same twice', () => { const run = (): number => { const w = land(2); by(w, 'quilt', 3, 6, 5); potHome(w); knock(w, 'trollhollow', 6); return hashWorld(w); }; expect(run()).toBe(run()); }, 20000);
});
