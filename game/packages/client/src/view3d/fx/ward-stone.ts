/** Five orbiting tablets, one per fifth of the stone ward. */
import { EL, MAX_SEATS, N_EL, STRUCT, WARD, selfTarget, specOf, type World } from '@wizard-sim/sim';
import type { Batch, RGB } from './standins-batch';
import { hash, type V3 } from './math';

const tau = 2 * Math.PI;
const sat = (x: number) => Math.min(1, Math.max(0, x));
const mul = (c: RGB, f: number): RGB => [c[0] * f, c[1] * f, c[2] * f];
const mix = (a: RGB, b: RGB, f: number): V3 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const slate: RGB = [0.21, 0.135, 0.095], cleft: RGB = [0.018, 0.009, 0.014], spark: RGB = [3, 1.65, 0.52];
// Shed alternating positions so the last pair flank the wearer.
const remaining = [4, 1, 3, 0, 2];
const orbit = (age: number, j: number) => tau * j / remaining.length + age * 0.83;
// A flat face spans a chord of the collision ring. Allow for its widest corners.
const halfDepth = 0.24;
const faceRadius = Math.sqrt(STRUCT.slabRing ** 2 - 0.45 ** 2);
interface Drop { tick: number; x: number; z: number }

interface State {
  drops: (Drop | undefined)[];
  tick: number; born: number; max: number; hp: number; guard: number;
  hit: number; angle: number; ended: boolean; x: number; z: number; face: number;
}

export class StoneArmour {
  // Only transitions need recording. Retain the state just before the replay window too.
  private history: State[][] = Array.from({ length: MAX_SEATS }, () => []);

  rewind(tick: number): void {
    for (const log of this.history) while (log.length && log[log.length - 1].tick > tick) log.pop();
  }

  afterStep(w: World): void {
    const tick = w.clock[0], s = w.seats, b = w.bodies;
    this.rewind(tick - 1);
    for (let i = 0; i < MAX_SEATS; i++) {
      const log = this.history[i];
      while (log.length > 1 && log[1].tick < tick - 1800) log.shift();
      const prev = log[log.length - 1];
      const worn = s.ward[i] === WARD.stone && s.active[i] && b.kind[i];
      const x = b.x[i], z = b.y[i], face = b.face[i] * tau, hp = s.wardHp[i];
      if (!worn) {
        if (prev && !prev.ended) log.push({ ...prev, tick, x, z, face, ended: true });
        continue;
      }
      const cast = !prev || prev.ended || hp > prev.hp || w.events.some(e =>
        e.kind === 'cast' && e.who === s.wardBy[i] && e.look === EL.shield && selfTarget(w, e.who) === i && specOf(w, e.who).shape === 'ward');
      if (cast) {
        // putWard stores every rune except Shield. A snapshot can already be damaged.
        const runes = s.wardEls.subarray(i * N_EL, (i + 1) * N_EL).reduce((sum, n) => sum + n, 0);
        const max = STRUCT.wardHp + STRUCT.wardHpPerRune * runes;
        log.push({ tick, x, z, face, born: tick, hp, max, drops: [], hit: -Infinity, angle: face, ended: false, guard: -1 });
        continue;
      }
      const blow = w.events.find(e => e.kind === 'hit' && e.who === i && (e.amount ?? 0) > 0 && !e.dot);
      if (!blow && hp === prev.hp) continue;
      // Melee hit notes omit src. Use the closest attacker for those.
      let src = blow?.src ?? -1;
      if (src < 0) {
        let best = Infinity;
        for (let j = MAX_SEATS; j < b.kind.length; j++) if (b.kind[j]) {
          const d = Math.hypot(b.x[j] - x, b.y[j] - z);
          if (d < best) { best = d; src = j; }
        }
      }
      const angle = src >= 0 ? Math.atan2(b.y[src] - z, b.x[src] - x) : face;
      const drops = prev.drops.slice();
      let guard = -1, best = -Infinity, delay = 0;
      for (let j = 0; j < remaining.length; j++) {
        const limit = prev.max * remaining[j] / remaining.length;
        if (prev.hp <= limit) continue;
        const alignment = Math.cos(angle - orbit((tick - prev.born) / 60, j));
        if (alignment > best) { best = alignment; guard = j; }
        if (hp <= limit) {
          drops[j] = { tick: tick + delay, x, z };
          delay += 3;
        }
      }
      // Let the intercept finish before the struck tablet falls.
      const struck = drops[guard];
      if (struck) struck.tick = Math.max(struck.tick, tick + 4);
      log.push({ ...prev, tick, hp, hit: tick, angle, drops, guard });
    }
  }

