// The flame room (flame.ts): guarding a heap from goblins, then from behind your own glass, played with real inputs.
import { describe, expect, it } from 'vitest';
import { ARCH, BTN, EL, EV, FLAME, FLAME_PHASE, FS, FTAG, FW, KIND, MAX_SEATS, MAX_WALLS, T, TERRAIN, WALL, W_LEN, joinSeat, crackedOf, hashWorld, paneInWay, restore, stamping, snapshot, step, type World } from '../src';
import { burned, flame, inputs, lit, phase, play, put, botInput, type Hands } from './flame-play';

const party = (n: number): Hands[] => Array.from({ length: n }, () => ({ t: 0 }));
const bodies = (w: World, tag: number): number[] => Array.from({ length: w.bodies.kind.length }, (_, i) => i).filter((i) => w.bodies.kind[i] !== KIND.none && w.flame!.tag[i] === tag);
const texts = (w: World): string[] => w.events.map((e) => ('text' in e ? String(e.text) : ''));
/** Plays a party until `until`, at most `s` seconds. */
const until = (w: World, s: number, done: (w: World) => boolean, hands = party(1)): boolean => done(w) || play(w, T(s), hands, done) >= 0;

describe('the flame room', () => {
  it('starts with glass to the first pylon, two heaps, and no Shield', () => {
    const w = flame();
    expect(w.walls.owner[0]).toBe(TERRAIN);
    expect(w.walls.x1[0]).toBe(FLAME.pylons[0]);
    expect(bodies(w, FTAG.heap)).toHaveLength(8);
    expect(w.party!.pools[EL.shield - 1]).toBe(0);
  });

  it('neither a bare blow nor a Life cast lights a heap', () => {
    const w = flame();
    put(w, 0, 18, 2);
    const aim = { aimX: 0, aimY: -2 * 32 };
    for (let t = 0; t < 180; t++) step(w, inputs({ 0: { ...aim, ...(t === 60 ? { press0: EL.life } : {}), buttons: t % 40 < 10 ? BTN.force : t % 40 < 20 && t % 40 > 12 ? BTN.area : 0 } }));
    expect(lit(w, 0)).toBe(false);
    expect(burned(w, 0)).toBe(0);
  });

  it('nobody is left downed when the last heap burns, and a late joiner starts with the party', () => {
    const w = flame(2), hands = party(2);
    until(w, 120, (x) => phase(x) === FLAME_PHASE.second, hands);
    w.seats.active[2] = 0;
    joinSeat(w, 2);
    step(w, inputs({}));
    expect(w.bodies.x[2]).toBe(FLAME.retry[2][0]);
    w.bodies.hp[1] = 0;
    step(w, inputs({}));
    expect(w.bodies.downed[1]).toBe(1);
    w.flame!.state[FS.brute] = w.flame!.state[FS.bruteCame] = 1;
    w.flame!.wedge[W_LEN + FW.burned] = 0.9999; w.flame!.wedge[W_LEN + FW.lit] = 1;
    step(w, inputs({}));
    step(w, inputs({}));
    expect(phase(w)).toBe(FLAME_PHASE.done);
    expect(w.bodies.downed[1]).toBe(0);
  });

  it('a scripted solo player clears it', () => {
    const w = flame();
    expect(until(w, 120, (x) => phase(x) === FLAME_PHASE.second)).toBe(true);
    expect(w.party!.pools[EL.shield - 1]).toBeGreaterThan(0);
    expect(until(w, 150, (x) => phase(x) === FLAME_PHASE.done)).toBe(true);
    expect(burned(w, 1)).toBe(1);
    expect(w.flame!.state[FS.brute]).toBe(1);
  });

  it('left alone the flame is stamped out, and what has burned stays burned', () => {
    const w = flame(), hands = party(1);
    expect(until(w, 30, (x) => lit(x, 0), hands)).toBe(true);
    for (let t = 0; t < T(30) && lit(w, 0); t++) step(w, inputs({ 0: w.bodies.y[0] < 15 ? { moveY: 127 } : {} }));
    expect(lit(w, 0)).toBe(false);
    const share = burned(w, 0);
    expect(share).toBeGreaterThan(0);
    expect(share).toBeLessThan(1);
    for (let t = 0; t < T(20); t++) step(w, inputs({}));
    expect(burned(w, 0)).toBe(share);
    expect(phase(w)).toBe(FLAME_PHASE.first);
  });

  it('four players clear it', () => {
    const w = flame(4);
    expect(until(w, 200, (x) => phase(x) === FLAME_PHASE.done, party(4))).toBe(true);
    expect(bodies(w, FTAG.soldier).length).toBeLessThanOrEqual(3);
  });

  it('a new pane drops the one before', () => {
    const w = flame(), hands = party(1);
    until(w, 120, (x) => phase(x) === FLAME_PHASE.second, hands);
    put(w, 0, -2, 6);
    const castsStanding = () => new Set(Array.from({ length: MAX_WALLS }, (_, k) => k).filter((k) => w.walls.type[k] === WALL.barrier && w.walls.owner[k] === 0).map((k) => w.walls.born[k])).size;
    const plant = (dx: number) => {
      for (let t = 0; t < 70; t++) step(w, inputs({ 0: { ...(t === 0 ? { press0: EL.shield } : {}), ...(t > 1 && t < 14 ? { buttons: BTN.area } : {}), aimX: dx * 32, aimY: -5 * 32 } }));
    };
    plant(-3);
    expect(castsStanding()).toBe(1);
    plant(3);
    expect(castsStanding()).toBe(1);
  });

  it('everyone down starts again at the last closed glass, keeping what burned', () => {
    const w = flame(), hands = party(1);
    until(w, 120, (x) => phase(x) === FLAME_PHASE.second, hands);
    w.flame!.wedge[W_LEN + FW.burned] = 0.4; // the second heap, part burned
    w.flame!.falls[0] = 1; // alone, the first fall isn't the end (sink.ts)
    w.bodies.hp[0] = 0;
    for (let t = 0; t < T(FLAME.again) + 5; t++) step(w, inputs({}));
    expect(w.bodies.downed[0]).toBe(0);
    expect(w.bodies.x[0]).toBe(FLAME.retry[0][0]);
    expect(burned(w, 1)).toBe(0.4);
    expect(phase(w)).toBe(FLAME_PHASE.second);
    expect(bodies(w, FTAG.archer)).toHaveLength(2);
  });

  it('a goblin turns from the fire at a touch, the brute only once it is hurt', () => {
    const w = flame(), hands = party(1);
    until(w, 30, (x) => bodies(x, FTAG.stamper).length > 0, hands);
    const g = bodies(w, FTAG.stamper)[0];
    w.bodies.lastHit[g] = w.clock[0];
    step(w, inputs({}));
    expect(w.flame!.tag[g]).toBe(FTAG.angry);
    until(w, 200, (x) => bodies(x, FTAG.brute).length > 0, hands);
    const brute = bodies(w, FTAG.brute)[0];
    expect(w.bodies.arch[brute]).toBe(ARCH.brute);
    w.bodies.lastHit[brute] = w.clock[0];
    step(w, inputs({}));
    expect(w.flame!.tag[brute]).toBe(FTAG.brute);
    for (let k = 0; k < MAX_WALLS; k++) if (w.walls.owner[k] === 0) w.walls.type[k] = WALL.none; // with a pane up it goes for the pane instead
    w.bodies.hp[brute] = w.bodies.maxHp[brute] * 0.5;
    w.bodies.lastHit[brute] = w.clock[0];
    step(w, inputs({}));
    expect(w.flame!.tag[brute]).toBe(FTAG.angry);
    // left alone, both go back to the fire
    w.bodies.lastHit[brute] = w.clock[0] - T(FLAME.back);
    step(w, inputs({}));
    expect(w.flame!.tag[brute]).toBe(FTAG.brute);
  });

  it('a pane beyond the second heap holds a stamper off it until it is beaten down', () => {
    const w = flame(), hands = party(1);
    until(w, 120, (x) => phase(x) === FLAME_PHASE.second, hands);
    const paneUp = () => Array.from({ length: MAX_WALLS }, (_, k) => k).filter((k) => w.walls.type[k] === WALL.barrier && w.walls.owner[k] === 0);
    until(w, 60, (x) => paneUp().length > 0 && lit(x, 1), hands);
    const stuck = () => bodies(w, FTAG.stamper).filter((i) => paneInWay(w, i) >= 0);
    // stand well back and leave it to them
    put(w, 0, -12, 14);
    w.seats.conc[0] = 100;
    let held = false, broke = false;
    for (let t = 0; t < T(60) && !broke; t++) {
      step(w, inputs({}));
      held ||= stuck().some((i) => !stamping(w, i));
      broke = w.events.some((e) => 'ev' in e && e.ev === EV.wallBreak);
    }
    expect(held).toBe(true);
    expect(broke).toBe(true);
  });

  it('a coated pane with its coat spent still takes more than one blow, and the brute swings at any pane in its way', () => {
    const w = flame(), hands = party(1);
    until(w, 120, (x) => phase(x) === FLAME_PHASE.second, hands);
    until(w, 100, (x) => bodies(x, FTAG.brute).length > 0, hands);
    const brute = bodies(w, FTAG.brute)[0];
    for (let k = 0; k < MAX_WALLS; k++) if (w.walls.owner[k] === 0) w.walls.type[k] = WALL.none;
    // one pane close before the brute, far outside the heap's span, with a spent coat's zero health
    const k = 8, x = w.bodies.x[brute], y = w.bodies.y[brute];
    w.walls.type[k] = WALL.barrier; w.walls.owner[k] = 0; w.walls.born[k] = w.clock[0];
    w.walls.x1[k] = x - 2; w.walls.x2[k] = x + 2; w.walls.y1[k] = w.walls.y2[k] = y + 1;
    w.walls.hp[k] = w.walls.maxHp[k] = 0;
    w.seats.conc[0] = 100;
    expect(paneInWay(w, brute)).toBe(k);
    put(w, 0, -12, 14);
    for (let t = 0; t < T(20) && crackedOf(w, k) === 0; t++) step(w, inputs({}));
    expect(crackedOf(w, k)).toBeCloseTo(FLAME.bruteCrack);
    expect(w.walls.type[k]).toBe(WALL.barrier);
  });

  it('once done, X starts it over', () => {
    const w = flame(), hands = party(1);
    until(w, 250, (x) => phase(x) === FLAME_PHASE.done, hands);
    step(w, inputs({}));
    step(w, inputs({ 0: { buttons: BTN.use } }));
    expect(phase(w)).toBe(FLAME_PHASE.first);
    expect(burned(w, 0)).toBe(0);
    expect(w.party!.pools[EL.shield - 1]).toBe(0);
    expect(bodies(w, FTAG.heap)).toHaveLength(8);
  });

  it('restores and replays to the same world', () => {
    const w = flame(2), hands = party(2);
    play(w, T(20), hands);
    const s = snapshot(w), script = Array.from({ length: T(5) }, () => inputs(Object.fromEntries(Array.from({ length: MAX_SEATS }, (_, i) => [i, i < 2 ? botInput(w, i, hands[i]) : {}]))));
    for (const inp of script) step(w, inp);
    const end = hashWorld(w);
    restore(w, s);
    for (const inp of script) step(w, inp);
    expect(hashWorld(w)).toBe(end);
  });
});
