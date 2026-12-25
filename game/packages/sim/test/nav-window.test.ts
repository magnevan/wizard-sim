/**
 * Enemy nav in a window round each wizard (nav.ts): the window follows its wizard, an enemy inside it routes round the
 * court's buildings, one outside it walks straight and never batters rock, and the whole thing replays the same.
 */
import { describe, expect, it } from 'vitest';
import { ARCH, ARCHETYPES, AI, CELL, KIND, MAX_SEATS, NAV, NO_INPUT, STRUCT, TEAM, WALL, createWorld, hashWorld, hex, spawnBody, step, type World, markerOf } from '../src';
import { ROUTE, route, cutOff } from '../src/nav';

const INF = 0x3fffffff;
const idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const run = (w: World, n: number) => { for (let k = 0; k < n; k++) step(w, idle); };
function foe(w: World, arch: number, x: number, y: number): number {
  const a = ARCHETYPES[arch], i = spawnBody(w, -1, KIND.enemy, TEAM.enemies, x, y, a.hp, a.radius);
  w.bodies.arch[i] = arch;
  return i;
}
/** The court with its wizard parked at (x, y), immortal, its field built there. */
function court(x: number, y: number, players = 1): World {
  const w = createWorld(5, players, { room: 'court' });
  for (let s = 0; s < players; s++) { w.bodies.x[s] = x + s; w.bodies.y[s] = y; w.bodies.hp[s] = w.bodies.maxHp[s] = 1e6; }
  run(w, 20);
  return w;
}
const at = (w: World, cx: number, cy: number) => [-w.dims.w / 2 + (cx + 0.5) * CELL, -w.dims.h / 2 + (cy + 0.5) * CELL] as const;

