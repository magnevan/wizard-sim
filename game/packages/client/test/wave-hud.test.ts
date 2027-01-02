import { beforeAll, describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { ARCH, KIND, PHASE_ENC, NO_INPUT, PU, createWorld, goesOff, loadRoom, step, type World } from '@wizard-sim/sim';
import { PERKS, perkOf } from '../src/art/perks';
import { coming, edgeMarks, markHealth } from '../src/edge-marks-core';
import { waveLines } from '../src/wave-text';

let w: World;
beforeAll(async () => { await loadRoom('crossing'); await loadRoom('trip'); });
const fresh = () => { w = createWorld(3, 2, { room: 'crossing' }); return w; };

describe("the waves' banner", () => {
  it('counts down with what is coming, then the foes left', () => {
    fresh();
    w.enc.state[0] = PHASE_ENC.lull; w.enc.state[1] = 2; w.enc.state[2] = 541;
    expect(waveLines(w, 0)).toMatchObject({ line: 'Wave 2 in 10 s', hot: false });
    w.enc.state[2] = 100;
    expect(waveLines(w, 0)!.hot).toBe(true);
    w.enc.state[0] = PHASE_ENC.wave; w.enc.left.fill(0); w.enc.left[1] = 4;
    expect(waveLines(w, 0)).toMatchObject({ line: 'Wave 2', sub: '4 left' });
  });
  it("gives an altar's rule when you are by it, and leaves the run's end to its card", () => {
    fresh();
    w.enc.state[0] = PHASE_ENC.pick; w.run!.offer[0] = PU.pyre; w.run!.ax[0] = w.bodies.x[0]; w.run!.ay[0] = w.bodies.y[0];
    expect(waveLines(w, 0)!.sub).toBe(PERKS[PU.pyre].rule);
    w.run!.ax[0] += 30;
    expect(waveLines(w, 0)!.sub).toMatch(/No rush/);
    w.enc.state[0] = PHASE_ENC.over;
    expect(waveLines(w, 0)).toBeNull();
    w.enc.state[0] = PHASE_ENC.off;
    expect(waveLines(w, 0)).toBeNull();
  });
  it('has a painted picture for every power-up', () => {
    for (const pu of Object.values(PU)) for (const el of [0, 1, 5]) expect(existsSync(new URL(`../public/hud/${perkOf(pu, el).picture}.webp`, import.meta.url)), `${pu}/${el}`).toBe(true);
  });
});

describe('marks at the edge', () => {
  // a view of 1000 x 600 px, 10 px to the u, middle on the sim's origin
  const cam = { playRect: () => ({ x0: 0, y0: 0, x1: 1000, y1: 600 }), viewToScreen: (x: number, y: number) => ({ x: 500 + x * 10, y: 300 + y * 10 }) };
  const marks = () => edgeMarks(w, cam, 1, (i) => [w.bodies.x[i], w.bodies.y[i]]);
  it('points at what is off screen, inside the edge, and at nothing in view', () => {
    fresh();
    w.enc.state[0] = PHASE_ENC.lull; w.enc.total.fill(0); w.enc.left.fill(0);
    for (const s of [0, 1]) { w.bodies.x[s] = 0; w.bodies.y[s] = 0; }
    expect(marks()).toEqual([]);
    w.bodies.x[1] = 100;
    const [m] = marks();
    expect(m).toMatchObject({ kind: 'wizard', seat: 1, ux: 1 });
    expect(m.x).toBeGreaterThan(900); expect(m.x).toBeLessThan(1000);
    w.enc.total[0] = w.enc.left[0] = 3; w.enc.px[0] = 0; w.enc.py[0] = -80;
    expect(marks().map((q) => q.kind)).toEqual(['portal', 'wizard']);
  });
  it('leaves a foe unmarked that stands in sight beside the panel at the bottom, and marks one behind it, clear of it', () => {
    fresh();
    w.enc.state[0] = PHASE_ENC.wave; w.enc.total.fill(0); w.enc.left.fill(0);
    for (const s of [0, 1]) { w.bodies.x[s] = 0; w.bodies.y[s] = 0; }
    w.bodies.kind[10] = KIND.enemy; w.bodies.target[10] = 0; w.bodies.x[10] = 40; w.bodies.y[10] = 25;
    const block = { x0: 300, y0: 500, x1: 700, y1: 600 }, hidden = (x: number, y: number) => x > block.x0 && x < block.x1 && y > block.y0;
    const foes = () => edgeMarks(w, { ...cam, hidden }, 1, (i) => [w.bodies.x[i], w.bodies.y[i]], [block]);
    expect(foes()).toEqual([]);
    w.bodies.x[10] = 0;
    expect(foes()).toHaveLength(1);
    expect(foes()[0].y).toBeLessThan(block.y0 - 40);
    w.bodies.x[10] = 28; w.bodies.y[10] = 31;
    expect(foes()[0].y).toBeGreaterThan(block.y0);
    // with a prompt beside the panel, over both
    w.bodies.x[10] = -28;
    expect(foes()[0].y).toBeGreaterThan(block.y0);
    const prompt = { x0: 60, y0: 470, x1: 295, y1: 590 }, [m] = edgeMarks(w, { ...cam, hidden }, 1, (i) => [w.bodies.x[i], w.bodies.y[i]], [block, prompt]);
    expect(m.y).toBeLessThan(prompt.y0);
    // and with a tip on its top, over that too
    w.bodies.x[10] = 0;
    const tip = { x0: 400, y0: 440, x1: 600, y1: 480 };
    expect(edgeMarks(w, { ...cam, hidden }, 1, (i) => [w.bodies.x[i], w.bodies.y[i]], [block, tip])[0].y).toBeLessThan(tip.y0);
  });
  it("doesn't point at the last of a beaten stop, who only runs", () => {
    const v = createWorld(3, 1, { room: 'trip' }), b = v.bodies;
    b.kind[20] = KIND.enemy; b.arch[20] = ARCH.swarmer; b.hp[20] = b.maxHp[20] = 20; b.target[20] = 0; b.x[20] = b.x[0] + 30; b.y[20] = b.y[0];
    expect(coming(v, 20, () => true)).toBe(true);
    v.trip!.stop[20] = 3000; expect(goesOff(v, 20)).toBe(true); expect(coming(v, 20, () => true)).toBe(false); // (trip.ts GOES)
  });
  it("carries a friend's health on their mark", () => {
    fresh();
    w.enc.state[0] = PHASE_ENC.lull; w.enc.total.fill(0); w.enc.left.fill(0);
    w.bodies.x[0] = w.bodies.y[0] = 0; w.bodies.x[1] = 100; w.bodies.hp[1] = w.bodies.maxHp[1] * 0.4;
    expect(marks()[0].health).toMatchObject({ has: 0.4, more: 0, debt: 0 });
    // a Life ward's extra lies over a full ring
    w.seats.lifeHp[1] = 50; w.bodies.maxHp[1] += 50; w.bodies.hp[1] = w.bodies.maxHp[1] - 25;
    expect(markHealth(w, 1)).toMatchObject({ has: 1, more: 0.5 });
    w.bodies.downed[1] = 1; w.bodies.hp[1] = 0;
    expect(markHealth(w, 1)).toMatchObject({ has: 0, more: 0 });
  });
  it('keeps clear of a panel at the top of the view', () => {
    fresh();
    w.enc.state[0] = PHASE_ENC.wave; w.enc.total.fill(0); w.enc.left.fill(0);
    w.bodies.x[0] = w.bodies.y[0] = 0; w.bodies.x[1] = 0; w.bodies.y[1] = -90;
    const banner = { x0: 400, y0: 10, x1: 600, y1: 90 };
    expect(marks()[0].y).toBeLessThan(90);
    expect(edgeMarks(w, cam, 1, (i) => [w.bodies.x[i], w.bodies.y[i]], [banner])[0].y).toBeGreaterThan(105);
  });
  it('merges foes that stand together into one mark', () => {
    fresh();
    w.enc.state[0] = PHASE_ENC.wave; w.enc.total.fill(0); w.enc.left.fill(0);
    for (const s of [0, 1]) { w.bodies.x[s] = 0; w.bodies.y[s] = 0; }
    for (let i = 10; i < 16; i++) { w.bodies.kind[i] = KIND.enemy; w.bodies.target[i] = 0; w.bodies.x[i] = (i - 12) * 0.2; w.bodies.y[i] = -40; }
    const foes = marks().filter((q) => q.kind === 'foe');
    expect(foes).toHaveLength(1); expect(foes[0].n).toBe(6);
  });
  it("keeps a foes' mark clear of the friend they chase", () => {
    fresh();
    w.enc.state[0] = PHASE_ENC.wave; w.enc.total.fill(0); w.enc.left.fill(0);
    w.bodies.x[0] = w.bodies.y[0] = 0; w.bodies.x[1] = 90; w.bodies.y[1] = 0;
    w.bodies.kind[10] = KIND.enemy; w.bodies.target[10] = 0; w.bodies.x[10] = 88; w.bodies.y[10] = 0;
    const [foe, friend] = marks();
    expect([foe.kind, friend.kind]).toEqual(['foe', 'wizard']);
    expect(Math.hypot(foe.x - friend.x, foe.y - friend.y)).toBeGreaterThan(40);
    expect(foe.x).toBe(friend.x); expect(friend.y).toBeCloseTo(300);
  });
  it('keeps every two apart, friends together and under a panel too', () => {
    fresh();
    w.enc.state[0] = PHASE_ENC.wave; w.enc.total.fill(0); w.enc.left.fill(0);
    w.bodies.x[0] = -90; w.bodies.y[0] = -44; w.bodies.x[1] = -90; w.bodies.y[1] = -45;
    for (let i = 10; i < 16; i++) { w.bodies.kind[i] = KIND.enemy; w.bodies.target[i] = 0; w.bodies.x[i] = -90; w.bodies.y[i] = -60 + (i - 10) * 9; }
    const list = { x0: 10, y0: 10, x1: 250, y1: 100 }, tip = { x0: 300, y0: 520, x1: 700, y1: 560 };
    const all = edgeMarks(w, cam, 1, (i) => [w.bodies.x[i], w.bodies.y[i]], [list, tip]);
    expect(all.filter((m) => m.kind === 'wizard')).toHaveLength(2);
    all.forEach((m, i) => {
      expect(m.x < 250 && m.y < 130, `${m.x},${m.y} is under the list`).toBe(false);
      for (const o of all.slice(i + 1)) expect(Math.hypot(m.x - o.x, m.y - o.y)).toBeGreaterThanOrEqual(46);
    });
    w.bodies.x[0] = 0; w.bodies.y[0] = 0; w.bodies.x[1] = 0; w.bodies.y[1] = 90;
    const down = edgeMarks(w, cam, 1, (i) => [w.bodies.x[i], w.bodies.y[i]], [list, tip]).find((m) => m.kind === 'wizard')!;
    expect(down.y).toBeLessThan(490);
  });
  it('leaves out a foe who cannot get to me, or a long way off', () => {
    fresh();
    w.enc.state[0] = PHASE_ENC.wave; w.enc.total.fill(0); w.enc.left.fill(0);
    for (const s of [0, 1]) { w.bodies.x[s] = 0; w.bodies.y[s] = 0; }
    step(w, [NO_INPUT, NO_INPUT]);
    w.bodies.kind[10] = KIND.enemy; w.bodies.target[10] = 0; w.bodies.x[10] = 0; w.bodies.y[10] = -40;
    expect(marks()).toHaveLength(1);
    // it has seen nobody yet: marked if it could walk to me
    w.bodies.target[10] = -1; w.bodies.y[10] = -32;
    w.nav.field.fill(1);
    expect(marks()).toHaveLength(1);
    w.nav.field.fill(0x3fffffff);
    expect(marks()).toEqual([]);
    w.bodies.target[10] = 0; w.bodies.y[10] = -60;
    expect(marks()).toEqual([]);
    // near a friend it is marked on their screen, not on mine
    w.bodies.x[1] = 0; w.bodies.y[1] = -50;
    expect(marks().map((m) => m.kind)).toEqual(['foe', 'wizard']);
    expect(edgeMarks(w, cam, 1, (i) => [w.bodies.x[i], w.bodies.y[i]], [], (s) => s === 0).map((m) => m.kind)).toEqual(['wizard']);
  });
});
