// The opening's harbor (harbor.ts): the bay on the map, the walk into the wind, calming the crystal, and the ice going, with real inputs.
import { describe, expect, it } from 'vitest';
import { ARCH, BTN, CELL, EL, BAY, ICE, ICE_PHASE, IS, KEYED_EL, KIND, MAX_SEATS, SURF, T, afloat, byStore, createWorld, doorsShut, grantRoute, gustFront, QUAY_DOES, quayDoes, harborFought, harborPhase, hashWorld, iceSite, idles, inBox, isHarbor, nearestEdge, openWater, restore, roadGone, snapshot, spawnEnemy, step, yardSaved, meltRoad, roadIced, type World, HARBOR_WAY } from '../src';
import { cellAt } from '../src/surfaces';
import { aimAt, goTo, inputs, put, rune } from './ice-play';
import { GAP_X, calmed, crossGap, from, gap, harbor, holdQuay, onRock, walkUp, type Lay } from './harbor-play';

const idle = (w: World, s: number): void => { for (let t = 0; t < T(s); t++) step(w, inputs({})); };
const at = (w: World, i: number, x: number, y: number): void => put(w, i, ...byStore(w, [x, y]));
const goblins = (w: World): number[] => { const out: number[] = []; for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.ice!.ours[i] && w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0) out.push(i); return out; };
/** One of the harbor's own, at its place. */
const goblinAt = (w: World, x: number, y: number): number => { const i = spawnEnemy(w, ARCH.swarmer, ...byStore(w, [x, y])); w.ice!.ours[i] = 1; return i; };
const clear = (w: World): void => { for (const i of goblins(w)) w.bodies.kind[i] = KIND.none; };
/** Awake with nobody to fight, seat 0 at (x, y). */
const quiet = (x: number, y: number, n = 1): World => { const w = harbor(n); step(w, inputs({})); clear(w); w.ice!.state[IS.woke] = 1; w.ice!.state[IS.gust] = T(99); at(w, 0, x, y); return w; };

