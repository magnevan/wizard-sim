/** Sigil's orbitals and motes. Only strikes outlive their sim state. */
import {
  DEVICE,
  EL,
  EV,
  MAX_DEVICES,
  MAX_SEATS,
  STRUCT,
  orbitAngle,
  type World,
} from '@wizard-sim/sim';
import { orbitKnobs as K } from './knobs3d';
import { devicePayload, steamCore } from './device-events';
import type { Batch, RGB } from './standins-batch';
import type { Pal } from './standins';
import { TickList } from './tick-list';

type Point = [number, number, number];
const TAU = Math.PI * 2,
  R = STRUCT.orbitRadius,
  H = 1.38;
const violet: RGB = [0.658, 0, 1],
  lilac: RGB = [1, 0.68, 1];
const unit = (v: number) => Math.max(0, Math.min(1, v));
const polar = (x: number, h: number, z: number, r: number, a: number): Point => [x + r * Math.cos(a), h, z + r * Math.sin(a)];
function offset(B: Batch, [x, h, z]: Point, u: number, v: number): Point {
  const r = B.right,
    s = B.up;
  return [x + r.x * u + s.x * v, h + r.y * u + s.y * v, z + r.z * u + s.z * v];
}

// A saturated rim holds the colour on pale paving. The HDR centre stays visible at a few pixels.
const STEAM = -1;
const cores: Record<number, [RGB, RGB]> = {
  [EL.lightning]: [
    [1, 0.35, 0.002],
    [6, 5, 1.35],
  ],
  [EL.fire]: [
    [1, 0.055, 0.002],
    [4, 1.1, 0.045],
  ],
  [EL.cold]: [
    [0.024, 0.44, 1.4],
    [1.25, 3.2, 5],
  ],
  [EL.ice]: [
    [0.01, 0.65, 0.85],
    [1.4, 4, 4],
  ],
  [EL.water]: [
    [0.003, 0.055, 1.15],
    [0.05, 0.88, 4],
  ],
  [EL.arcane]: [
    [1, 0.002, 0.45],
    [5, 1.45, 3.8],
  ],
  [EL.earth]: [
    [0.37, 0.092, 0.012],
    [2.1, 0.93, 0.12],
  ],
  [EL.life]: [
    [0.007, 0.66, 0.08],
    [0.5, 3, 0.45],
  ],
  [STEAM]: [
    [0.54, 0.54, 0.64],
    [3, 3, 3],
  ],
};
function orb(B: Batch, p: Point, size: number, el: number, light: number, t: number) {
  const at = (u: number, v: number) => offset(B, p, u * size, v * size);
  const [rim, hot] = cores[el] ?? cores[STEAM];
  const breath = 1 + 0.09 * Math.sin(8 * t);
  B.blob(B.tintBuf, ...p, 0.22 * size, rim, unit(light), 0.32);
  B.blob(B.glowBuf, ...p, 0.48 * size * breath, rim, 0.56 * light);
  B.blob(B.glowBuf, ...p, 0.15 * size * breath, hot, light, 0.16);
  B.blob(B.glowBuf, ...at(-0.025, 0.032), 0.066 * size, lilac, light);
  // Loose sparks drift away from each core without tracing its path.
  for (let i = 0; i < 6; i++) {
    const f = (t * (1.2 + i * 0.14) + i * 0.38) % 1;
    const a = i * 2.4 + f;
    const rise = el === EL.fire || el === STEAM ? 0.42 : el === EL.water ? -0.35 : 0;
    const q = at(0.36 * f * Math.cos(a), f * (rise + 0.25 * Math.sin(a)));
    B.blob(B.glowBuf, ...q, size * (0.055 - 0.03 * f), hot, light * Math.sin(Math.PI * f));
  }
  if (el === EL.lightning) {
    for (let i = 0; i < 5; i++) {
      const a = (i * TAU) / 5 + 0.47 * Math.sin(Math.floor(t * 28) * 7 + i * 17);
      const ray = (u: number, v: number) => at(Math.cos(a) * u - Math.sin(a) * v, Math.sin(a) * u + Math.cos(a) * v);
      B.ribbon(B.glowBuf, [p, ray(0.135, 0.048), ray(0.144, -0.023), ray(0.274, 0.047)], 0.043, hot, light, hot, light, 0.014);
    }
  }
}

