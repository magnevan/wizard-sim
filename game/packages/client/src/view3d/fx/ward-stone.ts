/** Stone armour. The wall's textured facets on the shoulders and flanks, with open
 * joints for the robe. A blow lifts successive plates away from the impact. */
import { EL, MAX_SEATS, N_EL, STRUCT, WARD, selfTarget, specOf, type World } from '@wizard-sim/sim';
import type { Batch, RGB } from './standins-batch';
import { hash, type V3 } from './math';

const tau = 2 * Math.PI;
const sat = (x: number) => Math.min(1, Math.max(0, x));
const mul = (c: RGB, f: number): RGB => [c[0] * f, c[1] * f, c[2] * f];
const mix = (a: RGB, b: RGB, f: number): V3 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const slate: RGB = [0.21, 0.135, 0.095], cleft: RGB = [0.018, 0.009, 0.014], spark: RGB = [3, 1.65, 0.52];
const steam = -1;
const colours: Record<number, RGB> = {
  [EL.fire]: [3, 0.29, 0.018], [EL.water]: [0.04, 0.53, 1.65], [EL.cold]: [0.46, 1.3, 1.9],
  [EL.ice]: [0.12, 0.91, 1.8], [EL.life]: [0.42, 1.45, 0.08],
  [EL.arcane]: [2, 0.085, 0.55], [steam]: [1.45, 1.25, 1.12],
};

function coats(s: World['seats'], i: number): number[] {
  const counts = s.wardEls.slice(i * N_EL, (i + 1) * N_EL);
  const ids = Object.keys(colours).map(Number).filter(id => id > 0 && counts[id - 1]);
  if (ids.includes(EL.fire) && ids.includes(EL.water)) {
    return [steam, ...ids.filter(id => id !== EL.fire && id !== EL.water)];
  }
  return ids.sort((a, b) => counts[b - 1] - counts[a - 1]);
}

interface State {
  tick: number; born: number; max: number; hp: number; coats: number[];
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
        log.push({ tick, x, z, face, born: tick, hp, max, hit: -Infinity, angle: face, ended: false, coats: coats(s, i) });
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
      log.push({ ...prev, tick, hp, hit: tick, angle });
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
      for (let j = 0; j < 12; j++) {
        const shoulder = j < 6, k = j % 6, side = k < 3 ? 1 : -1;
        const middle = k % 3 === 1;
        const a = face + side * (Math.PI / 2 + (k % 3 - 1) * (shoulder ? 0.89 : 0.8));
        const u = sat((age - (shoulder ? 0.08 : 0) - 0.02 * (k % 3)) / 0.21);
        if (!u) continue;
        const rise = 1 - (1 - u) ** 3 + 0.13 * Math.sin(u * Math.PI);
        const delay = 0.085 * (1 - Math.cos(a - state.angle)) + (shoulder ? 0 : 0.04);
        const dt = t - state.hit / 60 - delay;
        const flash = dt < 0 ? 0 : sat(1 - dt / 0.17) ** 2;
        const r = (shoulder ? middle ? 0.76 : 0.59 : 0.64) + flash * 0.14 + (1 - rise) * 0.45;
        const h = (shoulder ? middle ? 1.57 : 1.4 : middle ? 0.86 : 0.75) * rise;
        const p: V3 = [x + r * Math.cos(a), ground + h, z + r * Math.sin(a)];
        if (down) {
          p[0] -= h * 0.37 * Math.cos(face);
          p[2] -= h * 0.37 * Math.sin(face);
          p[1] = ground + 0.44 + h * 0.21;
        }
        const id = state.coats[j % 4 === 0 ? 1 : j % 5 === 0 ? 2 : 0] ?? state.coats[0];
        const scale = rise * (middle && shoulder ? 1.18 : 0.88) * (1 - hurt * 0.12);
        plate(B, p, a, scale, j, hurt, flash, id, t);
      }
    }
  }
}