describe('the bay on the map', () => {
  it('is open water until the guards\' yard is out, then frozen in front of the store only', () => {
    const w = createWorld(5, 1, { room: 'opening', checkpoint: 'yard-fire' });
    expect(isHarbor(w)).toBe(true);
    step(w, inputs({}));
    expect(harborPhase(w)).toBe(ICE_PHASE.still);
    expect(openWater(w, ...byStore(w, [-30, 14]))).toBe(true);
    yardSaved(w); at(w, 0, 0, 40);
    step(w, inputs({}));
    expect(harborPhase(w)).toBe(ICE_PHASE.quay);
    expect(openWater(w, ...byStore(w, [-30, 14]))).toBe(false);
    expect(openWater(w, ...byStore(w, [0, 75]))).toBe(true);
    // (all round the rock, and between it and the causeway)
    for (let x = -80; x < -15; x += 3) for (let y = 47; y < 80; y += 3) { const p = byStore(w, [x, y]); if (iceSite(w).bay[cellAt(w, ...p)]) expect(openWater(w, ...p), `${x},${y}`).toBe(true); }
  });

  it('lets nobody walk over the ice to the lighthouse\'s rock or the causeway', () => {
    const w = harbor(1), bay = iceSite(w).bay, { gw } = w.dims, [ox, oy] = byStore(w, [0, 0]);
    const at = (x: number, y: number): number => Math.floor((y + oy + w.dims.h / 2) / CELL) * gw + Math.floor((x + ox + w.dims.w / 2) / CELL);
    const seen = new Set([at(-30, 14)]), todo = [...seen];
    for (let c = todo.pop(); c !== undefined; c = todo.pop()) for (const d of [1, -1, gw, -gw]) if (bay[c + d] === 1 && !seen.has(c + d)) { seen.add(c + d); todo.push(c + d); }
    const south = Math.max(...[...seen].map((c) => (Math.floor(c / gw) + 0.5) * CELL - w.dims.h / 2 - oy));
    expect(seen.size).toBeGreaterThan(2500);
    expect(south).toBeLessThan(36);
    // 25 u of open water between it and any cell of the lighthouse's rock
    const near: string[] = [], rock: [number, number][] = [], [rx0, ry0, rx1, ry1] = BAY.rock;
    for (let x = rx0; x < rx1; x += CELL) for (let y = ry0; y < ry1; y += CELL) if (!bay[at(x, y)]) rock.push([x, y]);
    expect(rock.length).toBeGreaterThan(2500);
    for (const c of seen) { const x = ((c % gw) + 0.5) * CELL - w.dims.w / 2 - ox, y = (Math.floor(c / gw) + 0.5) * CELL - w.dims.h / 2 - oy; if (rock.some(([px, py]) => Math.abs(px - x) < 25 && Math.hypot(px - x, py - y) < 25)) near.push(`${x},${y}`); }
    expect(near).toEqual([]);
  });

  it('puts whoever falls in anywhere back on ground they can stand and walk on', () => {
    const w = quiet(0, 40), stuck: string[] = [];
    for (const phase of [ICE_PHASE.quay, ICE_PHASE.over]) for (let x = -75; x < 18; x += 8) for (let y = 14; y < 100; y += 8) {
      w.ice!.state[IS.open] = 1; w.ice!.state[IS.phase] = phase; w.ice!.state[IS.gust] = T(99); clear(w);   // (only the water is tried here, not the fight)
      const p = byStore(w, [x, y]);
      if (!openWater(w, ...p)) continue;
      put(w, 0, ...p); w.bodies.hp[0] = 100; w.ice!.wetT[0] = 0; w.ice!.dryX[0] = Infinity;
      if (!afloat(w, 0)) continue;
      const end = nearestEdge(w, ...p);
      if (openWater(w, ...end)) stuck.push(`${x},${y} -> water`);
      for (let t = 0; t < T(5) && (t < 2 || w.ice!.wetT[0]); t++) step(w, inputs({}));
      if (afloat(w, 0) || Math.hypot(w.bodies.x[0] - end[0], w.bodies.y[0] - end[1]) > 0.8) stuck.push(`${x},${y} -> ${from(w, 0)}`);
      // (never the lighthouse's rock while the store is wild)
      if (phase === ICE_PHASE.quay && from(w, 0)[0] < -18) stuck.push(`${x},${y} -> the rock`);
    }
    expect(stuck).toEqual([]);
  });
});

