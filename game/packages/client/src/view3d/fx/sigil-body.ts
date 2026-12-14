import { HasteEchoes } from './haste-echo';
import { BODY, DT, STRUCT, EL, N_EL, MAX_SEATS, hasted, type World } from '@wizard-sim/sim';
import { bodySigilKnobs as K } from './knobs3d';
import { hash, type V3 } from './math';
import type { Family } from './standins-notes';
import type { Pal, StandinFrame } from './standins';
import type { Batch, RGB } from './standins-batch';

const tau = Math.PI * 2,
  violet: RGB = [0.51, 0.31, 0.75],
  lilac: RGB = [1.45, 1.15, 1.9];
const polar = (x: number, h: number, z: number, r: number, a: number): V3 => [x + r * Math.cos(a), h, z + r * Math.sin(a)];

const walk = BODY.walkSpeed * STRUCT.hasteMult;
const tail = 36, smooth = 6, capacity = 180 + tail + smooth;

// Replay overwrites each predicted tick, including ticks without Haste.
// A path only reads back from the current clock, so future slots are inert.
export class HasteTrail {
  private readonly samples = new Float32Array(capacity * 2);
  private readonly positions = new Float32Array(capacity * 2).fill(NaN);

  // Use distance actually covered, including stops against walls.
  step(tick: number, x: number, z: number, active: boolean) {
    const j = (tick % capacity) * 2, prev = ((tick + capacity - 1) % capacity) * 2;
    const dx = x - this.positions[prev], dz = z - this.positions[prev + 1];
    this.positions[j] = active ? x : NaN;
    this.positions[j + 1] = active ? z : NaN;
    // Ignore discontinuities such as a blink or the first sample of a cast.
    const moving = active && Math.hypot(dx, dz) < 2 * walk * DT;
    this.record(tick, moving ? dx / DT : 0, moving ? dz / DT : 0);
  }

  motion(tick: number) {
    const j = (tick % capacity) * 2;
    return Math.max(0, Math.min(1, (Math.hypot(this.samples[j], this.samples[j + 1]) - 0.05) * 2));
  }

  record(tick: number, vx: number, vz: number) {
    const j = (tick % capacity) * 2;
    const scale = 1 / Math.max(walk, Math.hypot(vx, vz));
    this.samples[j] = vx * scale;
    this.samples[j + 1] = vz * scale;
  }

  path(tick: number) {
    let x = 0, z = 0;
    return Array.from({ length: tail + 1 }, (_, age) => {
      // Average vectors without renormalising. Opposing steps cancel
      // through a reversal, drawing the two sides in before they part.
      let dx = 0, dz = 0;
      for (let k = 0; k < smooth && age + k <= tick; k++) {
        const j = ((tick - age - k) % capacity) * 2;
        dx += this.samples[j] / smooth;
        dz += this.samples[j + 1] / smooth;
      }
      const point = { x, z, dx, dz };
      x -= dx * walk * DT;
      z -= dz * walk * DT;
      return point;
    });
  }
}

export class BodySigils {
  readonly echoes = new HasteEchoes();
  private readonly trails: HasteTrail[] = [];

  reset() { this.trails.length = 0; }

  afterStep(w: World) {
    const b = w.bodies;
    for (let i = 0; i < MAX_SEATS; i++) {
      const active = !!(w.seats.active[i] && b.kind[i] && hasted(w, i));
      if (active || this.trails[i]) {
        (this.trails[i] ??= new HasteTrail()).step(w.clock[0], b.x[i], b.y[i], active);
      }
    }
  }

