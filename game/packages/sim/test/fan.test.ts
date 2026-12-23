/** A pack fans out round its target, closes up as it changes, and gives way to a brute (fan.ts, body-ticks.ts). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ARCH, ARCHETYPES, MAX_SEATS, NO_INPUT, WALL, createWorld, devHeal, devSpawnEnemy, step, type World } from '../src';
import { FAN } from '../src/config';
import { clearWay } from '../src/nav';
import { AI } from '../src/world';

const idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const field = (seats = 1) => { const w = createWorld(7, seats, { room: 'sanctum', dummies: false }); w.bodies.x[0] = 0; w.bodies.y[0] = 0; return w; };
const run = (w: World, ticks: number, each?: (t: number) => void) => { for (let t = 0; t < ticks; t++) { step(w, idle); for (let s = 0; s < MAX_SEATS; s++) if (w.bodies.hp[s] > 0) devHeal(w, s); each?.(t); } };
const pack = (w: World, n: number, x: number, y: number, arch: number = ARCH.swarmer) => Array.from({ length: n }, (_, k) => devSpawnEnemy(w, arch, x + (k % 3) * 0.8, y + Math.floor(k / 3) * 0.8));
/** The widest side left open round body t, in degrees. */
const open = (w: World, ids: number[], t = 0): number => {
  const b = w.bodies, a = ids.filter((i) => b.hp[i] > 0).map((i) => (Math.atan2(b.y[i] - b.y[t], b.x[i] - b.x[t]) * 180) / Math.PI).sort((p, q) => p - q);
  return Math.max(...a.map((v, k) => (k ? v - a[k - 1] : v - a[a.length - 1] + 360)));
};
/** How far body i is from body t. */
const off2 = (w: World, i: number, t = 0) => Math.hypot(w.bodies.x[i] - w.bodies.x[t], w.bodies.y[i] - w.bodies.y[t]);
const off = (knobs: Partial<typeof FAN>, f: () => void) => { const was = { ...FAN }; Object.assign(FAN, knobs); try { f(); } finally { Object.assign(FAN, was); } };

/** The rule under test on its own: nobody skulks. */
const noSkulking = () => { const was = FAN.lurk; beforeAll(() => { FAN.lurk = 0; }); afterAll(() => { FAN.lurk = was; }); };

describe('a pack comes at you in a fan', () => {
  noSkulking();

  it('opens round you, where it came in a clump before', () => {
    const now = field(), a = pack(now, 8, -9, -1); run(now, 300);
    off({ gap: 0, weave: 0, uneven: 0 }, () => { const was = field(), c = pack(was, 8, -9, -1); run(was, 300); expect(open(was, c)).toBeGreaterThan(open(now, a) + 40); });
  });

  it('three open to about two gaps, not round your back', () => {
    const w = field(), ids = pack(w, 3, -9, 0); run(w, 240);
    expect(360 - open(w, ids)).toBeLessThan(130);
  });

  it('fills the side that falls with whoever comes next, wherever they come from', () => {
    off({ fit: 0 }, () => { // everyone goes in
      const w = field(), ids = pack(w, 9, -9, -1); run(w, 420);
      const b = w.bodies, side = [...ids].sort((i, j) => b.x[i] - b.x[j]).slice(0, 3);
      for (const i of side) b.hp[i] = 0;
      run(w, 5);
      const left = ids.filter((i) => !side.includes(i)), hole = open(w, left), more = pack(w, 3, b.x[0] + 8, b.y[0]);
      run(w, 480);
      expect(open(w, [...left, ...more])).toBeLessThan(hole - 20);
    });
  });

  it('one on its own just comes, and gets its blow in', () => {
    const w = field(), [i] = pack(w, 1, -8, 0); let far = 0;
    run(w, 240, () => { far = Math.max(far, Math.abs(w.bodies.y[i])); });
    expect(far).toBeLessThan(1.2);
    expect(Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0])).toBeLessThan(2);
  });

  it('settles: once there, a few of them circle no more than with no fan at all', () => {
    const circling = (n: number): number => {
      const w = field(), b = w.bodies, ids = pack(w, n, -7, -0.5), was: number[] = [];
      let moved = 0;
      run(w, 1500, (t) => {
        b.x[0] = 0; b.y[0] = 0;
        for (const i of ids) { const a = Math.atan2(b.y[i], b.x[i]), d = a - was[i]; if (t > 900) moved += Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); was[i] = a; }
      });
      return (moved * 180) / Math.PI / n;
    };
    for (const n of [3, 4, 6]) {
      let plain = 0; off({ gap: 0, weave: 0, uneven: 0 }, () => { plain = circling(n); });
      expect(circling(n), `${n} goblins, degrees each in 10 s`).toBeLessThan(plain * 1.3 + 10);
    }
  });

  it('each wizard has a fan of their own', () => {
    const w = field(2), b = w.bodies; b.x[1] = 12; b.y[1] = 0;
    const a = pack(w, 6, -8, -1), c = pack(w, 6, 19, -1); run(w, 360);
    expect(open(w, a, 0)).toBeLessThan(200);
    expect(open(w, c, 1)).toBeLessThan(200);
  });
});