  draw(B: Batch, w: World, t: number, at: (i: number) => [number, number]): void {
    for (let i = 0; i < MAX_SEATS; i++) {
      const log = this.history[i], state = log[log.length - 1];
      if (!state) continue;
      if (state.ended) {
        const age = t - state.tick / 60;
        if (age >= 0 && age < 0.58) burst(B, state, age);
        continue;
      }
      if (w.seats.ward[i] !== WARD.stone) continue;
      const [x, z] = at(i), ground = B.ground(x, z), face = w.bodies.face[i] * tau;
      const down = w.bodies.down[i] || w.bodies.downed[i];
      const age = t - state.born / 60, hurt = sat(1 - state.hp / state.max);
      for (let j = 0; j < remaining.length; j++) {
        const drop = state.drops[j];
        const fall = drop ? Math.max(0, t - drop.tick / 60) : 0;
        if (fall >= 0.37 || (!drop && state.hp <= state.max * remaining[j] / remaining.length)) continue;
        const u = sat((age - j * 0.022) / 0.26);
        if (!u) continue;
        const rise = 1 - (1 - u) ** 3;
        const dt = t - state.hit / 60;
        const strike = j === state.guard && dt >= 0 ? sat(dt / 0.035) * sat((0.36 - dt) / 0.22) : 0;
        const flash = strike * sat((0.24 - dt) / 0.16);
        const base = orbit(age - fall, j);
        const diff = state.angle - base;
        const a = base + strike * Math.atan2(Math.sin(diff), Math.cos(diff));
        const tilt = (0.09 + 0.04 * Math.sin(age * 2 + j)) * (1 - strike);
        const recoil = 0.04 * strike * Math.sin(Math.PI * sat((dt - 0.035) / 0.14));
        const r = faceRadius - rise * (halfDepth + 0.54 * Math.sin(tilt)) - recoil;
        const h = (1.12 + 0.09 * Math.sin(age * 3 + j * 4) + flash * 0.07) * rise;
        const p: V3 = [x + r * Math.cos(a), ground + h, z + r * Math.sin(a)];
        if (drop && fall > 0) {
          const radius = r + fall * (2.1 + hash(j));
          p[0] = drop.x + radius * Math.cos(a);
          p[2] = drop.z + radius * Math.sin(a);
          p[1] = B.ground(drop.x, drop.z) + h + fall * (0.65 - 12 * fall);
        } else if (down) {
          p[0] -= h * 0.37 * Math.cos(face);
          p[2] -= h * 0.37 * Math.sin(face);
          p[1] = ground + 0.44 + h * 0.21;
        }
        const scale = rise * sat((0.37 - fall) * 8);
        const wear = sat(hurt * 3) * sat((hurt + remaining[j] / remaining.length - 0.45) / 0.55);
        slab(B, p, a, scale, tilt + fall * 8, wear, flash, sat(1 - fall * 6));
      }
    }
  }
}

const outline = [[-0.42, 0.62], [0.39, 0.62], [0.51, 0.51], [0.47, -0.48],
  [0.32, -0.62], [-0.36, -0.62], [-0.48, -0.52], [-0.52, 0.5]];
const peaks = [[-0.36, -0.16], [-0.2, 0.1], [-0.04, -0.16], [0.04, -0.16],
  [0.2, 0.1], [0.36, -0.16], [-0.36, -0.16], [-0.28, -0.16], [0, 0.27], [0.28, -0.16]];
const fracture = [[0.19, 0.55], [0.05, 0.32], [0.16, 0.23], [-0.18, -0.12], [-0.09, -0.25], [-0.31, -0.54]];

