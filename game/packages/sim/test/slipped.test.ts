// What gets in at the shield fight, and the news of it (slipped.ts), in the opening.
import { describe, expect, it } from 'vitest';
import { BASIN, BASIN_PHASE, FLAME_PHASE, FS, FTAG, FW, KIND, MAX_SEATS, SLIPPED, SURF, T, alongWay, basinPhase, byWell, createWorld, flameSite, glassEnd, glassStopped, lineId, newsBody, newsTold, step, type World } from '../src';
import { surfAt } from '../src/surfaces';
import { inputs, phase, play, put } from './flame-play';

const site = (w: World) => flameSite(w.def)!;
const tagged = (w: World, tag: number): number[] => [...w.bodies.kind.keys()].filter((i) => i >= MAX_SEATS && w.bodies.kind[i] !== KIND.none && w.flame!.tag[i] === tag);
const wait = (w: World, s: number): void => { for (let t = 0; t < T(s); t++) step(w, inputs({})); };
const burns = (w: World, k: number): boolean => { const o = site(w), [x, y] = SLIPPED.fires[k]; return surfAt(w, o.x + x, o.y + y) === SURF.fire; };
/** The cart burning and the three come to it, a wizard at (x, y), and the next moment it gives way. */
function giving(x: number, y: number, players = 1): World {
  const w = createWorld(3, players, { room: 'opening', checkpoint: 'shield' }), o = site(w);
  play(w, T(60), [{ t: 0 }], (v) => glassStopped(v));
  w.flame!.wedge[FW.lit] = 1; w.flame!.state[FS.held] = 1; w.flame!.state[FS.wave] = -T(60);
  for (let s = 0; s < players; s++) put(w, s, o.x + x + 2 * s, o.y + y);
  w.flame!.wedge[FW.burned] = SLIPPED.come;
  wait(w, 2.45);
  for (let s = 0; s < players; s++) put(w, s, o.x + x + 2 * s, o.y + y);
  w.flame!.wedge[FW.burned] = 0.9999;
  return w;
}
const where = (w: World): [number, number][] => tagged(w, FTAG.slipped).map((i) => [w.bodies.x[i] - site(w).x, w.bodies.y[i] - site(w).y]);

