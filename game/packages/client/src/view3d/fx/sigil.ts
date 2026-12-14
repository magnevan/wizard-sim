import { SOCKET } from './turret';
import { DEVICE, EL, EV, MAX_DEVICES, N_EL, STRUCT, T, glyphRadiusOf, type World } from '@wizard-sim/sim';
import { sigilKnobs as K } from './knobs3d';
import { hash, type V3 } from './math';
import type { Batch, RGB } from './standins-batch';
import type { Pal } from './standins';

const tau = 2 * Math.PI;
const violet: RGB = [0.66, 0, 1],
  lilac: RGB = [2.3, 1.1, 3.5],
  ink: RGB = [0.09, 0.003, 0.17];
const sat = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => sat(v) ** 2 * (3 - 2 * sat(v));
const lit = (c: RGB, k = 1): RGB => {
  const l = k * K.uKBrightness.v;
  return [c[0] * l, c[1] * l, c[2] * l];
};

function glyphRunes(w: World, k: number): number {
  let count = 0;
  for (let i = 0; i < N_EL; i++) if (i !== EL.sigil - 1) count += w.devices.els[k * N_EL + i];
  return count;
}

export function glyphProgress(w: World, k: number, runes = glyphRunes(w, k)): number {
  const v = w.devices;
  const duration = v.charges[k] < runes ? STRUCT.glyphRearm : STRUCT.glyphArm;
  return sat(1 - v.timer[k] / T(duration));
}

interface Device {
  runes: number;
  snared?: number;
  slot: number;
  born: number;
  type: number;
  x: number;
  y: number;
  x2: number;
  y2: number;
  palette: Pal;
  end: number;
  triggered: boolean;
  radius: number;
}

/** The sim clears the slot on the firing step. Keep the geometry across that edge,
 * including when another device immediately takes the same slot. */
export class Sigil {
  private records: Device[] = [];

  rewind(tick: number): void {
    this.records = this.records.filter((d) => d.born < tick);
    for (const d of this.records)
      if (d.end > tick) {
        d.end = Infinity;
        d.triggered = false;
        d.snared = undefined;
      }
  }

  afterStep(w: World, palette: (id: number) => Pal, steam: Pal): void {
    const tick = w.clock[0],
      v = w.devices;
    for (const d of this.records) {
      const k = d.slot;
      if (d.end !== Infinity || (v.type[k] === d.type && v.born[k] === d.born)) continue;
      d.end = tick;
      d.triggered =
        d.type !== DEVICE.turret && w.events.some((e) => e.kind === 'burst' && e.ev !== EV.dismiss && e.x === d.x && e.y === d.y);
      if (d.triggered && !d.runes) {
        // Javelin pins share the root timer. Match only the body held by this trap.
        const b = w.bodies;
        for (let i = 0; i < b.kind.length; i++) {
          if (!b.kind[i] || b.root[i] < T(STRUCT.snareTime) - 1) continue;
          const dx = d.x2 - d.x,
            dy = d.y2 - d.y;
          const u = d.type === DEVICE.lineglyph ? sat(((b.x[i] - d.x) * dx + (b.y[i] - d.y) * dy) / (dx * dx + dy * dy || 1)) : 0;
          if (Math.hypot(b.x[i] - d.x - u * dx, b.y[i] - d.y - u * dy) <= d.radius + b.r[i]) {
            d.snared = i;
            break;
          }
        }
      }
    }
    for (let k = 0; k < MAX_DEVICES; ++k) {
      const type = v.type[k];
      if (type !== DEVICE.turret && type !== DEVICE.glyph && type !== DEVICE.lineglyph) continue;
      if (this.records.some((d) => d.slot === k && d.end === Infinity)) continue;
      const has = (id: number) => v.els[k * N_EL + id - 1];
      this.records.push({
        slot: k,
        type,
        runes: glyphRunes(w, k),
        born: v.born[k],
        x: v.x[k],
        y: v.y[k],
        x2: v.x2[k],
        y2: v.y2[k],
        palette: has(EL.water) && has(EL.fire) ? steam : palette(v.look[k] || EL.sigil),
        end: Infinity,
        triggered: false,
        radius: glyphRadiusOf(w, v.owner[k]),
      });
    }
    if (!(tick % 60)) this.records = this.records.filter((d) => d.end > tick - 180);
  }

