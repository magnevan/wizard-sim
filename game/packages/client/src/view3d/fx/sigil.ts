import { SOCKET } from './turret';
import { DEVICE, EL, EV, MAX_DEVICES, N_EL, STRUCT, T, glyphRadiusOf, type World } from '@wizard-sim/sim';
import { sigilKnobs as K } from './knobs3d';
import { hash, type V3 } from './math';
import type { Batch, RGB } from './standins-batch';
import type { Pal } from './standins';

const tau = 2 * Math.PI;
const violet: RGB = [.66, 0, 1], lilac: RGB = [2.3, 1.1, 3.5], ink: RGB = [.09, .003, .17];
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
  runes: number; snared?: number;
  slot: number; born: number; type: number; x: number; y: number; x2: number; y2: number;
  palette: Pal; end: number; triggered: boolean; radius: number;
}

/** The sim clears the slot on the firing step. Keep the geometry across that edge,
 * including when another device immediately takes the same slot. */
export class Sigil {
  private records: Device[] = [];

  rewind(tick: number): void {
    this.records = this.records.filter(d => d.born < tick);
    for (const d of this.records) if (d.end > tick) {
      d.end = Infinity;
      d.triggered = false;
      d.snared = undefined;
    }
  }

  afterStep(w: World, palette: (id: number) => Pal, steam: Pal): void {
    const tick = w.clock[0], v = w.devices;
    for (const d of this.records) {
      const k = d.slot;
      if (d.end !== Infinity || (v.type[k] === d.type && v.born[k] === d.born)) continue;
      d.end = tick;
      d.triggered = d.type !== DEVICE.turret && w.events.some(e =>
        e.kind === 'burst' && e.ev !== EV.dismiss && e.x === d.x && e.y === d.y);
      if (d.triggered && !d.runes) {
        // Javelin pins share the root timer. Match only the body held by this trap.
        const b = w.bodies;
        for (let i = 0; i < b.kind.length; i++) {
          if (!b.kind[i] || b.root[i] < T(STRUCT.snareTime) - 1) continue;
          if (Math.hypot(b.x[i] - d.x, b.y[i] - d.y) <= d.radius + b.r[i]) {
            d.snared = i;
            break;
          }
        }
      }
    }
    for (let k = 0; k < MAX_DEVICES; ++k) {
      const type = v.type[k];
      if (type !== DEVICE.turret && type !== DEVICE.glyph && type !== DEVICE.lineglyph) continue;
      if (this.records.some(d => d.slot === k && d.end === Infinity)) continue;
      const has = (id: number) => v.els[k * N_EL + id - 1];
      this.records.push({ slot: k, type, runes: glyphRunes(w, k), born: v.born[k], x: v.x[k], y: v.y[k], x2: v.x2[k], y2: v.y2[k],
        palette: has(EL.water) && has(EL.fire) ? steam : palette(v.look[k] || EL.sigil),
        end: Infinity, triggered: false, radius: glyphRadiusOf(w, v.owner[k]) });
    }
    if (!(tick % 60)) this.records = this.records.filter(d => d.end > tick - 180);
  }

