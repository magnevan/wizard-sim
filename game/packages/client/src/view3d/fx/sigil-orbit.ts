/** Sigil's moving diagrams. Only strikes and the afterglow of amplification outlive their sim state. */
import * as THREE from 'three';
import {
  DEVICE,
  EL,
  EV,
  MAX_DEVICES,
  MAX_SEATS,
  PF,
  PHASE,
  STRUCT,
  compile,
  queueFromCounts,
  orbitAngle,
  specOf,
  type World,
} from '@wizard-sim/sim';
import { orbitKnobs as K } from './knobs3d';
import { devicePayload, steamCore } from './device-events';
import { FX_U } from './stage';
import type { Batch, RGB } from './standins-batch';
import type { Pal } from './standins';
import { TickList } from './tick-list';

type Point = [number, number, number];
const TAU = Math.PI * 2,
  R = STRUCT.orbitRadius,
  H = 1.38;
const violet: RGB = [0.658, 0, 1],
  ink: RGB = [0.24, 0.002, 0.49],
  lilac: RGB = [1, 0.68, 1];
const unit = (v: number) => Math.max(0, Math.min(1, v));
const polar = (x: number, h: number, z: number, r: number, a: number): Point => [x + r * Math.cos(a), h, z + r * Math.sin(a)];
function offset(B: Batch, [x, h, z]: Point, u: number, v: number): Point {
  const r = B.right,
    s = B.up;
  return [x + r.x * u + s.x * v, h + r.y * u + s.y * v, z + r.z * u + s.z * v];
}

function chalk(B: Batch, path: Point[], width: number, light: number) {
  B.filament(path, width * 0.72, light);
}

function node(B: Batch, p: Point, r: number, light: number, flare = false) {
  B.blob(B.tintBuf, ...p, 2 * r, violet, Math.min(1, light));
  B.blob(B.glowBuf, ...p, 3 * r, violet, 0.65 * light);
  B.blob(B.glowBuf, ...p, r, lilac, 2.6 * light);
  if (flare)
    for (const [u, v] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      B.ribbon(B.glowBuf, [p, offset(B, p, u * r * 2, v * r * 2.6)], r * 0.37, lilac, light * 2, violet, 0, 0);
    }
}

function track(B: Batch, x: number, h: number, z: number, r: number, phase: number, start: number, end: number, light: number) {
  const at = (u: number) => polar(x, h, z, r, phase + TAU * u);
  const n = Math.ceil((end - start) * 64);
  if (n <= 0) return;
  chalk(
    B,
    Array.from({ length: n + 1 }, (_, i) => at(start + ((end - start) * i) / n)),
    0.025,
    light,
  );
  for (let i = 0; i < 8; i++) if (i / 8 >= start && i / 8 <= end) node(B, at(i / 8), 0.046, light);
  if (end < 1) node(B, at(end), 0.16, light, true);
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
  const corners = [at(0, 0.42), at(0.36, 0), at(0, -0.42), at(-0.36, 0)];
  for (let i = 0; i < 4; i++) {
    B.tri(B.tintBuf, p, corners[i], corners[(i + 1) % 4], [0.062, 0.002, 0.135], unit(light));
    node(B, corners[i], 0.048 * size, light);
  }
  chalk(B, [...corners, corners[0]], 0.03 * size, light);
  const [rim, hot] = cores[el] ?? cores[STEAM];
  const jewel = [at(0, 0.32), at(0.26, 0), at(0, -0.32), at(-0.26, 0)];
  for (let i = 0; i < 4; i++) {
    B.tri(B.glowBuf, p, jewel[i], jewel[(i + 1) % 4], hot, light, rim, light, i % 2 ? ink : rim, light);
  }
  B.blob(B.glowBuf, ...p, 0.56 * size, rim, 0.38 * light);
  B.blob(B.glowBuf, ...p, 0.135 * size, hot, light);
  if (el === EL.lightning) {
    for (let i = 0; i < 5; i++) {
      const a = (i * TAU) / 5 + 0.47 * Math.sin(Math.floor(t * 28) * 7 + i * 17);
      const ray = (u: number, v: number) => at(Math.cos(a) * u - Math.sin(a) * v, Math.sin(a) * u + Math.cos(a) * v);
      B.ribbon(B.glowBuf, [p, ray(0.135, 0.048), ray(0.144, -0.023), ray(0.274, 0.047)], 0.043, hot, light, hot, light, 0.014);
    }
  } else if (el === EL.fire) B.tri(B.glowBuf, at(-0.12, 0), at(0.05, 0.26), at(0.1, 0), hot, light);
}