describe('the walk into the wind', () => {
  it('begins with two statues in front of you, and they stay', () => {
    const w = harbor(1), froze: number[] = [];
    walkUp(w, 1, 'run', 6, () => { for (const e of w.events) if (e.kind === 'freeze') froze.push(e.who); });
    expect(froze).toHaveLength(2);
    idle(w, 12);
    for (const i of froze) expect(w.bodies.frozen[i]).toBeGreaterThan(0);
  });

  it('before anybody comes down, those on the quay walk about their places, keep apart, and turn to a wizard on the stair', () => {
    const w = harbor(1), b = w.bodies;
    at(w, 0, 14, 34);
    step(w, inputs({}));
    const mine = goblins(w), way = mine.map(() => 0), from0 = mine.map((i) => [b.x[i], b.y[i]]), jeered = new Set<number>(), since = new Map<number, number>();
    for (let t = 0; t < T(16); t++) {
      const was = mine.map((i) => [b.x[i], b.y[i]]);
      step(w, inputs({}));
      mine.forEach((i, k) => {
        way[k] += Math.hypot(b.x[i] - was[k][0], b.y[i] - was[k][1]);
        expect(Math.hypot(b.x[i] - from0[k][0], b.y[i] - from0[k][1])).toBeLessThan(5);
        for (const j of mine) if (j > i) expect(Math.hypot(b.x[i] - b.x[j], b.y[i] - b.y[j])).toBeGreaterThan(0.8);
        if (quayDoes(w, i) !== QUAY_DOES.jeers) return since.delete(i);
        since.set(i, (since.get(i) ?? 0) + 1);
        if (since.get(i)! < T(1)) return; // (turning)
        const off = b.face[i] - Math.atan2(b.y[0] - b.y[i], b.x[0] - b.x[i]) / (2 * Math.PI);
        expect(Math.abs(off - Math.round(off))).toBeLessThan(0.05);
        jeered.add(i);
      });
    }
    expect(w.ice!.state[IS.woke]).toBe(0);
    expect(way.filter((d) => d > 6).length).toBe(mine.length - 1); // (one keeps to the crates)
    expect(jeered.size).toBeGreaterThan(4);
  });

  it.each([1, 2, 3, 4])('costs %i at most half as much by freezing them as by running', (n) => {
    // (over a few parties: one Water that misses can cost a lone run a lot)
    const seeds = [5, 6, 7], [freeze, run] = (['freeze', 'run'] as const).map((how) => seeds.map((seed) => { const w = harbor(n, seed); w.bodies.x[0] -= (seed - 5) * 0.9; return walkUp(w, n, how, 60); }));
    const sum = (rs: typeof run): number => rs.reduce((a, r) => a + r.hurt, 0);
    for (const r of [...freeze, ...run]) { expect(r.seconds).toBeGreaterThan(0); expect(r.most).toBeLessThanOrEqual(ICE.walkers[0] + ICE.walkers[1] * (n - 1)); }
    expect(sum(freeze)).toBeLessThanOrEqual(sum(run) / 2);
  });

  it('never holds a wizard much under half their pace, wind and chill together', () => {
    const w = quiet(0, 45), y0 = w.bodies.y[0];
    w.ice!.state[IS.gust] = 1;
    for (let t = 0; t < T(6); t++) step(w, inputs({ 0: { moveY: -127 } }));
    expect((y0 - w.bodies.y[0]) / 6 / 5.5).toBeGreaterThan(0.44);
    expect((y0 - w.bodies.y[0]) / 6 / 5.5).toBeLessThan(0.52);
  });

  it('more of them come over the ice from wherever the wizards are, and none from anywhere they can\'t get out of', () => {
    const off: string[] = [];
    for (let x = -60; x <= 8; x += 8) for (let y = 12; y < 56; y += 6) {
      const w = quiet(0, 40), [px, py] = byStore(w, [x, y]);
      if (openWater(w, px, py) && y < 40) continue;
      for (let k = 0; k < 4; k++) {
        at(w, 0, x, y); clear(w); w.ice!.wetT[0] = 0; w.ice!.state[IS.since] = T(ICE.every); step(w, inputs({}));
        for (const i of goblins(w)) if (openWater(w, w.bodies.x[i], w.bodies.y[i]) || !iceSite(w).bay[cellAt(w, w.bodies.x[i], w.bodies.y[i])]) off.push(`${x},${y} -> ${from(w, i)}`);
        if (!goblins(w).length) off.push(`${x},${y} -> nobody`);
      }
    }
    expect(off).toEqual([]);
  });

  it('a gust closes a hole Fire melted in the ice', () => {
    const w = quiet(-9, 24), hole = byStore(w, [-13, 28]);
    for (let t = 0; t < 40; t++) step(w, inputs({ 0: { ...aimAt(w, 0, ...hole), ...(t === 0 ? { press0: EL.fire } : t > 1 && t < 12 ? { buttons: BTN.area } : {}) } }));
    expect(openWater(w, ...hole)).toBe(true);
    // (once the flames on it are out)
    idle(w, 7); w.surf.kind.forEach((k, c) => { if (k === SURF.hole) w.surf.life[c] = T(20); });
    w.ice!.state[IS.gust] = 1; idle(w, 1.5);
    expect(openWater(w, ...hole)).toBe(false);
  });

  it('everybody down starts it again at the stair\'s foot, and keeps the statues and what the crystal has had', () => {
    const w = harbor(2);
    walkUp(w, 2, 'freeze', 10);
    const still = goblins(w).filter((i) => w.bodies.frozen[i]).length;
    w.ice!.state[IS.heat] = 1;
    expect(harborFought(w)).toBe(true);
    for (let k = 0; k < T(30) && w.ice!.state[IS.woke]; k++) { for (const s of [0, 1]) if (!w.bodies.downed[s]) w.bodies.hp[s] = 0; step(w, inputs({})); }
    expect([0, 1].map((s) => w.bodies.downed[s])).toEqual([0, 0]);
    expect(from(w, 0)[1]).toBeGreaterThan(45);
    expect(goblins(w).filter((i) => w.bodies.frozen[i]).length).toBeGreaterThanOrEqual(still);
    expect(goblins(w)).toHaveLength(ICE.walkers[0] + ICE.walkers[1]);
    expect(w.ice!.state[IS.heat]).toBe(1);
  });

  it('a gust under way is gone when they start again', () => {
    const w = harbor(1);
    walkUp(w, 1, 'run', 5);
    for (let k = 0; k < T(30) && w.ice!.state[IS.woke]; k++) { if (!w.bodies.downed[0]) w.bodies.hp[0] = 0; w.ice!.state[IS.gust] = 2 + (k & 1); step(w, inputs({})); }
    expect(w.ice!.state[IS.woke]).toBe(0);
    expect(gustFront(w)).toBeUndefined();
  });

  it('left alone it waits: statues stay, and whoever chases goes on chasing', () => {
    const w = quiet(5, 30), still = goblinAt(w, 0, 30), runs = goblinAt(w, 14, 10);
    w.bodies.frozen[still] = 60; w.ice!.ours[runs] = 3;
    at(w, 0, 14, -7); // up the stair, out of its box
    const y0 = w.bodies.y[runs];
    idle(w, 4);
    expect(w.bodies.frozen[still]).toBeGreaterThan(0);
    expect(Math.abs(w.bodies.y[runs] - y0) + Math.abs(from(w, runs)[0] - 14)).toBeGreaterThan(3);
  });
});