  draw(w: World, B: Batch, time: number, at: (i: number) => [number, number]): void {
    for (const d of this.records) {
      const spent = Math.max(0, time - d.end / 60);
      const i = d.snared;
      if (i !== undefined && spent < STRUCT.snareTime && w.bodies.kind[i] && w.bodies.root[i]) {
        const remaining = w.bodies.root[i] / 60;
        new Chalk(B, ease(remaining / .32), 0).bind(...at(i), w.bodies.r[i], spent);
      }
      if (spent > .86) continue;
      const age = Math.min(time, d.end / 60) - d.born / 60;
      const turret = d.type === DEVICE.turret, line = d.type === DEVICE.lineglyph;
      const live = d.end === Infinity;
      const radius = turret ? .6 : live ? glyphRadiusOf(w, w.devices.owner[d.slot]) : d.radius;
      const draw = turret ? sat(age / .23) : live ? glyphProgress(w, d.slot, d.runes) : sat(age / STRUCT.glyphArm);
      const rearming = live && !turret && w.devices.charges[d.slot] < d.runes && draw < 1;
      const spring = d.triggered ? Math.sin(Math.PI * sat(spent / .31)) : 0;
      const fade = 1 - ease((spent - (turret ? .21 : .08)) / .24);
      const pulse = .78 + .22 * Math.sin(time * 5);
      const chalk = new Chalk(B, rearming ? .34 + .66 * draw : fade, spring);
      if (live && !turret) {
        const rim = new Chalk(B, rearming ? .8 : ease(draw * 3), 0);
        rim.charges(d, radius, Math.max(1, w.devices.charges[d.slot]), line);
      }
      if (fade) {
        if (line) chalk.chord(d, draw, pulse);
        else if (turret) chalk.plinth(d, radius, draw);
        else chalk.diagram(d, radius, draw, pulse);
        if (turret) chalk.obelisk(d, ease((age - .19) / .21) * (1 - ease(spent / .30)),
          time, live ? w.devices.chan[d.slot] : 0);
      }
      if (spent) chalk.dust(d, radius, spent, line);
    }
  }
}

class Chalk {
  constructor(private B: Batch, private fade: number, private spring: number) {}

  floor(x: number, y: number): V3 {
    return [x, this.B.gy(x, y) + this.spring * .37, y];
  }

  stroke(path: V3[], width = .028, strength = 1, color = lilac): void {
    const B = this.B, a = strength * this.fade, w = width * K.uKWidth.v;
    if (width >= .04) B.ribbon(B.glowBuf, path, w * 6, lit(violet), a * .09);
    B.ribbon(B.glowBuf, path, w * 3.5, lit(violet), a * .24);
    B.ribbon(B.glowBuf, path, w * 1.85, lit(violet, .66), a);
    B.ribbon(B.glowBuf, path, w * .88, lit(color, 1 + this.spring), a);
  }

  node(p: V3, size: number, color = lilac, strength = 1): void {
    const B = this.B, a = this.fade * strength;
    B.blob(B.glowBuf, ...p, size * 3.1, lit(violet), .55 * a);
    B.blob(B.glowBuf, ...p, size, lit(color, 2), a, .45);
  }

  rune(at: (u: number, v: number) => V3, i: number, power: number): void {
    if (i % 2 === 0) {
      this.stroke([at(0, 1), at(1, 0), at(0, -1), at(-1, 0), at(0, 1)], .027, power);
    } else {
      this.stroke([at(-1, .72), at(0, 0), at(1, .72)], .027, power);
      this.stroke([at(0, 1), at(0, -1)], .027, power);
      this.stroke([at(-.85, -.55), at(.85, -.55)], .027, power);
    }
  }

  core(p: V3, r: number, pal: Pal, pulse: number): void {
    const B = this.B;
    B.blob(B.glowBuf, ...p, r * 2.8, lit(pal.mid, 1.45), this.fade * pulse * .79);
    B.blob(B.glowBuf, ...p, r, lit(pal.mid, 2.1), this.fade, .93);
    B.blob(B.glowBuf, ...p, r * .725, lit(pal.light, 2 * pulse), this.fade);
  }

  // A billboard centred on the floor loses its lower half to depth testing.
  // Keep the glow in the chalk plane until the trap springs up.
  trapCore(p: V3, r: number, pal: Pal, pulse: number): void {
    if (this.spring) return this.core(p, r, pal, pulse);
    const B = this.B;
    B.ring(B.glowBuf, p[0], p[2], 0, 2.45 * r, lit(pal.mid, 2), .91 * this.fade, pal.mid, 0);
    B.ring(B.glowBuf, p[0], p[2], 0, r, lit(pal.light, 3 * pulse), this.fade, lit(pal.deep), this.fade);
    B.blob(B.glowBuf, ...p, .39 * r, lit(pal.light, 3), this.fade);
  }