  draw(w: World, B: Batch, time: number, at: (i: number) => [number, number]): void {
    const rows = new Map<string, number>();
    for (const d of this.records) {
      const spent = Math.max(0, time - d.end / 60);
      const i = d.snared;
      if (i !== undefined && spent < STRUCT.snareTime && w.bodies.kind[i] && w.bodies.root[i]) {
        const remaining = w.bodies.root[i] / 60;
        new Chalk(B, ease(remaining / 0.32), 0).bind(...at(i), w.bodies.r[i], spent);
      }
      if (spent > 0.86) continue;
      const age = Math.min(time, d.end / 60) - d.born / 60;
      const turret = d.type === DEVICE.turret,
        line = d.type === DEVICE.lineglyph;
      const live = d.end === Infinity;
      const radius = turret ? 0.86 : live ? glyphRadiusOf(w, w.devices.owner[d.slot]) : d.radius;
      const draw = turret ? sat(age / 0.23) : live ? glyphProgress(w, d.slot, d.runes) : sat(age / STRUCT.glyphArm);
      const rearming = live && !turret && w.devices.charges[d.slot] < d.runes && draw < 1;
      const since = rearming ? draw * STRUCT.glyphRearm : d.triggered ? spent : Infinity;
      const spring = since < 0.31 ? Math.sin((Math.PI * since) / 0.31) : 0;
      const fade = 1 - ease((spent - (turret ? 0.21 : 0.08)) / 0.24);
      const pulse = 0.78 + 0.22 * Math.sin(time * 5);
      const chalk = new Chalk(B, rearming ? 0.48 + 0.52 * draw : fade, spring);
      if (live && !turret && d.runes) {
        const rim = new Chalk(B, rearming ? 0.8 : ease(draw * 3), 0);
        // Repeated casts can share a centre. Give each live device its own row.
        const x = line ? (d.x + d.x2) / 2 : d.x;
        const y = line ? (d.y + d.y2) / 2 : d.y;
        const key = `${x},${y}`;
        const row = rows.get(key) ?? 0;
        rows.set(key, row + 1);
        rim.charges(d, line ? 0.51 : radius, w.devices.charges[d.slot], x, y + row * 0.28);
      }
      if (fade) {
        if (line) chalk.chord(d, draw, pulse);
        else if (turret) chalk.plinth(d, radius, draw);
        else chalk.diagram(d, radius, draw, pulse);
        if (turret) chalk.obelisk(d, ease((age - 0.19) / 0.21) * (1 - ease(spent / 0.3)), time, live ? w.devices.chan[d.slot] : 0);
      }
      if (spent || since < 0.86) chalk.dust(d, radius, spent || since, line);
    }
  }
}

class Chalk {
  constructor(
    private B: Batch,
    private fade: number,
    private spring: number,
  ) {}

  floor(x: number, y: number): V3 {
    return [x, this.B.gy(x, y) + this.spring * 0.37, y];
  }

  stroke(path: V3[], width = 0.028, strength = 1, color = lilac): void {
    const B = this.B,
      a = strength * this.fade,
      w = width * K.uKWidth.v;
    B.filament(path, w * 0.69, a, lit(color, 1 + this.spring));
  }

  node(p: V3, size: number, color = lilac, strength = 1): void {
    const B = this.B,
      a = this.fade * strength;
    B.blob(B.glowBuf, ...p, size * 3.6, lit(violet), 0.55 * a);
    B.blob(B.glowBuf, ...p, size * 0.73, lit(color, 2), a, 0.26);
  }