describe('only so many go in at one wizard', () => {
  noSkulking();
  const closeTo = (w: World, ids: number[], t = 0) => ids.filter((i) => w.bodies.hp[i] > 0 && off2(w, i, t) < 2);

  it('the rest keep a few steps off, and one steps in when one falls', () => {
    const w = field(), b = w.bodies, ids = pack(w, 12, -9, -1.5); run(w, 600);
    expect(closeTo(w, ids).length).toBe(FAN.fit);
    for (const i of ids) if (!closeTo(w, ids).includes(i)) expect(off2(w, i)).toBeGreaterThan(2.4);
    const fallen = closeTo(w, ids).slice(0, 2);
    for (const i of fallen) b.hp[i] = 0;
    run(w, 240);
    expect(closeTo(w, ids).length).toBe(FAN.fit);
  });

  it('or go for a friend who has room', () => {
    const w = field(2), b = w.bodies; b.x[1] = 7; b.y[1] = 0;
    const ids = pack(w, 12, -9, -1.5); run(w, 720);
    expect(closeTo(w, ids, 0).length).toBe(FAN.fit);
    expect(closeTo(w, ids, 1).length).toBe(FAN.fit);
  });

  it('frozen ones hold no place: the next step in', () => {
    const w = field(), b = w.bodies, front = pack(w, 6, 2.2, -0.4);
    pack(w, 6, -8, -0.4);
    let hurt = 0;
    for (let t = 0; t < 600; t++) { for (const i of front) b.frozen[i] = 60; step(w, idle); hurt += b.maxHp[0] - b.hp[0]; devHeal(w, 0); }
    expect(hurt).toBeGreaterThan(50);
  });

  it('one that waits stays with its wizard, when neither has room', () => {
    const w = field(2), b = w.bodies; b.x[1] = 10; b.y[1] = 0;
    const ids = [...pack(w, 10, -4, -1.5), ...pack(w, 10, 12, -1.5)], was = new Map<number, number>();
    let swaps = 0;
    run(w, 1500, (t) => { b.x[0] = 0; b.x[1] = 10; b.y[0] = b.y[1] = 0; for (const i of ids) { if (t > 300 && was.get(i) !== b.target[i]) swaps++; was.set(i, b.target[i]); } });
    expect(swaps).toBeLessThan(6);
  });

  it('with a barrier round the wizard nobody waits: they batter it', () => {
    const w = field(), ids = pack(w, 12, -8, -1.5), swung = new Set<number>();
    const wl = w.walls;
    for (let k = 0; k < 8; k++) {
      const a = (k / 4) * Math.PI, c = ((k + 1) / 4) * Math.PI;
      wl.type[k] = WALL.barrier; wl.x1[k] = 1.8 * Math.cos(a); wl.y1[k] = 1.8 * Math.sin(a); wl.x2[k] = 1.8 * Math.cos(c); wl.y2[k] = 1.8 * Math.sin(c); wl.hp[k] = wl.maxHp[k] = 9999; wl.owner[k] = 0;
    }
    run(w, 900, () => { for (const i of ids) if (w.bodies.ai[i] === 1) swung.add(i); });
    expect(swung.size).toBeGreaterThan(FAN.fit);
  });

  it('a brute never waits', () => {
    const w = field(); pack(w, 12, -6, -1.5); run(w, 300);
    const brute = devSpawnEnemy(w, ARCH.brute, -10, 0); let swung = false;
    run(w, 480, () => { swung ||= w.bodies.ai[brute] === 1; });
    expect(swung).toBe(true);
  });
});