  draw(
    w: World,
    B: Batch,
    t: number,
    at: (i: number) => [number, number],
    flags: Record<Family, boolean>,
    pal: (id: number) => Pal,
    wardMesh: StandinFrame['wardMesh'],
    lead: (a: Uint8Array, i: number) => number,
  ): void {
    this.echoes.begin();
    const s = w.seats,
      b = w.bodies;
    for (let i = 0; i < MAX_SEATS; i++) {
      if (!s.active[i] || !b.kind[i] || flags.aura || !s.aura[i]) continue;
      const [x, z] = at(i);
      const id = lead(s.auraEls, i) || EL.sigil; // Haste carries no element: Sigil's own colour
      const flicker = id === EL.arcane ? 0.68 + 0.32 * Math.sin(16 * t + 2 * Math.sin(29 * t)) : 1;
      const power = K.uKAura.v * flicker;
      if (hasted(w, i)) {
        const tick = w.clock[0], trail = this.trails[i];
        const motion = trail?.motion(tick) ?? 0;
        const path = motion ? trail.path(tick) : undefined;
        haste(B, x, z, path, t, power, motion);
        if (!path) continue;
        const source = wardMesh?.(i);
        if (!source) continue;
        // Leave a silhouette every ten ticks. Its age advances until it dissolves.
        for (let age = tick % 10; age < tail; age += 10) {
          const p = path[age], distance = Math.hypot(p.x, p.z);
          const strength = motion * power * Math.min(1, distance / 0.82) * (1 - age / tail) ** 1.4;
          this.echoes.draw(source, p.x, B.ground(x + p.x, z + p.z) - B.ground(x, z), p.z, strength);
        }
      } else {
        const elements: number[] = [EL.fire, EL.life, EL.cold, EL.ice, EL.water, EL.earth, EL.lightning]
          .filter(e => s.auraEls[i * N_EL + e - 1]);
        if (!elements.length) elements.push(id);
        const cycle = (s.aura[i] % 30) / 30;
        const reach = elements.find(e => e === EL.fire || e === EL.cold || e === EL.ice || e === EL.water || e === EL.lightning);
        if (reach) {
          const r = STRUCT.auraRadius, color = pal(reach).mid;
          const alpha = power * (0.27 + 0.09 * Math.cos(tau * cycle));
          B.ring(B.tintBuf, x, z, r - 0.25, r, color, 0, color, alpha * 0.55);
          B.circle(B.tintBuf, x, z, r, 0.042, color, alpha);
        }
        const heading = Math.hypot(b.vx[i], b.vy[i]) > 0.2 ? Math.atan2(b.vy[i], b.vx[i]) : tau * b.face[i];
        for (const e of elements) aura(B, x, z, t, power / Math.sqrt(elements.length), pal(e), e, cycle, heading);
      }
    }
  }
}

function aura(B: Batch, x: number, z: number, t: number, power: number, pal: Pal, id: number, cycle: number, heading: number) {
  const g = B.ground(x, z);
  const k = power * (0.94 + 0.06 * Math.cos(tau * cycle));
  B.ring(B.tintBuf, x, z, 0, 1.48, pal.deep, 0.78 * k, pal.mid, 0);
  B.blob(B.glowBuf, x, g + 0.4, z, 1.38, pal.mid, 0.42 * k);

  if (id === EL.earth) return tremor(B, x, z, t, k, pal, heading);
  if (id === EL.lightning) return; // Lightning draws the body arcs with the enemy bolts.
  if (id === EL.cold || id === EL.ice || id === EL.water) return vapour(B, x, g, z, t, k, pal, id !== EL.water);

  if (id === EL.fire) return flames(B, x, g, z, t, k);
  const hot: RGB = pal.light;
  for (let i = 0; i < 19; i++) {
    // Each emission grows from the hem, then its foot catches up to its tip.
    const phase = t * 0.77 * (0.72 + 0.56 * hash(i + 19)) + hash(i + 71);
    const f = phase % 1, seed = i + 97 * Math.floor(phase);
    const a = tau * (i + hash(seed)) / 19;
    const height = (0.94 + hash(seed + 47) * 1.58) * (1 - 0.54 * Math.max(0, Math.sin(a)));
    const foot = f ** 3, tip = 1.25 * (1 - (1 - f) ** 3) + 0.25 * f;
    const path = (v: number) => {
      const wave = Math.sin(7 * v - 7.3 * t + seed + 0.65 * Math.sin(11 * t + i));
      const radius = 0.38 + 0.42 * Math.sin(v * 2.5) + v * (0.21 + 0.17 * wave);
      return polar(x, g + 0.06 + v * height, z, radius, a + 0.36 * v + 0.23 * wave);
    };
    const fold = Array.from({ length: 14 }, (_, j) => path(foot + (tip - foot) * j / 13));
    const width = Math.sin(Math.PI * f) ** 0.6;
    const strength = k * Math.min(1, f * 6, (1 - f) * 6);
    B.ribbon(B.veilBuf, fold, 1.05 * width, pal.deep, 0.71 * strength, pal.mid, 0, 0.01);
    B.ribbon(B.veilBuf, fold, 0.64 * width, pal.mid, 0.86 * strength, pal.mid, 0, 0.02);
    B.ribbon(B.veilBuf, fold, 0.15 * width, hot, strength, pal.mid, 0.32 * strength, 0.002);
    const p = path(tip);
    const glint = k * Math.sin(Math.PI * f);
    if (id === EL.life) {
      B.blob(B.glowBuf, ...p, 0.16, pal.mid, 0.8 * glint);
      for (const [dx, dy] of [[0.15, 0], [0, 0.15]]) {
        const arm = (s: number): V3 => [p[0] + s * dx, p[1] + s * dy, p[2] - s * dy * 0.7];
        B.ribbon(B.veilBuf, [arm(-1), arm(1)], 0.101, hot, glint);
      }
    }
  }
}