  rune(at: (u: number, v: number) => V3, i: number, power: number): void {
    if (i % 2 === 0) {
      this.stroke([at(0, 1), at(1, 0), at(0, -1), at(-1, 0), at(0, 1)], 0.027, power);
    } else {
      this.stroke([at(-1, 0.72), at(0, 0), at(1, 0.72)], 0.027, power);
      this.stroke([at(0, 1), at(0, -1)], 0.027, power);
      this.stroke([at(-0.85, -0.55), at(0.85, -0.55)], 0.027, power);
    }
  }

  core(p: V3, r: number, pal: Pal, pulse: number): void {
    const B = this.B;
    B.blob(B.glowBuf, ...p, r * 2.8, lit(pal.mid, 1.45), this.fade * pulse * 0.79);
    B.blob(B.glowBuf, ...p, r, lit(pal.mid, 2.1), this.fade, 0.93);
    B.blob(B.glowBuf, ...p, r * 0.725, lit(pal.light, 2 * pulse), this.fade);
  }

  // A billboard centred on the floor loses its lower half to depth testing.
  // Keep the glow in the chalk plane until the trap springs up.
  trapCore(p: V3, r: number, pal: Pal, pulse: number): void {
    if (this.spring) return this.core(p, r, pal, pulse);
    const B = this.B;
    B.ring(B.glowBuf, p[0], p[2], 0, 2.45 * r, lit(pal.mid, 2), 0.91 * this.fade, pal.mid, 0);
    for (let i = 0; i < 12; i++) {
      const edge = (j: number) => this.floor(p[0] + r * Math.cos((j * tau) / 12), p[2] + r * Math.sin((j * tau) / 12));
      B.tri(B.glowBuf, p, edge(i), edge(i + 1), lit(pal.light, 3 * pulse), this.fade, pal.mid, this.fade, pal.deep, this.fade);
    }
    B.blob(B.glowBuf, ...p, 0.39 * r, lit(pal.light, 3), this.fade);
  }

  circle(x: number, y: number, r: number, f: number, width: number): void {
    if (f <= 0) return;
    const pts: V3[] = [];
    for (let i = 0; i <= Math.ceil(f * 48); i++) {
      const a = tau * Math.min(f, i / 48);
      pts.push(this.floor(x + r * Math.sin(a), y - r * Math.cos(a)));
    }
    this.stroke(pts, width);
    if (f < 1) this.node(pts[pts.length - 1], 0.105);
  }

  bind(x: number, y: number, size: number, age: number): void {
    const h = this.B.ground(x, y) + 0.07,
      snap = ease(age / 0.21);
    const r = size + 0.64,
      waist = size + 0.09;
    const at = (a: number, radius: number, lift = 0): V3 => [x + radius * Math.cos(a), h + lift, y + radius * Math.sin(a)];
    this.circle(x, y, r, 1, 0.036);
    this.circle(x, y, r * 0.86, 1, 0.018);
    for (let j = 0; j < 6; j++) {
      const a = (j * tau) / 6,
        anchor = at(a, r);
      const knot = at(a + 0.43, r + (waist - r) * snap, 0.73 * snap);
      this.stroke([anchor, at(a + tau / 3, r)], 0.021);
      this.stroke([anchor, knot, at(a + tau / 6, r)], 0.043);
      this.stroke([knot, at(a + 0.43 + tau / 6, r + (waist - r) * snap, 0.73 * snap)], 0.035);
      this.node(anchor, 0.064);
      this.node(knot, 0.058);
      this.diamond((u, v) => at(a + u / r, r + v), 0.143);
      const f = (age * 1.44 + j / 6) % 1;
      this.node(at(a + 0.43 * f, r + (waist - r) * f, 0.73 * f * snap), 0.046, lilac, Math.sin(f * Math.PI));
    }
  }