  circle(x: number, y: number, r: number, f: number, width: number): void {
    if (f <= 0) return;
    const pts: V3[] = [];
    for (let i = 0; i <= Math.ceil(f * 48); i++) {
      const a = tau * Math.min(f, i / 48);
      pts.push(this.floor(x + r * Math.sin(a), y - r * Math.cos(a)));
    }
    this.stroke(pts, width);
    if (f < 1) this.node(pts[pts.length - 1], .105);
  }

  bind(x: number, y: number, size: number, age: number): void {
    const r = size + .21 + .54 * (1 - ease(age / .19));
    const h = this.B.ground(x, y) + .24;
    const at = (a: number, lift: number): V3 => [x + r * Math.cos(a), h + lift, y + r * Math.sin(a)];
    for (const side of [-1, 1]) {
      this.stroke(Array.from({ length: 41 }, (_, i) => at(i * tau / 40, side * .15)), .055);
    }
    for (let i = 0; i < 8; i++) {
      const a = i * tau / 8 + age * .8;
      this.rune((u, v) => at(a + u * .21, v * .15), i, 1);
    }
  }

  charges(d: Device, r: number, count: number, line: boolean): void {
    const dx = d.x2 - d.x, dy = d.y2 - d.y, length = Math.hypot(dx, dy) || 1;
    for (let i = 0; i < count; i++) {
      const a = (i - (count - 1) / 2) * .33;
      const at = (out: number) => line
        ? this.floor(d.x + dx * .5 + (a * dx - (.47 + out) * dy) / length,
          d.y + dy * .5 + (a * dy + (.47 + out) * dx) / length)
        : this.floor(d.x + (r + out) * Math.sin(a), d.y + (r + out) * Math.cos(a));
      this.B.ribbon(this.B.tintBuf, [at(.03), at(.28)], .155, ink, this.fade);
      this.stroke([at(.05), at(.26)], .085);
      this.node(at(.2), .078, d.palette.light);
    }
  }

  diagram(d: Device, r: number, draw: number, pulse: number): void {
    const { x, y } = d;
    this.circle(x, y, r, sat(draw / .36), .056);
    this.circle(x, y, r * .725, sat((draw - .26) / .32), .02);
    const star: V3[] = [];
    for (let i = 0; i < 7; i++) {
      const a = tau * i * 2 / 7;
      star.push(this.floor(x + r * .725 * Math.sin(a), y - r * .725 * Math.cos(a)));
    }
    for (let i = 0; i < 7; i++) {
      const f = sat((draw - .47) / .53 * 7 - i);
      if (!f) break;
      const a = star[i], b = star[(i + 1) % 7];
      const tip = this.floor(a[0] + (b[0] - a[0]) * f, a[2] + (b[2] - a[2]) * f);
      this.stroke([a, tip], .044);
      this.node(a, .067);
      if (f < 1) this.node(tip, .1);
    }
    for (let i = 0; i < 7; ++i) {
      const a = tau * (i + .5) / 7, s = Math.sin(a), c = Math.cos(a);
      if (draw < .36 + i * .08) break;
      this.rune((u, v) => this.floor(x + r * ((.85 + v * .105) * s + u * .109 * c),
        y + r * (-(.85 + v * .105) * c + u * .109 * s)), i, .91);
    }
    this.circle(x, y, r * .29, sat((draw - .84) / .16), .022);
    if (this.spring) this.flash(x, y, r);
    if (draw === 1 && d.runes) this.trapCore(this.floor(x, y), .18 + .045 * pulse, d.palette, pulse);
  }

