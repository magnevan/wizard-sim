/** The war (land-tales.ts `war`, war.ts): the last fight on its land before the fort, who is missing from the army, and how it ends. On a land dealt with it. */
import { describe, expect, it } from 'vitest';
import { ARCH, BTN, EL, KIND, MAX_BODIES, MAX_SEATS, NO_INPUT, N_EL, SURF, SLEDGE_PHASE, STOPS, STOP_PHASE, armyNow, bucketNow, folkLine, hashWorld, inWar, isBucketer, markerOf, moment, nearWar, restore, snapshot, step, stopLine, stopPhase, taleEnded, warNow, warSite, type PlayerInput, type Room, type World } from '../src';
import { castOnBay } from '../src/ice';
import { cellAt } from '../src/surfaces';
import { wadeAt } from '../src/wade';
import { stonesFight } from '../src/trip';
import { STOP_SLOTS } from '../src/trip-stops';
import { onScreen } from '../src/jobs';
import { SLEDGE, setSledge } from '../src/sledge';
import { kept } from './kept-land';
import { room } from './trip-walk';

const ID = 'landb166bef1' as Room;
const land = (seats = 1): World => { kept(ID); return room(seats, undefined, 3, ID); };
const k = (id: string) => STOPS.findIndex((s) => s.id === id) * STOP_SLOTS, m = (w: World, id: string) => markerOf(w.def, id)!;
/** Whoever is at stop `id`. */
const of = (w: World, id: string) => (): number[] => { const n = STOPS.findIndex((s) => s.id === id) + 1, out: number[] = []; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && w.trip!.stop[i] === n) out.push(i); return out; };
const now = (w: World) => warNow(w)!;
const X: PlayerInput = { ...NO_INPUT, buttons: BTN.use };
const inputs = (press = false): PlayerInput[] => Array.from({ length: MAX_SEATS }, (_, s) => (s || !press ? NO_INPUT : X));
/** Seat 0 stands at a point, whole; what is said there meanwhile. Stops early once `done`. */
function hold(w: World, at: { x: number; y: number }, secs: number, o: { press?: boolean; done?: () => boolean; frail?: boolean } = {}): string[] {
  const said: string[] = [], b = w.bodies;
  for (let t = 0; t < Math.round(secs * 60) && !o.done?.(); t++) {
    if (!o.frail) b.hp[0] = b.maxHp[0];
    b.x[0] = at.x; b.y[0] = at.y; step(w, inputs(o.press && !t));
    const l = folkLine(w, [0]) ?? stopLine(w, [0]), text = l && `${l.who}: ${l.text}`; if (text && !said.includes(text)) said.push(text);
  }
  return said;
}
const comes = (w: World, at: { x: number; y: number }, secs: number): string[] => { hold(w, { x: at.x, y: at.y + 45 }, 2.5); return hold(w, at, secs); };
const foes = (w: World, arch = -1): number => { let n = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 && (arch < 0 || w.bodies.arch[i] === arch) && Math.hypot(w.bodies.x[i] - m(w, 'sledge-top').x, w.bodies.y[i] - m(w, 'sledge-top').y) < 50) n++; return n; };
const field = (w: World) => ({ x: m(w, 'sledge-top').x, y: (m(w, 'sledge-top').y + m(w, 'sledge-gate').y) / 2 + 6 });
const wins = (w: World, id: string): void => { w.trip!.stops[k(id)] = STOP_PHASE.won; };
const begun = (w: World): World => { hold(w, m(w, 'fort-yard'), 1); hold(w, field(w), 40, { done: () => now(w).phase === SLEDGE_PHASE.lines && now(w).marching > 0 && !moment(w) }); return w; };