  charges(d: Device, r: number, count: number, x: number, y: number): void {
    const B = this.B;
    for (let i = 0; i < count; i++) {
      const a = (i - (count - 1) / 2) * (d.type === DEVICE.lineglyph ? 0.41 : 0.29);
      const px = x + (r + 0.21) * Math.sin(a),
        py = y + (r + 0.21) * Math.cos(a);
      const at = (u: number, v: number): V3 => [px + u * 0.48, B.gy(px, py) + 0.07 + v * 0.3, py - v * 0.38];
      const edge = [at(0, 0.205), at(0.181, 0), at(0, -0.205), at(-0.181, 0)];
      this.stroke([this.floor(x + r * Math.sin(a), y + r * Math.cos(a)), at(0, 0.18)], 0.014);
      for (let j = 0; j < 4; j++) {
        B.tri(B.tintBuf, at(0, 0), edge[j], edge[(j + 1) % 4], ink, this.fade);
        B.tri(
          B.glowBuf,
          at(0, 0),
          edge[j],
          edge[(j + 1) % 4],
          lit(d.palette.light, 2),
          this.fade,
          d.palette.mid,
          this.fade,
          d.palette.deep,
          this.fade,
        );
      }
      this.stroke([...edge, edge[0]], 0.016);
      B.blob(B.glowBuf, ...at(0, 0), 0.036, lit(d.palette.light, 3), this.fade);
    }
  }

  inlay(d: Device, path: V3[], power: number): void {
    const B = this.B;
    B.ribbon(B.veilBuf, path, 0.25, d.palette.deep, this.fade * power);
    B.ribbon(B.glowBuf, path, 0.036, lit(d.palette.mid, 1.6), this.fade * power);
  }