  flash(x: number, y: number, radius: number): void {
    const B = this.B, s = this.spring, p = this.floor(x, y);
    this.circle(x, y, radius * (1 + .51 * s), 1, .085 * s);
    for (let i = 0; i < 9; ++i) {
      const a = tau * i / 9;
      const end: V3 = [x + .65 * s * Math.cos(a), p[1] + s * (1 + hash(i)), y + .65 * s * Math.sin(a)];
      B.ribbon(B.glowBuf, [p, end], .077, lit(lilac, 2), s, violet, 0, .012);
    }
    const top: V3 = [x, p[1] + 3.1 * s, y];
    B.ribbon(B.glowBuf, [p, top], .42, lit(violet), .65 * s, lilac, 0, .03);
    B.ribbon(B.glowBuf, [p, top], .14, lit(lilac, 3), s, lilac, 0, .018);
    this.node(p, .25 * s);
  }

  diamond(at: (u: number, v: number) => V3, size: number): void {
    this.stroke([at(0, size), at(size, 0), at(0, -size), at(-size, 0), at(0, size)], .035);
    this.node(at(0, 0), .067);
  }

  plinth(d: Device, r: number, draw: number): void {
    const { x, y } = d;
    this.circle(x, y, r, sat(draw * 1.6), .035);
    const at = (i: number, u = 0, v = 0) =>
      this.floor(x + r * Math.sin(i * tau / 4) + u, y - r * Math.cos(i * tau / 4) + v);
    for (let i = 0; i < 4; ++i) {
      const f = sat(draw * 6 - 2 - i);
      if (!f) break;
      const a = at(i), b = at(i + 1);
      this.stroke([a, this.floor(a[0] + (b[0] - a[0]) * f, a[2] + (b[2] - a[2]) * f)], .029);
      this.diamond((u, v) => at(i, u, v), .135);
    }
    this.node(this.floor(x, y), .113, lilac, draw);
  }

  chord(d: Device, draw: number, pulse: number): void {
    const dx = d.x2 - d.x, dy = d.y2 - d.y, len = Math.hypot(dx, dy) || 1;
    const at = (f: number, offset = 0) => this.floor(d.x + dx * f - dy / len * offset, d.y + dy * f + dx / len * offset);
    const n = Math.max(2, Math.round(len / .94));
    for (const side of [-1, 0, 1]) {
      const path: V3[] = [];
      for (let i = 0; i <= Math.ceil(draw * n * 2); ++i) {
        const f = Math.min(draw, i / (2 * n));
        path.push(at(f, side * (.47 + this.spring * .23) * sat(Math.min(f, 1 - f) * n * 2)));
      }
      this.stroke(path, side ? .045 : .072);
    }
    for (let i = 0; i <= n * draw; ++i) {
      const f = i / n;
      this.node(at(f), .085);
      if (!i || i === n) this.diamond((u, v) => at(f + u / len, v), .255);
      if (i + .65 <= draw * n) for (const side of [-1, 1])
        this.rune((u, v) => at(f + .5 / n + u * .13 / len, side * (.25 + v * .147)), i + (side > 0 ? 1 : 0), 1);
    }
    if (draw < 1) this.node(at(draw), .13);
    else if (d.runes) this.trapCore(at(.5), .19 + .053 * pulse, d.palette, pulse);
    if (this.spring) for (const f of [0, .5, 1]) this.flash(at(f)[0], at(f)[2], .48);
  }