describe('what gets past the wall', () => {
  it.each([[-28, 4], [-28, 2.6], [-34, 5]])('three leave the burning cart as it gives way, past a wizard at %d, %d, ahead of the wall', (x, y) => {
    const w = giving(x, y), o = site(w), hp = w.bodies.hp[0];
    expect(tagged(w, FTAG.slipped)).toEqual([]); // nobody has run in before
    expect(tagged(w, FTAG.late).filter((i) => Math.hypot(w.bodies.x[i] - o.x - w.flame!.spotX[i], w.bodies.y[i] - o.y - w.flame!.spotY[i]) < SLIPPED.reach).length).toBe(SLIPPED.seats.length);
    step(w, inputs({}));
    expect(phase(w)).toBe(FLAME_PHASE.done);
    while (glassEnd(w) > -26) step(w, inputs({}));
    expect(where(w).length).toBe(3);
    expect(where(w).every(([, v]) => v > 1)).toBe(true);
    expect(where(w).some(([u, v]) => Math.hypot(u - x, v - y) < 14)).toBe(true); // still in the wizard's picture
    expect(w.bodies.hp[0]).toBe(hp);
  }, 60000);

  it('drop fires down the ramp and wait at the bend until somebody can see them, then lead on to the well', () => {
    const w = giving(-28, 4), o = site(w);
    wait(w, 25);
    const at = where(w), bend = SLIPPED.fires[SLIPPED.bend];
    expect(at.length).toBe(3);
    expect(at.every(([x, y]) => Math.hypot(x - bend[0], y - bend[1]) < 7)).toBe(true);
    expect([burns(w, 0), burns(w, 2)]).toEqual([true, true]);
    put(w, 0, o.x - 32, o.y + 72); wait(w, 1.5);
    expect(burns(w, SLIPPED.bend)).toBe(true); // in the picture from the ramp's foot
    expect(surfAt(w, o.x + SLIPPED.ramp, o.y + 42)).not.toBe(SURF.fire); // the ramp's middle stays free
    wait(w, 4);
    expect(where(w).every(([x, y], k) => alongWay(x, y) > alongWay(...at[k]) + 3)).toBe(true);
    put(w, 0, o.x + 20, o.y + 91); wait(w, 16);
    expect(tagged(w, FTAG.slipped)).toEqual([]);
    expect(burns(w, 0)).toBe(false); // let go once everybody is past
  }, 60000);

  it('what a party throws at the cart does those at it no harm, wet or burning', () => {
    const w = giving(-28, 4), b = w.bodies;
    while (tagged(w, FTAG.late).length || !tagged(w, FTAG.slipped).length) {
      for (const i of tagged(w, FTAG.late)) { b.hp[i] = 1; b.burn[i] = T(3); b.burnPool[i] = 20; b.wet[i] = T(3); b.soak[i] = 0.9; }
      step(w, inputs({}));
    }
    const three = tagged(w, FTAG.slipped);
    expect(three.length).toBe(3);
    expect(three.map((i) => [b.hp[i], b.burn[i], b.wet[i]])).toEqual(three.map((i) => [b.maxHp[i], 0, 0]));
  }, 60000);

  it('one kept from the fire makes off once the wall has passed', () => {
    const w = giving(-28, 4), o = site(w);
    for (let t = 0; t < T(SLIPPED.barred + 0.2); t++) { for (const i of tagged(w, FTAG.late)) put(w, i, o.x - 28, o.y - 9); step(w, inputs({})); }
    expect([tagged(w, FTAG.late), tagged(w, FTAG.slipped)]).toEqual([[], []]);
  }, 60000);

  it('killed on the way, the fires they dropped stay and one burns at the bend', () => {
    const w = giving(-28, 4), o = site(w);
    wait(w, 4);
    for (const i of tagged(w, FTAG.slipped)) w.bodies.hp[i] = 0;
    wait(w, 1);
    const dropped = SLIPPED.fires.map((_, k) => !!(w.flame!.state[FS.dropped] & (1 << k)));
    expect(tagged(w, FTAG.slipped)).toEqual([]);
    expect(dropped.slice(0, 2)).toEqual([true, true]);
    expect(dropped.filter(Boolean).length).toBeLessThan(SLIPPED.bend);
    put(w, 0, o.x - 32, o.y + 72); wait(w, 6);
    expect(burns(w, SLIPPED.bend)).toBe(true);
    expect(burns(w, 1)).toBe(false);
  }, 60000);

  it('a fire waits for the last of the party, and so do they', () => {
    const w = giving(-28, 4, 2), o = site(w);
    wait(w, 12);
    put(w, 0, o.x + 10, o.y + 91); wait(w, 5);
    expect(burns(w, 0)).toBe(true);
    const bend = SLIPPED.fires[SLIPPED.bend];
    expect(where(w).filter(([x, y]) => Math.hypot(x - bend[0], y - bend[1]) < 7).length).toBe(3);
  }, 60000);

  it('the fire at the bend burns even while something holds them up on the ramp', () => {
    const w = giving(-28, 4), o = site(w);
    wait(w, 1);
    for (let t = 0; t < T(SLIPPED.held); t++) { for (const i of tagged(w, FTAG.slipped)) put(w, i, o.x + SLIPPED.ramp, o.y + 20); step(w, inputs({})); }
    put(w, 0, o.x - 32, o.y + 72); wait(w, 1.5);
    expect(burns(w, SLIPPED.bend)).toBe(true);
  }, 60000);

  it('a wizard who only follows the fires finds the basin', () => {
    const w = giving(-28, 4), o = site(w), b = w.bodies, seen = new Set<string>();
    const spots = (): [number, number][] => [...SLIPPED.fires.map(([x, y]): [number, number] => [o.x + x, o.y + y]), ...BASIN.fires.map((p) => byWell(w, p))];
    for (let t = 0; t < T(25) && !newsTold(w); t++) step(w, inputs({}));
    expect(newsTold(w)).toBe(true);
    // to beside the nearest fire in the picture it hasn't been at; with none, it looks round for the next to light, then goes on the way it was going
    let mx = 0, my = 1, t = 0, looked = 0, walked = 0;
    for (; t < T(60) && basinPhase(w) === BASIN_PHASE.dormant; t++) {
      const near = spots().filter(([x, y]) => !seen.has(`${x},${y}`) && surfAt(w, x, y) === SURF.fire && Math.abs(x - b.x[0]) < 17 && y - b.y[0] < 9 && b.y[0] - y < 10)
        .map(([x, y]) => ({ x, y, tx: x + (x < o.x + SLIPPED.ramp ? 2 : -2) }))
        .map((f) => ({ ...f, d: Math.hypot(f.tx - b.x[0], f.y - b.y[0]) })).sort((p, q) => p.d - q.d)[0];
      if (near && near.d < 1) seen.add(`${near.x},${near.y}`);
      else if (near) { mx = (near.tx - b.x[0]) / near.d; my = (near.y - b.y[0]) / near.d; }
      looked = near ? 0 : looked + 1;
      const looks = seen.size > 0 && looked > 0 && looked < T(2.5);
      if (!looks) walked++;
      step(w, inputs(looks ? {} : { 0: { moveX: Math.round(mx * 127), moveY: Math.round(my * 127) } }));
    }
    expect(basinPhase(w)).not.toBe(BASIN_PHASE.dormant);
    expect(walked / 60).toBeLessThan(32);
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

  it('the news waits for whoever is far off as the wall shuts', () => {
    const w = createWorld(3, 1, { room: 'opening', checkpoint: 'shield' }), o = site(w);
    play(w, T(60), [{ t: 0 }], (v) => glassStopped(v));
    w.flame!.wedge[FW.lit] = 1; w.flame!.state[FS.held] = 1; w.flame!.wedge[FW.burned] = 0.9999;
    step(w, inputs({})); put(w, 0, o.x - 32, o.y + 110); wait(w, 40);
    expect(newsTold(w)).toBe(false);
    put(w, 0, o.x - 32, o.y + 30); wait(w, 10);
    expect(newsTold(w)).toBe(true);
  }, 60000);
});