interface Strike {
  tick: number;
  owner: number;
  x: number;
  z: number;
  x2: number;
  z2: number;
  el: number;
  last: boolean;
}
interface Pass {
  tick: number;
  slot: number;
  born: number;
}

/** Project the beam onto its actual clipped segment, as in rayThroughLens. */
function crossing(w: World, x: number, z: number) {
  const s = w.seats,
    b = w.bodies,
    m = w.missiles;
  const near = (u: number, v: number) => Math.hypot(x - u, z - v) <= STRUCT.lensRadius;
  for (let j = 0; j < m.alive.length; j++) if (m.alive[j] && m.flags[j] & PF.lensed && near(m.x[j], m.y[j])) return true;
  function beam(u: number, v: number, ex: number, ez: number) {
    const dx = ex - u,
      dz = ez - v;
    const t = ((x - u) * dx + (z - v) * dz) / (dx * dx + dz * dz);
    return t >= 0 && t <= 1 && near(u + t * dx, v + t * dz);
  }
  for (let i = 0; i < MAX_SEATS; i++) {
    if (s.phase[i] !== PHASE.channel || specOf(w, i).shape !== 'beam') continue;
    if (beam(b.x[i], b.y[i], s.chanEndX[i], s.chanEndY[i])) return true;
  }
  const d = w.devices;
  for (let k = 0; k < MAX_DEVICES; k++) {
    if (
      d.type[k] === DEVICE.turret &&
      d.chan[k] > 0 &&
      beam(d.x[k], d.y[k], d.x2[k], d.y2[k]) &&
      compile(queueFromCounts(d.els, k), 'force').shape === 'beam'
    )
      return true;
  }
  return false;
}

