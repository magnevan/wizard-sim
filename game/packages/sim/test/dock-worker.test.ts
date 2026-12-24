import { beforeAll, describe, expect, it } from 'vitest';
import {
  ARCH, BAY, DOCK, DOCK_DOES, DOCK_WORKER, EL, FL, FLOE_PHASE, ICE_PHASE, KIND, LAMP_PHASE, LS, MAX_SEATS, SPEAKERS, T, byStore, captionNow, createWorld, dockDoes, floePhase, framed, harborBody, harborPhase, lampAt, lineBegun,
  openWater, roadBreaks, roadIced, speakerBody, spokenIn, step, type LineKey, type World,
} from '../src';
import { loadRoom } from '../src/rooms/load';
import { applyHit, type HitOpts } from '../src/hit';
import { goTo, inputs, put } from './ice-play';
import { calmed, floes, from, gap } from './harbor-play';

beforeAll(() => loadRoom('opening'));

const said = (w: World): string | undefined => spokenIn(w, 'harbor')?.key;
const dock = (w: World): [number, number] => from(w, harborBody(w, DOCK));
const still = (w: World): void => step(w, inputs({}));
/** Ticks that the dock worker was over water in any of these runs. */
let wet = 0;
/** Runs until `done`, `limit` s at most, holding everybody's health; s it took, or -1. */
function until(w: World, done: () => boolean, limit: number, go = still): number {
  for (let t = 0; t < limit * 60; t++) { if (done()) return t / 60; go(w); const i = harborBody(w, DOCK); if (i >= 0 && openWater(w, w.bodies.x[i], w.bodies.y[i])) wet++; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) w.bodies.hp[s] = w.bodies.maxHp[s]; }
  return done() ? limit : -1;
}
const at = (w: World, s: number, p: readonly [number, number]): void => put(w, s, ...byStore(w, p));
const ours = (w: World): number[] => Array.from(w.ice!.ours.keys()).filter((i) => i >= MAX_SEATS && w.ice!.ours[i] && w.bodies.kind[i] === KIND.enemy);
/** Does the dock worker face (x, y)? */
const faces = (w: World, [x, y]: readonly [number, number]): number => { const i = harborBody(w, DOCK), a = w.bodies.face[i] * Math.PI * 2, dx = x - w.bodies.x[i], dy = y - w.bodies.y[i]; return (Math.cos(a) * dx + Math.sin(a) * dy) / Math.hypot(dx, dy); };
/** What the dock worker did while a line was said: how far from seat s, whether always in their picture, whether they ended pointing at `what`. */
function hear(w: World, key: LineKey, what: readonly [number, number], s = 0): { far: number; seen: boolean; points: boolean } {
  const out = { far: 0, seen: true, points: false };
  until(w, () => {
    const i = harborBody(w, DOCK), b = w.bodies;
    out.far = Math.max(out.far, Math.hypot(b.x[i] - b.x[s], b.y[i] - b.y[s])); out.seen &&= framed(w, s, [b.x[i], b.y[i]], DOCK_WORKER.shows);
    out.points = dockDoes(w) === DOCK_DOES.points && faces(w, what) > 0.99;
    return said(w) !== key;
  }, 6);
  return out;
}
/** The quay just won, seat s at `p`. */
function won(p: readonly [number, number], n = 1): World {
  const w = calmed(n);
  until(w, () => harborPhase(w) === ICE_PHASE.over, 60, (v) => { step(v, inputs({})); if (harborPhase(v) >= ICE_PHASE.swim) for (const i of ours(v)) v.bodies.kind[i] = KIND.none; for (let s = 0; s < n; s++) at(v, s, [p[0] + s * 1.5, p[1]]); });
  return w;
}

describe('the dock worker, once the quay is won', () => {
  it.each([[[3, 1]], [[-3, 14]], [[2, 30]], [[-5, 50]], [[-13, 55]]] as const)('comes to a wizard at %j, says why the lighthouse is next and points at it', (p) => {
    const w = won(p);
    const i = harborBody(w, DOCK);
    expect([w.bodies.arch[i], framed(w, 0, [w.bodies.x[i], w.bodies.y[i]])]).toEqual([ARCH.actor, false]);
    const s = until(w, () => said(w) === 'stoppedCold', 20);
    expect(s).toBeGreaterThan(1);
    expect(s).toBeLessThan(11);
    const h = hear(w, 'stoppedCold', lampAt(w));
    expect(h.seen && h.points).toBe(true);
    expect(h.far).toBeLessThan(9);
    // and then waits at the quay's end
    expect(until(w, () => dockDoes(w) === DOCK_DOES.stands && Math.hypot(dock(w)[0] - DOCK_WORKER.quay[0][0], dock(w)[1] - DOCK_WORKER.quay[0][1]) < 0.6, 15)).toBeGreaterThan(0);
  });

  it('goes to whoever is by the quay before a friend who is nearer to them but off it', () => {
    const w = won([-3, 14], 2);
    const s = until(w, () => { at(w, 1, [14, 70]); return said(w) === 'stoppedCold'; }, 20);
    expect(s).toBeGreaterThan(0);
    expect(captionNow(w, [0])?.key).toBe('stoppedCold');
  });

  it('drops that line when nobody can see them, and never says it later', () => {
    const w = won([-13, 55]);
    w.lamp!.state[LS.phase] = LAMP_PHASE.wild;
    let heard = false;
    until(w, () => { at(w, 0, [-80, 60]); heard ||= !!said(w); return false; }, DOCK_WORKER.waits + 2);
    at(w, 0, [-5, 50]);
    until(w, () => { heard ||= !!said(w); return false; }, 5);
    expect([heard, lineBegun(w, 'stoppedCold'), dockDoes(w)]).toEqual([false, false, DOCK_DOES.stands]);
  });

  it('is in nobody\'s fight: no hit reaches them and nobody goes for them', () => {
    const w = won([2, 30]);
    until(w, () => said(w) === 'stoppedCold', 20);
    const i = harborBody(w, DOCK), hp = w.bodies.hp[i], x = w.bodies.x[i];
    expect(applyHit(w, i, Uint8Array.of(EL.fire), 0.5, { src: 0 } as HitOpts)).toBe(0);
    still(w);
    expect([w.bodies.hp[i], w.bodies.x[i]]).toEqual([hp, x]);
  });
});