function flames(B: Batch, x: number, g: number, z: number, t: number, k: number) {
  const red: RGB = [0.94, 0.032, 0.002], orange: RGB = [1.5, 0.24, 0.005], gold: RGB = [3, 1.36, 0.09];
  for (let i = 0; i < 17; i++) {
    const a = tau * i / 17, phase = t * (0.74 + hash(i) * 0.51) + hash(i + 19);
    const f = phase % 1, seed = i + 73 * Math.floor(phase);
    // The base stays lit. The tongue pinches back into it before the next rise.
    const envelope = Math.min(1, f * 5, (1 - f) * 3);
    const height = (0.42 + envelope * (0.79 + hash(seed) * 1.22)) *
      (1 - 0.65 * Math.max(0, Math.sin(a))) * (1 + 0.12 * Math.sin(15 * t + i));
    const width = 0.25 + 0.29 * envelope;
    const path = Array.from({ length: 13 }, (_, j) => {
      const u = j / 12;
      const curl = Math.sin(8 * u - 11 * t + i) + 0.37 * Math.sin(14 * u - 18 * t + i);
      return polar(x, g + 0.06 + height * u, z, 0.67 + 0.24 * Math.sin(Math.PI * u) + 0.1 * u * curl,
        a + u * (0.23 * curl + 0.17));
    });
    B.ribbon(B.tintBuf, path, width, red, k, red, 0.83 * k, 0);
    B.ribbon(B.glowBuf, path, width * 1.75, orange, 0.25 * k, red, 0, 0);
    B.ribbon(B.glowBuf, path.slice(0, 11), width * 0.75, orange, k, orange, k * 0.62, 0);
    B.ribbon(B.glowBuf, path.slice(0, 7), width * 0.41, gold, k, orange, k, 0);
    const ember = polar(x, g + 0.48 + f * (1.6 + hash(seed + 4)), z, 0.83 + 0.41 * f, a + 0.23 * Math.sin(i + f * 5));
    const light = k * Math.sin(Math.PI * f);
    B.blob(B.glowBuf, ...ember, 0.16, orange, light);
    B.blob(B.glowBuf, ...ember, 0.043, gold, light, 0.6);
  }
}

