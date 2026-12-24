import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { ARCH, BTN, EL, EV, KIND, NO_INPUT, SURF, T, WALL, baskingIn, createWorld, douseBlazes, elementId, floorDisc, hashWorld, kindle, newestBlaze, quantize, restore, snapshot, spawnEnemy, step, type PlayerInput, type World } from '../src';

const pit = (): World => { const w = createWorld(1, 1, { dummies: false }); w.bodies.x[0] = 0; w.bodies.y[0] = 0; return w; };
const torchbearer = (w: World, x: number, y = 0): number => spawnEnemy(w, ARCH.torchbearer, x, y);
const run = (w: World, n: number, over: Partial<PlayerInput> = {}): void => { for (let k = 0; k < n; k++) step(w, [quantize({ ...NO_INPUT, aimX: 320, ...over })]); };
const queue = (w: World, ...els: Element[]): void => { for (const e of els) run(w, 1, { press0: elementId(e) }); };
const near = (w: World, i: number, x: number, y: number): number => Math.hypot(w.bodies.x[i] - x, w.bodies.y[i] - y);

/** Where they stand from the middle of a flame 1 u in radius. */
const RING = 1.9;

describe('the torchbearer', () => {
  it('goes for the nearest wizard while nothing burns, and for the newest flame when something does', () => {
    const w = pit(), e = torchbearer(w, 10);
    run(w, 60);
    expect(near(w, e, 0, 0)).toBeLessThan(7);
    kindle(w, 8, 8, 1, 60);
    run(w, 120);
    expect(Math.abs(near(w, e, 8, 8) - RING)).toBeLessThan(0.7);
    expect(baskingIn(w, e)).toBeGreaterThanOrEqual(0);
    kindle(w, 12, 0, 1, 2);
    run(w, 110);
    expect(Math.abs(near(w, e, 12, 0) - RING)).toBeLessThan(0.7);
    run(w, 100); // the newer one is out: back to the one still burning
    expect(near(w, e, 8, 8)).toBeLessThan(4);
    douseBlazes(w, 8, 8, 1);
    run(w, 185);
    expect(near(w, e, 0, 0)).toBeLessThan(1.6);
  });

  it('a flame behind a wall does not draw it', () => {
    const w = pit(), e = torchbearer(w, 10), wl = w.walls;
    kindle(w, 10, 10, 1, 60);
    wl.type[0] = WALL.barrier; wl.x1[0] = 2; wl.y1[0] = 5; wl.x2[0] = 18; wl.y2[0] = 5; wl.hp[0] = wl.maxHp[0] = 999; wl.owner[0] = 0;
    run(w, 105);
    expect(near(w, e, 0, 0)).toBeLessThan(5);
  });

  it('a pack stands round a fire and never in it, strikes whoever steps up to it, and leaves those further off alone', () => {
    const w = pit(), pack = [0, 1, 2, 3, 4, 5].map((k) => torchbearer(w, 9 + (k % 3), k - 2));
    kindle(w, 6, 0, 1.4, 60);
    run(w, 240);
    expect(pack.every((i) => near(w, i, 6, 0) > 1.5 && near(w, i, 6, 0) < 2.9)).toBe(true);
    expect(w.bodies.hp[0]).toBe(100);
    w.bodies.x[0] = w.bodies.x[pack[0]] + 1.2; w.bodies.y[0] = w.bodies.y[pack[0]];
    run(w, 120);
    expect(w.bodies.hp[0]).toBeLessThan(100);
  });

  it('every way of casting Fire lights one, a miss too; a healing or steaming one does not', () => {
    const lit = (els: Element[], btn: number, hold: number, after: number): boolean => { const w = pit(); queue(w, ...els); run(w, hold, { buttons: btn }); run(w, after); return newestBlaze(w, 0, 0, 40) >= 0; };
    expect({
      spray: lit(['fire'], BTN.force, 20, 5), burst: lit(['fire'], BTN.weapon, 2, 20), place: lit(['fire'], BTN.area, 2, 60), rock: lit(['earth', 'fire'], BTN.force, 2, 110),
      beam: lit(['arcane', 'fire'], BTN.force, 20, 5), water: lit(['water'], BTN.force, 20, 5), steam: lit(['water', 'fire'], BTN.area, 2, 20), heal: lit(['life', 'fire'], BTN.force, 20, 5),
    }).toEqual({ spray: true, burst: true, place: true, rock: true, beam: true, water: false, steam: false, heal: false });
  });

  it('a fire on the floor is over once the floor is put out', () => {
    const w = pit(); queue(w, 'fire'); run(w, 2, { buttons: BTN.area }); run(w, 30);
    const k = newestBlaze(w, 0, 0, 40);
    expect(k).toBeGreaterThanOrEqual(0);
    floorDisc(w, w.blazes.x[k], w.blazes.y[k], 3, EL.water);
    expect(newestBlaze(w, 0, 0, 40)).toBe(-1);
  });

  it('a burning floor does it no harm, but a spray of Fire does; three blade strikes kill it', () => {
    const u = pit(), a = torchbearer(u, 6);
    floorDisc(u, 6, 0, 3, EL.fire); run(u, 20);
    expect([u.surf.kind.some((k) => k === SURF.fire), u.bodies.hp[a], u.bodies.burn[a]]).toEqual([true, 18, 0]);
    const w = pit(), e = torchbearer(w, 1.6);
    queue(w, 'fire'); run(w, 20, { buttons: BTN.force });
    expect(w.bodies.hp[e]).toBeLessThan(18);
    const v = pit(), f = torchbearer(v, 1.4);
    queue(v, 'sigil'); run(v, 1, { buttons: BTN.weapon }); run(v, 20);
    let strikes = 0, hp = v.bodies.hp[f];
    for (let k = 0; k < 600 && v.bodies.kind[f] === KIND.enemy; k++) {
      v.bodies.x[f] = 1.4; v.bodies.y[f] = 0;
      run(v, 1, k % 50 === 0 ? { buttons: BTN.force } : {});
      if (v.bodies.hp[f] < hp) { strikes++; hp = v.bodies.hp[f]; }
    }
    expect(strikes).toBe(3);
  });

  it('a second of one-rune Water spray puts its torch out, and so do a puddle and rain; a wet floor elsewhere does not', () => {
    const w = pit(), e = torchbearer(w, 3);
    queue(w, 'water');
    let t = 0;
    for (; t < 300 && w.bodies.kind[e] === KIND.enemy; t++) { w.bodies.x[e] = 3; w.bodies.y[e] = 0; run(w, 1, { buttons: BTN.force }); }
    expect(t / 60).toBeGreaterThan(0.6);
    expect(t / 60).toBeLessThan(1.4);
    const v = pit(), a = torchbearer(v, 6), b = torchbearer(v, 6, 9);
    floorDisc(v, 6, 0, 1, EL.water);
    expect(v.surf.kind.some((k) => k === SURF.water)).toBe(true);
    run(v, 2);
    expect([v.bodies.kind[a], v.bodies.kind[b]]).toEqual([KIND.none, KIND.enemy]);
  });

  it('six of them take over 15 s to kill a wizard who stands still, and under 40', () => {
    const w = pit();
    for (let k = 0; k < 6; k++) torchbearer(w, Math.cos(k) * 3, Math.sin(k) * 3);
    let t = 0;
    for (let down = false; t < T(60) && !down; t++) { w.bodies.x[0] = w.bodies.y[0] = 0; run(w, 1); down = w.events.some((e) => e.ev === EV.downed); }
    expect(t / 60).toBeGreaterThan(15);
    expect(t / 60).toBeLessThan(40);
  });

  it('a restored world plays on the same', () => {
    const w = pit(); for (let k = 0; k < 4; k++) torchbearer(w, 8, k);
    kindle(w, 5, 5, 1, 3); run(w, 60);
    const s = snapshot(w); run(w, 200); const h = hashWorld(w);
    kindle(w, -9, 0, 1, 60); // a flame lit after the snapshot is gone with the restore
    restore(w, s); run(w, 200);
    expect(hashWorld(w)).toEqual(h);
  });
});