describe('the crystal', () => {
  it('counts a cast of Fire once in ICE.between s, and is calm after three', () => {
    const w = quiet(0, 5), took: number[] = [];
    for (let t = 0; t < T(30) && harborPhase(w) === ICE_PHASE.quay; t++) {
      const was = w.ice!.state[IS.heat], k = t % 50;
      w.seats.runes[EL.fire - 1] = Math.max(1, rune(w, 0, EL.fire));
      step(w, inputs({ 0: { ...aimAt(w, 0, ...byStore(w, [0, 1])), ...(k === 0 ? { press0: EL.fire } : k > 1 && k < 9 ? { buttons: BTN.area } : {}) } }));
      if (w.ice!.state[IS.heat] > was) took.push(t);
    }
    expect(took).toHaveLength(ICE.casts);
    expect(took[1] - took[0]).toBeGreaterThanOrEqual(T(ICE.between));
    expect(took[2] - took[1]).toBeGreaterThanOrEqual(T(ICE.between));
  });

  it('takes no flame aimed out of its doorway, however near', () => {
    for (const [x, y] of [[0, 1.4], [0, 2.4], [-1.5, 2], [1.5, 2]]) for (const [dx, dy] of [[0, 8], [6, 6], [-6, 6]]) {
      const w = quiet(x, y);
      for (let t = 0; t < T(1.5); t++) step(w, inputs({ 0: { ...aimAt(w, 0, ...byStore(w, [x + dx, y + dy])), ...(t === 0 ? { press0: EL.fire } : t > 1 ? { buttons: BTN.force } : {}) } }));
      expect(w.ice!.state[IS.heat], `from ${x}, ${y} towards ${dx}, ${dy}`).toBe(0);
    }
  });

  it('has its doors fall shut by themselves once it is calm, from as far as they were hauled, on nobody', () => {
    const w = quiet(0, 2.4), b = w.bodies;
    idle(w, 0.1);
    for (let t = 0; t < T(3); t++) step(w, inputs({ 0: { buttons: BTN.use } }));
    const by = doorsShut(w);
    expect(by).toBeCloseTo(3 / ICE.haul, 1);
    w.ice!.state[IS.heat] = ICE.casts;
    let was = by, t = 0;
    for (; doorsShut(w) < 1 && t < T(5); t++) { step(w, inputs({})); expect(doorsShut(w)).toBeGreaterThanOrEqual(was); was = doorsShut(w); }
    expect(t / 60).toBeLessThanOrEqual(BAY.cold);
    expect(b.y[0] - byStore(w, [0, 0])[1]).toBeGreaterThan(BAY.doors.way[3] - 0.2);
    // and stay so, whatever comes after
    idle(w, 4); expect(doorsShut(w)).toBe(1);
    for (const p of [ICE_PHASE.crack, ICE_PHASE.swim, ICE_PHASE.over]) { w.ice!.state[IS.phase] = p; expect(doorsShut(w)).toBe(1); }
  });

  it('can be shut in by hand, slower', () => {
    const w = quiet(0, 4);
    let t = 0;
    while (harborPhase(w) === ICE_PHASE.quay && t++ < T(20)) step(w, inputs({ 0: { buttons: BTN.use } }));
    expect(t / 60).toBeCloseTo(ICE.haul, 0);
    // (and whoever hauled them stands in front of them)
    idle(w, 1); expect(w.bodies.y[0] - byStore(w, [0, 0])[1]).toBeGreaterThan(BAY.doors.way[3] - 0.2);
  });
});