function tremor(B: Batch, x: number, z: number, t: number, k: number, pal: Pal, heading: number) {
  const dx = Math.cos(heading), dz = Math.sin(heading);
  // One jittered point per world cell. Only height and exposure depend on the wearer.
  const cell = 0.4;
  for (let u = Math.floor((x - 1.5) / cell); u <= Math.floor((x + 1.5) / cell); u++) {
    for (let v = Math.floor((z - 1.5) / cell); v <= Math.floor((z + 1.5) / cell); v++) {
      const i = u * 997 + v * 131;
      const px = cell * (u + 0.15 + 0.7 * hash(i)), pz = cell * (v + 0.15 + 0.7 * hash(i + 1));
      const r = Math.hypot(px - x, pz - z);
      const forward = (px - x) * dx + (pz - z) * dz;
      const side = Math.abs((pz - z) * dx - (px - x) * dz);
      const ridge = Math.max(0, 1 - Math.abs(forward + side * 0.85 - 1.42) * 2);
      const exposure = Math.min(1, (1.5 - r) * 4, (r - 0.4) * 4) * (0.36 + ridge);
      if (exposure <= 0) continue;
      const a = tau * hash(i + 2), floor = B.ground(px, pz);
      const phase = 3.8 * t - r * 0.79 + 0.14 * Math.sin(11 * t + i);
      const f = phase - Math.floor(phase);
      const lift = exposure * 4 * f * (1 - f) * (0.09 + 0.29 * hash(i + 37));
      const size = exposure * (0.06 + 0.12 * hash(i + 81));
      B.ring(B.tintBuf, px, pz, 0, size * 1.8, pal.deep, 0.85 * k, pal.deep, 0);
      B.ball(px, floor + size * 0.65 + lift, pz, size * k, i % 3 ? pal.mid : pal.deep, true,
        [Math.cos(a), Math.sin(a)], 1.38, i + lift * 2);
      const dust = (t * 1.92 + hash(i + 52)) % 1;
      B.blob(B.tintBuf, px, floor + 0.08 + 0.34 * dust, pz, 0.23 + 0.39 * dust,
        [0.85, 0.56, 0.27], exposure * k * 0.57 * Math.sin(Math.PI * dust));
    }
  }
  // Two banks of interlocking stone meet at the cutting edge.
  for (const sign of [-1, 1]) {
    const point = (u: number, back: number, h: number): V3 => {
      const f = 1.46 - 1.22 * u - back, side = sign * u * 1.43;
      const px = x + dx * f - dz * side, pz = z + dz * f + dx * side;
      return [px, B.ground(px, pz) + h, pz];
    };
    for (let j = 0; j < 7; j++) {
      const u = j / 7, v = (j + 1) / 7;
      const h = 0.58 + 0.18 * u + 0.07 * Math.sin(14 * t - j);
      const a = point(u, 0.16, h), b = point(v, 0.16, h);
      B.quad(B.tintBuf, point(u, 0, 0.04), point(v, 0, 0.04), b, a, pal.deep, k, pal.mid, k);
      B.quad(B.tintBuf, a, b, point(v, 0.4, h - 0.12), point(u, 0.4, h - 0.12), pal.light, k, pal.mid, k);
      B.ball(...point((u + v) / 2, 0.25, h * 0.48), 0.29 * k, j % 2 ? pal.mid : pal.deep, true,
        [dx, dz], 1.12, j);
    }
  }
}

function vapour(B: Batch, x: number, g: number, z: number, t: number, k: number, pal: Pal, frost: boolean) {
  const fog: RGB = frost ? [0.72, 0.92, 1] : [0.37, 0.82, 0.97];
  // Low banks of vapour spill out from the robe. Mist curls higher at the back.
  for (let i = 0; i < (frost ? 18 : 36); i++) {
    const phase = t * (0.36 + 0.32 * hash(i)) + hash(i + 80);
    const f = phase % 1, seed = i + Math.floor(phase) * 53;
    const a = i * 2.4 + hash(seed) + f * (frost ? 0.35 : 1.5);
    const lift = (0.42 + hash(seed + 37)) * (1 - 0.7 * Math.max(0, Math.sin(a)));
    const h = frost ? 0.18 : 0.14 + lift * Math.sin(f * Math.PI);
    const p = polar(x, g + h, z, 0.46 + 1.43 * f, a);
    const alpha = k * Math.sin(Math.PI * f);
    const size = 0.38 + 0.5 * f;
    B.blob(B.tintBuf, ...p, size, frost ? fog : pal.mid, 0.39 * alpha);
    B.blob(B.tintBuf, p[0], p[1] + 0.17, p[2], size * 0.92, fog, 0.46 * alpha);
    B.blob(B.glowBuf, ...p, size, fog, alpha * 0.13);
  }
  if (!frost) return waves(B, x, g, z, t, k, pal);

  // Diamond dust floats above the banks. Each flash has a short, sharp peak.
  for (let i = 0; i < 45; i++) {
    const phase = t * (0.66 + hash(i) * 0.65) + hash(i + 4);
    const f = phase % 1, seed = i + Math.floor(phase) * 71;
    const a = tau * hash(seed) + f * 0.31;
    const p = polar(x, g + 0.28 + hash(seed + 71) * 1.48 + 0.42 * f, z, 0.67 + hash(seed + 83) * 1.2, a);
    const flash = Math.sin(Math.PI * f) ** 6;
    const light = k * (0.3 * Math.sin(Math.PI * f) + flash);
    B.blob(B.glowBuf, ...p, 0.085 + 0.17 * flash, pal.mid, light);
    B.blob(B.glowBuf, ...p, 0.055, [2, 3, 4], light, 0.4);
    if (flash < 0.04) continue;
    const r = flash * (0.12 + 0.16 * hash(seed + 7));
    for (const sign of [-1, 1]) {
      for (const [dx, dy] of [[r * 0.72, 0], [0, r]]) {
        B.ribbon(B.glowBuf, [p, [p[0] + dx * sign, p[1] + dy * sign, p[2] - dy * sign]],
          0.061, [2, 3, 4], light, fog, light * 0.3, 0);
      }
    }
  }
}

