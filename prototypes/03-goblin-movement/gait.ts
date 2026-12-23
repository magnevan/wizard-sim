/**
 * How goblins walk, on trial. The game's own sim runs unchanged except that enemies.ts asks this file where a melee
 * enemy walks while it approaches (build.mjs puts the call in). Nothing here is in the game.
 */
import { ARCHETYPES, ATTACK } from '@wizard-sim/sim/archetypes';
import { clearLine } from '@wizard-sim/sim/nav';
import type { World } from '@wizard-sim/sim';

export const STYLES = ['today', 'uneven', 'spread', 'cutoff', 'skulk', 'mixed'] as const;
export type Style = (typeof STYLES)[number];

/** The gap spread goblins want between them, in degrees round you; so three open to 80 and nine surround you. */
const SPREAD = 40;
const GO = 0, LURK = 1, COMMIT = 2, BACK = 3;
interface Mem { n: number; seed: number; pace: number; ring: number; lurker: boolean; cutter: boolean; st: number; until: number; side: number; next: number; hp: number; bit: boolean }
interface Group { style: Style; vx: number; vy: number; mem: Map<number, Mem>; made: number; px: number; py: number }
const groups = new WeakMap<World, Group>();

/** Repeatable "random" in 0..1 from two whole numbers: the same goblin always makes the same choices. */
const roll = (a: number, b: number): number => { let h = Math.imul(a + 1, 0x9e3779b9) ^ Math.imul(b + 7, 0x85ebca6b); h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export function setStyle(w: World, style: Style): void { groups.set(w, { style, vx: 0, vy: 0, mem: new Map(), made: 0, px: w.bodies.x[0], py: w.bodies.y[0] }); }

/** Tells the trial a goblin has just appeared in slot i. */
export function born(w: World, i: number): void {
  const g = groups.get(w)!, n = g.made++, seed = n * 13 + 5, s = g.style;
  g.mem.set(i, {
    n, seed, pace: s === 'today' ? 1 : 0.88 + 0.24 * roll(seed, 1), ring: 5.2 + 2 * roll(seed, 2),
    lurker: s === 'skulk' ? n % 3 !== 0 : s === 'mixed' && n % 3 === 1,
    cutter: s === 'cutoff' ? n % 2 === 1 : s === 'mixed' && n % 3 === 2,
    st: GO, until: 0, side: roll(seed, 3) < 0.5 ? -1 : 1, next: 0, hp: w.bodies.hp[i], bit: false,
  });
}
export const roleOf = (w: World, i: number): string => { const m = groups.get(w)?.mem.get(i); return !m ? '' : m.lurker && m.st !== COMMIT ? 'lurk' : m.cutter ? 'cut' : ''; };
/** Is goblin i hanging back (it doesn't start a blow)? Asked by the patched enemies.ts. */
export const holding = (w: World, i: number): boolean => groups.get(w)?.mem.get(i)?.st === BACK;

/** Once a tick, before the sim's step: how the wizard has been moving, over the last third of a second or so. */
export function before(w: World): void {
  const g = groups.get(w)!, b = w.bodies;
  g.vx += ((b.x[0] - g.px) * 60 - g.vx) * 0.05; g.vy += ((b.y[0] - g.py) * 60 - g.vy) * 0.05;
  g.px = b.x[0]; g.py = b.y[0];
}

/** Once a tick, after the step: a soft push to the width you see, the same for every style (the game is getting its own). */
export function after(w: World): void {
  const b = w.bodies, near = 0.95;
  for (let i = 4; i < b.kind.length; i++) if (b.kind[i] === 2 || b.kind[i] && b.arch[i]) for (let j = i + 1; j < b.kind.length; j++) {
    if (!b.kind[j]) continue;
    const dx = b.x[j] - b.x[i], dy = b.y[j] - b.y[i], d = Math.sqrt(dx * dx + dy * dy);
    if (d >= near || d < 1e-6) continue;
    const p = ((near - d) * 0.12) / d;
    b.x[i] -= dx * p; b.y[i] -= dy * p; b.x[j] += dx * p; b.y[j] += dy * p;
  }
}

/** Where goblin i walks now, and how fast. (sx, sy) is its target; t the target's body. */
export function gait(w: World, i: number, t: number, sx: number, sy: number, speed: number, face: (turns: number) => void): [number, number, number] {
  const g = groups.get(w), m = g?.mem.get(i), b = w.bodies;
  if (!g || !m || g.style === 'today' || ARCHETYPES[b.arch[i]].attack !== ATTACK.melee) return [sx, sy, speed];
  const now = w.clock[0], x = b.x[i], y = b.y[i];
  // behind a wall from its target: the game's own path finding, untouched
  if (!clearLine(w, x, y, sx, sy)) { m.st = GO; return [sx, sy, speed * m.pace]; }
  let ax = sx, ay = sy, v = speed * m.pace;
  const far = Math.hypot(sx - x, sy - y);

  // cut-off: make for where you'll be, up to 1.6 s ahead; nothing up close, so it never swings at empty ground
  if (m.cutter && far > 2) {
    const lead = Math.min(1.6, (far - 2) / 5);
    ax += g.vx * lead; ay += g.vy * lead;
  }
  const dx = ax - x, dy = ay - y, d = Math.hypot(dx, dy) || 1e-6;
  let turn = 0; // how far its heading is turned from straight at you, radians

  // spread: take your place in a fan round the target
  if (g.style === 'spread' || g.style === 'mixed') {
    // Everyone on this target in order round it, from the far side of the widest gap; the fan opens about its middle.
    const all: [number, number][] = [];
    for (let j = 4; j < b.kind.length; j++) if (g.mem.has(j) && b.kind[j] && (j === i || (b.target[j] === t && Math.hypot(b.x[j] - sx, b.y[j] - sy) < 14))) all.push([Math.atan2(b.y[j] - sy, b.x[j] - sx), j]);
    all.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const n = all.length;
    let cut = 0, wide = -1;
    for (let k = 0; k < n; k++) { const gap = k ? all[k][0] - all[k - 1][0] : all[0][0] - all[n - 1][0] + Math.PI * 2; if (gap > wide) { wide = gap; cut = k; } }
    let mid = 0, rank = 0, me = 0;
    for (let k = 0; k < n; k++) { const e = all[(cut + k) % n], a = wrap(e[0] - all[cut][0]) + (wrap(e[0] - all[cut][0]) < 0 ? Math.PI * 2 : 0); mid += a / n; if (e[1] === i) { rank = k; me = a; } }
    const gap = Math.min((SPREAD * Math.PI) / 180, (Math.PI * 2) / n);
    const push = mid + (rank - (n - 1) / 2) * gap - me; // + : move round toward larger bearings
    turn -= clamp(push * 1.3, -1.13, 1.13) * clamp((far - 1.1) / 2, 0, 1); // at most 65 degrees off, straight in at the end
  }
  // uneven: a slow weave of its own, gone by the time it reaches you
  turn += 0.2 * Math.sin(now / 60 * (1.1 + 0.7 * roll(m.seed, 4)) * 2 + m.seed) * clamp((far - 2) / 3, 0, 1);

  if (m.lurker) {
    if (b.hp[i] < m.hp) { m.st = COMMIT; m.hp = b.hp[i]; } // hurt it and it comes
    const away = (x - sx) * Math.cos(b.face[t] * Math.PI * 2) + (y - sy) * Math.sin(b.face[t] * Math.PI * 2) < -0.2 * far; // your back is turned
    if (m.st === COMMIT && m.bit) { m.bit = false; if (roll(m.seed, now) < 0.5) { m.st = BACK; m.until = now + 50; } }
    if (m.st === BACK && now >= m.until) { m.st = LURK; m.until = now + 60 + 120 * roll(m.seed, now); m.next = 0; }
    if (m.st === GO && far < m.ring) { m.st = LURK; m.until = now + 70 + 170 * roll(m.seed, 5); m.next = 0; }
    if (m.st === LURK) {
      if (now >= m.until || far < 3 || (away && now > m.until - 70)) m.st = COMMIT;
      else {
        if (now >= m.next) { m.next = now + 30 + 45 * roll(m.seed, now); const r = roll(m.seed, now + 1); m.side = r < 0.4 ? -1 : r < 0.8 ? 1 : 0; }
        // sidle round you, or stand and watch; ease back to its distance
        const ox = (x - sx) / far, oy = (y - sy) / far, out = clamp((m.ring - far) * 0.8, -1, 1);
        const hx = -oy * m.side + ox * out, hy = ox * m.side + oy * out, h = Math.hypot(hx, hy);
        return h < 0.15 ? [x, y, 0] : [x + (hx / h) * 2, y + (hy / h) * 2, v * (far > m.ring + 1.5 ? 1 : 0.5) * Math.min(1, h)];
      }
    }
    if (m.st === BACK) return [x + ((x - sx) / far) * 2, y + ((y - sy) / far) * 2, v * 0.8];
    if (m.st === COMMIT) v *= 1.2;
  }
  const c = Math.cos(turn), s = Math.sin(turn), hx = (dx * c - dy * s) / d, hy = (dx * s + dy * c) / d;
  if (far > 2.5) face(Math.atan2(hy, hx) / (Math.PI * 2)); // it looks where it walks until it is close
  const reach = Math.max(0.5, Math.min(d, 2.5));
  const tx = x + hx * reach, ty = y + hy * reach;
  return clearLine(w, x, y, tx, ty) ? [tx, ty, v] : [sx, sy, v];
}
/** A blow has been struck by goblin i. */
export function struck(w: World, i: number): void { const m = groups.get(w)?.mem.get(i); if (m) m.bit = true; }