/** Small magnifying discs in the stage's pixel-offset pass. The bend goes to zero before the star. */
function glass() {
  const material = new THREE.ShaderMaterial({
    uniforms: { ...FX_U },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    vertexShader: `
      varying vec2 p; varying float depth;
      void main(){
        p = position.xy;
        vec4 center = modelViewMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
        depth = -center.z;
        center.xy += p * instanceMatrix[0][0];
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `
      #include <packing>
      uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear,uFar;
      varying vec2 p; varying float depth;
      void main(){
        float scene = -perspectiveDepthToViewZ(texture2D(uDepth,gl_FragCoord.xy/uRes).r,uNear,uFar);
        if(depth > scene+.12) discard;
        gl_FragColor = vec4(-p * (1.-dot(p,p)) * 6.,1.,1.);
      }`,
  });
  const mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 40), material, MAX_DEVICES);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}

export class SigilOrbit {
  private readonly discs = glass();
  readonly haze = new THREE.Group().add(this.discs);
  private readonly strikes = new TickList<Strike>(
    (s) => s,
    () => 0.7,
  );
  private readonly passes = new TickList<Pass>(
    (s) => s,
    () => 0.4,
  );

  dispose() {
    this.discs.geometry.dispose();
    this.discs.material.dispose();
    this.discs.dispose();
  }
  rewind(tick: number) {
    this.strikes.rewind(tick);
    this.passes.rewind(tick);
  }
  reset() {
    this.rewind(-1);
  }

  afterStep(w: World) {
    const tick = w.clock[0],
      d = w.devices;
    if (this.strikes.items.at(-1)?.tick === tick || this.passes.items.at(-1)?.tick === tick) this.rewind(tick - 1);
    for (const e of w.events)
      if (e.ev === EV.orbital && e.kind === 'zap') {
        const last =
          !d.type.some((ty, k) => ty === DEVICE.orbital && d.owner[k] === e.who) &&
          !this.strikes.some((s) => s.tick === tick && s.owner === e.who);
        this.strikes.push({
          tick,
          owner: e.who,
          x: e.x,
          z: e.y,
          x2: e.x2 ?? e.x,
          z2: e.y2 ?? e.y,
          el: devicePayload(e)?.scald ? STEAM : (e.look ?? EL.lightning),
          last,
        });
      }
    for (let k = 0; k < MAX_DEVICES; k++)
      if (d.type[k] === DEVICE.lens && crossing(w, d.x[k], d.y[k])) {
        this.passes.push({ tick, slot: k, born: d.born[k] });
      }
    if (tick % 30 === 0) {
      this.strikes.prune(tick);
      this.passes.prune(tick);
    }
  }

  draw(w: World, B: Batch, t: number, at: (i: number) => [number, number], palette: (el: number) => Pal, standin: boolean) {
    this.discs.visible = false;
    this.discs.count = 0;
    if (standin) return;
    const d = w.devices,
      light = K.uKOrbit.v;
    for (let k = 0; k < MAX_DEVICES; k++) {
      const age = t - d.born[k] / 60;
      if (d.type[k] === DEVICE.lens) {
        let flash = 0;
        for (const p of this.passes.items) if (p.slot === k && p.born === d.born[k]) flash = unit(1 - (t - p.tick / 60) / 0.24);
        this.lens(B, d.x[k], d.y[k], age, flash);
      }
      if (d.type[k] !== DEVICE.orbital) continue;
      const owner = d.owner[k];
      if (owner < 0 || !w.bodies.kind[owner]) continue;
      const [x, z] = at(owner),
        h = B.ground(x, z) + H,
        a = d.phase[k] * TAU;
      let first = true,
        born = d.born[k];
      for (let j = 0; j < MAX_DEVICES; j++)
        if (d.type[j] === DEVICE.orbital && d.owner[j] === owner) {
          if (j < k) first = false;
          born = Math.min(born, d.born[j]);
        }
      if (first) track(B, x, h, z, R, a, 0, unit((t - born / 60) / 0.29), light * 0.86);
      for (let p = 0; p < d.charges[k]; p++) {
        const angle = orbitAngle(w, k, p) * TAU,
          size = unit((age - 0.08 - (0.14 * p) / d.charges[k]) / 0.15);
        if (size > 0) {
          for (const side of [-1, 1]) {
            const trail = Array.from({ length: 16 }, (_, j) => {
              const f = j / 15;
              return polar(x, h + side * 0.21 * (1 - f), z, R + side * 0.06 * Math.sin(f * Math.PI), angle - f * 0.81);
            });
            B.filament(trail, 0.032 * size, light, lilac, 0, 0.008);
          }
          orb(B, polar(x, h, z, R, angle), size, steamCore(w, k) ? STEAM : d.look[k], light, t);
        }
      }
    }
    this.discs.visible = this.discs.count > 0;
    if (this.discs.visible) this.discs.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < MAX_SEATS; i++) {
      const n = w.seats.motes[i];
      if (!n || !w.seats.active[i] || !w.bodies.kind[i]) continue;
      const [x, z] = at(i),
        h = B.ground(x, z) + 1.85,
        a = t * 1.8;
      track(B, x, h, z, 1.04, a, 0, 1, K.uKMotes.v * 0.38);
      for (let p = 0; p < n; p++) {
        const angle = a + (TAU * p) / n;
        const center = polar(x, h, z, 1.04, angle);
        const corners = Array.from({ length: 5 }, (_, j) => offset(B, center, 0.145 * Math.sin((j * TAU) / 4), 0.218 * Math.cos((j * TAU) / 4)));
        chalk(B, corners, 0.025, K.uKMotes.v);
        node(B, center, 0.105, K.uKMotes.v, true);
      }
    }
    for (const s of this.strikes.items) {
      const age = t - s.tick / 60;
      if (age < 0 || age > 0.55) continue;
      if (age < 0.24) {
        const start: Point = [s.x, B.ground(s.x, s.z) + H, s.z],
          end: Point = [s.x2, B.ground(s.x2, s.z2) + 1, s.z2];
        const u = unit(age / 0.07),
          p: Point = [s.x + (s.x2 - s.x) * u, start[1] + (end[1] - start[1]) * u, s.z + (s.z2 - s.z) * u];
        const power = light * (1 - age / 0.24),
          [mid, hot] = cores[s.el] ?? [palette(s.el).mid, palette(s.el).light];
        chalk(B, [start, p], 0.07, power);
        B.blob(B.glowBuf, ...p, 0.36, mid, power * 1.6);
        B.blob(B.glowBuf, ...p, 0.14, hot, power * 3);
        for (let j = 0; j < 7; j++) {
          const a = j * 2.7,
            r = u * (0.26 + 0.25 * (j % 3));
          B.ribbon(B.glowBuf, [p, offset(B, p, r * Math.cos(a), r * Math.sin(a))], 0.072, hot, 2 * power, mid, power, 0);
        }
      }
      if (s.last) {
        const [x, z] = at(s.owner),
          h = B.ground(x, z) + H,
          u = age / 0.55,
          phase = Math.atan2(s.z - z, s.x - x);
        track(B, x, h, z, R, phase, unit(1.6 * u), 1, light * (1 - u));
        for (let j = 0; j < 44; j++) {
          const f = u - j / 72;
          if (f < 0) break;
          const p = polar(x, h + f * Math.sin(j * 37), z, R + f * 0.48, phase + (TAU * j) / 44 + f);
          B.blob(B.glowBuf, ...p, 0.065, lilac, light * (1 - u) * 2);
        }
      }
    }
  }

  previewLens(B: Batch, x: number, z: number) {
    const c: Point = [x, B.ground(x, z) + 1.43, z];
    for (const scale of [1, 0.78, 0.42]) {
      const r = STRUCT.lensRadius * 1.2 * scale;
      chalk(
        B,
        Array.from({ length: 49 }, (_, i) => offset(B, c, r * Math.cos((i * TAU) / 48), r * Math.sin((i * TAU) / 48))),
        0.028,
        0.46 * K.uKLens.v,
      );
    }
  }

  private lens(B: Batch, x: number, z: number, age: number, flash: number) {
    const rise = unit(age / 0.28),
      g = B.ground(x, z),
      power = K.uKLens.v;
    const c: Point = [x, g + 1.43 * rise, z],
      r = STRUCT.lensRadius * 1.2 * rise;
    for (const radius of [0.7, 0.46]) {
      chalk(
        B,
        Array.from({ length: 49 }, (_, j) => polar(x, g + 0.055, z, radius, (TAU * j) / 48)),
        0.025,
        power * 0.8,
      );
    }
    if (!r) return;
    const at = (a: number, radius: number) => offset(B, c, r * radius * Math.cos(a), r * radius * Math.sin(a));
    const light = power * (0.86 + flash * (0.85 + 0.3 * Math.cos(age * 24)));
    this.discs.setMatrixAt(this.discs.count++, new THREE.Matrix4().makeScale(r * 0.46, 1, 1).setPosition(...c));
    const circle = (radius: number, width: number, strength: number) =>
      chalk(
        B,
        Array.from({ length: 65 }, (_, i) => at((i * TAU) / 64, radius)),
        width,
        strength,
      );
    circle(1, 0.042, light);
    circle(0.78, 0.03, light * 0.82);
    circle(0.46, 0.022, light * 0.7);
    // Off-axis reflection on the refracting aperture.
    for (const a of [3.56, 0.53]) {
      const arc = Array.from({ length: 16 }, (_, j) => at(a + j * 0.05, 0.39));
      B.ribbon(B.glowBuf, arc, 0.055, lilac, 0.85 * light, violet, 0, 0.005);
    }
    for (let j = 0; j < 4; j++) {
      const a = (j * TAU) / 4;
      chalk(B, [at(a, 1.23), at(a - 0.11, 1), at(a, 0.85), at(a + 0.11, 1), at(a, 1.23)], 0.032, light);
      node(B, at(a, 1), 0.088, light, true);
    }
    if (flash) {
      circle(1.08 + 0.17 * (1 - flash), 0.036, power * flash);
      node(B, c, 0.29, power * flash, true);
    }
    for (let i = 0; i < 7; i++) {
      const a = (i * TAU) / 7 + age * 0.34;
      chalk(B, [at(a, 0.78), at(a + (2 * TAU) / 7, 0.78)], 0.02, light * 0.83);
      node(B, at(a, 0.78), 0.081, light);
      const b = a - age * 0.58;
      for (let j = 0; j < 3; j++) {
        const u = b + (j * TAU) / 21;
        const rune = [at(u - 0.055, 0.89), at(u, 0.96), at(u + 0.055, 0.89)];
        if (!j) rune.push(at(u, 0.82), rune[0]);
        else rune.push(at(u + 0.055, 0.83));
        chalk(B, rune, 0.019, light * 0.85);
      }
      const foot = polar(x, g + 0.055, z, 0.7, a);
      node(B, foot, 0.064, power);
      chalk(B, [foot, polar(x, g + 0.055, z, 0.7, a + (2 * TAU) / 7)], 0.024, power * 0.65);
    }
  }
}
