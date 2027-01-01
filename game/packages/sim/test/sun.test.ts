import { beforeAll, describe, expect, it } from 'vitest';
import {
  ARCH, BTN, EL, EV, HOLDS, KIND, MAX_SEATS, N_EL, NO_INPUT, SUN, SUN_PHASE, T, WALL, createWorld, hashWorld, hoodless, loadRoom, markerOf, moment, restore, snapshot, step, sunLine, sunNow, type World,
} from '../src';
import { applyHit } from '../src/hit';
import { party, plays } from './pit-party';

beforeAll(async () => { await loadRoom('pit'); });
const none = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const now = (w: World) => sunNow(w)!;
const at = (checkpoint: string, players = 1): World => createWorld(3, players, { room: 'pit', checkpoint });
const spot = (w: World, id: string) => markerOf(w.def, id)!;
/** Plays on, with everybody kept whole, until `done` or for `s` seconds. */
function until(w: World, s: number, done: (w: World) => boolean = () => false, each?: () => void): boolean {
  for (let t = 0; t < T(s); t++) { for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) w.bodies.hp[i] = w.bodies.maxHp[i]; each?.(); step(w, none); if (done(w)) return true; }
  return false;
}
const hit = (w: World, i: number, n = 1, el: number = EL.arcane) => { const e = new Uint8Array(N_EL); e[el - 1] = n; return applyHit(w, i, e, 0, { scale: 1, heal: false, scald: false, freeze: false, source: 0, dirX: 0, dirY: -1, push: 0, spell: true }); };
/** A wall of rock across the way from a to b, `k` of the way along, in slot `slot`. */
function wall(w: World, slot: number, a: { x: number; y: number }, b: { x: number; y: number }, k: number): void {
  const wl = w.walls, x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, d = Math.hypot(b.x - a.x, b.y - a.y), nx = -(b.y - a.y) / d, ny = (b.x - a.x) / d;
  wl.type[slot] = WALL.rock; wl.owner[slot] = 0; wl.born[slot] = w.clock[0]; wl.hp[slot] = wl.maxHp[slot] = 80; wl.x1[slot] = x - nx * 1.5; wl.y1[slot] = y - ny * 1.5; wl.x2[slot] = x + nx * 1.5; wl.y2[slot] = y + ny * 1.5;
}
/** The same world once more. */
const copy = (w: World): World => { const v = createWorld(3, w.seats.active.filter((a) => a).length, { room: 'pit' }); restore(v, snapshot(w)); return v; };
/** One mirror left, everybody out of the way of its light. */
const last = (): World => { const w = at('last'); w.bodies.x[0] = 6; w.bodies.y[0] = spot(w, 'pit').y + 12; step(w, none); return w; };
const breaks = (w: World, k: number): void => { w.bodies.hp[now(w).mirrors[k].body] = 0; step(w, none); step(w, none); };