function plate(B: Batch, p: V3, a: number, scale: number, j: number, hurt: number, flash: number, id: number, t: number): void {
  const dx = Math.cos(a), dz = Math.sin(a), buf = B.stoneBuf;
  const point = (u: number, v: number, d: number): V3 =>
    [p[0] + scale * (dx * d - dz * u), p[1] + scale * v, p[2] + scale * (dz * d + dx * u)];
  const rock = mul(slate, 0.92 - 0.26 * dx + 0.12 * dz + 0.11 * Math.sin(j * 41));
  const c = colours[id], pulse = 0.5 + 0.5 * Math.sin(t * 4 - j * 2);
  const face = mix(c ? mix(rock, c, 0.095 + pulse * 0.065) : rock, spark, flash);
  const ridge = mix(mul(face, 1.85), c ?? spark, c ? 0.62 : flash);
  const lip = [point(-0.36, 0.17, 0.09), point(-0.06, 0.21, 0.22), point(0.34, 0.12, 0.11)];
  const foot = [point(-0.25, -0.21, 0), point(0.06, -0.38, 0.1), point(0.28, -0.25, 0)];
  const top = point(0.04, 0.31 + 0.05 * Math.sin(j * 13), -0.16), back = point(0, -0.18, -0.29);
  const split = sat(hurt * 2 - (j % 3) * 0.25);
  const cut = lip.map((v, i) => mix(v, foot[i], 0.48 + 0.19 * Math.sin(i * 4 + j)));
  for (let i = 0; i < 2; i++) {
    const n = i + 1, shade = i ? 0.68 : 1;
    B.tri(buf, lip[i], lip[n], top, ridge, 1, ridge, 1, mul(face, 1.4), 1);
    B.quad(buf, lip[i], lip[n], cut[n], cut[i], mul(face, shade), 1, mul(face, shade * 0.7), 1);
    const low = (k: number) => mix(cut[k], foot[k], split * 0.44);
    B.quad(buf, cut[i], cut[n], low(n), low(i), cleft, 1);
    B.quad(buf, low(i), low(n), foot[n], foot[i], mul(face, shade * (1 + split)), 1, cleft, 1);
    B.tri(buf, foot[i], foot[n], back, cleft, 1);
  }
  for (const i of [0, 2]) B.quad(buf, lip[i], top, back, foot[i], mul(face, 0.66), 1, cleft, 1);
  // Branch up over the sunlit bevel, where the game camera sees the fracture.
  if (split > 0) {
    const crack = [cut[1], mix(lip[1], cut[0], 0.32), mix(lip[1], lip[0], 0.2), mix(top, lip[0], 0.37)];
    for (const v of crack) { v[0] += dx * 0.026; v[1] += 0.025; v[2] += dz * 0.026; }
    B.ribbon(B.glowBuf, crack, 0.112 * split, cleft, 1, cleft, 1, 0.028 * split);
  }
  if (c || flash) {
    const light = flash ? spark : c;
    B.blob(B.glowBuf, ...lip[1], 0.44 * scale, light, flash || 0.28);
    if (c) coat(B, lip[1], id, c, t, j, scale);
  }
}

function coat(B: Batch, p: V3, id: number, c: RGB, t: number, j: number, scale: number): void {
  const f = (t * (id === EL.fire ? 2.1 : 1.1) + j * 0.618) % 1;
  const fall = id === EL.water || id === EL.cold || id === EL.ice;
  const tip: V3 = [p[0] + 0.13 * Math.sin(7 * t + j), p[1] + (fall ? -1 : 1) * f * 0.72 * scale, p[2] + f * 0.14];
  const fade = Math.sin(f * Math.PI);
  if (id === EL.fire) {
    const h = scale * (0.42 + 0.15 * Math.sin(t * 13 + j) + 0.09 * Math.cos(t * 21 - j));
    const sway = Math.sin(t * 8 + j);
    const curl: V3 = [p[0] + 0.09 * sway, p[1] + h * 0.5, p[2] + 0.04];
    B.ribbon(B.glowBuf, [p, curl, [p[0] - sway * 0.12, p[1] + h, p[2]]], 0.19 * scale, [3, 1, 0.06], 0.98, c, 0.35, 0.003);
  } else if (id === EL.ice) {
    const base: V3 = [p[0], p[1] - 0.48 * scale, p[2] + 0.12];
    B.tri(B.glowBuf, p, [p[0] + 0.17 * scale, p[1], p[2]], base, [1, 2, 3], 1, c, 0.83, c, 0.56);
  } else if (id === EL.life) {
    const w = 0.14 * scale * fade;
    B.tri(B.glowBuf, tip, [tip[0] + w, tip[1] + w, tip[2]], [tip[0] - w * 0.7, tip[1] + w * 1.7, tip[2]], c, fade);
  } else if (id === EL.arcane) {
    const v = 0.15 * scale, ink: RGB = [3, 0.65, 1.35];
    const left: V3 = [p[0] - v, p[1] - v, p[2] + 0.04];
    const right: V3 = [p[0] + v, p[1] - v, p[2] + 0.04];
    B.ribbon(B.glowBuf, [left, p, right], 0.046 * scale, ink, fade);
  } else if (id === EL.water) {
    B.ribbon(B.glowBuf, [p, mix(p, tip, 0.5), tip], 0.14 * scale, c, fade, c, fade, 0.01);
  }
  B.blob(B.glowBuf, ...tip, (id === steam ? 0.36 : id === EL.cold ? 0.21 : 0.09) * scale, c, fade * (id === steam ? 0.42 : 0.96));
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
    const c = colours[s.coats[0]] ?? spark;
    if (j < 9) plate(B, [x, ground + h, z], a + age * (8 + v * 9), f * 0.76, j, 1, 0, 0, age);
    else B.ball(x, ground + h, z, (0.06 + v * 0.12) * f, mul(slate, 0.6 + v), true, [Math.cos(a), Math.sin(a)], 1.32, age * 14 + j);
    B.blob(B.glowBuf, x, ground + h, z, 0.38 * f, c, sat(1 - age * 3));
  }
}
