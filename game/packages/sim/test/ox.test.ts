import { describe, expect, it } from 'vitest';
import {
  ARCH, BTN, CARRY, EL, FURROW, FURROW_PHASE, KIND, MAX_SEATS, NO_INPUT, OX, OX_DOES, STRUCT, T, TEAM, THING, WALL, createWorld, furrowLength, furrowMark, furrowPhase, hashWorld, hookAt, isOx, layOx,
  logFences, markerOf, oxNow, quantize, restore, snapshot, spawnEnemy, step, thingOf, type PlayerInput, type World,
} from '../src';
import { wayTo } from '../src/nav';
import { segLen, wallAt } from '../src/walls';

type Go = readonly [x: number, y: number] | null;
/** One tick: each seat walks towards a spot (round the walls), or stands; `use`: the seats who press the use key. */
function tick(w: World, to: readonly Go[], use = 0, more: Partial<PlayerInput> = {}): void {
  const b = w.bodies;
  step(w, Array.from({ length: MAX_SEATS }, (_, i) => {
    const t = to[i]; let mx = 0, my = 0;
    if (t && w.seats.active[i]) {
      const [x, y] = wayTo(w, i, t[0], t[1]), dx = x - b.x[i], dy = y - b.y[i], d = Math.sqrt(dx * dx + dy * dy);
      if (d > 0.3) { mx = (dx / d) * 127; my = (dy / d) * 127; }
    }
    return quantize({ ...NO_INPUT, moveX: mx, moveY: my, buttons: use & (1 << i) ? BTN.use : 0, ...(i ? {} : more) });
  }));
  for (let i = 0; i < MAX_SEATS; i++) b.hp[i] = b.maxHp[i]; // (these are about where everybody walks)
}
const room = (players = 1, checkpoint?: string, goblins = false): World => {
  const w = createWorld(11, players, { room: 'furrow', checkpoint });
  if (!goblins) for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.kind[i] = KIND.none;
  return w;
};
const at = (w: World, id: string): [number, number] => { const m = markerOf(w.def, id)!; return [m.x, m.y]; };
const bell = (w: World) => thingOf(w, THING.bell)!;
const off = (w: World): number => { const o = oxNow(w)!, t = bell(w); return Math.hypot(o.chest[0] - t.x, o.chest[1] - t.y); };
/** u that body i stands inside him. */
const inside = (w: World, i: number): number => { const o = oxNow(w)!, b = w.bodies; return OX.r + b.r[i] - Math.min(segLen(b.x[i], b.y[i], ...o.chest, ...o.middle), segLen(b.x[i], b.y[i], ...o.middle, ...o.hind)); };

/** What must hold at every tick, kept as a list of what didn't. */
class Watch {
  readonly wrong: string[] = [];
  readonly in: number[] = [0, 0, 0, 0];
  longest = 0;
  look(w: World): void {
    const o = oxNow(w)!, b = w.bodies, n = this.wrong.length;
    for (const [part, p] of [['chest', o.chest], ['middle', o.middle], ['hind', o.hind]] as const) if (wallAt({ ...w, walls: { ...w.walls, type: new Uint8Array(w.walls.type.length) } } as World, p[0], p[1], OX.r - 0.1, -1, true) >= 0) this.wrong.push(`${part} in a wall at ${p.map((v) => v.toFixed(1))}, tick ${w.clock[0]}`);
    for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) {
      if (wallAt(w, b.x[i], b.y[i], b.r[i] - STRUCT.wallThickness, TEAM.players, true) >= 0) this.wrong.push(`seat ${i} in a wall at ${b.x[i].toFixed(1)}, ${b.y[i].toFixed(1)}, tick ${w.clock[0]}`);
      this.in[i] = inside(w, i) > 0.15 ? this.in[i] + 1 : 0;
      this.longest = Math.max(this.longest, this.in[i]);
    }
    if (n > 12) this.wrong.length = 12;
  }
}
/** Seat 0 takes the bell. */
function take(w: World): void { const t = bell(w); for (let n = 0; n < 300 && Math.hypot(w.bodies.x[0] - t.x, w.bodies.y[0] - t.y) > 1; n++) tick(w, [[t.x, t.y]]); tick(w, [], 1); expect(bell(w).by).toBe(0); }
/** Seat 0 leads him by the spots given, waiting for him whenever he falls `slack` u behind. Returns the ticks it took. */
function lead(w: World, spots: readonly (readonly [number, number])[], v: Watch, slack = 16, others: (w: World) => Go[] = () => [], limit = 9000): number {
  let n = 0;
  for (const s of spots) for (; n < limit; n++) {
    if (Math.hypot(w.bodies.x[0] - s[0], w.bodies.y[0] - s[1]) < 1.2) break;
    tick(w, [off(w) > slack ? null : s, ...others(w)]);
    v.look(w);
  }
  return n;
}
/** Everybody stands until he does; the ticks it took. */
function settles(w: World, v: Watch, limit = 1800): number { let n = 0, still = 0; for (; n < limit && still < 60; n++) { tick(w, []); v.look(w); still = oxNow(w)!.does === OX_DOES.stands ? still + 1 : 0; } return n; }
const road = (w: World): [number, number][] => [at(w, 'way-0'), at(w, 'way-1'), at(w, 'way-2'), at(w, 'way-3'), [50, -29.7], [54, -29.7], at(w, 'way-4')];