describe('the light on the high priest', () => {
  it('keeps him from all harm while any of it reaches him', () => {
    const w = last(), q = now(w);
    expect(q.lit).toBe(true);
    expect(hit(w, q.priest, 3)).toBe(0);
    wall(w, 20, spot(w, 'mirror-0'), spot(w, 'dais'), 0.5); step(w, none);
    expect(now(w).lit).toBe(false); expect(now(w).mirrors[0].stopped).toBe(true);
    expect(hit(w, q.priest, 1)).toBeGreaterThan(0);
  });
  it('eats through a wall in about three seconds', () => {
    const w = last(); wall(w, 20, spot(w, 'mirror-0'), spot(w, 'dais'), 0.5);
    let t = 0; until(w, 10, (v) => { t++; return v.walls.type[20] === WALL.none; });
    expect(t / 60).toBeGreaterThan(SUN.beam.eats - 0.5); expect(t / 60).toBeLessThan(SUN.beam.eats + 0.5);
  });
  it('eats no faster through one that stops all three', () => {
    const w = at('start'), d = spot(w, 'dais'), wl = w.walls; w.bodies.x[0] = spot(w, 'pit').x; w.bodies.y[0] = spot(w, 'pit').y + 12; until(w, 6, (v) => now(v).phase === SUN_PHASE.light && !moment(v) && now(v).t > 5);
    wall(w, 20, { x: d.x, y: d.y - 2.4 }, d, 0.5); wl.x1[20] = d.x - 5; wl.x2[20] = d.x + 5; step(w, none);
    expect(now(w).lit).toBe(false); expect(now(w).mirrors.map((m) => m.stopped)).toEqual([true, true, true]);
    let t = 0; until(w, 10, (v) => { t++; return v.walls.type[20] === WALL.none; });
    expect(t / 60).toBeGreaterThan(SUN.beam.eats - 0.5); expect(t / 60).toBeLessThan(SUN.beam.eats + 0.5);
  });
  it('burns a wizard who walks into it, and none beside it', () => {
    const w = last(), a = spot(w, 'mirror-0'), b = spot(w, 'dais');
    const harm = (off: number): number => { const v = copy(w); v.bodies.x[0] = (a.x + b.x) / 2; v.bodies.y[0] = (a.y + b.y) / 2 + off; const was = v.bodies.hp[0]; for (let t = 0; t < 60; t++) { v.bodies.x[0] = (a.x + b.x) / 2; v.bodies.y[0] = (a.y + b.y) / 2 + off; step(v, none); } return was - v.bodies.hp[0]; };
    expect(harm(0)).toBeGreaterThan(8); expect(harm(3)).toBe(0);
  });
  it('leaves him half his health while a mirror stands', () => {
    const w = last(), i = now(w).priest;
    wall(w, 20, spot(w, 'mirror-0'), spot(w, 'dais'), 0.5); step(w, none);
    for (let k = 0; k < 30; k++) { hit(w, i, 4); step(w, none); }
    expect(now(w).hp).toBeCloseTo(SUN.half, 2); expect(now(w).phase).toBe(SUN_PHASE.light);
  });
  it('lets a held beam count against him, however little it does in a tick', () => {
    const w = last(), i = now(w).priest;
    wall(w, 20, spot(w, 'mirror-0'), spot(w, 'dais'), 0.5); step(w, none);
    let dealt = 0; for (let k = 0; k < 60; k++) { w.bodies.hp[i] -= 0.4; dealt += 0.4; step(w, none); }
    expect((1 - now(w).hp) * w.bodies.maxHp[i]).toBeCloseTo(dealt, 1);
  });
  it('leaves him the share he has when somebody joins', () => {
    const w = at('start'); step(w, none);
    w.seats.active[1] = 1; w.bodies.kind[1] = KIND.wizard; w.bodies.hp[1] = w.bodies.maxHp[1] = 100; w.bodies.r[1] = w.bodies.r[0];
    for (const s of [0, 1]) { w.bodies.x[s] = spot(w, 'pit').x - 9 + s; w.bodies.y[s] = spot(w, 'pit').y + 12; }
    until(w, 6, (v) => now(v).phase === SUN_PHASE.light && now(v).t > 5);
    expect(w.bodies.maxHp[now(w).priest]).toBeCloseTo(SUN.hp * SUN.party[1]); expect(now(w).hp).toBe(1);
  });
});