describe('the ice goes', () => {
  it('Cold comes to everybody, and nothing cracks before somebody casts it or ICE.waits s go by', () => {
    const w = calmed(2);
    idle(w, BAY.cold + 0.2);
    expect([rune(w, 0, EL.cold), rune(w, 1, EL.cold)]).toEqual([1, 1]);
    idle(w, ICE.waits - 4);
    expect(harborPhase(w)).toBe(ICE_PHASE.store);
    idle(w, 4);
    expect(harborPhase(w)).toBe(ICE_PHASE.crack);
  });

  it.each([1, 4])('with %i: the crowd goes in, swims, climbs out by the landings, and then it is over', (n) => {
    const w = calmed(n), dry = new Set<number>(), climbed: string[] = [];
    let swam = 0;
    const r = holdQuay(w, n, 'coldring', 90, () => {
      if (harborPhase(w) !== ICE_PHASE.swim) return;
      for (const i of goblins(w)) if (w.ice!.wetT[i]) { swam++; dry.delete(i); } else if (!dry.has(i) && !openWater(w, w.bodies.x[i], w.bodies.y[i])) {
        dry.add(i);
        const [x, y] = from(w, i);
        if (inBox([-9, 8, 18, 59], x, y)) climbed.push(`${x.toFixed(1)},${y.toFixed(1)}`); // straight up the quay's face
      }
    });
    expect(r.seconds).toBeGreaterThan(12);
    expect(swam).toBeGreaterThan(0);
    expect(climbed).toEqual([]);
    expect(harborPhase(w)).toBe(ICE_PHASE.over);
    const since = w.ice!.state[IS.since]; for (let t = 0; t < 30; t++) step(w, inputs({}));
    expect(w.ice!.state[IS.since]).toBe(since + 30);
    expect(openWater(w, ...byStore(w, [-30, 30]))).toBe(true);
  });
});

it('a snapshot half-way plays on the same', () => {
  const w = harbor(2);
  walkUp(w, 2, 'freeze', 8);
  const s = snapshot(w);
  walkUp(w, 2, 'freeze', 4);
  const h = hashWorld(w);
  restore(w, s);
  walkUp(w, 2, 'freeze', 4);
  expect(hashWorld(w)).toBe(h);
});

