import { describe, expect, it } from 'vitest';
import { BTN, EL, KIND, MAX_SEATS, N_EL, WAGON, WAGON_END, WAGON_PHASE, createWorld, heaving, markerOf, snapshot, restore, step, wagonOf, type World } from '../src';
import { cast, goTo, inputs } from './ice-play';

const start = (players = 1, seed = 5): World => createWorld(seed, players, { room: 'opening', checkpoint: 'quarry' });
const head = (w: World): { x: number; y: number } => markerOf(w.def, 'quarry-mouth')!;
/** Seat 0 at a point counted from the road's head; the others out of it all, down at the road's foot. */
function put(w: World, x: number, y: number): void { const o = head(w), b = w.bodies; for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard) { b.x[s] = o.x + (s ? 38 : x); b.y[s] = o.y + (s ? 8 : y); } }
const run = (w: World, s: number, by: () => Parameters<typeof inputs>[0] = () => ({}), until: () => boolean = () => false): boolean => { for (let t = 0; t < s * 60; t++) { step(w, inputs(by())); if (until()) return true; } return false; };
const rolls = (w: World, k = 0) => () => wagonOf(w, k).phase === WAGON_PHASE.roll;
const wrecked = (w: World, k = 0) => () => wagonOf(w, k).phase === WAGON_PHASE.wreck;