describe('the mirrors', () => {
  it('break in any order, let their priest go, and the last one brings him down to the pit', () => {
    const w = at('start'); w.bodies.y[0] = spot(w, 'pit').y + 12; until(w, 6, (v) => now(v).phase === SUN_PHASE.light && !moment(v) && now(v).t > 5);
    for (const k of [1, 0, 2]) { expect(now(w).lit).toBe(true); breaks(w, k); expect(now(w).mirrors[k].body).toBe(-1); }
    expect(now(w).phase).toBe(SUN_PHASE.edge); expect(now(w).lit).toBe(false);
  });
  it('one stands again, cracked, when the party stays away, and none when it only steps back to heal', () => {
    const w = at('start'); w.bodies.y[0] = spot(w, 'pit').y + 12; until(w, 6, (v) => now(v).phase === SUN_PHASE.light && !moment(v) && now(v).t > 5);
    breaks(w, 1); breaks(w, 2);
    // (to the end of the path it came by)
    const off = () => { w.bodies.x[0] = -2; w.bodies.y[0] = 34.5; };
    until(w, 2, undefined, off); let marks = 0; const people = w.bodies.arch.filter((a, i) => w.bodies.kind[i] === KIND.enemy && a === ARCH.cultist).length;
    until(w, 18, undefined, () => { off(); marks += now(w).marks.length; }); expect(marks).toBe(0); expect(w.bodies.arch.filter((a, i) => w.bodies.kind[i] === KIND.enemy && a === ARCH.cultist).length).toBeLessThanOrEqual(people);
    expect(now(w).mirrors.map((m) => m.body >= 0)).toEqual([true, false, false]);
    until(w, SUN.away - 19, undefined, off);
    expect(Math.hypot(w.bodies.x[0] - spot(w, 'pit').x, w.bodies.y[0] - spot(w, 'pit').y)).toBeGreaterThan(SUN.leaves);
    expect(now(w).mirrors.map((m) => m.body >= 0)).toEqual([true, true, false]); expect(now(w).mirrors.map((m) => m.cracked)).toEqual([false, true, false]); expect(now(w).mirrors[1].whole).toBeCloseTo(SUN.cracked);
  });
  it('none stands again when the party goes down', () => {
    const w = at('start'); w.bodies.y[0] = spot(w, 'pit').y + 12; until(w, 6, (v) => now(v).phase === SUN_PHASE.light && !moment(v) && now(v).t > 5);
    breaks(w, 1);
    for (let t = 0; t < T(12); t++) { if (t < 10) w.bodies.hp[0] = 0; step(w, none); }
    expect(now(w).phase).toBe(SUN_PHASE.light); expect(now(w).mirrors.map((m) => m.body >= 0)).toEqual([true, false, true]);
  });
  it('give a while without new people when one breaks', () => {
    const w = at('start'); w.bodies.y[0] = spot(w, 'pit').y + 12; until(w, 6, (v) => now(v).phase === SUN_PHASE.light && !moment(v) && now(v).t > 5);
    const people = (): number => w.bodies.arch.reduce((n, a, i) => n + +(i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy && (a === ARCH.cultist || a === ARCH.cultBruiser)), 0);
    until(w, 2); breaks(w, 1); const was = people(); until(w, SUN.lot.rest - 1); expect(people()).toBeLessThanOrEqual(was); until(w, 2); expect(people()).toBeGreaterThan(was);
  });
  it('bring the fight on when one is hurt from far away', () => {
    const w = at('start'); step(w, none); expect(now(w).phase).toBe(SUN_PHASE.waits);
    hit(w, now(w).mirrors[2].body); step(w, none); expect(now(w).phase).toBe(SUN_PHASE.light);
  });
});