it('an enemy that is not the harbor\'s own neither counts towards the cap nor is held', () => {
  const w = quiet(0, 40), i = spawnEnemy(w, ARCH.swarmer, ...byStore(w, [0, 30])), [, y0] = from(w, i);
  expect(w.ice!.ours[i]).toBe(0);
  for (let k = 0; k < ICE.walkers[0] - 1; k++) goblinAt(w, -8 + 2 * k, 14);
  w.ice!.state[IS.since] = T(ICE.every); step(w, inputs({}));
  expect(goblins(w)).toHaveLength(ICE.walkers[0]);
  idle(w, 1.5);
  expect(from(w, i)[1]).toBeGreaterThan(y0 + 2);
});

it('only a goblin that is coming for somebody counts as coming', () => {
  const w = harbor(1);
  step(w, inputs({}));
  expect(goblins(w).every((i) => idles(w, i))).toBe(true);
  const i = goblins(w)[4];
  w.ice!.ours[i] = 3;
  expect(idles(w, i)).toBe(false);
  w.bodies.frozen[i] = 60;
  expect(idles(w, i)).toBe(true);
});

describe('the way to the lighthouse', () => {
  /** Shield teleports seat 0 to (x, y), u from the crystal; then `s` go by. */
  const blink = (w: World, x: number, y: number, s = 1.5): void => {
    for (let t = 0; t < 6; t++) step(w, inputs({ 0: { ...aimAt(w, 0, ...byStore(w, [x, y])), ...(t === 0 ? { press0: EL.shield } : t > 1 ? { buttons: BTN.force } : {}) } }));
    idle(w, s);
  };

  it('is 20 u of open water between the causeway\'s broken ends', () => {
    const w = gap(), row: number[] = [];
    for (let x = -60; x < -5; x += CELL) if (openWater(w, ...byStore(w, [x + CELL / 2, 55]))) row.push(x);
    expect([row[0], row[row.length - 1] + CELL]).toEqual([GAP_X[1], GAP_X[0]]);
  });

  it.each(['place', 'ring', 'spray'] as Lay[])('your own ice (%s) carries one over, and four with the last 13 u behind', (way) => {
    for (const c of [crossGap(1, way), crossGap(4, way, [3, 6, 13])]) {
      expect(c.falls).toBe(0);
      expect(c.seconds).toBeGreaterThan(0);
      expect(c.seconds).toBeLessThan(way === 'place' ? 22 : 13);
    }
  });

  it('a teleport that falls short puts you back where you went in, past the middle too; one with Cold in hand may reach', () => {
    const w = gap();
    at(w, 0, -18, 55); idle(w, 0.1);
    blink(w, -35, 55);
    expect(from(w, 0)[0]).toBeGreaterThan(-20);
    const o = gap();
    at(o, 0, -18, 55); idle(o, 0.1);
    blink(o, -44, 53);
    expect(onRock(o, 0)).toBe(true);
  });

  it('whoever got onto the rock before Cold gets off it on foot, and comes out at the quay', () => {
    const w = quiet(-46, 52);
    for (let t = 0; t < T(12) && from(w, 0)[0] < GAP_X[1] + 1; t++) step(w, inputs({ 0: { moveX: 127 } }));
    idle(w, 1.5);
    expect(from(w, 0)[0]).toBeGreaterThan(GAP_X[0] - 1);
    expect(afloat(w, 0)).toBe(false);
  });

  it('the look round comes once, as the first is most of the way down the stair, and nothing wakes meanwhile', () => {
    const w = harbor(2, 5, true), st = w.ice!.state;
    at(w, 0, 14, 10); at(w, 1, 14, 6);
    idle(w, 0.5);
    expect(st[IS.look]).toBe(0);
    at(w, 0, 5, 40);   // among them already
    const ticks = T(BAY.look) - 1, [x0, y0] = from(w, 0);
    for (let t = 0; t < ticks; t++) { step(w, inputs({ 0: { moveX: 40 } })); expect(st[IS.woke]).toBe(0); }
    expect(Math.hypot(from(w, 0)[0] - x0, from(w, 0)[1] - y0)).toBeGreaterThan(1);   // nobody is held
    idle(w, 0.2);
    expect(st[IS.woke]).toBeGreaterThan(0);
    at(w, 0, 14, 10); idle(w, 0.2); at(w, 1, 14, 40); idle(w, 0.2);
    expect(st[IS.look]).toBe(T(BAY.look));
  });

  it('the haul road\'s ice holds a lone wizard who comes down the road, whatever the harbor is up to', () => {
    const [x0, y0, x1] = BAY.road, x = (x0 + x1) / 2;
    for (const phase of [ICE_PHASE.still, ICE_PHASE.quay, ICE_PHASE.over]) {
      const w = gap(); w.ice!.state[IS.phase] = phase;
      at(w, 0, x, y0 - 4);
      for (let t = 0; t < T(3); t++) step(w, inputs({ 0: { moveY: 127 } }));
      expect(from(w, 0)[1], `phase ${phase}`).toBeLessThanOrEqual(y0);
    }
  });

  it('puts whoever loses their ice beside the rock out on the rock, once the store is calm', () => {
    const end = (phase: number): number => { const w = gap(); w.ice!.state[IS.phase] = phase; w.ice!.state[IS.heat] = 0; w.ice!.state[IS.gust] = T(99); at(w, 0, GAP_X[1] + 2, 55); w.ice!.dryX[0] = Infinity; idle(w, 3); expect(afloat(w, 0)).toBe(false); return from(w, 0)[0]; };
    expect(end(ICE_PHASE.over)).toBeLessThan(GAP_X[1]);
    expect(end(ICE_PHASE.quay)).toBeGreaterThan(GAP_X[0]);
  });

  it('the haul road\'s ice holds whoever walks into it, steams under Fire, and is gone after meltRoad', () => {
    const [x0, y0, x1, y1] = BAY.road, x = (x0 + x1) / 2, w = gap(), up = (s: number): number => { for (let t = 0; t < T(s); t++) step(w, inputs({ 0: { moveY: -127 } })); return from(w, 0)[1]; };
    at(w, 0, x, y1 + 3);
    expect(up(3)).toBeGreaterThanOrEqual(y1);
    for (let t = 0; t < 30; t++) step(w, inputs({ 0: { ...aimAt(w, 0, ...byStore(w, [x, y1 - 2])), ...(t === 0 ? { press0: EL.fire } : t > 1 && t < 12 ? { buttons: BTN.area } : {}) } }));
    expect(w.ice!.state[IS.steam]).toBeGreaterThan(0);
    idle(w, 3);
    expect(roadIced(w)).toBe(true);
    meltRoad(w); idle(w, BAY.holds + BAY.melts + 0.2);
    expect(roadIced(w)).toBe(false);
    expect(up(5)).toBeLessThan(y0);
  });

  it('the icehouse\'s stone stops bodies, and nobody gets past the crystal in its arch', () => {
    for (const x of [-3.4, -2.4, -2, 0, 2, 2.4, 3.4]) {
      const w = quiet(x, 4);
      for (let t = 0; t < T(3); t++) step(w, inputs({ 0: { moveY: -127 } }));
      expect(from(w, 0)[1], `straight up at ${x}`).toBeGreaterThan(Math.abs(x) > 3 ? 0 : -1.6);
    }
  });

  it('a spray of Fire reaches the crystal from all along the front of its arch', () => {
    for (const [x, y] of [[-4, 4], [-2, 4], [0, 3.5], [0, 5.5], [2, 4], [4, 4]]) {
      const spray = (tx: number, ty: number): number => {
        const w = quiet(x, y);
        for (let t = 0; t < T(1.5); t++) step(w, inputs({ 0: { ...aimAt(w, 0, ...byStore(w, [tx, ty])), ...(t === 0 ? { press0: EL.fire } : t > 1 ? { buttons: BTN.force } : {}) } }));
        return w.ice!.state[IS.heat];
      };
      expect(spray(0, 0), `from ${x}, ${y}`).toBeGreaterThan(0);
      expect(spray(x, y + 8), `from ${x}, ${y}, the other way`).toBe(0);
    }
  });

  it('the way from the quay on to the haul road is a wagon wide, with nothing unseen in it', () => {
    const goals = [[-13.5, 3], [-18.5, 0], [-21.5, -7], [-22, -14], [-25, -20], [-32, -22]];
    for (const [x, y] of [[-6, 2], [-6, 4], [-6, 6.5], [-3, 14], [-7, 12]]) {
      const w = gap(); roadGone(w); at(w, 0, x, y);
      for (const [gx, gy] of goals) for (let t = 0; t < T(5); t++) step(w, inputs({ 0: goTo(w, 0, ...byStore(w, [gx, gy]), 0.6) }));
      expect(from(w, 0)[0], `from ${x}, ${y}: at ${from(w, 0)}`).toBeLessThan(-30);
    }
  });

  it('whoever climbs out of the water by the causeway can walk on from there', () => {
    // (every 0.5 u along its south side: rocks at its foot once held whoever the sea put between them)
    const held: string[] = [], w = quiet(0, 40), start = snapshot(w);
    for (let x = -15; x <= -8; x += 0.5) {
      const end = nearestEdge(w, ...byStore(w, [x, 62]));
      let far = 0;
      for (let k = 0; k < 8 && far < 2; k++) {
        restore(w, start); put(w, 0, ...end);
        for (let t = 0; t < T(1); t++) step(w, inputs({ 0: goTo(w, 0, end[0] + 9 * Math.cos(k * Math.PI / 4), end[1] + 9 * Math.sin(k * Math.PI / 4), 0) }));
        if (!openWater(w, w.bodies.x[0], w.bodies.y[0])) far = Math.max(far, Math.hypot(w.bodies.x[0] - end[0], w.bodies.y[0] - end[1]));
      }
      if (far < 2) held.push(`${x}: ${far.toFixed(1)} u`);
    }
    expect(held).toEqual([]);
  });

  it('the trodden way is clear from the main gate to the quay', () => {
    const w = quiet(0, 40), way = HARBOR_WAY.filter(([x]) => x <= 43).reverse();
    put(w, 0, ...way[0]);
    for (const [x, y] of way.slice(1, -1).concat([[-211, 100]])) {
      const far = Math.hypot(x - w.bodies.x[0], y - w.bodies.y[0]);
      for (let t = 0; t < T(far / 3 + 1) && Math.hypot(x - w.bodies.x[0], y - w.bodies.y[0]) > 0.6; t++) step(w, inputs({ 0: goTo(w, 0, x, y, 0.5) }));
      expect(Math.hypot(x - w.bodies.x[0], y - w.bodies.y[0]), `to ${x}, ${y}: at ${w.bodies.x[0]}, ${w.bodies.y[0]}`).toBeLessThan(0.7);
    }
  });

  it('a beam and a blade with Fire on them reach the crystal too', () => {
    // (Arcane and a second Sigil come later in the route; a blade reaches 1.8 u)
    const heat = (y: number, els: number[], button: number, hold: number, strike = false): number => {
      const w = quiet(0, y), aim = aimAt(w, 0, ...byStore(w, [0, 0])), t0 = els.length * 2 + 1;
      for (let id = 1; id <= KEYED_EL; id++) grantRoute(w, id, 4);
      w.party!.sigilFull[0] = 1;
      for (let t = 0; t < T(2); t++) step(w, inputs({ 0: { ...aim, ...(t < t0 - 1 ? (t % 2 ? {} : { press0: els[t / 2] }) : t >= t0 && t < t0 + hold ? { buttons: button } : strike && t > 40 && t < 45 ? { buttons: BTN.force } : {}) } }));
      return w.ice!.state[IS.heat];
    };
    expect(heat(8, [EL.fire, EL.arcane], BTN.force, 60), 'a beam').toBeGreaterThan(0);
    expect(heat(2.5, [EL.sigil, EL.fire], BTN.weapon, 6), 'a blade not swung').toBe(0);
    expect(heat(2.5, [EL.sigil, EL.fire], BTN.weapon, 6, true), 'a blade').toBeGreaterThan(0);
  });
});
