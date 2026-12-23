// What gets in at the shield fight, and the news of it (slipped.ts), in the opening.
import { describe, expect, it } from 'vitest';
import { FLAME_PHASE, FS, FTAG, FW, KIND, MAX_SEATS, SLIPPED, SURF, T, createWorld, flameOn, flameSite, glassStopped, lineId, newsBody, newsTold, step, type World } from '../src';
import { surfAt } from '../src/surfaces';
import { inputs, phase, play, put } from './flame-play';

const site = (w: World) => flameSite(w.def)!;
const tagged = (w: World, tag: number): number[] => [...w.bodies.kind.keys()].filter((i) => i >= MAX_SEATS && w.bodies.kind[i] !== KIND.none && w.flame!.tag[i] === tag);
const wait = (w: World, s: number): void => { for (let t = 0; t < T(s); t++) step(w, inputs({})); };

describe('what gets past the wall', () => {
  it('three run in ahead of the cart and down the ramp, where small fires burn after them', () => {
    const w = createWorld(3, 1, { room: 'opening', checkpoint: 'shield' }), o = site(w);
    play(w, T(60), [{ t: 0 }], (x) => flameOn(x) && x.flame!.state[FS.slips] > 0);
    expect(tagged(w, FTAG.slipped).length).toBe(SLIPPED.through);
    let inside = Infinity;
    for (let t = 0; t < T(6) && !glassStopped(w); t++) { step(w, inputs({})); if (tagged(w, FTAG.slipped).every((i) => w.bodies.y[i] > o.y + 2)) inside = Math.min(inside, t); }
    expect(inside).toBeLessThan(T(3)); // before the cart stands
    put(w, 0, o.x + 14, o.y + 5); wait(w, 14); // (behind the glass, out of the arrows)
    expect(tagged(w, FTAG.slipped)).toEqual([]);
    put(w, 0, o.x - 32, o.y + 15); wait(w, 2.5);
    const [x, y] = SLIPPED.fires[0];
    const floor = (at: number): number => surfAt(w, o.x + at, o.y + y);
    expect(floor(x)).toBe(SURF.fire);
    expect(floor(SLIPPED.ramp)).not.toBe(SURF.fire); // the ramp's middle stays free
  }, 60000);

  it('the late ones run to the burning cart, sit in it as the wall shuts, and then make off', () => {
    const w = createWorld(3, 1, { room: 'opening', checkpoint: 'shield' }), o = site(w);
    play(w, T(60), [{ t: 0 }], (x) => glassStopped(x));
    expect(tagged(w, FTAG.late)).toEqual([]);
    w.flame!.wedge[FW.lit] = 1; w.flame!.state[FS.held] = 1; w.flame!.state[FS.wave] = -T(60);
    put(w, 0, o.x - 28, o.y + 5); wait(w, 5);
    const seated = (): number => tagged(w, FTAG.late).filter((i) => Math.abs(w.bodies.y[i] - o.y) < 2.2).length;
    expect(seated()).toBe(SLIPPED.seats.length);
    w.flame!.wedge[FW.burned] = 0.9999; wait(w, 3);
    expect([phase(w), seated()]).toEqual([FLAME_PHASE.done, SLIPPED.seats.length]);
    wait(w, 14);
    expect(tagged(w, FTAG.late)).toEqual([]);
  }, 60000);

  it.each([[-28, 5], [15, 5]])('the young guard comes up the ramp to whoever stands at %i, %i, and says what got past', (x, y) => {
    const w = createWorld(3, 1, { room: 'opening', checkpoint: 'shield' }), o = site(w);
    play(w, T(60), [{ t: 0 }], (v) => glassStopped(v));
    w.flame!.wedge[FW.lit] = 1; w.flame!.state[FS.held] = 1; w.flame!.wedge[FW.burned] = 0.9999;
    step(w, inputs({})); put(w, 0, o.x + x, o.y + y);
    let t = 0;
    for (; t < T(25) && !newsTold(w); t++) step(w, inputs({}));
    expect(w.talk!.told[lineId('itHolds')]).toBeLessThan(w.talk!.told[lineId('noWater')]);
    expect(newsTold(w)).toBe(true);
    const i = newsBody(w);
    expect(Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0])).toBeLessThan(SLIPPED.speaks);
    expect(t / 60).toBeLessThan(20);
  }, 60000);
});