describe('at the edge of the pit', () => {
  /** He holds the pit's light. */
  const holding = (): World => { const w = at('edge'); w.bodies.x[0] = spot(w, 'pit').x + 13; w.bodies.y[0] = spot(w, 'pit').y; expect(until(w, 30, (v) => now(v).holds === HOLDS.on)).toBe(true); step(w, none); return w; };
  it('he holds its light, which shields him, until a wall takes it from him', () => {
    const w = holding(), i = now(w).priest;
    expect(now(w).lit).toBe(true); expect(hit(w, i, 2)).toBe(0);
    const p = spot(w, 'pit'), him = { x: w.bodies.x[i], y: w.bodies.y[i] };
    wall(w, 20, p, him, 0.9); step(w, none);
    expect(now(w).holds).toBe(HOLDS.blind); expect(now(w).lit).toBe(false);
    const open = hit(w, i, 1); until(w, SUN.holds.blind + 0.2);
    expect(now(w).holds).not.toBe(HOLDS.blind); expect(open).toBeGreaterThan(hit(w, i, 1));
  });
  /** Beaten at the pit's edge, with `far` a second wizard who is off somewhere. */
  const beaten = (far = false): World => {
    const w = at('edge', far ? 2 : 1); until(w, 6, (v) => !moment(v) && now(v).t > 200, () => { w.bodies.x[0] = spot(w, 'pit').x + 13; w.bodies.y[0] = spot(w, 'pit').y; });
    if (far) { w.bodies.x[1] = w.bodies.x[now(w).priest]; w.bodies.y[1] = w.bodies.y[now(w).priest] + 40; }
    w.bodies.hp[now(w).priest] = 1; step(w, none); expect(now(w).phase).toBe(SUN_PHASE.won); return w;
  };
  it('has him ask whether it is dark once the lid is on, also when they go on at once', () => {
    const w = beaten(); expect(moment(w)?.name).toBe('sunLid');
    const self = none.map((n, s) => (s ? n : { ...n, buttons: BTN.self })); for (let t = 0; t < 40 && moment(w); t++) step(w, self);
    expect(moment(w)).toBeUndefined(); step(w, none); expect(now(w).lid).toBe(1); expect(sunLine(w)?.text).toMatch(/dark for everybody/);
    until(w, 3); expect(now(w).shut).toBe(0); expect(sunLine(w)?.text).toMatch(/dark for everybody/); until(w, 1); expect(now(w).shut).toBeGreaterThan(0);
  });
  it('and when nothing stands still, because somebody is far off', () => {
    const w = beaten(true); expect(moment(w)).toBeUndefined(); expect(now(w).lid).toBe(0);
    until(w, 3); expect(now(w).lid).toBeGreaterThan(0.3); expect(now(w).lid).toBeLessThan(1); until(w, 2.2); expect(now(w).lid).toBe(1); expect(sunLine(w)?.text).toMatch(/dark for everybody/);
  });
  it('he says once that he goes down to it, however often the party falls there', () => {
    const w = at('edge'); w.bodies.x[0] = spot(w, 'pit').x + 13; w.bodies.y[0] = spot(w, 'pit').y; until(w, 6, (v) => !moment(v) && now(v).t > 200);
    const said = new Set<string>(); for (let t = 0; t < T(14); t++) { if (t < 10) w.bodies.hp[0] = 0; step(w, none); const l = sunLine(w); if (l) said.add(l.text); }
    expect(now(w).phase).toBe(SUN_PHASE.edge); expect(now(w).hp).toBe(1 * SUN.half); expect([...said].join()).not.toMatch(/I go down to it/);
  });
  it('is over when his health is gone: he lives, nobody of his is left to fight, and the lid goes on', () => {
    const w = at('edge'); w.bodies.x[0] = spot(w, 'pit').x + 13; w.bodies.y[0] = spot(w, 'pit').y; until(w, 6, (v) => !moment(v) && now(v).t > 200);
    const i = now(w).priest;
    until(w, 30, (v) => now(v).phase === SUN_PHASE.won, () => { if (!now(w).lit) hit(w, i, 5); });
    expect(now(w).phase).toBe(SUN_PHASE.won); expect(w.bodies.kind[i]).toBe(KIND.enemy);
    expect([...w.bodies.kind.keys()].filter((k) => k !== i && k >= MAX_SEATS && w.bodies.kind[k] === KIND.enemy)).toEqual([]);
    // (all stands still for the lid, and he speaks as it lies shut; then he gets up and goes)
    expect(moment(w)?.name).toBe('sunLid'); expect(now(w).lid).toBe(0);
    until(w, 3); expect(moment(w)?.name).toBe('sunLid'); expect(now(w).lid).toBeGreaterThan(0.3); expect(sunLine(w)).toBeUndefined();
    until(w, 2.2); expect(now(w).lid).toBe(1); expect(sunLine(w)?.text).toMatch(/dark for everybody/);
    until(w, 4); expect(moment(w)).toBeUndefined(); expect(now(w).lid).toBe(1); expect(now(w).priest).toBe(i);
    expect(until(w, 22, (v) => now(v).priest < 0)).toBe(true); expect(w.bodies.kind[i]).toBe(KIND.none); expect(now(w).phase).toBe(SUN_PHASE.won);
    expect(until(w, SUN.won + 2, (v) => now(v).phase === SUN_PHASE.waits)).toBe(true);
  });
});

it('a beaten cultist throws off his hood and runs', () => {
  const w = last(); let i = -1, seen = false;
  until(w, 12, () => { i = [...w.bodies.arch.keys()].findIndex((k) => k >= MAX_SEATS && w.bodies.kind[k] === KIND.enemy && w.bodies.arch[k] === ARCH.cultist); return i >= 0; });
  expect(i).toBeGreaterThan(0);
  w.bodies.hp[i] = 0; until(w, 1, (v) => { seen ||= v.events.some((e) => e.ev === EV.hoodOff && e.who === i); return !!hoodless(v, i); });
  step(w, none); expect(seen).toBe(true); expect(w.bodies.kind[i]).toBe(KIND.ally);
  until(w, SUN.runs.most + 1, (v) => !hoodless(v, i)); expect(hoodless(w, i)).toBeUndefined();
});

it('plays the same from a snapshot in the middle of it', () => {
  const w = at('last', 2), p = party(); plays(w, p, 25, () => false);
  const v = copy(w);
  for (let t = 0; t < 600; t++) { step(w, none); step(v, none); }
  expect(hashWorld(v)).toBe(hashWorld(w));
});

it.each([1, 2, 4])('%i can win it', (n) => {
  const w = createWorld(5, n, { room: 'pit' }), s = plays(w, party(), 420, (v) => now(v).phase === SUN_PHASE.won);
  expect(s).toBeGreaterThan(n > 2 ? 55 : 80); // (four don't stop each other's shots. why: design/2027-01-01-shots-go-through-friends)
}, 60000);
