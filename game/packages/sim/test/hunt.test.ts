import { lookRound, openTo, wayAt } from '../src/roles';
import { FOE_STAGE } from '../src/foes';
import { createTerrain } from '../src/terrain';
import { beforeAll, describe, expect, it } from 'vitest';
import { AI, ARCH, ARCHETYPES, BODY, EL, HUNT, KIND, MAX_SEATS, N_EL, NO_INPUT, WALL, createWorld, loadRoom, spawnEnemy, step, walkOf, type World } from '../src';

/** The foes room, or the sanctum where nobody hunts, with a wizard in the middle and only these enemies. */
function field(room: 'foes' | 'sanctum', arch: number, spots: readonly (readonly [number, number])[]): World {
  const w = createWorld(3, 1, { room, dummies: false }), b = w.bodies;
  for (let i = MAX_SEATS; i < b.kind.length; i++) b.kind[i] = KIND.none;
  b.x[0] = b.y[0] = 0;
  for (const [x, y] of spots) spawnEnemy(w, arch, x, y);
  return w;
}
const go = (w: World, turns: number, ticks: number, each?: (w: World) => void, pace = 1): void => {
  const inp = { ...NO_INPUT, moveX: Math.round(127 * pace * Math.cos(turns * 2 * Math.PI)), moveY: Math.round(127 * pace * Math.sin(turns * 2 * Math.PI)), aimX: 32 };
  for (let k = 0; k < ticks; k++) { w.bodies.hp[0] = 100; step(w, Array.from({ length: MAX_SEATS }, (_, p) => (p === 0 ? inp : NO_INPUT))); each?.(w); }
};
const ring = (n: number, r = 1.1): [number, number][] => Array.from({ length: n }, (_, k) => [r * Math.cos((k / n) * 2 * Math.PI), r * Math.sin((k / n) * 2 * Math.PI)]);
/** The foes room's first stage keeps the cult and the dead at their posts until a wizard is near: past that one. */
const awake = (w: World): void => { w.enc.state[1] = FOE_STAGE.cult; w.enc.state[2] = 0; };
const from0 = (w: World): number => Math.hypot(w.bodies.x[0], w.bodies.y[0]);

