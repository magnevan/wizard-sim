import { socketHeight, turretDry, turretZap } from './turret';
import { DEVICE, EL, EV, MAX_DEVICES, N_EL, STRUCT, T, glyphRadiusOf, type World } from '@wizard-sim/sim';
import { sigilKnobs as K } from './knobs3d';
import { elementalWisp } from './sigil-elements';
import { hash, type V3 } from './math';
import type { Batch, RGB } from './standins-batch';
import type { Pal } from './standins';

// Engravings in local floor coordinates. The plain snare has a forked binding mark.
const marks: Record<number, [number, number][][]> = {
  [EL.sigil]: [[[-0.76, -0.63], [0, 0], [0.76, -0.63]], [[0, -1], [0, 1]], [[-0.53, 0.34], [0.53, 0.34]]],
  [EL.lightning]: [[[0.46, -1], [-0.58, 0.11], [0.57, -0.11], [-0.44, 1]]],
  [EL.fire]: [[[-0.87, 0.64], [0, -1], [0.87, 0.64], [-0.87, 0.64]], [[0, 0], [0, 1]]],
  [EL.earth]: [[[-0.88, -0.58], [0, 1], [0.88, -0.58], [-0.88, -0.58]], [[-0.86, 0.04], [0.86, 0.04]]],
  [EL.cold]: [[[0, -1], [0, 1]], [[-0.84, -0.5], [0.84, 0.5]], [[-0.84, 0.5], [0.84, -0.5]]],
  [EL.ice]: [[[0, -1], [0, 1]], [[-0.68, -0.54], [0, 0.1], [0.68, -0.54]], [[-0.68, 0.08], [0, 0.72], [0.68, 0.08]]],
  [EL.water]: [[[-0.9, -0.54], [-0.35, -0.2], [0.35, -0.54], [0.9, -0.2]], [[-0.9, 0.18], [-0.35, 0.52], [0.35, 0.18], [0.9, 0.52]]],
  [EL.life]: [[[0, -0.95], [0, 1]], [[-0.77, -0.47], [0, 0.28], [0.77, -0.47]], [[-0.5, 0.8], [0.5, 0.8]]],
  [EL.arcane]: [[[0.24, -1], [-0.26, 1]], [[-0.82, -0.1], [-0.37, -0.58], [0.43, 0.51], [0.89, 0.02]]],
  [EL.steam]: [[[-0.55, 0.75], [-0.23, 0.03], [-0.52, -0.72]], [[0.25, 0.75], [0.57, 0.03], [0.28, -0.72]]],
};