function waves(B: Batch, x: number, g: number, z: number, t: number, k: number, pal: Pal) {
  // A raised lip rolls out through the vapour, breaking into foam along the crest.
  for (let i = 0; i < 3; i++) {
    const f = (t * 0.51 + i / 3) % 1;
    const alpha = k * Math.sin(Math.PI * f);
    const crest = (j: number): V3 => {
      const a = tau * j / 72;
      const swell = Math.sin(4 * a + 3 * t + i) + 0.45 * Math.sin(9 * a - 5 * t);
      return polar(x, g + 0.08 + (0.22 + 0.13 * swell) * alpha, z, 0.46 + 1.94 * f + 0.067 * swell, a);
    };
    const line = Array.from({ length: 73 }, (_, j) => crest(j));
    for (let j = 0; j < 72; j++) {
      const foot = (n: number) => polar(x, g + 0.035, z, 0.22 + 1.94 * f, tau * n / 72);
      B.quad(B.tintBuf, foot(j), foot(j + 1), line[j + 1], line[j], pal.deep, 0, pal.mid, alpha * 0.84);
      if (line[j][1] > g + 0.31) B.blob(B.glowBuf, ...line[j], 0.04 + 0.085 * hash(j), pal.light, alpha);
    }
    B.ribbon(B.tintBuf, line, 0.105, pal.deep, alpha * 0.65);
    B.ribbon(B.glowBuf, line, 0.045, [0.61, 1, 1], alpha);
  }
}

function haste(B: Batch, x: number, z: number, path: ReturnType<HasteTrail['path']> | undefined, t: number, k: number, motion: number) {
  const g = B.ground(x, z);
  const pulse = 0.85 + 0.15 * Math.sin(t * 13);
  B.blob(B.glowBuf, x, g + 0.28, z, 0.78, violet, 0.46 * pulse * k);
  if (!path) return;
  k *= motion;

  // Smear the hem, shoulders and brim at different lengths.
  for (let i = 0; i < 6; i++) {
    const band = i % 3;
    const side = i % 2 ? -1 : 1;
    const h = [0.23, 1.07, 1.91][band] + 0.4 * (hash(i + 8) - 0.5);
    const out = side * (0.23 + 0.32 * hash(i + 72));
    const length = (33 - band * 6) * (0.78 + 0.22 * hash(i + 13) + 0.06 * Math.sin(t * 9 + i));
    const p = (u: number): V3 => {
      const age = Math.min(tail - 1, 1 + length * u), j = Math.floor(age), f = age - j;
      const a = path[j], b = path[j + 1];
      const r = out * (1 + 0.18 * u);
      return [
        x + (a.x - r * a.dz) * (1 - f) + (b.x - r * b.dz) * f,
        g + h + u * (0.09 * Math.sin(9 * t + i - 5 * u) - 0.1 * band),
        z + (a.z + r * a.dx) * (1 - f) + (b.z + r * b.dx) * f,
      ];
    };
    const line = Array.from({ length: 13 }, (_, j) => p(j / 12));
    B.ribbon(B.tintBuf, line, 0.24, violet, 0.07 * k, violet, 0, 0.01);
    B.ribbon(B.veilBuf, line, 0.54, violet, 0.18 * k * pulse, violet, 0, 0.03);
    const f = (t * 2.55 + hash(i + 31)) % 1;
    const glint = 0.67 * k * Math.sin(f * Math.PI);
    B.blob(B.glowBuf, ...p(f), 0.047, lilac, glint);
    B.ribbon(B.glowBuf, [p(f), p(Math.min(1, f + 0.29))], 0.061, lilac, glint, violet, 0, 0.006);
  }
}