describe('as the goblins come on the floes', () => {
  it.each([51.4, 55, 57])('waves at whoever is still out, and calls once they have both in the picture, on the way over at %d', (y) => {
    const w = floes();
    at(w, 0, [-66, 58]);
    expect(until(w, () => floePhase(w) === FLOE_PHASE.coming, 5)).toBeGreaterThanOrEqual(0);
    let early = false;
    expect(until(w, () => { early ||= !!said(w); return dockDoes(w) === DOCK_DOES.waves && w.floes!.state[FL.t] > T(16); }, 25)).toBeGreaterThan(0);
    expect(early).toBe(false);
    at(w, 0, [-28, y]);
    w.ice!.wetT[0] = 0;
    let x = 0;
    expect(until(w, () => { at(w, 0, [-28, y]); x = Math.max(x, faces(w, [w.bodies.x[0], w.bodies.y[0]])); return said(w) === 'onTheIce'; }, 3)).toBeGreaterThanOrEqual(0);
    expect(x).toBeGreaterThan(0.99);
    expect(captionNow(w, [0])?.key).toBe('onTheIce');
  });

  it('says nothing of it to somebody on the quay, and keeps off it while they fight', () => {
    const w = floes(), b = w.bodies;
    let heard = false, near = Infinity;
    until(w, () => {
      at(w, 0, [2, 30]); heard ||= said(w) === 'onTheIce';
      const i = harborBody(w, DOCK);
      if (w.floes!.state[FL.in] > T(8)) for (const g of ours(w)) if (w.ice!.ours[g] === 3) near = Math.min(near, Math.hypot(b.x[g] - b.x[i], b.y[g] - b.y[i]));
      return !!w.floes!.state[FL.in + 2];
    }, 90);
    expect(heard).toBe(false);
    expect(near).toBeGreaterThan(4);
    expect(dock(w)[0]).toBeGreaterThan(BAY.lee[0]);
  });
});

describe('as the haul road opens', () => {
  const beaten = (p: readonly [number, number]): World => {
    const w = floes();
    until(w, () => floePhase(w) === FLOE_PHASE.won, 120, (v) => { still(v); at(v, 0, p); if (floePhase(v) === FLOE_PHASE.coming) for (const i of ours(v)) if (v.ice!.ours[i] === 3) v.bodies.kind[i] = KIND.none; });
    return w;
  };
  it('comes to the wizard and points at the road, no sooner than it is clear', () => {
    const w = beaten([-4, 14]);
    const s = until(w, () => said(w) === 'roadClear', 20);
    expect(s).toBeGreaterThan(BAY.holds + BAY.melts - 0.1);
    expect(s).toBeLessThan(9);
    expect(roadIced(w)).toBe(false);
    const h = hear(w, 'roadClear', byStore(w, [-22.25, -4.5]));
    expect(h).toMatchObject({ seen: true, points: true });
    // and is gone once nobody is there to see
    until(w, () => { at(w, 0, [-80, -40]); return harborBody(w, DOCK) < 0; }, 5);
    expect(harborBody(w, DOCK)).toBe(-1);
  });
  it('drops the line for somebody who has gone on already', () => {
    const w = beaten([-4, 14]);
    let heard = false;
    until(w, () => { at(w, 0, [-50, -40]); heard ||= !!said(w); return false; }, DOCK_WORKER.roadWaits + 3);
    expect([heard, roadBreaks(w) > DOCK_WORKER.roadWaits, harborBody(w, DOCK)]).toEqual([false, true, -1]);
  });
});

describe('their way and their words', () => {
  it('runs over ground, never water, along all their way and in every run above', () => {
    const w = gap();
    let off = 0;
    DOCK_WORKER.quay.slice(1).forEach(([x1, y1], k) => { const [x0, y0] = DOCK_WORKER.quay[k]; for (let u = 0; u <= 1; u += 0.02) if (openWater(w, ...byStore(w, [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u]))) off++; });
    expect([off, wet]).toEqual([0, 0]);
  });
  it('shows a line only on a screen that has the speaker on it', () => {
    const w = won([2, 30], 2);
    until(w, () => { at(w, 1, [-66, 58]); return said(w) === 'stoppedCold'; }, 20);
    expect([SPEAKERS.dockWorker.seen, speakerBody(w, 'dockWorker'), captionNow(w, [0])?.key, captionNow(w, [1])]).toEqual([true, harborBody(w, DOCK), 'stoppedCold', undefined]);
    // (one screen for both: its middle is between them)
    expect(captionNow(w, [0, 1])).toBeUndefined();
    at(w, 1, [dock(w)[0] - 20, 40]);
    expect(captionNow(w, [1])).toBeUndefined();
  });
  it('isn\'t there for a start past the harbor', () => {
    const w = createWorld(5, 1, { room: 'opening', checkpoint: 'quarry' });
    for (let t = 0; t < 120; t++) step(w, inputs({ 0: goTo(w, 0, w.bodies.x[0], w.bodies.y[0]) }));
    expect(harborBody(w, DOCK)).toBe(-1);
  });
});