const FADE_TICKS = 18;
const POWER = { ready: 0, dryChannel: 1, dryIdle: 2 } as const;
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
  elements: { id: number; pal: Pal }[];
  runes: number;
  snared?: number;
  powerHistory?: Uint8Array;
  shots?: number[];
  slot: number;
  born: number;
  type: number;
  x: number;
  y: number;
  x2: number;
  y2: number;
  palette: Pal;
  lead: number;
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
    for (const d of this.records) {
      if (d.shots) d.shots = d.shots.filter(s => s <= tick);
      if (d.end > tick) {
        d.end = Infinity;
        d.triggered = false;
        d.snared = undefined;
      }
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
      // Snapshot the payload for the dismissal fade, even if the slot is reused.
      const elements = [];
      const pairs = Math.min(has(EL.water), has(EL.fire));
      for (let id = 1; id <= N_EL; id++) {
        if (id === EL.sigil) continue;
        const paired = id === EL.water || id === EL.fire ? pairs : 0;
        if (has(id) > paired || (id === EL.steam && pairs)) {
          elements.push({ id, pal: id === EL.steam ? steam : palette(id) });
        }
      }
      const lead = pairs ? EL.steam : v.look[k] || EL.sigil;
      this.records.push({
        elements,
        slot: k,
        type,
        runes: glyphRunes(w, k),
        born: v.born[k],
        x: v.x[k],
        y: v.y[k],
        x2: v.x2[k],
        y2: v.y2[k],
        lead,
        palette: lead === EL.steam ? steam : palette(lead),
        end: Infinity,
        triggered: false,
        radius: glyphRadiusOf(w, v.owner[k]),
      });
    }
    for (const d of this.records) {
      if (d.type !== DEVICE.turret || d.end !== Infinity) continue;
      // Replayed ticks overwrite predictions. Keep the same rollback margin as shot cues.
      const history = (d.powerHistory ??= new Uint8Array(180 + FADE_TICKS));
      history[tick % history.length] = turretDry(w, d.slot)
        ? (v.chan[d.slot] ? POWER.dryChannel : POWER.dryIdle)
        : POWER.ready;
    }
    for (const e of w.events) {
      if (e.kind !== 'zap') continue;
      const shot = turretZap(w, e);
      if (!shot) continue;
      for (const d of this.records) {
        if (d.type !== DEVICE.turret || d.end !== Infinity || v.owner[d.slot] !== e.who || d.x !== e.x) continue;
        if (d.y === (shot === 'cue' ? e.y2 : e.y)) (d.shots ??= []).push(tick);
      }
    }
    if (!(tick % 60)) {
      for (const d of this.records) if (d.shots) d.shots = d.shots.filter(s => s > tick - 180);
      this.records = this.records.filter((d) => d.end > tick - 180);
    }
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
      const radius = turret ? 0.94 : live ? glyphRadiusOf(w, w.devices.owner[d.slot]) : d.radius;
      const draw = turret ? sat(age / 0.23) : live ? glyphProgress(w, d.slot, d.runes) : sat(age / STRUCT.glyphArm);
      const rearming = live && !turret && w.devices.charges[d.slot] < d.runes && draw < 1;
      const since = rearming ? draw * STRUCT.glyphRearm : d.triggered ? spent : Infinity;
      const spring = since < 0.31 ? Math.sin((Math.PI * since) / 0.31) : 0;
      const fade = 1 - ease((spent - (turret ? 0.21 : 0.08)) / 0.24);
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
        if (line) chalk.chord(d, draw, time);
        else if (turret) {
          // Average the last 0.3 s of affordability, independent of render cadence.
          const history = d.powerHistory!;
          const end = Math.min(w.clock[0], d.end - 1);
          let count = 0, idle = 0;
          for (let j = end; j > Math.max(d.born, end - FADE_TICKS); --j) {
            const sample = history[j % history.length];
            if (sample !== POWER.ready) count++;
            if (sample === POWER.dryIdle) idle++;
          }
          const dry = ease(count / FADE_TICKS);
          chalk.plinth(d, radius, draw, dry, time);
          const rise = ease((age - 0.19) / 0.21) * (1 - ease(spent / 0.3));
          chalk.obelisk(d, rise, time, live ? w.devices.chan[d.slot] : 0, dry, ease(idle / FADE_TICKS));
        } else chalk.pool(d, radius, draw, time);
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

  bind(x: number, y: number, size: number, age: number): void {
    const B = this.B, snap = ease(age / 0.21);
    const r = size + 0.64 - 0.55 * snap;
    const h = B.gy(x, y);
    B.ring(B.tintBuf, x, y, 0, r * 1.5, violet, 0.65 * this.fade, ink, 0);
    for (let i = 0; i < 9; i++) {
      const a = i * tau / 9 + age;
      const point = (f: number): V3 => [
        x + r * Math.cos(a + f), h + f * snap, y + r * Math.sin(a + f),
      ];
      const path = [point(0), point(0.32), point(0.64), point(0.96)];
      B.ribbon(B.glowBuf, path, 0.23, lit(violet), this.fade, lilac, 0, 0);
      this.node(point((age + hash(i)) % 1), 0.067);
    }
  }

  charges(d: Device, r: number, count: number, x: number, y: number): void {
    const B = this.B;
    for (let i = 0; i < count; i++) {
      const px = x + (i - (count - 1) / 2) * 0.24, py = y + r + 0.19;
      const p: V3 = [px, B.gy(px, py) + 0.09, py];
      B.blob(B.tintBuf, ...p, 0.115, ink, this.fade, 0.52);
      B.blob(B.glowBuf, ...p, 0.076, lit(d.palette.light, 2), this.fade, 0.45);
    }
  }

  seal(d: Device, x: number, y: number, r: number, draw: number, time: number): void {
    const B = this.B, pal = d.palette, power = this.fade * ease(draw * 3);
    if (!power) return;
    const light = lit(pal.light, 1.6);
    // A dark cut below each luminous inlay keeps the stone visible through the seal.
    B.ring(B.tintBuf, x, y, 0, r * 1.24, ink, power * 0.61, pal.deep, 0);
    B.ring(B.tintBuf, x, y, r * 0.62, r * 0.92, pal.deep, power * 0.42, ink, power * 0.68);
    B.ring(B.tintBuf, x, y, r * 0.92, r * 1.12, ink, power * 0.68, pal.deep, 0);
    B.ring(B.glowBuf, x, y, 0, r * 0.88, lit(pal.mid), power * (0.41 + 0.11 * Math.sin(time * 4)), pal.deep, 0);
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6, b = a + tau / 6;
      const f = ease(draw * 7 - i);
      if (!f) continue;
      B.circle(B.glowBuf, x, y, r * 0.92, r * 0.055, light, power * 0.8, a + 0.1, a + 0.1 + f * (b - a - 0.2));
      B.circle(B.glowBuf, x, y, r * 0.67, r * 0.043, lit(pal.mid, 2), power, a, a + f * (b - a));
      const dx = r * Math.cos(a), dy = r * Math.sin(a);
      B.strip(B.glowBuf, x + dx * 0.7, y + dy * 0.7, x + dx * 1.09, y + dy * 1.09, r * 0.16, light, f * power, pal.mid, power * f, 0);
      if (i % 2 === 0) this.accent(d, x + dx, y + dy, r * 0.28, time, i / 2, f);
    }
    const charge = power * ease((draw - 0.45) / 0.55);
    if (!charge) return;
    const scale = r * 0.52;
    for (const path of marks[d.lead] ?? marks[EL.sigil]) {
      for (let j = 1; j < path.length; j++) {
        const [u, v] = path[j - 1], [s, t] = path[j];
        B.strip(B.glowBuf, x + u * scale, y + v * scale, x + s * scale, y + t * scale,
          r * 0.11, light, charge, light, charge, r * (j === path.length - 1 ? 0.055 : 0.11));
      }
    }
  }

  accent(d: Device, x: number, y: number, size: number, time: number, index: number, f: number): void {
    const element = d.elements.length ? d.elements[index % d.elements.length] : undefined;
    const pal = element?.pal ?? d.palette;
    const power = this.fade * f;
    const p = this.floor(x, y);
    p[1] += size * 0.48;
    this.B.ring(this.B.glowBuf, x, y, 0, size * 2, lit(pal.mid), power, pal.deep, 0);
    if (element) elementalWisp(this.B, p, element.id, size, time + index * 0.71, power * K.uKBrightness.v);
    else this.node(p, size * 0.44, lilac, f);
  }

  pool(d: Device, radius: number, draw: number, time: number): void {
    this.seal(d, d.x, d.y, radius, draw, time);
    if (this.spring) this.flash(d.x, d.y, radius);
  }

  flash(x: number, y: number, radius: number): void {
    const B = this.B,
      s = this.spring,
      p = this.floor(x, y);
    B.ring(B.glowBuf, x, y, 0, radius * (1 + s), lit(lilac), s, violet, 0);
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

  plinth(d: Device, r: number, draw: number, dry: number, time: number): void {
    const { x, y, palette } = d, B = this.B, floor = B.floorBuf;
    const power = this.fade * draw * (1 - 0.92 * dry);
    const phase = time * 0.85 + d.slot;
    const pulse = 0.5 + 0.5 * Math.sin(phase * 4);
    const radius = r * ease(draw);
    if (!radius) return;
    B.ring(floor, x, y, 0, radius * 1.18, palette.deep, 0.74 * power, violet, 0);
    B.ring(floor, x, y, 0, radius * (0.36 + 0.09 * pulse), lit(palette.light), power, palette.mid, 0);
    // Counter-rotating broken rings. All edges sample terrain, including the
    // width of the strokes, so they stay flat at shallow camera angles.
    for (let i = 0; i < 4; ++i) {
      const a = i * tau / 4 + phase * 0.46;
      const b = i * tau / 4 - phase;
      const color = d.elements.length ? d.elements[i % d.elements.length].pal : palette;
      B.circle(floor, x, y, radius, 0.036 * K.uKWidth.v, lit(lilac), power * 0.78, a + 0.16, a + tau / 4 - 0.16);
      B.circle(floor, x, y, radius * 0.85, 0.065 * K.uKWidth.v, lit(color.mid, 2), power, b, b + 1.12);
      B.circle(floor, x, y, radius * 0.85, 0.045 * K.uKWidth.v, lit(color.light), power, b, b + 0.24);
      const at = (u: number, v: number): V3 => this.floor(
        x + radius * (u * Math.cos(a) - v * Math.sin(a)),
        y + radius * (u * Math.sin(a) + v * Math.cos(a)),
      );
      const tip = at(1.16, 0), left = at(1, -0.11), right = at(1, 0.11), base = at(0.78, 0);
      B.quad(floor, tip, left, base, right, lit(color.light), power, color.deep, power);
      const p = at(0.65, 0), q = at(0, 0.65);
      B.strip(floor, p[0], p[2], q[0], q[2], 0.033, lit(lilac), power * (0.45 + 0.35 * pulse));
    }
  }

  chord(d: Device, draw: number, time: number): void {
    const B = this.B, dx = d.x2 - d.x, dy = d.y2 - d.y;
    const len = Math.hypot(dx, dy) || 1;
    const n = Math.max(2, 2 * Math.round(len / 1.7));
    const power = this.fade * ease(draw * 4);
    // Leave the centre clear for the inscription, even on a short drag.
    const gap = Math.min(0.5, 0.45 / len);
    const segment = (start: number, end: number) => {
      if (draw <= start) return;
      const ax = d.x + dx * start, ay = d.y + dy * start;
      const bx = d.x + dx * Math.min(draw, end), by = d.y + dy * Math.min(draw, end);
      B.strip(B.tintBuf, ax, ay, bx, by, 0.28, d.palette.deep, power * 0.46);
      B.strip(B.glowBuf, ax, ay, bx, by, 0.058, lit(d.palette.mid, 2), power);
    };
    segment(0, 0.5 - gap);
    segment(0.5 + gap, 1);
    for (let i = 0; i <= n * draw; i++) {
      const f = i / n, px = d.x + dx * f, py = d.y + dy * f;
      const reveal = ease((draw - f) * n + draw);
      if (i === n / 2) this.seal(d, px, py, 0.5, reveal, time);
      else {
        B.strip(B.glowBuf, px - dy / len * 0.28, py + dx / len * 0.28,
          px + dy / len * 0.28, py - dx / len * 0.28, 0.074, lit(d.palette.light), power * reveal);
        this.accent(d, px, py, 0.21, time, i, reveal);
      }
    }
    if (draw < 1) this.node(this.floor(d.x + dx * draw, d.y + dy * draw), 0.13);
    if (this.spring) for (const f of [0, 0.5, 1]) this.flash(d.x + dx * f, d.y + dy * f, 0.48);
  }

  // Work in the same projected coordinates as the clamps, so the effects
  // follow recoil and remain visible on both sides of the socket.
  aura(d: Device, point: (x: number, y: number, z: number) => V3, scale: number, t: number, spread: number, power: number): void {
    const B = this.B, elements = d.elements;
    if (!power || !elements.length) return;
    for (let i = 0; i < Math.max(2, elements.length); i++) {
      const { id, pal } = elements[i % elements.length];
      const side = i % 2 ? 1 : -1;
      const clock = t + hash(d.slot * 7 + i) * 5;
      const at = (x: number, y: number) => point(side * (x + 12 * spread), y + (i >= 2 ? -48 : 0), 9);
      const mid = lit(pal.mid, 1.7), light = lit(pal.light, 2);
      const puff = (p: V3, r: number, c: RGB, a: number) => B.blob(B.glowBuf, ...p, scale * r, c, a * power);
      if (id === EL.lightning) {
        const frame = Math.floor(clock * 13);
        const jitter = (j: number) => hash(frame * 17 + j) * 24 - 12;
        const path = [at(48, 4), at(72, 21 + jitter(1)), at(57 + jitter(2), 36),
          at(70 + jitter(3), 53), at(42, 63 + jitter(4)), at(22, 83)];
        const a = power * (0.55 + 0.45 * hash(frame));
        B.ribbon(B.veilBuf, path, scale * 28, mid, a);
        B.ribbon(B.glowBuf, path, scale * 4, light, a, light, a, scale);
        B.ribbon(B.glowBuf, [path[2], at(84, 43), at(92 + jitter(5), 31)], scale * 2, light, a, mid, 0);
        continue;
      }
      for (let j = 0; j < 4; j++) {
        const f = (clock * (id === EL.fire ? 1.8 : 0.72) + j / 4) % 1;
        const a = Math.sin(Math.PI * f), sway = Math.sin(clock * 6 + j * 4);
        const x = 52 + 20 * a + 6 * sway;
        if (id === EL.fire) {
          const h = 48 + 51 * a, u = 40 + j * 7;
          const flame = [at(u, 3), at(u + 7, h * 0.33), at(u + 9 * sway, h * 0.64), at(u - 14 + 13 * sway, h)];
          B.ribbon(B.glowBuf, flame, scale * 17, light, power * a, mid, power * a, 0);
          puff(flame[1], 31, mid, a * 0.58);
          puff(at(x + 17 * Math.sin(11 * f + i), 50 + 74 * f), 2 + 3 * a, light, a);
        } else if (id === EL.cold || id === EL.steam) {
          const y = id === EL.cold ? 10 - 63 * f : 18 + 83 * f;
          const p = at(44 + 42 * f + 7 * sway, y);
          puff(p, 23 + 25 * f, mid, a * 0.68);
          puff(p, 15 + 16 * f, light, a * 0.42);
          if (id === EL.cold) puff(at(x, 55 - 115 * f), 4, light, a);
        } else if (id === EL.water) {
          const drop = (u: number) => at(46 + 34 * u, 9 + 140 * u * (1 - u) - 54 * u);
          B.ribbon(B.glowBuf, [drop(f - 0.16), drop(f)], scale, mid, 0, mid, a * power, scale * 10);
          puff(drop(f), 7, light, a);
        } else {
          const y = 117 * f - 52;
          const p = (u: number, v: number) => at(x + u * a, y + v * a);
          if (id === EL.life) {
            for (const [u, v] of [[8, 0], [0, 8]])
              B.ribbon(B.glowBuf, [p(-u, -v), p(u, v)], scale * 5, light, power * a);
            puff(p(0, 0), 21, mid, a);
          } else if (id === EL.arcane) {
            const trail = Array.from({ length: 6 }, (_, k) => at(x - k * k, y - 6 * k));
            B.ribbon(B.glowBuf, trail, scale * 8, mid, power * a, mid, 0);
            puff(trail[0], 8, light, a);
          } else {
            // Long ice splinters and squat, tumbling chips of stone.
            const h = id === EL.ice ? 23 : 9;
            const tip = p(6 * sway, h), base = p(-4 * sway, -h);
            B.tri(B.glowBuf, tip, p(-9, 2), base, light, power, mid, power, pal.deep, power);
            B.tri(B.glowBuf, tip, p(8, -3), base, mid, power, pal.deep, power);
          }
        }
      }
    }
  }

  obelisk(d: Device, rise: number, t: number, channel: number, dry: number, settled: number): void {
    if (!rise) return;
    const B = this.B,
      solid = B.solidBuf,
      pal = d.palette;
    const hover = socketHeight(d.x, d.y, t);
    // Keep a paid channel anchored to its socket until the stream ends.
    const rest = channel ? 0 : settled;
    const height = B.ground(d.x, d.y) + (hover + (1.39 - hover) * rest) * rise;
    const charge = 1 - dry;
    const since = Math.max(0, t - (d.shots?.at(-1) ?? -Infinity) / 60);
    // The blades spring apart at discharge, overshoot on return and brace during a stream.
    const flash = 1 - ease(since / 0.19);
    const kick = ease(since / 0.065) * (1 - ease((since - 0.065) / 0.22))
      - 0.18 * ease((since - 0.21) / 0.1) * (1 - ease((since - 0.31) / 0.17));
    const hold = channel ? ease(channel / 12) * ease(since / 0.16) : 0;
    const spread = kick + hold * (0.45 + 0.09 * Math.sin(13 * t));
    // Build the relief in camera axes so the aperture stays square even at
    // the edge of the view. Its centre is the channel's world-space origin.
    const normal = B.eye.clone().sub({ x: d.x, y: height, z: d.y }).normalize();
    const scale = 0.011 * Math.sqrt(rise);
    // Follow the projected vertical down to the foot on perspective cameras.
    const lean = Math.max(-0.055, Math.min(0.055, (normal.dot(B.right) * normal.y) / B.up.y));
    const tilt = lean + 0.035 * charge * Math.sin(3.25 * t + d.slot) + 0.13 * kick;
    const point = (u: number, y: number, z = 0): V3 => {
      const x = u - tilt * y;
      return [
        d.x + scale * (B.right.x * x + B.up.x * y + normal.x * z),
        height + scale * (B.right.y * x + B.up.y * y + normal.y * z),
        d.y + scale * (B.right.z * x + B.up.z * y + normal.z * z),
      ];
    };
    this.aura(d, point, scale, t, spread, charge * rise);
    const edge = (path: V3[], width = 1, power = 0.8) =>
      B.ribbon(B.glowBuf, path, width * scale, lit(lilac), power * charge, lit(lilac), power * charge);
    const glow = (p: V3, r: number, color: RGB, a: number) => B.blob(B.glowBuf, ...p, scale * r, lit(color), a * charge);
    const cool = (c: RGB, stone: RGB): RGB => dry ? [
      c[0] * charge + stone[0] * dry, c[1] * charge + stone[1] * dry, c[2] * charge + stone[2] * dry,
    ] : c;
    const amethyst = cool(lit(pal.deep, 0.7), [0.055, 0.044, 0.09]),
      pink = cool(lit(pal.light, 1.4), [0.47, 0.43, 0.57]),
      crystal = cool(lit(pal.mid, 1.35), [0.18, 0.145, 0.25]);
    const breath = (hover - 1.76) * 5 * charge;
    for (const sign of [1, -1]) {
      const top = sign > 0;
      const h = top ? 128 : 89;
      const shoulder = h - 42;
      const p = (x: number, y: number, z = 0) => point(x, sign * (y + 9 * spread - 6 * dry), z);
      glow(p(0, shoulder, -12), 55, crystal, 0.35);
      for (const side of [-1, 1]) {
        const cut = (x: number, y: number, z = 0) => p(side * x, y, z);
        const left = side < 0;
        // The inset face has a chevron at both ends. A raised ridge
        // separates it from the long polished facets and split crown.
        const a = cut(0, 29),
          b = cut(23, 8),
          c = cut(17, shoulder - 7),
          e = cut(0, h - 23);
        const f = cut(31, 12, -6),
          g = cut(25, shoulder, -6),
          tip = cut(0, h, -6);
        B.quad(solid, a, b, c, e, amethyst, 1, ink, 1);
        const ridge = cut(24, shoulder * 0.64, -2);
        B.tri(solid, b, f, ridge, ink, 1, crystal, 1, amethyst, 1);
        B.tri(solid, f, g, ridge, amethyst, 1, left ? pink : ink, 1, ink, 1);
        B.tri(solid, g, c, ridge, left ? crystal : ink, 1, pink, 1, amethyst, 1);
        B.tri(solid, c, b, ridge, amethyst, 1, left ? pink : ink, 1, crystal, 1);
        edge([b, ridge, g], 0.65, 0.54);
        B.quad(solid, c, g, tip, e, left ? crystal : ink, 1, left ? pink : crystal, 1);
        B.tri(solid, b, f, cut(27, 4, -5), pink, 1, amethyst, 1, ink, 1);
        edge([b, c, e], 0.85, left ? 0.93 : 0.56);
        edge([f, g, tip], 0.85, 0.55);
        edge([b, a], 1.7);
        // Split side clamps leave a sliver of daylight beside the blade.
        const clamp = (x: number, y: number, z = 0) =>
          point(side * (x + 3 + 3 * breath + 14 * spread - 6 * dry), sign * y, z);
        const u = clamp(34, 20),
          v = clamp(36, 39),
          w = clamp(47, 28),
          k = clamp(41, 24, 4);
        B.tri(solid, u, v, k, ink, 1, crystal, 1, amethyst, 1);
        B.tri(solid, v, w, k, pink, 1, crystal, 1, ink, 1);
        B.quad(solid, k, w, clamp(51, 0), clamp(41, 0, 4), crystal, 1, ink, 1);
        B.quad(solid, u, k, clamp(41, 0, 4), clamp(37, 0), ink, 1, amethyst, 1);
        edge([v, k, clamp(41, 0, 5)], 0.9);
        B.tri(solid, clamp(35, 0, 6), clamp(48, 10, 6), clamp(59, 0, 6), ink, 1, top ? pink : crystal, 1, crystal, 1);
        edge([clamp(40, 0, 7), clamp(48, 5, 7), clamp(56, 0, 7)], 1.2);
        edge([clamp(35, 0, 7), clamp(48, 10, 7), clamp(59, 0, 7)]);
      }
      const power = 0.85 + breath * 0.13 + flash * 0.9 + hold * 0.24;
      const rune = (y: number, r: number, closed: boolean) => {
        const path = [p(-r, y, 1), p(0, y + r, 1), p(r, y, 1)];
        if (closed) path.push(p(0, y - r, 1), path[0]);
        this.stroke(path, 2.8 * scale, power * charge);
        glow(p(0, y, 2), 19, pink, 0.19);
      };
      if (top) {
        rune(46, 9, true);
        rune(73, 7, true);
        rune(79, 7, false);
        edge([p(-10, 31, 1), p(0, 39, 1), p(10, 31, 1)], 2);
        glow(p(0, 60, 2), 3, lilac, 1);
      } else {
        rune(34, 8, false);
        rune(41, 8, false);
        rune(54, 6, false);
      }
    }

    // Four mitred rails around the open socket. The jewel turns about
    // its vertical axis, keeping its poles aligned with the two blades.
    const spin = t * 2.4 + d.slot;
    const radius = 21 + breath + (channel ? 1 : 0) - 6 * dry;
    if (dry) B.quad(solid, point(0, 24, -2), point(24, 0, -2), point(0, -24, -2), point(-24, 0, -2), ink, dry);
    const ember = 0.14 + 0.12 * Math.sin(4 * t + d.slot);
    const mid = cool(pal.mid, [0.035, 0.02, 0.06]), deep = cool(pal.deep, [0.01, 0.005, 0.02]);
    for (let i = 0; i < 4; i++) {
      const corner = (j: number, r: number, z: number) => point(Math.cos((j * tau) / 4) * r, Math.sin((j * tau) / 4) * r, z);
      const rail = (r: number, z: number, inner: number, depth: number, color: RGB, shade: RGB) =>
        B.quad(solid, corner(i, r, z), corner(i + 1, r, z), corner(i + 1, inner, depth), corner(i, inner, depth), color, 1, shade, 1);
      rail(35, 2, 29, 7, ink, i < 2 ? pink : amethyst);
      rail(29, 7, 23, 2, i < 2 ? amethyst : pink, ink);
      edge([corner(i, 29, 8), corner(i + 1, 29, 8)], 1.35);
      const equator = (j: number) => {
        const a = spin + (j * tau) / 4;
        return point(radius * Math.cos(a), 0, radius * Math.sin(a));
      };
      // A narrow reflection travels across the front as each edge turns past.
      const front = Math.sin(spin + (i * tau) / 4);
      if (front > 0) {
        const ridge = point(radius * Math.cos(spin + (i * tau) / 4), 0, radius * front + 1);
        B.ribbon(B.glowBuf, [point(0, radius, 1), ridge, point(0, -radius, 1)], scale * 1.5, lit(pal.light, 2), front * charge);
      }
      const shine = Math.max(0, Math.sin(spin + ((i + 0.5) * tau) / 4 - 0.56)) ** 6;
      for (const sign of [-1, 1]) {
        const pole = point(0, sign * radius);
        const a = equator(i),
          b = equator(i + 1);
        const facet: V3 = [(a[0] + b[0] + pole[0]) / 3, (a[1] + b[1] + pole[1]) / 3, (a[2] + b[2] + pole[2]) / 3];
        const light = lit(pal.light, (0.27 + shine * 3) * charge + ember * dry);
        B.tri(solid, a, b, facet, deep, 1, mid, 1, light, 1);
        B.tri(solid, a, pole, facet, mid, 1, deep, 1, lit(pal.mid, (1.3 + shine * 4) * charge + ember * dry), 1);
        B.tri(solid, b, pole, facet, deep, 1, mid, 1, light, 1);
      }
    }
    const spark = point(0, 0, 26);
    if (dry) B.blob(B.glowBuf, ...spark, scale * 9, lit(pal.mid, 2), dry * ember * 2);
    glow(spark, 49 + flash * 44, pal.mid, 0.22 + hold * 0.2 + flash * 0.72);
    glow(spark, 6 + hold * 3 + 15 * flash, lit(pal.light, 3), 1);
    glow(spark, 3.5, [5, 5, 5], 1);
    if (rise < 1) glow(spark, 86, lilac, Math.sin(Math.PI * rise));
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