interface Strike {
  tick: number;
  x: number;
  z: number;
  x2: number;
  z2: number;
  el: number;
}
export class SigilOrbit {
  private readonly strikes = new TickList<Strike>(
    (s) => s,
    () => 0.7,
  );

  dispose() {}
  rewind(tick: number) {
    this.strikes.rewind(tick);
  }
  reset() {
    this.rewind(-1);
  }

  afterStep(w: World) {
    const tick = w.clock[0];
    if (this.strikes.items.at(-1)?.tick === tick) this.rewind(tick - 1);
    for (const e of w.events)
      if (e.ev === EV.orbital && e.kind === 'zap') {
        this.strikes.push({
          tick,
          x: e.x,
          z: e.y,
          x2: e.x2 ?? e.x,
          z2: e.y2 ?? e.y,
          el: devicePayload(e)?.scald ? STEAM : (e.look ?? EL.lightning),
        });
      }
    if (tick % 30 === 0) {
      this.strikes.prune(tick);
    }
  }

  draw(w: World, B: Batch, t: number, at: (i: number) => [number, number], palette: (el: number) => Pal, standin: boolean) {
    if (standin) return;
    const d = w.devices,
      light = K.uKOrbit.v;
    for (let k = 0; k < MAX_DEVICES; k++) {
      const age = t - d.born[k] / 60;
      if (d.type[k] !== DEVICE.orbital) continue;
      const owner = d.owner[k];
      if (owner < 0 || !w.bodies.kind[owner]) continue;
      const [x, z] = at(owner),
        h = B.ground(x, z) + H;
      const el = steamCore(w, k) ? STEAM : d.look[k];
      for (let p = 0; p < d.charges[k]; p++) {
        const angle = orbitAngle(w, k, p) * TAU,
          size = unit((age - 0.08 - (0.14 * p) / d.charges[k]) / 0.15);
        if (size > 0) {
          const center = polar(x, h + 0.07 * Math.sin(t * 4 + p), z, R, angle);
          orb(B, center, size, el, light, t + p);
        }
      }
    }
    for (let i = 0; i < MAX_SEATS; i++) {
      const n = w.seats.motes[i];
      if (!n || !w.seats.active[i] || !w.bodies.kind[i]) continue;
      const [x, z] = at(i),
        h = B.ground(x, z) + 1.85,
        a = t * 1.8;
      for (let p = 0; p < n; p++) {
        const angle = a + (TAU * p) / n;
        const center = polar(x, h, z, 1.04, angle);
        B.blob(B.tintBuf, ...center, 0.14, violet, K.uKMotes.v);
        B.blob(B.glowBuf, ...center, 0.26, violet, K.uKMotes.v * 0.72);
        B.blob(B.glowBuf, ...center, 0.082, lilac, K.uKMotes.v * 2);
      }
    }
    for (const s of this.strikes.items) {
      const age = t - s.tick / 60;
      if (age < 0 || age >= 0.24) continue;
      const start: Point = [s.x, B.ground(s.x, s.z) + H, s.z],
        end: Point = [s.x2, B.ground(s.x2, s.z2) + 1, s.z2];
      const u = unit(age / 0.07),
        p: Point = [s.x + (s.x2 - s.x) * u, start[1] + (end[1] - start[1]) * u, s.z + (s.z2 - s.z) * u];
      const power = light * (1 - age / 0.24),
        [mid, hot] = cores[s.el] ?? [palette(s.el).mid, palette(s.el).light];
      B.ribbon(B.glowBuf, [start, p], 0.16, mid, 0, hot, power, 0.04);
      B.blob(B.glowBuf, ...p, 0.36, mid, power * 1.6);
      B.blob(B.glowBuf, ...p, 0.14, hot, power * 3);
      for (let j = 0; j < 7; j++) {
        const a = j * 2.7,
          r = u * (0.26 + 0.25 * (j % 3));
        B.ribbon(B.glowBuf, [p, offset(B, p, r * Math.cos(a), r * Math.sin(a))], 0.072, hot, 2 * power, mid, power, 0);
      }
    }
  }
}