describe('running from enemies', () => {
  beforeAll(async () => { await loadRoom('foes'); await loadRoom('sanctum'); });

  it('a goblin runs after who walks away, and only where they hunt', () => {
    const pace = (room: 'foes' | 'sanctum'): number => {
      const w = field(room, ARCH.swarmer, [[-5, 0]]);
      let most = 0;
      go(w, 0, 60, () => { most = Math.max(most, Math.hypot(w.bodies.vx[MAX_SEATS], w.bodies.vy[MAX_SEATS])); });
      return most;
    };
    expect(pace('foes')).toBeGreaterThan(HUNT.run.swarmer * 0.85);
    expect(pace('sanctum')).toBeLessThan(BODY.walkSpeed * 0.8);
  });

  it('a blow follows a wizard who walks on as they cast', () => {
    const w = field('foes', ARCH.swarmer, [[-0.9, 0]]);
    let hits = 0;
    go(w, 0, 90, () => { hits += w.events.filter((e) => e.kind === 'hit' && e.who === 0).length; }, BODY.castWalk);
    const still = field('sanctum', ARCH.swarmer, [[-0.9, 0]]);
    let was = 0;
    go(still, 0, 90, () => { was += still.events.filter((e) => e.kind === 'hit' && e.who === 0).length; }, BODY.castWalk);
    expect([hits > 0, was]).toEqual([true, 0]);
  });

  it.each([['goblin', ARCH.swarmer, 0.9], ['shield goblin', ARCH.shieldbearer, 1.2], ['knight', ARCH.deadKnight, 2.2]])('a %s\'s blow lands on who walks on at full pace, whichever way', (_, arch, off) => {
    const missed: number[] = [];
    for (let k = 0; k < 8; k++) {
      const w = field('foes', arch, [[-off, 0]]);
      go(w, 0, 12, undefined, 0);
      let hits = 0;
      go(w, k / 8, 75, () => { hits += w.events.filter((e) => e.kind === 'hit' && e.who === 0).length; });
      if (!hits) missed.push(k / 8);
    }
    expect(missed).toEqual([]);
  });

  it('a goblin who has swung is still at the heels of who walks on', () => {
    const after = HUNT.after, apart = (): number => { const w = field('foes', ARCH.swarmer, [[-0.9, 0]]); go(w, 0, 12, undefined, 0); go(w, 0, 90); return w.bodies.x[0] - w.bodies.x[MAX_SEATS]; };
    const now = apart(); HUNT.after = 0.3;
    try { expect([now < 2, apart() > 3]).toEqual([true, true]); } finally { HUNT.after = after; }
  });

  it('a skeleton leaps at who runs from it, a grabber catches them, and neither where nobody hunts', () => {
    const met = (room: 'foes' | 'sanctum', arch: number, off: number, waits: number): boolean => {
      const w = field(room, arch, [[-off, 0]]);
      let hit = false;
      w.bodies.aiT[MAX_SEATS] = waits; w.bodies.target[MAX_SEATS] = 0;
      go(w, 0, 80, () => { hit ||= w.events.some((e) => e.kind === 'hit' && e.who === 0); });
      return hit;
    };
    expect([met('foes', ARCH.skeleton, 4, 300), met('foes', ARCH.grabber, 3.5, 60), met('sanctum', ARCH.skeleton, 4, 300), met('sanctum', ARCH.grabber, 3.5, 60)]).toEqual([true, true, false, false]);
  });

  it('skeletons who have stood about for long don\'t all leap at once', () => {
    const w = field('foes', ARCH.skeleton, ring(6, 5)), b = w.bodies, leapt = new Map<number, number>();
    for (let i = MAX_SEATS; i < MAX_SEATS + 6; i++) b.aiT[i] = 1200;
    let t = 0;
    go(w, 0, 150, () => { t++; for (let i = MAX_SEATS; i < MAX_SEATS + 6; i++) if (b.ai[i] === AI.dash && !leapt.has(i)) leapt.set(i, t); }, 0);
    const at = [...leapt.values()];
    expect(at.length).toBeGreaterThan(1);
    expect(Math.max(...at.map((x) => at.filter((y) => Math.abs(x - y) < 6).length))).toBeLessThan(4);
  });

  it('archers who start in one bunch stand apart, one of them behind the shield', () => {
    const spots = Array.from({ length: 6 }, (_, k): [number, number] => [-8 + (k % 3) * 0.6, k < 3 ? 0 : 0.6]);
    const gaps = (room: 'foes' | 'sanctum'): { near: number[]; covered: number } => {
      const w = field(room, ARCH.caster, spots), b = w.bodies, shield = MAX_SEATS + spots.length;
      spawnEnemy(w, ARCH.shieldbearer, -4, 0);
      go(w, 0, 60 * 8, undefined, 0);
      const at = spots.map((_, k) => MAX_SEATS + k), far = (i: number, j: number): number => Math.hypot(b.x[i] - b.x[j], b.y[i] - b.y[j]);
      return { near: at.map((i) => Math.min(...at.filter((j) => j !== i).map((j) => far(i, j)))), covered: at.filter((i) => far(i, shield) < 3.2).length };
    };
    const now = gaps('foes'), old = gaps('sanctum');
    expect([Math.min(...now.near) > HUNT.apart * 0.7, now.covered, Math.max(...old.near) < HUNT.apart * 0.7]).toEqual([true, 1, true]);
  });

  it('archers run after who is out of their range, side by side', () => {
    const w = field('foes', ARCH.caster, [[-19, -0.8], [-19.5, 0], [-19, 0.8]]), b = w.bodies, at = [0, 1, 2].map((k) => MAX_SEATS + k);
    const far = (i: number, j: number): number => Math.hypot(b.x[i] - b.x[j], b.y[i] - b.y[j]);
    let fast = 0;
    b.x[0] = -14;
    go(w, 0, 60 * 5, () => { for (const i of at) if (far(i, 0) > ARCHETYPES[ARCH.caster].reach) fast = Math.max(fast, Math.hypot(b.vx[i], b.vy[i])); });
    expect([fast > 4.5, fast < BODY.walkSpeed, Math.min(far(at[0], at[1]), far(at[1], at[2]), far(at[0], at[2])) > 3]).toEqual([true, true, true]);
  });

  it('an arrow misses who runs circles, unless archers read a circle, and then it misses who keeps turning back', () => {
    const was = HUNT.round, struck = (round: number, back: number): number => {
      HUNT.round = round;
      const w = field('foes', ARCH.caster, [[-8, 0]]), b = w.bodies; let hits = 0, side = 1;
      for (let k = 0; k < 40 * 60; k++) {
        if (back && k % back === 0) side = -side;
        const dx = b.x[0] - b.x[MAX_SEATS], dy = b.y[0] - b.y[MAX_SEATS], d = Math.hypot(dx, dy), out = Math.max(-1, Math.min(1, 8 - d));
        go(w, Math.atan2((dy / d) * out + (dx / d) * side, (dx / d) * out - (dy / d) * side) / (2 * Math.PI), 1, () => { hits += w.events.filter((e) => e.kind === 'hit' && e.who === 0).length; });
      }
      return hits;
    };
    try { const [line, round, back] = [struck(0, 0), struck(1, 0), struck(1, 70)]; expect({ line: line <= 2, round: round >= 8, back: back <= round / 2 }, `${line} ${round} ${back}`).toEqual({ line: true, round: true, back: true }); } finally { HUNT.round = was; }
  });

  it('archers who surround get all the way round who stands, and stay side by side without the rule', () => {
    const was = HUNT.ring, widest = (ring: number): number => {
      HUNT.ring = ring;
      const w = field('foes', ARCH.caster, [[-9, -3], [-9, -1.5], [-9, 0], [-9, 1.5], [-9, 3]]), b = w.bodies, gaps: number[] = [];
      for (let k = 0; k < 16 * 60; k++) go(w, 0, 1, () => { if (k > 8 * 60) { const a = [0, 1, 2, 3, 4].map((q) => Math.atan2(b.y[MAX_SEATS + q] - b.y[0], b.x[MAX_SEATS + q] - b.x[0])).sort((p, q) => p - q); gaps.push(Math.max(...a.map((v, q) => (q < 4 ? a[q + 1] : a[0] + 2 * Math.PI) - v)) * 180 / Math.PI); } }, 0);
      return gaps.reduce((p, q) => p + q, 0) / gaps.length;
    };
    try { const [line, half, round] = [widest(0), widest(0.5), widest(1)]; expect({ line: line > 200, half: half > 150 && half < 250, round: round < 120 }, `widest gap between two of them: ${line} ${half} ${round}`).toEqual({ line: true, half: true, round: true }); } finally { HUNT.ring = was; }
  });

  it('small ones in two ranks get all round who runs circles, and never run on ahead', () => {
    const was = HUNT.block, run = (block: number, still = false): { side: number; ahead: number; far: number } => {
      HUNT.block = block;
      const w = field('foes', ARCH.swarmer, [...ring(8, 1.5), ...ring(8, 3)].map(([x, y]) => [x - 9, y])), b = w.bodies, all = Array.from({ length: 16 }, (_, q) => MAX_SEATS + q); let one = 0, ahead = 0, n = 0;
      for (let k = 0; k < 20 * 60; k += 10) {
        go(w, still ? 0 : k / 420, 10, undefined, still ? 0 : 1);
        if (k < 300) continue;
        const a = all.map((q) => Math.atan2(b.y[q] - b.y[0], b.x[q] - b.x[0])).sort((p, q) => p - q), gap = Math.max(...a.map((v, q) => (q < 15 ? a[q + 1] : a[0] + 2 * Math.PI) - v));
        n++; if (gap > Math.PI * 4 / 3) one++;
        for (const q of all) { const dx = b.x[q] - b.x[0], dy = b.y[q] - b.y[0], v = Math.hypot(b.vx[0], b.vy[0]), u = Math.hypot(b.vx[q], b.vy[q]); if (v > 3 && u > 3 && dx * b.vx[0] + dy * b.vy[0] > 0.5 * v * Math.hypot(dx, dy) && b.vx[q] * b.vx[0] + b.vy[q] * b.vy[0] > 0.7 * u * v) ahead++; }
      }
      return { side: one / n, ahead: ahead / n / 16, far: all.filter((q) => Math.hypot(b.x[q] - b.x[0], b.y[q] - b.y[0]) > HUNT.back - 2).length };
    };
    try {
      const [ball, round, now, still] = [run(0), run(10), run(0, true), run(10, true)];
      expect({ ball: ball.side > 0.3, round: round.side < ball.side / 2, ahead: round.ahead < 0.02, now: now.far, back: still.far >= 5 }, JSON.stringify([ball, round, now, still])).toEqual({ ball: true, round: true, ahead: true, now: 0, back: true });
    } finally { HUNT.block = was; }
  });

  it('small ones who surround don\'t run off from a wizard who flees and then turns towards them, hasted or not', () => {
    const was = HUNT.block, walk = BODY.walkSpeed; HUNT.block = 12;
    try {
      for (const [pace, most] of [[walk, 0.08], [walk * 2, 0.32]]) {
        BODY.walkSpeed = pace;
        const w = field('foes', ARCH.swarmer, [...ring(8, 1.5), ...ring(8, 3)].map(([x, y]) => [x - 9, y])), b = w.bodies; let away = 0, n = 0;
        for (let k = 0; k < 600; k++) { // (1.3 s off, then 0.7 s back at a slant)
          go(w, k % 120 < 78 ? 0 : 0.3, 1);
          if (k % 120 < 84) continue;
          for (let q = MAX_SEATS; q < MAX_SEATS + 16; q++) { const dx = b.x[q] - b.x[0], dy = b.y[q] - b.y[0], u = Math.hypot(b.vx[q], b.vy[q]); n++; if (u > 2 && b.vx[q] * dx + b.vy[q] * dy > 0.2 * u * Math.hypot(dx, dy)) away++; }
        }
        expect(away / n, `share who run away at ${pace} u/s`).toBeLessThan(most);
      }
    } finally { HUNT.block = was; BODY.walkSpeed = walk; }
  });

  it('a ring round a wizard with rock on one side leaves that side out', () => {
    const w = field('foes', ARCH.swarmer, [[9, 9]]); w.terrain = createTerrain({ ...w.def, rock: [...w.def.rock, [2, -8, 2, 8]] }); // (a long wall to the right of the middle)
    w.bodies.x[0] = w.bodies.y[0] = 0; lookRound(w, 0);
    const share = openTo(0.15) + 1 - openTo(0.85), back = [0, 0.1, 0.26, 0.5, 0.77, 0.99].map((a) => Math.abs(wayAt(openTo(a)) - a));
    expect({ share: share < 0.12, back: Math.max(...back) < 1e-9 }, `${share} ${back}`).toEqual({ share: true, back: true });
  });

  it('small ones who surround may change from a wizard who walks to one who stands', () => {
    const was = HUNT.block; HUNT.block = 12;
    try {
      const lost: number[] = [];
      for (let seed = 0; seed < 12; seed++) {
        const w = createWorld(seed, 2, { room: 'foes', dummies: false }), b = w.bodies;
        for (let i = MAX_SEATS; i < b.kind.length; i++) b.kind[i] = KIND.none;
        b.x[0] = -3; b.y[0] = 0; b.x[1] = 3; b.y[1] = 0;
        for (const [x, y] of ring(10, 5 + seed * 0.2)) spawnEnemy(w, ARCH.swarmer, x, y);
        for (let k = 0; k < 150; k++) {
          const a = (k / 120 + seed / 12) * 2 * Math.PI, inp = { ...NO_INPUT, moveX: Math.round(127 * Math.cos(a)), moveY: Math.round(127 * Math.sin(a)) };
          b.hp[0] = b.hp[1] = 100; step(w, Array.from({ length: MAX_SEATS }, (_, p) => (p === 0 ? inp : NO_INPUT)));
        }
        if (![...b.x, ...b.y, ...b.vx, ...b.vy].every(Number.isFinite)) lost.push(seed);
      }
      expect(lost).toEqual([]);
    } finally { HUNT.block = was; }
  });

  it('a charge that turns follows who steps aside, and is over once it is past them', () => {
    const was = HUNT.bend, run = (bend: number, arch: number): { still: number; off: number; past: number } => {
      HUNT.bend = bend;
      const w = field('foes', arch, [[-0.95 * ARCHETYPES[arch].charge!.to, 0]]), b = w.bodies, i = MAX_SEATS; awake(w); b.target[i] = 0; b.aiT[i] = 600;
      let still = 0, off = 99, past = 0, ran = false;
      for (let k = 0; k < 240; k++) {
        const x = b.x[i], y = b.y[i], ai = b.ai[i], dash = ai === AI.dash;
        if (ran && !dash) break;
        go(w, 0.25, 1, undefined, dash ? 1 : 0); // (they stand until it sets off, and then step aside)
        if (ai === AI.windup) still += Math.hypot(b.x[i] - x, b.y[i] - y);
        if (b.ai[i] === AI.dash) { ran = true; const d = Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]); off = Math.min(off, d); past = b.x[i] - b.x[0]; }
      }
      return { still, off, past };
    };
    try {
      for (const arch of [ARCH.deadKnight, ARCH.cultBruiser]) {
        const [now, turns] = [run(0, arch), run(60, arch)];
        expect({ stood: now.still < 0.05, walked: turns.still > 0.4, nearer: turns.off < now.off, ends: turns.past < 1.5 }, JSON.stringify([now, turns])).toEqual({ stood: true, walked: true, nearer: true, ends: true });
      }
    } finally { HUNT.bend = was; }
  });

  it('big ones come at who walks from places apart from each other, and straight at who stands', () => {
    const { block, big, bend } = HUNT, spread = (b0: number): number => {
      HUNT.block = b0; HUNT.big = b0 ? 2.5 : 0;
      const w = field('foes', ARCH.cultBruiser, [[-6, -0.8], [-6, 0.8], [-7, 0]]), b = w.bodies;
      for (let k = 0; k < 360; k++) { awake(w); for (let q = 0; q < 3; q++) if (b.ai[MAX_SEATS + q] === AI.approach) b.aiT[MAX_SEATS + q] = 0; go(w, k / 420, 1); } // (none gets to charge)
      const a = [0, 1, 2].map((q) => Math.atan2(b.y[MAX_SEATS + q] - b.y[0], b.x[MAX_SEATS + q] - b.x[0])).sort((p, q) => p - q);
      return 1 - Math.max(a[1] - a[0], a[2] - a[1], a[0] + 2 * Math.PI - a[2]) / 2 / Math.PI;
    };
    const met = (arch: number): number => { // at who stands, with goblins about
      HUNT.block = 12; HUNT.big = 2.5; HUNT.bend = 25;
      const w = field('foes', arch, [[-9, -1], [-9, 1]]); let hits = 0;
      for (const [x, y] of ring(8, 5)) spawnEnemy(w, ARCH.swarmer, x, y);
      for (let k = 0; k < 600; k++) { awake(w); go(w, 0, 1, undefined, 0); hits += w.events.filter((e) => e.kind === 'hit' && e.who === 0 && e.by !== undefined && e.by < MAX_SEATS + 2).length; }
      return hits;
    };
    try {
      const [round, side, knight, bruiser] = [spread(12), spread(0), met(ARCH.deadKnight), met(ARCH.cultBruiser)];
      expect({ apart: round > side * 1.5, hit: [knight > 2, bruiser > 2] }, JSON.stringify([round, side, knight, bruiser])).toEqual({ apart: true, hit: [true, true] });
    } finally { HUNT.block = block; HUNT.big = big; HUNT.bend = bend; }
  });

  it('archers walk once they are near', () => {
    const w = field('foes', ARCH.caster, [[-16, 0]]), b = w.bodies, i = MAX_SEATS, paces: number[] = [];
    go(w, 0, 60 * 8, () => { const d = Math.hypot(b.x[i], b.y[i]); if (d < 9.2) paces.push(Math.hypot(b.vx[i], b.vy[i])); }, 0);
    expect([paces.length > 60, Math.max(...paces) > 1, Math.max(...paces) < 2.7]).toEqual([true, true, true]);
  });

  it('two archers who come from different ways are not drawn together', () => {
    const w = field('foes', ARCH.caster, [[-15, 0], [0, -15]].map(([x, y]) => [x * 0.99 + (y ? -1.5 : 0), y] as const)), b = w.bodies, i = MAX_SEATS;
    const between = (): number => { const [p, q] = [i, i + 1].map((k) => Math.atan2(b.y[k], b.x[k])); return Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q))) / (2 * Math.PI); };
    const was = between();
    go(w, 0, 60 * 3, undefined, 0);
    expect([was < 0.25, between() > was - 0.02]).toEqual([true, true]);
  });

  it('archers between two walls keep their distance, where there is no room to stand apart', () => {
    const w = field('foes', ARCH.caster, [[-8, 0.3], [-8.6, -0.3], [-9.4, 0.2]]), b = w.bodies, wl = w.walls;
    for (let k = 0; k < 16; k++) {
      wl.type[k] = WALL.rock; wl.x1[k] = -14 + (k >> 1) * 1.5; wl.x2[k] = wl.x1[k] + 1.5; wl.y1[k] = wl.y2[k] = k % 2 ? 1.4 : -1.4; wl.hp[k] = wl.maxHp[k] = 1e6;
    }
    let near = Infinity;
    go(w, 0, 60 * 10, () => { wl.born.fill(w.clock[0]); for (let i = MAX_SEATS; i < MAX_SEATS + 3; i++) near = Math.min(near, Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0])); }, 0);
    expect(near).toBeGreaterThan(6);
  });

  it.each([['straight', 0], ['slantwise', -0.1]])('archers hit a wizard who walks %s against a wall', (_, turns) => {
    const w = field('foes', ARCH.caster, [[0, -8]]), b = w.bodies, wl = w.walls;
    for (let k = 0; k < 24; k++) { wl.type[k] = WALL.rock; wl.x1[k] = wl.x2[k] = 1; wl.y1[k] = -18 + k * 1.5; wl.y2[k] = wl.y1[k] + 1.5; wl.hp[k] = wl.maxHp[k] = 1e6; }
    let hits = 0;
    go(w, turns, 60 * 3, () => { wl.born.fill(w.clock[0]); hits += w.events.filter((e) => e.kind === 'hit' && e.who === 0).length; });
    expect([hits > 0, b.x[0] < 1]).toEqual([true, true]);
  });

  it.each([['a straight wall', [[1, -20, 1, 20]], 0.1], ['a slanted wall', [[-9, -10, 11, 10]], 0], ['a corner', [[1, -20, 1, 20], [-20, 2, 20, 2]], 0.1]] as [string, [number, number, number, number][], number][])('foresees where a walk along %s ends', (_, walls, turns) => {
    const w = field('foes', ARCH.caster, []), b = w.bodies, wl = w.walls;
    walls.forEach((q, k) => { wl.type[k] = WALL.rock; [wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]] = q; wl.hp[k] = wl.maxHp[k] = 1e6; });
    const on = (): void => { wl.born.fill(w.clock[0]); };
    go(w, turns, 30, on);
    const [x, y] = [b.x[0], b.y[0]], [ax, ay] = walkOf(w, 0, 0.5);
    go(w, turns, 30, on);
    expect(Math.hypot(x + ax - b.x[0], y + ay - b.y[0])).toBeLessThan(0.3);
  });

  it('a wizard goes round a body, not through a ring of them', () => {
    const w = field('foes', ARCH.swarmer, ring(8)), old = field('sanctum', ARCH.swarmer, ring(8));
    go(w, 1 / 16, 90); go(old, 1 / 16, 90);
    expect(from0(w)).toBeLessThan(2);
    expect(from0(old)).toBeGreaterThan(3);
  });

  it('Bulldoze (Sigil + Earth on yourself) walks through the ring, shoving them aside', () => {
    const w = field('foes', ARCH.swarmer, ring(8)), old = field('sanctum', ARCH.swarmer, ring(8));
    for (const v of [w, old]) { v.seats.aura[0] = 900; v.seats.auraEls[EL.earth - 1] = 1; }
    go(w, 1 / 16, 90); go(old, 1 / 16, 90);
    expect(from0(w)).toBeGreaterThan(Math.max(3, from0(old) - 0.5));
  });

  it('gets past one who lies on the ground', () => {
    const w = field('foes', ARCH.brute, [[2, 0]]);
    go(w, 0, 60, () => { w.bodies.down[MAX_SEATS] = 30; });
    expect(w.bodies.x[0]).toBeGreaterThan(2);
  });

  it('nobody runs from a wizard who walks at them', () => {
    const w = field('foes', ARCH.swarmer, [[8, 0], [8, 1.5]]), b = w.bodies;
    let back = 0;
    go(w, 0, 45, () => { for (let i = MAX_SEATS; i < MAX_SEATS + 2; i++) if (b.vx[i] > 0.5 && b.x[i] - b.x[0] > 2) back++; });
    expect(back).toBe(0);
  });

  it('standing, a wizard is not moved by one who stands there', () => {
    const w = field('foes', ARCH.shieldbearer, [[1.05, 0]]);
    w.bodies.vx[0] = 1e-20; w.bodies.stun[MAX_SEATS] = 60;
    go(w, 0, 20, undefined, 0);
    expect(w.bodies.x[0]).toBeCloseTo(0);
  });
});