  obelisk(d: Device, rise: number, t: number, channel: number): void {
    if (!rise) return;
    const B = this.B, g = B.ground(d.x, d.y);
    const turn = .32 * Math.sin(t * 1.1), c = Math.cos(turn), s = Math.sin(turn);
    const bob = .043 * Math.sin(2.7 * t);
    const point = (u: number, v: number, z = 0): V3 => [
      d.x + 1.3 * (c * u - s * z), g + .05 + rise * (SOCKET - .05 + bob + 1.3 * v), d.y + 1.3 * (s * u + c * z),
    ];
    // A bevelled hexagonal section. The inner end of each face follows
    // the diamond opening. Keep a clear sightline to the emitter through it.
    const section = [[-.15, .09], [.15, .09], [.225, 0], [.15, -.09], [-.15, -.09], [-.225, 0]];
    const shades: RGB[] = [[.115, .004, .22], [.31, .014, .6], ink, ink, ink, [.55, .035, .93]];
    for (const sign of [1, -1]) {
      const tip = point(0, sign > 0 ? 1.34 : -1.16);
      const shoulder = sign > 0 ? .87 : .74;
      const rim = section.map(([u, z]) => point(u, sign * shoulder, z));
      const base = section.map(([u, z]) => point(u * 1.16, sign * (.39 - Math.abs(u) * 1.21), z));
      for (let i = 0; i < section.length; i++) {
        const j = (i + 1) % section.length;
        if (rise > .04) {
          B.quad(B.solidBuf, base[i], base[j], rim[j], rim[i], shades[i], 1);
          B.tri(B.solidBuf, rim[i], rim[j], tip, lit(violet, i === 0 ? .59 : .95), 1);
        }
        if (i < 2 || i === 5) this.stroke([base[i], rim[i], tip], .023);
      }
      const cut = (x: number, v: number) => point(x, sign * v, .105);
      for (let i = 0; i < 3; ++i) {
        const v = .43 + i * (sign > 0 ? .18 : .138);
        const power = channel ? .69 + .31 * Math.cos(channel * .25 + i * 2 + sign) : .84;
        const path = [cut(-.09, v), cut(0, v + .094), cut(.09, v)];
        if (i === 2 && sign > 0) path.push(cut(0, v - .072), cut(-.09, v));
        this.stroke(path, .036, power);
      }
      this.node(tip, .044);
    }
    for (const side of [-1, 1]) {
      const wing = [point(.295 * side, .34), point(.4 * side, 0), point(.295 * side, -.34), point(.265 * side, 0)];
      B.quad(B.solidBuf, wing[0], wing[1], wing[2], wing[3], ink, 1);
      this.stroke([...wing, wing[0]], .029);
      this.node(wing[1], .053);
    }
    const socket = (r: number) => [point(0, r * 1.29, .118), point(r, 0, .118),
      point(0, -r * 1.29, .118), point(-r, 0, .118), point(0, r * 1.29, .118)];
    this.stroke(socket(.281), .091, 1, ink);
    this.stroke(socket(.294), .036);
    this.stroke(socket(.23), .022);
    this.core(point(0, 0, .045), rise * (channel ? .271 : .236), d.palette, channel ? 1.35 : 1.1);
    if (rise < 1) for (let i = 0; i < 4; ++i) {
      const a = tau * i / 4, u = Math.cos(a), v = Math.sin(a);
      this.stroke([this.floor(d.x + .6 * u, d.y + .6 * v), point(.23 * u, .64, .16 * v), point(0, 1.34)], .029, Math.sin(Math.PI * rise));
    }
  }

  dust(d: Device, r: number, t: number, line: boolean): void {
    for (let i = 0; i < 36; ++i) {
      const f = hash(i), a = tau * f, progress = sat((t - hash(i + 71) * .2) / .66);
      const x = d.x + (line ? f * (d.x2 - d.x) : Math.cos(a) * r) + progress * (.65 - hash(i + 15));
      const y = d.y + (line ? f * (d.y2 - d.y) : Math.sin(a) * r) + progress * (hash(i + 42) - .5);
      const h = this.B.gy(x, y) + progress * (.36 + hash(i + 50));
      if (progress < .6) this.stroke([[x, h, y], [x - .11 * Math.sin(a), h + .05 * progress, y + .11 * Math.cos(a)]], .021, 1 - progress / .6);
      this.B.blob(this.B.glowBuf, x, h, y, .053, lit(i % 2 ? violet : lilac), Math.sin(progress * Math.PI), .6);
    }
  }
}