describe('the war on its land', () => {
  it('starts with Tormod by the road, who sends you to the fort, where the captain owns up', () => {
    const w = land(); expect(inWar(w)).toBe(true);
    const t = m(w, 'tormod');
    expect(comes(w, t, 25).join('\n')).toMatch(/Tormod: Goblins![^]*Friday[^]*My sister's at the fort/);
    const e = m(w, 'eskil');
    expect(comes(w, { x: e.x + 2, y: e.y - 3 }, 30).join('\n')).toMatch(/Captain Eskil: The city wanted my soldiers/);
  });
  it('waits while you are in the yard, begins as you walk out, and keeps its round when you leave it', () => {
    const w = land();
    hold(w, m(w, 'fort-yard'), 8); expect(now(w).phase).toBe(SLEDGE_PHASE.waits); expect(now(w).ajar).toBeTruthy(); expect(stopPhase(w, 'fort')).toBe(STOP_PHASE.laid);
    begun(w); expect(now(w).phase).toBe(SLEDGE_PHASE.lines); expect(now(w).ajar).toBeFalsy(); expect(stopPhase(w, 'fort')).toBe(STOP_PHASE.fight); expect(foes(w)).toBeGreaterThan(4);
    expect(stonesFight(w, field(w).x, field(w).y)).toBe(true);
    setSledge(w, warSite(w), SLEDGE_PHASE.wagon); hold(w, field(w), 3);
    hold(w, m(w, 'tormod'), SLEDGE.gone + 1); expect(foes(w)).toBe(0); expect(stopPhase(w, 'fort')).toBe(STOP_PHASE.ahead);
    hold(w, field(w), 20, { done: () => !moment(w) && now(w).t > 60 }); expect(now(w).phase).toBe(SLEDGE_PHASE.wagon); expect(now(w).lord).toBeGreaterThan(0);
  });
  it('goes on for whoever falls back up the hill with his goblins after them, and waits once they have got away', () => {
    const w = land(), b = w.bodies, top = m(w, 'sledge-top'), mid = (top.y + m(w, 'sledge-gate').y) / 2, off = mid - SLEDGE.strays - 4; begun(w);
    let i = -1; for (let n = MAX_SEATS; n < MAX_BODIES && i < 0; n++) if (b.kind[n] === KIND.enemy && b.arch[n] === ARCH.shieldbearer && !w.trip!.stop[n]) i = n;
    const back = (chased: boolean): void => { b.hp[0] = b.maxHp[0]; b.x[0] = top.x; b.y[0] = off; b.x[i] = top.x; b.y[i] = off + 5; b.target[i] = 0; if (!chased) for (let n = MAX_SEATS; n < MAX_BODIES; n++) if (b.kind[n] === KIND.enemy && !w.trip!.stop[n]) { b.y[n] = Math.max(b.y[n], off + 40); b.target[n] = -1; } step(w, inputs()); };
    for (let t = 0; t < 60 * 20; t++) back(true);
    expect(now(w).phase).toBe(SLEDGE_PHASE.lines); expect(b.kind[i]).toBe(KIND.enemy);
    for (let t = 0; t < 60 * (SLEDGE.gone + 2); t++) back(false);
    expect(now(w).phase).toBe(SLEDGE_PHASE.waits);
  });
  it('starts its round again for a party that falls far up the hill with his goblins about them', () => {
    const w = land(2), b = w.bodies, top = m(w, 'sledge-top'), mid = (top.y + m(w, 'sledge-gate').y) / 2, off = mid - 66; begun(w);
    let i = -1; for (let n = MAX_SEATS; n < MAX_BODIES && i < 0; n++) if (b.kind[n] === KIND.enemy && b.arch[n] === ARCH.shieldbearer && !w.trip!.stop[n]) i = n;
    for (let t = 0; t < 60; t++) { for (const s of [0, 1]) { b.hp[s] = b.maxHp[s]; b.x[s] = top.x + s; b.y[s] = off; } b.x[i] = top.x; b.y[i] = off + 4; b.target[i] = 0; step(w, inputs()); }
    expect(stopPhase(w, 'fort')).toBe(STOP_PHASE.fight);
    b.hp[0] = b.hp[1] = 0; for (let t = 0; t < 60 * 8 && (w.bodies.downed[0] || t < 60); t++) step(w, inputs());
    expect(b.downed[0]).toBe(0); const at = m(w, 'before-fort'); expect(Math.hypot(b.x[0] - at.x, b.y[0] - at.y)).toBeLessThan(6); expect(Math.hypot(b.x[i] - top.x, b.y[i] - off)).toBeGreaterThan(10); expect(now(w).phase).toBe(SLEDGE_PHASE.lines);
  });
  it('fetches the brutes from where nobody sees them come', () => {
    const w = land(), b = w.bodies, top = m(w, 'sledge-top'), at = { x: top.x - 4, y: top.y - 6 }; begun(w); hold(w, at, 1); setSledge(w, warSite(w), SLEDGE_PHASE.wagon);
    const brutes = (): number[] => { const out: number[] = []; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.brute && !w.trip!.stop[i]) out.push(i); return out; };
    b.x[0] = at.x; b.y[0] = at.y; for (let t = 0; t < 30 && !brutes().length; t++) step(w, inputs());
    expect(brutes().length).toBe(2); for (const i of brutes()) expect(onScreen(w, b.x[i], b.y[i])).toBe(false);
    hold(w, at, 40, { done: () => now(w).haulers.length > 0 }); expect(now(w).haulers.length).toBeGreaterThan(0);
  });
  it('begins as well for whoever comes down from above', () => {
    const w = land(), top = m(w, 'sledge-top'); hold(w, { x: top.x, y: top.y - 50 }, 1); hold(w, { x: top.x, y: top.y + 4 }, 3);
    expect(now(w).phase).toBe(SLEDGE_PHASE.lines);
  });
  it('is short of everybody you have already met', () => {
    const w = land(); expect(armyNow(w)).toMatchObject({ line: 0, friends: 0, rest: 1, buckets: 1 });
    const a = begun(w), full = now(a).marching;
    const u = land(); for (const id of ['drill', 'patrol', 'crossfire', 'callers', 'bridge', 'straw', 'waterhole']) wins(u, id);
    expect(armyNow(u)).toEqual({ ...armyNow(w), line: -2, friends: 4, archers: -1, lot: -1, rest: 1.5, buckets: 0.5 });
    begun(u); expect(now(u).marching).toBe(full - 2);
  });
  it('has goblins who stand as still as the straw until you are among them, and then come a few at a time', () => {
    const w = land(), at = m(w, 'straw-1'), all = of(w, 'straw'); hold(w, { x: at.x, y: at.y + 45 }, 2.5);
    const were = new Map(all().map((i) => [w.trip!.place[i], [w.bodies.x[i], w.bodies.y[i]]])); expect(were.size).toBeGreaterThanOrEqual(11);
    const moved = (): number => all().filter((i) => { const p = were.get(w.trip!.place[i]); return !!p && Math.hypot(w.bodies.x[i] - p[0], w.bodies.y[i] - p[1]) > 1; }).length;
    hold(w, { x: at.x + 12, y: at.y }, 6); expect(moved()).toBe(0);
    hold(w, { x: at.x + 1, y: at.y + 1 }, 4); const first = moved(); expect(first).toBeGreaterThan(0); expect(first).toBeLessThan(5);
    hold(w, { x: at.x + 1, y: at.y + 1 }, 45); expect(moved()).toBeGreaterThan(7); // (their casters cast from where they stand)
  });
  it('fetches water at the holes in the ice, and throws it at whoever comes', () => {
    const w = land(), at = m(w, 'waterhole'), mine = of(w, 'waterhole'); hold(w, { x: at.x, y: at.y + 45 }, 2.5);
    const full = (): boolean => mine().some((i) => isBucketer(w, i) && bucketNow(w, i).full); let wet = 0;
    hold(w, { x: at.x, y: at.y + 28 }, 25, { done: full }); expect(full()).toBe(true);
    hold(w, { x: at.x, y: at.y + 3 }, 20, { done: () => { wet = Math.max(wet, w.bodies.soak[0]); return wet > 0.3; } }); expect(wet).toBeGreaterThan(0.3);
  });
  it('holds four soldiers on the bridge and has two bolt carts where the road climbs', () => {
    const w = land(), b = m(w, 'bridge'), o = m(w, 'overlook'); hold(w, { x: b.x, y: b.y + 45 }, 2.5); hold(w, { x: b.x, y: b.y + 12 }, 1);
    const count = (arch: number, at: { x: number; y: number }): number => { let n = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] !== KIND.none && w.bodies.arch[i] === arch && Math.hypot(w.bodies.x[i] - at.x, w.bodies.y[i] - at.y) < 24) n++; return n; };
    expect(count(ARCH.soldier, b)).toBe(4);
    hold(w, { x: o.x, y: o.y + 45 }, 2.5); expect(count(ARCH.boltcart, o)).toBe(2);
  });
  it('lets a friend out who was still in the yard when the gate shut, and tells whoever is far away nothing', () => {
    const w = land(2), b = w.bodies, g = m(w, 'sledge-gate'); begun(w); expect(now(w).ajar).toBeFalsy();
    b.x[1] = g.x; b.y[1] = m(w, 'fort-yard').y; const walks: PlayerInput[] = inputs().map((q, s) => (s === 1 ? { ...q, moveY: -127 } : q));
    for (let t = 0; t < 60 * 12 && b.y[1] > g.y; t++) { b.hp.fill(b.maxHp[0], 0, 2); b.x[0] = field(w).x; b.y[0] = field(w).y; step(w, walks); }
    expect(b.y[1]).toBeLessThan(g.y + 4); expect(now(w).gate).toBeGreaterThan(0);
    b.x[1] = m(w, 'tormod').x; b.y[1] = m(w, 'tormod').y; expect(nearWar(w, [1])).toBe(false); expect(nearWar(w, [0])).toBe(true);
  });
  it('has the drill on ice that a rock or Fire opens under whoever stands there, that Cold closes, and that is whole again when you come back', () => {
    const w = land(), t = m(w, 'tarn'), all = of(w, 'drill'), cast = (el: number, r = 3): void => { const n = new Uint8Array(N_EL); n[el - 1] = 1; castOnBay(w, n, 0, t.x, t.y, r, (x, y) => Math.hypot(x - t.x, y - t.y) <= r); };
    const on = (): boolean => w.surf.kind[cellAt(w, t.x, t.y)] === SURF.floe;
    expect(on()).toBe(false); hold(w, { x: t.x, y: t.y + 45 }, 2.5); expect(on()).toBe(true); expect(all().length).toBeGreaterThan(5);
    expect(wadeAt(w, t.x, t.y)).toBe(0); cast(EL.water); expect(on()).toBe(true); cast(EL.earth); expect(on()).toBe(false); expect(wadeAt(w, t.x, t.y)).toBeGreaterThan(0.5);
    const i = all()[0]; w.bodies.x[i] = t.x; w.bodies.y[i] = t.y; w.bodies.soak[i] = 0; hold(w, { x: t.x, y: t.y + 45 }, 0.3); expect(w.bodies.soak[i]).toBeGreaterThan(0);
    hold(w, { x: t.x, y: t.y + 45 }, 12); expect(on()).toBe(false); cast(EL.cold); expect(on()).toBe(true); cast(EL.fire); expect(on()).toBe(false);
    cast(EL.cold); const rocks = new Uint8Array(N_EL); rocks[EL.earth - 1] = 1; castOnBay(w, rocks, 0, t.x, t.y + 14, 15, (x, y) => Math.hypot(x - t.x, y - t.y - 14) <= 15); expect(on()).toBe(false);   // (a spray from the shore)
    hold(w, m(w, 'fort-yard'), 1); const far = Math.hypot(m(w, 'fort-yard').x - t.x, m(w, 'fort-yard').y - t.y); expect(far).toBeGreaterThan(60); expect(on()).toBe(false);
    hold(w, { x: t.x, y: t.y + 45 }, 1); expect(on()).toBe(true);
  });
  it('starts the round again when everybody is down', () => {
    const w = begun(land()); setSledge(w, warSite(w), SLEDGE_PHASE.wagon); hold(w, field(w), 2);
    w.bodies.hp[0] = 0; for (let t = 0; t < 60 * 20 && (w.bodies.downed[0] || t < 60); t++) step(w, inputs());
    expect(w.bodies.downed[0]).toBe(0); expect(now(w).phase).toBe(SLEDGE_PHASE.wagon);
    hold(w, m(w, 'fort-yard'), 1); hold(w, field(w), 2); expect(now(w).phase).toBe(SLEDGE_PHASE.wagon);
  });
  /** Does Tormod stand in the yard? */
  const folkIn = (w: World): boolean => { const t = m(w, 'tormod-there-0'), b = w.bodies; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] !== KIND.none && b.kind[i] !== KIND.enemy && Math.hypot(b.x[i] - t.x, b.y[i] - t.y) < 1.5) return true; return false; };
  it('ends the story once he sits on his step, with the gate open, his people gone and the boots to be had', () => {
    const w = begun(land()), by = { x: m(w, 'sledge-gate').x + 3, y: m(w, 'sledge-gate').y - 4 }; setSledge(w, warSite(w), SLEDGE_PHASE.foot); hold(w, field(w), 12, { done: () => !moment(w) && now(w).t > 30 });
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.hp[i] = 0;
    hold(w, field(w), 30, { done: () => now(w).phase === SLEDGE_PHASE.won }); hold(w, by, 12);
    expect(folkIn(w)).toBe(true); // (Tormod, though nobody has gone away from there)
    expect(now(w).phase).toBe(SLEDGE_PHASE.won); expect(stopPhase(w, 'fort')).toBe(STOP_PHASE.won); expect(taleEnded(w)).toBe(true); expect(now(w).ajar).toBeTruthy(); expect(foes(w)).toBe(1); // (himself, on his step)
    const t = m(w, 'tormod-there'), said = comes(w, { x: t.x, y: t.y - 3 }, 25).join('\n'); expect(said).toMatch(/They gave me my boots back/);
    hold(w, field(w), 6); expect(now(w).phase).toBe(SLEDGE_PHASE.won);
  });
  it('plays the same again from a snapshot', () => {
    const w = begun(land(2)), s = snapshot(w), run = (): number => { for (let t = 0; t < 240; t++) step(w, inputs()); return hashWorld(w); };
    const a = run(); restore(w, s); expect(run()).toBe(a);
  });
});