describe('the ox who follows a bell', () => {
  it('goes the whole road after it, through the narrow place and the log fence, and stops a few steps off', () => {
    const w = room(), v = new Watch();
    take(w);
    const took = lead(w, road(w), v);
    settles(w, v);
    expect(v.wrong).toEqual([]);
    expect(v.longest).toBeLessThan(20);
    expect(off(w)).toBeLessThan(OX.goes + 0.5); expect(off(w)).toBeGreaterThan(OX.keeps - 1);
    expect(logFences(w)[0].broke).toBeGreaterThan(0);
    expect(took / 60).toBeGreaterThan(38); expect(took / 60).toBeLessThan(100);
    // the hook ends the room
    lead(w, [[hookAt(w).x, hookAt(w).y + 2]], v);
    tick(w, [], 1);
    expect(furrowPhase(w)).toBe(FURROW_PHASE.home); expect(bell(w).fixed).toBe(true);
    for (let n = 0; n < T(FURROW.over) + 2; n++) tick(w, []);
    expect(furrowPhase(w)).toBe(FURROW_PHASE.start); expect(logFences(w)[0].broke).toBe(0);
  });

  it('comes back the way he went, though he has to turn round or back out to do it', () => {
    const w = room(), v = new Watch(), way = road(w);
    take(w);
    lead(w, way.slice(0, 4), v);
    settles(w, v);
    lead(w, [...way.slice(0, 3).reverse(), [-74, 28]], v, 18);
    settles(w, v);
    expect(v.wrong).toEqual([]);
    expect(off(w)).toBeLessThan(OX.goes + 0.5);
    expect(v.longest).toBeLessThan(45);
  });

  it('follows in circles round him, in a road and against its wall, and is not stuck after', () => {
    const w = room(), v = new Watch();
    take(w);
    lead(w, [[-40, 28]], v); settles(w, v);
    for (let round = 0; round < 6; round++) {
      const o = oxNow(w)!;
      lead(w, [[0, 1], [-1, 0], [0, -1], [1, 0]].map(([x, y]) => [Math.max(-90, o.middle[0] + x * 9), 28 + y * 4.6]), v, 40, undefined, 900);
    }
    lead(w, road(w).slice(0, 2), v); settles(w, v);
    expect(v.wrong).toEqual([]);
    expect(off(w)).toBeLessThan(OX.goes + 0.5);
  });

  it('gets by however it is crowded: the bell in every corner of the road and the yard', () => {
    const w = room(1, 'yard'), v = new Watch(), stuck: string[] = [];
    take(w);
    for (const s of [[45, -30], [45, -18], [70, -40], [90.5, -40.5], [90.5, -3.5], [54, -3.5], [54, -40.5], [72, -20], [60, -24], [54, -29.7], [50, -29.7], [40, -24], [50, -29.7], [54, -29.7], [90, -20]] as const) {
      lead(w, [s], v, 22); settles(w, v);
      if (off(w) > OX.goes + 1) stuck.push(`${s}: ${off(w).toFixed(1)} u short`);
    }
    expect(v.wrong).toEqual([]); expect(stuck).toEqual([]);
  });

  it('gives way to whoever has the bell and comes at his head in the narrow place', () => {
    const w = room(1, 'gate'), v = new Watch();
    take(w);
    lead(w, [[45, -24]], v); 
    while (oxNow(w)!.chest[0] < 30) { tick(w, [[47, -24]]); v.look(w); if (w.clock[0] > 3000) break; }
    lead(w, [[8, -24]], v, 60);
    expect(v.wrong).toEqual([]);
    expect(w.bodies.x[0]).toBeLessThan(12);
    settles(w, v);
    expect(off(w)).toBeLessThan(OX.goes + 0.5);
  });

  it('moves whoever stands in his way aside, and pins nobody to a wall', () => {
    const w = room(4), v = new Watch(), b = w.bodies;
    take(w);
    // three who never move: in the middle of the road, by its wall, and in the narrow place
    const spots = [[-30, 28], [-24, 34.2], [30, -24]] as const;
    spots.forEach(([x, y], k) => { b.x[k + 1] = x; b.y[k + 1] = y; });
    lead(w, road(w).slice(0, 4), v); settles(w, v);
    expect(v.wrong).toEqual([]);
    expect(v.longest).toBeLessThan(30);
    for (let i = 0; i < 4; i++) expect(inside(w, i)).toBeLessThan(0.15);
    expect(off(w)).toBeLessThan(OX.goes + 0.5);
  });

  it('lets a wizard out whom he has shut in between his shoulder and a wall', () => {
    // the bend of the road where a random walk caught one: his last steps, and where they stood
    const steps = [[1.31, -9.96], [1.54, -10.41], [1.81, -10.90], [2.06, -11.34], [2.29, -11.79], [2.51, -12.24], [2.75, -12.68], [3.04, -13.16], [3.33, -13.60], [3.67, -14.00], [4.07, -14.39], [4.44, -14.74], [4.80, -15.08], [5.20, -15.46], [5.58, -15.83], [5.96, -16.19], [6.33, -16.54], [6.72, -16.91], [7.14, -17.24], [7.58, -17.48], [8.03, -17.71], [8.51, -17.95]] as const;
    const w = room(), b = w.bodies, [bx, by] = [10.298, -16.296];
    take(w);
    layOx(w, 8.693, -18.047, 0.9241);
    const o = w.ox!;
    steps.forEach(([x, y], q) => { o.trail[q * 2] = x; o.trail[q * 2 + 1] = y; });
    o.state[7] = steps.length - 1; o.state[8] = steps.length; // (S.head, S.n)
    b.x[0] = bx; b.y[0] = by;
    const from = snapshot(w);
    let far = 0;
    for (let k = 0; k < 16; k++) {
      restore(w, from);
      for (let n = 0; n < 300; n++) { step(w, [quantize({ ...NO_INPUT, moveX: Math.cos((k * Math.PI) / 8) * 127, moveY: Math.sin((k * Math.PI) / 8) * 127 })]); far = Math.max(far, Math.hypot(b.x[0] - bx, b.y[0] - by)); }
    }
    expect(far).toBeGreaterThan(3);
  });

  it('goes to the bell where it lies, and to whoever takes it next', () => {
    const w = room(2), v = new Watch(), b = w.bodies;
    take(w);
    lead(w, [[-30, 28]], v, 16, () => [[-26, 26]]);
    tick(w, [], 1);
    expect(bell(w).by).toBe(-1);
    settles(w, v);
    expect(off(w)).toBeLessThan(OX.goes + 0.5);
    // the other one takes it, and runs on
    const t = bell(w);
    for (let n = 0; n < 200 && Math.hypot(b.x[1] - t.x, b.y[1] - t.y) > 1; n++) { tick(w, [null, [t.x, t.y]]); v.look(w); }
    tick(w, [], 2);
    expect(bell(w).by).toBe(1);
    tick(w, []); // (nobody can take it out of their hands)
    b.x[0] = b.x[1] + 0.5; b.y[0] = b.y[1]; tick(w, [], 1);
    expect(bell(w).by).toBe(1);
    for (let n = 0; n < 1500 && b.x[1] < -10; n++) { tick(w, [null, off(w) > 16 ? null : [-8, 28]]); v.look(w); }
    settles(w, v);
    expect(v.wrong).toEqual([]);
    expect(off(w)).toBeLessThan(OX.goes + 0.5);
  });

  it('leaves the bell where its wizard falls, and anybody can take it there a moment later', () => {
    const w = room(2), b = w.bodies;
    take(w);
    b.hp[0] = 0; step(w, []);
    const t = bell(w);
    expect(t.by).toBe(-1); expect(Math.hypot(t.x - b.x[0], t.y - b.y[0])).toBeLessThan(0.1);
    b.x[1] = t.x; b.y[1] = t.y; b.x[0] = t.x - 6;
    tick(w, [], 2); expect(bell(w).by).toBe(-1);
    for (let n = 0; n < T(CARRY.loose); n++) tick(w, []);
    tick(w, [], 2); expect(bell(w).by).toBe(1);
  });

  it('stands and bellows when it is too far away, and comes when it is near again', () => {
    const w = room(), v = new Watch();
    take(w);
    let calls = 0;
    for (let n = 0; n < 900; n++) { tick(w, [[-20, 28]]); calls += w.events.filter((e) => e.ev === 59).length; }
    expect(oxNow(w)!.does).toBe(OX_DOES.bellows); expect(calls).toBeGreaterThan(1);
    const o = oxNow(w)!;
    lead(w, [[o.chest[0] + 12, o.chest[1]]], v, 200); expect(oxNow(w)!.does).toBe(OX_DOES.walks); settles(w, v);
    expect(off(w)).toBeLessThan(OX.goes + 0.5);
  });

  it('shakes his head at a blow, is never hurt, and is soon on his way', () => {
    const w = room(), b = w.bodies;
    take(w); settles(w, new Watch());
    const mine = [...b.kind.keys()].filter((i) => isOx(w, i));
    expect(mine.length).toBe(3);
    const o = oxNow(w)!, aim = { aimX: Math.round((o.middle[0] - b.x[0]) * 32), aimY: Math.round((o.middle[1] - b.y[0]) * 32) };
    let shook = 0, hurt = 0;
    for (const press0 of [EL.fire, EL.fire, 0]) tick(w, [], 0, { press0, ...aim });
    for (let n = 0; n < 240; n++) { tick(w, [], 0, { ...aim, buttons: n < 120 && n % 30 < 20 ? BTN.force : 0 }); shook += oxNow(w)!.shakes > 0 ? 1 : 0; for (const i of mine) if (b.hp[i] < b.maxHp[i] || b.burn[i] > 0) hurt++; }
    expect(shook).toBeGreaterThan(T(OX.shakes) - 3); expect(shook).toBeLessThan(T(OX.shakes) * 2); expect(hurt).toBe(0);
    const v = new Watch(); lead(w, [[-40, 28]], v); settles(w, v);
    expect(off(w)).toBeLessThan(OX.goes + 0.5);
  });

  it('walks over goblins and through a wizard\'s stone wall', () => {
    const w = room(1, undefined, true), b = w.bodies, v = new Watch();
    take(w);
    const wl = w.walls; wl.type[0] = WALL.rock; wl.owner[0] = 0; wl.x1[0] = wl.x2[0] = -66; wl.y1[0] = 25; wl.y2[0] = 34; wl.hp[0] = wl.maxHp[0] = 500;
    b.x[0] = -62;
    // one stands with its back to him, rooted to the spot
    const g = b.kind.indexOf(KIND.enemy); b.x[g] = oxNow(w)!.chest[0] + 6; b.y[g] = 28.5; b.root[g] = T(20);
    let down = 0;
    // (goblins crowd whoever has the bell and hold them where they are: now and then the nearest one falls)
    const fights = (): Go[] => {
      for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) {
        if (b.down[i]) down++;
        else if (w.clock[0] % 90 === 0 && Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]) < 2.5) { b.hp[i] = 0; break; }
      }
      return [];
    };
    lead(w, road(w).slice(0, 4), v, 14, fights);
    expect(wl.type[0]).toBe(WALL.none); expect(oxNow(w)!.chest[0]).toBeGreaterThan(20);
    expect(down).toBeGreaterThan(0);
    expect(v.wrong).toEqual([]);
    expect(b.arch.some((a, i) => a === ARCH.ox && b.kind[i] === KIND.ally)).toBe(true);
  });

  it('is no trouble to what stands fast: a war drum stays where it is', () => {
    const w = room(), b = w.bodies;
    take(w);
    const d = spawnEnemy(w, ARCH.wardrum, oxNow(w)!.middle[0], oxNow(w)!.middle[1] + 1), x = b.x[d], y = b.y[d];
    expect(d).toBeGreaterThan(0);
    for (let n = 0; n < 60; n++) tick(w, []);
    expect([b.x[d], b.y[d]]).toEqual([x, y]);
  });

  it('leaves a furrow that knows when he came by, and plays the same again from a snapshot', () => {
    const w = room(2, undefined, true);
    take(w);
    for (let n = 0; n < 600; n++) tick(w, [off(w) > 16 ? null : [-20, 28], [-60, 26]]);
    expect(furrowLength(w)).toBeGreaterThan(40);
    expect(furrowMark(w, 0).since).toBeGreaterThan(furrowMark(w, 30).since);
    const kept = snapshot(w), after = (): number => { for (let n = 0; n < 400; n++) tick(w, [off(w) > 16 ? null : [0, 0], [-40, 26]], n === 200 ? 1 : n === 260 ? 1 : 0); return hashWorld(w); };
    const a = after(); restore(w, kept);
    expect(after()).toBe(a);
  });
});