describe('the haul road\'s runaway wagons', () => {
  it('stand until a wizard is on the road with their pushers in the picture, who then heave for a second', () => {
    const w = start(), seen: number[] = [];
    run(w, 2);
    expect(wagonOf(w, 0).phase).toBe(WAGON_PHASE.stand);
    put(w, 31, 0);
    let heaved = 0;
    expect(run(w, 6, undefined, () => { if (wagonOf(w, 0).phase === WAGON_PHASE.heave) { heaved++; for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (heaving(w, i) === 0 && !seen.includes(i)) seen.push(i); } return rolls(w)(); })).toBe(true);
    expect(seen.length).toBe(2);
    expect(heaved / 60).toBeGreaterThan(1); expect(heaved / 60).toBeLessThan(1.3);
  });

  it('gives whoever stands still in its way two and a half seconds or more, hurts them and floors them, and kills nobody from full health', () => {
    for (const n of [1, 2, 4]) {
      const w = start(n), b = w.bodies;
      run(w, 1);
      put(w, 33, WAGON.at[0][1]);
      let seenAt = -1, hitAt = -1;
      run(w, 12, () => ({}), () => { const g = wagonOf(w, 0); if (seenAt < 0 && g.phase === WAGON_PHASE.heave) seenAt = w.clock[0]; if (w.events.some((e) => e.kind === 'hit' && e.who === 0 && e.src === -1)) hitAt = w.clock[0]; return hitAt >= 0; });
      expect((hitAt - seenAt) / 60).toBeGreaterThan(2.5);
      expect(b.hp[0]).toBeGreaterThan(40); expect(b.hp[0]).toBeLessThan(70);
      expect(b.down[0]).toBeGreaterThan(0); expect(b.downed[0]).toBe(0);
    }
  });

  it('hurts one under Bulldoze, and leaves them on their feet', () => {
    const w = start(), b = w.bodies;
    run(w, 1); put(w, 33, WAGON.at[0][1]);
    w.seats.aura[0] = 6000; w.seats.auraBy[0] = 0; w.seats.auraEls[0 * N_EL + EL.earth - 1] = 1;
    expect(run(w, 12, undefined, () => w.events.some((e) => e.kind === 'hit' && e.who === 0 && e.src === -1))).toBe(true);
    expect(b.hp[0]).toBeLessThan(70); expect(b.down[0]).toBe(0);
  });

  it('goes past whoever steps to either side', () => {
    for (const y of [3.4, -4.3]) {
      const w = start();
      run(w, 1); put(w, 33, WAGON.at[0][1]); run(w, 6, undefined, rolls(w));
      const o = head(w);
      expect(run(w, 8, () => ({ 0: goTo(w, 0, o.x + 33, o.y + y) }), wrecked(w))).toBe(true);
      expect(w.bodies.hp[0], `at ${y}`).toBe(100);
    }
  });

  it('ends as a wreck against the blocks at the foot, and so does the second, let go once the first has stopped, with the road clear', () => {
    const w = start(), o = head(w);
    run(w, 1); put(w, 33, 3.4);
    expect(run(w, 15, undefined, wrecked(w))).toBe(true);
    expect(wagonOf(w, 0).x - o.x).toBeCloseTo(WAGON_END, 0);
    expect(wagonOf(w, 1).phase).toBeLessThan(WAGON_PHASE.roll);
    w.bodies.hp[0] = 100; put(w, 22, 4);
    expect(run(w, 15, undefined, wrecked(w, 1))).toBe(true);
    // up and down the road again, past where they lie
    for (const [x, y] of [[36, 5], [2, 0], [36, 5]] as const) expect(run(w, 20, () => ({ 0: goTo(w, 0, o.x + x, o.y + y) }), () => { w.bodies.hp[0] = 100; return Math.hypot(w.bodies.x[0] - o.x - x, w.bodies.y[0] - o.y - y) < 0.8; }), `to ${x}`).toBe(true);
  });

  it('breaks on a Shield raised in its way, and is thrown aside against the rock', () => {
    const w = start(), o = head(w);
    run(w, 1); put(w, 33, WAGON.at[0][1]);
    expect(run(w, 6, undefined, () => wagonOf(w, 0).phase === WAGON_PHASE.heave)).toBe(true);
    cast(w, EL.shield, BTN.area, o.x + 30.5, o.y + WAGON.at[0][1]);
    expect(run(w, 8, undefined, wrecked(w))).toBe(true);
    expect(wagonOf(w, 0).thrown).toBe(true);
    expect(w.bodies.hp[0]).toBe(100);
    run(w, WAGON.aside + 0.1);
    expect(wagonOf(w, 0).y - o.y).toBeCloseTo(WAGON.rock, 1);
  });

  it('squeezes nobody into the cliff as it is thrown aside: whoever stands there can walk off', () => {
    const stuck: string[] = [];
    for (const x of [23.5, 25, 26, 27, 27.5, 28, 29, 30.5]) for (const y of [-4.2, -3.4]) {
      const w = start(2), o = head(w), b = w.bodies;
      run(w, 1); put(w, 33, WAGON.at[0][1]); b.x[1] = o.x + 34;
      run(w, 6, undefined, () => wagonOf(w, 0).phase === WAGON_PHASE.heave);
      cast(w, EL.shield, BTN.area, o.x + 30.5, o.y + WAGON.at[0][1]);
      run(w, 8, undefined, wrecked(w));
      b.x[1] = o.x + x; b.y[1] = o.y + y; b.hp[1] = 100;
      run(w, 1);
      if (!run(w, 10, () => ({ 1: goTo(w, 1, o.x + 36, o.y + 5) }), () => { b.hp[0] = b.hp[1] = 100; return Math.hypot(b.x[1] - o.x - 36, b.y[1] - o.y - 5) < 1; })) stuck.push(`${x},${y}: ${(b.x[1] - o.x).toFixed(1)},${(b.y[1] - o.y).toFixed(1)}`);
    }
    expect(stuck).toEqual([]);
  });

  it('stays where it is when its pushers are beaten first', () => {
    const w = start(), b = w.bodies;
    run(w, 1); put(w, 33, 3.4);
    expect(run(w, 6, undefined, () => wagonOf(w, 0).phase === WAGON_PHASE.heave)).toBe(true);
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (heaving(w, i) === 0) b.hp[i] = 0;
    expect(run(w, 8, undefined, rolls(w))).toBe(false);
  });

  it('runs over goblins in its way, but not the ones who let it go', () => {
    const w = start(), b = w.bodies, o = head(w);
    run(w, 1); put(w, 33, 3.4); run(w, 6, undefined, () => wagonOf(w, 0).phase === WAGON_PHASE.heave);
    const own = [...b.kind].map((_, i) => i).filter((i) => i >= MAX_SEATS && heaving(w, i) === 0), other = [...b.kind].map((_, i) => i).find((i) => w.wagons!.tag[i] === 2)!;
    b.x[other] = o.x + 24; b.y[other] = o.y + WAGON.at[0][1];
    const hit: number[] = [];
    run(w, 8, undefined, () => { for (const e of w.events) if (e.kind === 'hit' && e.src === -1) hit.push(e.who!); if (wagonOf(w, 0).phase < WAGON_PHASE.roll) { b.x[other] = o.x + 24; b.y[other] = o.y + WAGON.at[0][1]; } return wrecked(w)(); });
    expect(hit).toContain(other);
    expect(hit.filter((i) => own.includes(i))).toEqual([]);
  });

  it('rolls the same after a rollback', () => {
    const w = start();
    run(w, 1); put(w, 33, 0); run(w, 6, undefined, rolls(w));
    const s = snapshot(w); run(w, 3); const a = wagonOf(w, 0), hp = w.bodies.hp[0];
    restore(w, s); run(w, 3);
    expect(wagonOf(w, 0)).toEqual(a); expect(w.bodies.hp[0]).toBe(hp);
  });
});