  diagram(d: Device, r: number, draw: number, pulse: number): void {
    const { x, y } = d,
      B = this.B;
    const at = (a: number, f = 1) => this.floor(x + r * f * Math.sin(a), y - r * f * Math.cos(a));
    B.ring(B.tintBuf, x, y, 0, r * 1.49, d.runes ? d.palette.mid : violet, 0.41 * this.fade * draw, violet, 0);
    this.circle(x, y, r, sat(draw * 1.6), 0.039);
    this.circle(x, y, r * 0.69, sat((draw - 0.28) * 1.6), 0.017);
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8,
        p = at(a);
      const f = ease((draw - 0.24 - i * 0.042) / 0.45);
      if (!f) continue;
      for (const step of [1, 3]) {
        const q = at(a + (step * tau) / 8);
        const path = [p, this.floor(p[0] + (q[0] - p[0]) * f, p[2] + (q[2] - p[2]) * f)];
        if (step === 3 && d.runes) this.inlay(d, path, f);
        else this.stroke(path, step === 1 ? 0.019 : 0.023, f);
      }
      this.node(p, 0.064, lilac, f);
      this.stroke([p, at(a, 1.19)], 0.021, f);
      if (draw === 1) {
        const top: V3 = [p[0], p[1] + 0.22 + 0.16 * pulse, p[2]];
        B.filament([p, top], 0.017, this.fade, lilac, 0, 0.004);
      }
    }
    this.circle(x, y, r * 0.265, sat((draw - 0.75) * 4), 0.028);
    if (this.spring) this.flash(x, y, r);
    if (draw === 1) {
      if (d.runes) this.trapCore(this.floor(x, y), 0.145 + 0.025 * pulse, d.palette, pulse);
      else this.node(this.floor(x, y), 0.148);
    }
  }

  flash(x: number, y: number, radius: number): void {
    const B = this.B,
      s = this.spring,
      p = this.floor(x, y);
    this.circle(x, y, radius * (1 + 0.51 * s), 1, 0.085 * s);
    for (let i = 0; i < 9; ++i) {
      const a = (tau * i) / 9;
      const end: V3 = [x + 0.65 * s * Math.cos(a), p[1] + s * (1 + hash(i)), y + 0.65 * s * Math.sin(a)];
      B.ribbon(B.glowBuf, [p, end], 0.077, lit(lilac, 2), s, violet, 0, 0.012);
    }
    const top: V3 = [x, p[1] + 3.1 * s, y];
    B.ribbon(B.glowBuf, [p, top], 0.42, lit(violet), 0.65 * s, lilac, 0, 0.03);
    B.ribbon(B.glowBuf, [p, top], 0.14, lit(lilac, 3), s, lilac, 0, 0.018);
    this.node(p, 0.25 * s);
  }

  diamond(at: (u: number, v: number) => V3, size: number): void {
    this.stroke([at(0, size), at(size, 0), at(0, -size), at(-size, 0), at(0, size)], 0.035);
    this.node(at(0, 0), 0.067);
  }

  plinth(d: Device, r: number, draw: number): void {
    const { x, y } = d;
    this.circle(x, y, r, sat(draw * 1.6), 0.035);
    this.circle(x, y, r * 0.68, sat(draw * 1.32), 0.027);
    this.B.ring(this.B.tintBuf, x, y, 0, r * 1.42, violet, 0.42 * this.fade * draw, violet, 0);
    const at = (i: number, u = 0, v = 0) => this.floor(x + r * Math.sin((i * tau) / 4) + u, y - r * Math.cos((i * tau) / 4) + v);
    for (let i = 0; i < 4; ++i) {
      const f = sat(draw * 6 - 2 - i);
      if (!f) break;
      const a = at(i),
        b = at(i + 1);
      this.stroke([a, this.floor(a[0] + (b[0] - a[0]) * f, a[2] + (b[2] - a[2]) * f)], 0.029);
      this.diamond((u, v) => at(i, u, v), 0.135);
    }
    this.node(this.floor(x, y), 0.074, lilac, draw);
  }

  chord(d: Device, draw: number, pulse: number): void {
    const dx = d.x2 - d.x,
      dy = d.y2 - d.y,
      len = Math.hypot(dx, dy) || 1;
    const at = (f: number, offset = 0) => this.floor(d.x + dx * f - (dy / len) * offset, d.y + dy * f + (dx / len) * offset);
    const n = Math.max(2, Math.round(len / 0.94));
    for (const side of [-1, 0, 1]) {
      const path: V3[] = [];
      for (let i = 0; i <= Math.ceil(draw * n * 2); ++i) {
        const f = Math.min(draw, i / (2 * n));
        path.push(at(f, side * (0.47 + this.spring * 0.23) * sat(Math.min(f, 1 - f) * n * 2)));
      }
      if (!side && d.runes) this.inlay(d, path, 1);
      else this.stroke(path, side ? 0.032 : 0.048);
    }
    for (let i = 0; i <= n * draw; ++i) {
      const f = i / n;
      this.node(at(f), 0.085);
      if (i + 1 <= n * draw)
        for (const side of [-1, 1]) {
          const joint = at(f + 0.5 / n, side * 0.47);
          const path = [at(f), joint, at(f + 1 / n)];
          if (d.runes) this.inlay(d, path, .85);
          else this.stroke(path, 0.016, 0.85);
          this.node(joint, 0.054);
        }
      if (!i || i === n) this.diamond((u, v) => at(f + u / len, v), 0.255);
      if (i + 0.65 <= draw * n)
        for (const side of [-1, 1])
          this.rune((u, v) => at(f + 0.5 / n + (u * 0.13) / len, side * (0.25 + v * 0.147)), i + (side > 0 ? 1 : 0), 1);
    }
    if (draw < 1) this.node(at(draw), 0.13);
    else if (d.runes) this.trapCore(at(0.5), 0.19 + 0.053 * pulse, d.palette, pulse);
    if (this.spring) for (const f of [0, 0.5, 1]) this.flash(at(f)[0], at(f)[2], 0.48);
  }

  obelisk(d: Device, rise: number, t: number, channel: number): void {
    if (!rise) return;
    const B = this.B,
      g = B.ground(d.x, d.y);
    const turn = 0.32 + 0.24 * Math.sin(t * 1.1),
      c = Math.cos(turn),
      s = Math.sin(turn);
    const bob = 0.043 * Math.sin(2.7 * t);
    const point = (u: number, v: number, z = 0): V3 => [
      d.x + 1.61 * (c * u - s * z),
      g + 0.05 + rise * (SOCKET - 0.05 + bob + 1.27 * v),
      d.y + 1.61 * (s * u + c * z),
    ];
    // A bevelled hexagonal section. The inner end of each face follows
    // the diamond opening. Keep a clear sightline to the emitter through it.
    const section = [
      [-0.15, 0.09],
      [0.15, 0.09],
      [0.225, 0],
      [0.15, -0.09],
      [-0.15, -0.09],
      [-0.225, 0],
    ];
    const shades: RGB[] = [[0.045, 0.001, 0.094], [0.16, 0.004, 0.34], ink, ink, ink, [0.35, 0.015, 0.71]];
    for (const sign of [1, -1]) {
      const tip = point(0, sign > 0 ? 1.19 : -1.16);
      const shoulder = sign > 0 ? 0.84 : 0.74;
      const rim = section.map(([u, z]) => point(u, sign * shoulder, z));
      const base = section.map(([u, z]) => point(u * 1.16, sign * (0.39 - Math.abs(u) * 1.21), z));
      for (let i = 0; i < section.length; i++) {
        const j = (i + 1) % section.length;
        if (rise > 0.04) {
          B.quad(B.solidBuf, base[i], base[j], rim[j], rim[i], lit(shades[i], sign === 1 ? 1.6 : 0.6), 1, shades[i], 1);
          B.tri(B.solidBuf, rim[i], rim[j], tip, lit(shades[i], 2.6), 1);
        }
        if (i < 2 || i === 5) this.stroke([base[i], rim[i], tip], 0.017, 0.76);
      }
      const cut = (x: number, v: number) => point(x, sign * v, 0.105);
      for (let i = 0; i < 3; ++i) {
        const v = 0.43 + i * (sign > 0 ? 0.18 : 0.138);
        const power = channel ? 0.69 + 0.31 * Math.cos(channel * 0.25 + i * 2 + sign) : 0.84;
        const path = [cut(-0.09, v), cut(0, v + 0.094), cut(0.09, v)];
        if (i === 2 && sign > 0) path.push(cut(0, v - 0.072), cut(-0.09, v));
        if (i === 1) this.stroke([cut(-0.085, v + 0.084), cut(0.085, v - 0.01)], 0.025, power);
        this.stroke(path, 0.029, power);
      }
      this.node(tip, 0.044);
    }
    for (const side of [-1, 1]) {
      const wing = [point(0.31 * side, 0.49), point(0.411 * side, 0), point(0.31 * side, -0.42), point(0.265 * side, 0)];
      B.quad(B.solidBuf, wing[0], wing[1], wing[2], wing[3], ink, 1);
      this.stroke([...wing, wing[0]], 0.021);
      this.node(wing[1], 0.053);
    }
    // Face the bezel toward the eye, just in front of the bevels. Moving it
    // along the sightline keeps the projected centre on the actual nozzle.
    const origin = point(0, 0);
    const dir = B.eye.clone().sub({ x: origin[0], y: origin[1], z: origin[2] }).normalize();
    const face = (u: number, v: number): V3 => [
      origin[0] + dir.x * 0.55 + B.right.x * u + B.up.x * v * rise,
      origin[1] + dir.y * 0.55 + B.right.y * u + B.up.y * v * rise,
      origin[2] + dir.z * 0.55 + B.right.z * u + B.up.z * v * rise,
    ];
    // A spinning brilliant in a fixed, dark octagonal recess. Set the table
    // above the girdle so it occludes the far facets at every angle.
    const centre = face(0, 0);
    const ring = (i: number, r: number, angle = 0, depth = 0) => {
      const a = angle + (i * tau) / 8;
      const p = face(r * Math.cos(a), r * Math.sin(a));
      p[0] += dir.x * depth;
      p[1] += dir.y * depth;
      p[2] += dir.z * depth;
      return p;
    };
    const spin = t * 1.53;
    const gem = (i: number) => ring(i, 0.248, spin, 0.025);
    const table = (i: number) => ring(i + 0.5, 0.127, spin, 0.106);
    const pal = d.palette;
    for (let i = 0; i < 8; i++) {
      const a = ring(i, i % 2 ? 0.36 : 0.455);
      const b = ring(i + 1, i % 2 ? 0.455 : 0.36);
      B.quad(B.solidBuf, a, b, ring(i + 1, 0.3), ring(i, 0.3), shades[i % 3], 1, ink, 1);
      B.tri(B.solidBuf, centre, ring(i, 0.3), ring(i + 1, 0.3), ink, 1);
      this.stroke([a, b], 0.021);
      const glint = Math.max(0, Math.sin(spin + ((i + 0.5) * tau) / 8 - 0.6)) ** 9;
      B.tri(B.solidBuf, gem(i), gem(i + 1), table(i), lit(pal.mid, 0.6 + glint), 1, pal.deep, 1, lit(pal.light, 0.5 + 2 * glint), 1);
      B.tri(B.solidBuf, table(i), table(i + 1), gem(i + 1), lit(pal.mid, 1.6), 1, pal.deep, 1, lit(pal.light, glint + 0.18), 1);
      B.tri(B.solidBuf, table(i), table(i + 1), ring(0, 0, 0, 0.13), pal.mid, 1, pal.light, 1, lit(pal.light, 3), 1);
      if (i % 2 === 0) {
        const arc = Array.from({ length: 9 }, (_, j) => ring(i + 0.16 * j, 0.29, -0.74 * t, 0.01));
        B.ribbon(B.glowBuf, arc, 0.028, lit(pal.light, 2), 1, pal.mid, 0.6, 0.01);
        B.blob(B.glowBuf, ...arc[0], 0.038, pal.light, 1);
      }
    }
    const spark = ring(0, 0, 0, 0.14);
    B.blob(B.glowBuf, ...spark, 0.46, pal.mid, channel ? 0.55 : 0.24);
    B.blob(B.glowBuf, ...spark, channel ? 0.144 : 0.085, lit(pal.light, 3), 1);
    if (rise < 1)
      for (let i = 0; i < 4; ++i) {
        const a = (tau * i) / 4,
          u = Math.cos(a),
          v = Math.sin(a);
        this.stroke(
          [this.floor(d.x + 0.6 * u, d.y + 0.6 * v), point(0.23 * u, 0.64, 0.16 * v), point(0, 1.19)],
          0.029,
          Math.sin(Math.PI * rise),
        );
      }
  }

  dust(d: Device, r: number, t: number, line: boolean): void {
    for (let i = 0; i < 36; ++i) {
      const f = hash(i),
        a = tau * f,
        progress = sat((t - hash(i + 71) * 0.2) / 0.66);
      const x = d.x + (line ? f * (d.x2 - d.x) : Math.cos(a) * r) + progress * (0.65 - hash(i + 15));
      const y = d.y + (line ? f * (d.y2 - d.y) : Math.sin(a) * r) + progress * (hash(i + 42) - 0.5);
      const h = this.B.gy(x, y) + progress * (0.36 + hash(i + 50));
      if (progress < 0.6)
        this.stroke(
          [
            [x, h, y],
            [x - 0.11 * Math.sin(a), h + 0.05 * progress, y + 0.11 * Math.cos(a)],
          ],
          0.021,
          1 - progress / 0.6,
        );
      this.B.blob(this.B.glowBuf, x, h, y, 0.026, lit(i % 2 ? violet : lilac), Math.sin(progress * Math.PI), 0.6);
    }
  }
}