describe('a brute shoves lighter ones aside', () => {
  it('holds its line through a pack, and they give way', () => {
    const w = field(), b = w.bodies, brute = devSpawnEnemy(w, ARCH.brute, -9, 0);
    for (let k = 0; k < 8; k++) devSpawnEnemy(w, ARCH.swarmer, -5 + (k % 2), -1.5 + (k >> 1));
    let aside = 0; run(w, 240, () => { if (b.x[brute] < -3.2) aside = Math.max(aside, Math.abs(b.y[brute])); });
    expect(aside).toBeLessThan(0.3);
  });

  it('a frozen goblin is still in its way', () => {
    const w = field(), b = w.bodies, i = devSpawnEnemy(w, ARCH.swarmer, 5, 0), j = devSpawnEnemy(w, ARCH.brute, 9, 0), x = b.x[i];
    run(w, 240, () => { b.frozen[i] = 60; });
    expect(Math.abs(b.x[i] - x)).toBeLessThan(1.5);
    expect(b.x[j]).toBeGreaterThan(b.x[i]);
  });

  it('two brutes still push each other', () => {
    const w = field(), b = w.bodies, i = devSpawnEnemy(w, ARCH.brute, 6, 6), j = devSpawnEnemy(w, ARCH.brute, 6.5, 6);
    run(w, 30);
    expect(Math.hypot(b.x[i] - b.x[j], b.y[i] - b.y[j])).toBeGreaterThan(ARCHETYPES[ARCH.brute].radius * 2 - 0.05);
  });

  it('going round a wall they look where they walk, not at their target through the rock', () => {
    const w = field(), b = w.bodies, wl = w.walls, ids = [...pack(w, 6, 8, -1), devSpawnEnemy(w, ARCH.brute, 9, 0)], at = new Map<number, [number, number]>();
    wl.type[0] = WALL.rock; wl.x1[0] = wl.x2[0] = 5; wl.y1[0] = -4; wl.y2[0] = 4; wl.hp[0] = wl.maxHp[0] = 99999; wl.owner[0] = 0;
    let round = 0, off = 0, most = 0;
    const faced = new Map<number, number>();
    run(w, 420, (t) => {
      for (const i of ids) {
        const turned = Math.abs(((b.face[i] - (faced.get(i) ?? b.face[i]) + 1.5) % 1) - 0.5);
        faced.set(i, b.face[i]);
        if (b.ai[i] === AI.approach) most = Math.max(most, turned);
        const was = at.get(i); at.set(i, [b.x[i], b.y[i]]);
        if (!was || t < 30 || clearWay(w, was[0], was[1], b.x[0], b.y[0])) continue;
        const dx = b.x[i] - was[0], dy = b.y[i] - was[1], a = b.face[i] * 2 * Math.PI, d = Math.hypot(dx, dy);
        if (d < 0.01) continue;
        round++;
        if ((dx * Math.cos(a) + dy * Math.sin(a)) / d < 0.7) off++; // more than 45 degrees off its path
      }
    });
    expect(round).toBeGreaterThan(200);
    expect(off / round).toBeLessThan(0.15);
    expect(most).toBeLessThan(0.05); // and never snaps round
  });

  it('a shieldbearer going round a wall keeps its shield towards you', () => {
    const w = field(), b = w.bodies, wl = w.walls, i = devSpawnEnemy(w, ARCH.shieldbearer, 8, 0);
    b.face[i] = 0.5;
    wl.type[0] = WALL.rock; wl.x1[0] = wl.x2[0] = 5; wl.y1[0] = -4; wl.y2[0] = 4; wl.hp[0] = wl.maxHp[0] = 99999; wl.owner[0] = 0;
    let off = 0;
    run(w, 300, () => { off = Math.max(off, Math.abs(((b.face[i] - Math.atan2(-b.y[i], -b.x[i]) / (2 * Math.PI) + 2.5) % 1) - 0.5)); });
    expect(off).toBeLessThan(0.05);
  });

});

describe('some of a group skulk', () => {
  const lurking = (n: number) => {
    const w = field(), b = w.bodies, ids = pack(w, n, -8, -1), since = new Map<number, number>();
    let longest = 0, most = 0;
    run(w, 1800, (t) => {
      if (t < 420) return; // they are all there by then
      let off = 0;
      for (const i of ids) { const far = off2(w, i, 0) > 2.6; if (far) { off++; since.set(i, (since.get(i) ?? 0) + 1); } else since.set(i, 0); longest = Math.max(longest, since.get(i)!); }
      most = Math.max(most, off);
      b.x[0] = b.y[0] = 0;
    });
    return { longest, most };
  };
  it('in a group a few skulk in turn, never more than a third and never for long', () => {
    const { longest, most } = lurking(6);
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(3); // two skulk, and one may be on its way back in
    expect(longest).toBeLessThan(60 * (FAN.lurk + 1));
  });
  it('between two wizards nobody swings to and fro, whoever skulks', () => {
    for (const [n, gap] of [[6, 3], [9, 6], [12, 6]]) {
      const w = field(2), b = w.bodies, ids = pack(w, n, -8, -1), was = new Map<number, number>();
      let swaps = 0;
      run(w, 3600, (t) => { b.x[0] = 0; b.x[1] = gap; b.y[0] = b.y[1] = 0; for (const i of ids) { if (t > 420 && was.get(i) !== b.target[i]) swaps++; was.set(i, b.target[i]); } });
      expect(swaps, `${n} goblins, ${gap} u apart`).toBeLessThan(n * 2);
    }
  });

  it('one you walk up to strikes', () => {
    const w = field(), b = w.bodies, ids = pack(w, 3, -8, -1);
    let still = 0, longest = 0;
    run(w, 3600, (t) => {
      const far = ids.reduce((p, i) => (off2(w, i) > off2(w, p) ? i : p)), d = off2(w, far);
      if (t > 420 && d > 1.2) { b.x[0] += ((b.x[far] - b.x[0]) / d) * 0.09; b.y[0] += ((b.y[far] - b.y[0]) / d) * 0.09; } // after whoever hangs back
      for (const i of ids) { still = off2(w, i) < 1.2 && b.ai[i] === AI.approach ? still + 1 : 0; longest = Math.max(longest, still); }
    });
    expect(longest).toBeLessThan(60);
  });

  it('one or two never skulk', () => { expect(lurking(2).most).toBe(0); expect(lurking(1).most).toBe(0); });
});