function slab(B: Batch, p: V3, a: number, scale: number, tilt: number, wear: number, flash: number, light: number): void {
  const dx = Math.cos(a), dz = Math.sin(a), buf = B.stoneBuf;
  const c = Math.cos(tilt), s = Math.sin(tilt);
  const point = (u: number, v: number, d: number): V3 => {
    const r = d * c - v * s;
    return [p[0] + scale * (dx * r - dz * u), p[1] + scale * (v * c + d * s), p[2] + scale * (dz * r + dx * u)];
  };
  const rock = mix(mul(slate, 1.1 - 0.28 * dx + 0.14 * dz), spark, flash * 0.4);
  const ring = (d: number, f: number) => outline.map(([u, v]) => point(u * f, v * f, d));
  const front = ring(halfDepth - 0.07, 1), back = ring(0.07 - halfDepth, 1);
  for (const side of [1, -1]) {
    const edge = side > 0 ? front : back, face = ring(side * halfDepth, 0.86);
    const centre = point(0, 0, side * halfDepth);
    for (let i = 0; i < edge.length; i++) {
      const n = (i + 1) % edge.length;
      const sun = 1.65 + outline[i][1] * 1.6 - outline[i][0] * 0.6;
      if (side > 0) B.quad(buf, front[i], front[n], back[n], back[i], mul(rock, sun * 0.66), 1);
      B.quad(buf, edge[i], edge[n], face[n], face[i], mul(rock, sun), 1, mul(rock, sun * 1.32), 1);
      B.tri(buf, centre, face[i], face[n], rock, 1, mul(rock, sun * 0.58), 1, mul(rock, sun * 0.58), 1);
    }
    // Stroke in the tablet plane so the engraving foreshortens with the face.
    function stroke(path: number[][], width: number, depth: number, colour: RGB, alpha: number) {
      for (let i = 1; i < path.length; i++) {
        const [x, y] = path[i - 1], [u, v] = path[i];
        const k = width / Math.hypot(u - x, v - y);
        const h = (v - y) * k, w = (x - u) * k, d = (halfDepth + depth) * side;
        B.quad(B.glowBuf, point(x + h, y + w, d), point(x - h, y - w, d), point(u - h, v - w, d), point(u + h, v + w, d), colour, alpha);
      }
    }
    if (light) {
      stroke(peaks, 0.055, 0.004, cleft, 1);
      stroke(peaks, 0.039 + flash * 0.025, 0.009, [3, 0.38, 0.01], light);
      stroke(peaks, 0.022 + flash * 0.022, 0.014, mix(spark, [5, 4, 2], flash), light);
    }
    if (wear) stroke(fracture, 0.042 * wear, 0.017, cleft, 1);
    if (flash) B.blob(B.glowBuf, ...point(0, 0, side * (halfDepth + 0.04)), 0.74 * scale, spark, flash * 0.7);
  }
}

function burst(B: Batch, s: State, age: number): void {
  const ground = B.ground(s.x, s.z);
  for (let j = 0; j < 26; j++) {
    const seed = s.tick + j * 17;
    const a = s.face + j * 2.4 + hash(seed) * 0.72, v = hash(seed + 1);
    const r = 0.56 + age * (1.6 + hash(seed + 2) * 5.3);
    const x = s.x + r * Math.cos(a), z = s.z + r * Math.sin(a);
    const h = 0.65 + hash(seed + 3) * 0.92 + age * (0.5 + 3.7 * v - 11 * age);
    const f = sat((0.55 - age) * 5) * sat(h * 2);
    if (f <= 0) continue;
    if (j < 9) slab(B, [x, ground + h, z], a + age * (8 + v * 9), f * 0.46, j + age * 7, 1, 0, 0);
    else B.ball(x, ground + h, z, (0.06 + v * 0.12) * f, mul(slate, 0.6 + v), true, [Math.cos(a), Math.sin(a)], 1.32, age * 14 + j);
    B.blob(B.glowBuf, x, ground + h, z, 0.38 * f, spark, sat(1 - age * 3));
  }
}