describe('nav window', () => {
  it('is NAV.windowW x windowH in a big room, and the whole grid in a small one', () => {
    const w = createWorld(1, 1, { room: 'court' });
    expect([w.nav.win[0], w.nav.win[1]]).toEqual([NAV.windowW / CELL, NAV.windowH / CELL]);
    expect(w.nav.field.length).toBe(MAX_SEATS * w.nav.win[0] * w.nav.win[1]);
    const s = createWorld(1, 1, { room: 'sanctum' });
    expect([s.nav.win[0], s.nav.win[1]]).toEqual([s.dims.gw, s.dims.gh]);
  });

  it('follows its wizard, its corner on snap steps, the wizard well inside it', () => {
    const [sx, sy] = createWorld(5, 1, { room: 'court' }).def.starts[0];
    const w = court(sx, sy);
    const snap = NAV.windowSnap / CELL, origins: number[][] = [];
    for (const [dx, dy] of [[0, 0], [30, 0], [-40, 20], [10, -30]]) {
      w.bodies.x[0] = sx + dx; w.bodies.y[0] = sy + dy;
      run(w, 20);
      const ox = w.nav.origin[0], oy = w.nav.origin[1];
      origins.push([ox, oy]);
      expect(ox % snap).toBe(0); expect(oy % snap).toBe(0);
      const cx = Math.floor((w.bodies.x[0] + w.dims.w / 2) / CELL) - ox, cy = Math.floor((w.bodies.y[0] + w.dims.h / 2) / CELL) - oy;
      // at least a quarter of the window on every side of the wizard, unless the room's edge is nearer
      if (ox > 0 && ox + w.nav.win[0] < w.dims.gw) { expect(cx).toBeGreaterThanOrEqual(w.nav.win[0] / 4); expect(cx).toBeLessThan(w.nav.win[0] * 3 / 4); }
      if (oy > 0 && oy + w.nav.win[1] < w.dims.gh) { expect(cy).toBeGreaterThanOrEqual(w.nav.win[1] / 4); expect(cy).toBeLessThan(w.nav.win[1] * 3 / 4); }
      expect(w.nav.field[cy * w.nav.win[0] + cx]).toBe(0); // the field's goal is the wizard's cell
    }
    expect(new Set(origins.map((o) => o.join())).size).toBe(4);
  });

  it('an enemy inside the window walks round a building to its wizard', () => {
    const door = markerOf(createWorld(5, 1, { room: 'court' }).def, 'door-hall')!, sx = door.x, sy = door.y;
    const w = court(sx, sy);
    // the window cell whose way round is longest against the straight distance: behind a building
    const ww = w.nav.win[0], wh = w.nav.win[1], ox = w.nav.origin[0], oy = w.nav.origin[1];
    let best = -1, ratio = 1.25;
    for (let c = 0; c < ww * wh; c++) {
      const f = w.nav.field[c], cx = c % ww, cy = (c - cx) / ww;
      if (f >= INF - 1 || cx < 2 || cy < 2 || cx > ww - 3 || cy > wh - 3) continue;
      const [x, y] = at(w, ox + cx, oy + cy), d = Math.hypot(x - w.bodies.x[0], y - w.bodies.y[0]);
      if (d < 6 || d > 28) continue;
      if (f / 20 / d > ratio) { ratio = f / 20 / d; best = c; }
    }
    expect(best).toBeGreaterThanOrEqual(0);
    const [ex, ey] = at(w, ox + (best % ww), oy + Math.floor(best / ww));
    const e = foe(w, ARCH.swarmer, ex, ey);
    expect(route(w, e, 0)).toBe(ROUTE.way);
    let near = Infinity, batter = 0;
    for (let t = 0; t < 60 * 20 && near > 1.5; t++) {
      step(w, idle);
      near = Math.min(near, Math.hypot(w.bodies.x[e] - w.bodies.x[0], w.bodies.y[e] - w.bodies.y[0]));
      if (cutOff(w, e, 0)) batter++;
    }
    expect(near).toBeLessThan(1.5);
    expect(batter).toBe(0);
  });

  it('an enemy outside the window walks straight at the wizard and never winds up at rock', () => {
    const [sx, sy] = createWorld(5, 1, { room: 'court' }).def.starts[0];
    const w = court(sx, sy);
    // far across the court, outside the window, somewhere its straight line is blocked
    const tries: [number, number][] = [];
    for (let dx = -90; dx <= 90; dx += 10) for (let dy = -70; dy <= 70; dy += 10) tries.push([sx + dx, sy + dy]);
    const outside = tries.filter(([x, y]) => Math.abs(x) < w.dims.w / 2 - 2 && Math.abs(y) < w.dims.h / 2 - 2 && (Math.abs(x - sx) > NAV.windowW * 0.6 || Math.abs(y - sy) > NAV.windowH * 0.6));
    expect(outside.length).toBeGreaterThan(5);
    const ids = outside.slice(0, 24).map(([x, y]) => foe(w, ARCH.swarmer, x, y));
    for (const i of ids) expect(route(w, i, 0)).toBe(ROUTE.away);
    const reach = ARCHETYPES[ARCH.swarmer].reach;
    let wrong = 0;
    for (let t = 0; t < 60 * 6; t++) {
      step(w, idle);
      for (const i of ids) {
        if (w.bodies.kind[i] !== KIND.enemy || w.bodies.ai[i] !== AI.windup) continue;
        const gap = Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0]) - w.bodies.r[i] - w.bodies.r[0];
        if (gap > reach + 0.5) wrong++;
      }
    }
    expect(wrong).toBe(0);
  });

  it('walled in by a stone ring in the court, its wizard is still attacked: enemies outside batter the ring', () => {
    const [sx, sy] = createWorld(5, 1, { room: 'court' }).def.starts[0];
    const w = court(sx, sy);
    // a closed rock ring round the wizard (as Place on yourself raises), then a rebuild to see it
    const wl = w.walls, segs = STRUCT.ringSegs, r = STRUCT.ringRadius;
    for (let k = 0; k < segs; k++) {
      const a0 = (k / segs) * 2 * Math.PI, a1 = ((k + 1) / segs) * 2 * Math.PI;
      wl.type[k] = WALL.rock; wl.owner[k] = 0; wl.born[k] = w.clock[0]; wl.hp[k] = wl.maxHp[k] = 1e4;
      wl.x1[k] = sx + Math.cos(a0) * r; wl.y1[k] = sy + Math.sin(a0) * r; wl.x2[k] = sx + Math.cos(a1) * r; wl.y2[k] = sy + Math.sin(a1) * r;
    }
    run(w, 20);
    const ids = [0, 1, 2, 3, 4, 5].map((k) => foe(w, ARCH.swarmer, sx + Math.cos(k) * 5, sy + Math.sin(k) * 5));
    expect(ids.map((i) => route(w, i, 0))).toEqual(ids.map(() => ROUTE.cut));
    const hp0 = Array.from(wl.hp).reduce((a, b) => a + b, 0);
    run(w, 60 * 8);
    expect(Array.from(wl.hp).reduce((a, b) => a + b, 0)).toBeLessThan(hp0 - 20);
  });

  it('plays the same twice, four wizards and a pack across the court', () => {
    const go = () => {
      const [sx, sy] = createWorld(5, 4, { room: 'court' }).def.starts[0];
      const w = court(sx, sy, 4);
      for (let k = 0; k < 12; k++) foe(w, ARCH.swarmer, sx - 20 + k * 3, sy + (k % 3) * 6 - 12);
      const trail: string[] = [];
      for (let t = 0; t < 600; t++) {
        const s = Math.floor(t / 100) % 4; // the wizards wander, so their windows move
        w.bodies.x[s] += 0.05; w.bodies.y[s] -= 0.03;
        step(w, idle);
        if (t % 60 === 0) trail.push(hex(hashWorld(w)));
      }
      return trail;
    };
    expect(go()).toEqual(go());
  });

  it('one with no field finds its way round rock: past the two trunks by the battery\'s trees', () => {
    const w = createWorld(5, 1, { room: 'battery' }), b = w.bodies;
    const stand = () => { b.x[0] = -4; b.y[0] = 11.5; b.hp[0] = b.maxHp[0] = 1e6; };
    stand(); run(w, 20);
    const g = foe(w, ARCH.swarmer, 12.75, -25.75);
    expect(route(w, g, 0)).toBe(ROUTE.away);
    for (let t = 0; t < 20 * 60 && b.y[g] < -15; t++) { stand(); run(w, 1); }
    expect(b.y[g]).toBeGreaterThanOrEqual(-15);
  });
});
