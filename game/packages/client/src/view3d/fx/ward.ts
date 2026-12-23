import * as THREE from 'three';
import { ARMS, DISPELLED, EL, EV, MAX_SEATS, N_EL, WARD, opened, type World } from '@wizard-sim/sim';
import { bodyHeight } from '../hud-marks';
import { glassCoats, holdOf } from './force-field';
import type { StandinFrame } from './standins';
import type { Batch, RGB } from './standins-batch';
import { sceneX, sceneZ } from '../scene-map';
import { surface, wardKnobs } from './ward-glass';
import { FirstUse } from './first-use';

// Same order as the field's coats, followed by physical resistance.
const dyes: RGB[] = [
  [1, 0.52, 0.04],
  [1, 0.12, 0.005],
  [0.42, 0.82, 1],
  [0.01, 0.47, 0.83],
  [0.49, 0.08, 1],
  [0.13, 0.92, 0.19],
  [1, 0.026, 0.37],
  [0.96, 0.69, 0.55],
  [0.61, 0.31, 0.12],
];
const resistance = [8, 1, 2, 4, 6];
/** Life's coat id: it has no colour of its own here, since the wizard grows (bodies.ts) and the health bar gets a segment (hud-marks.ts). */
const LIFE = 5;
interface Contact { dx: number; dz: number }
interface Skin extends Contact {
  tick: number;
  born: number;
  kind: number;
  shots: number;
  dye: number;
  hit: number;
  simultaneous?: Contact[];
}
interface Break extends Contact {
  tick: number;
  x: number;
  z: number;
  height: number;
  dye: number;
  faint: boolean;
  /** The wearer was opened (Sigil + Arcane): the glass peels off instead of bursting. */
  peel: boolean;
  simultaneous?: Contact[];
}
type At = (i: number) => [number, number];

export class WardFx {
  readonly group = new THREE.Group();
  private meshes: { mesh: THREE.Mesh; material: THREE.ShaderMaterial; source: THREE.Mesh; outer?: THREE.Mesh[] }[] = [];
  /**
   * One of each look on a mesh that is never drawn, so its program is there before the first wearer and stays after the
   * last. The loading screen compiles the mirror, each element follows in play, and a mix once it is worn.
   * why: code/2026-12-23-shields-ready-soon-after-load
   */
  private looks = new Map<string, THREE.Mesh>();
  /** Those meshes, in no scene (a frame shouldn't walk them), but for the mirror, which the warm-up has to find. */
  private readonly kept = new THREE.Group();
  private readonly shape = new THREE.BufferGeometry();
  /** Compiles the elements without holding up a frame (Spells3D sets it going). */
  readonly firstUse = new FirstUse();
  // Two independent histories per body. Keep the last state before the rollback window too.
  private log = new Map<number, Skin[]>();
  private ends: Break[] = [];

  constructor() {
    for (const name of ['position', 'normal']) this.shape.setAttribute(name, new THREE.BufferAttribute(new Float32Array(9), 3));
    for (let id = 0; id < 8; id++) this.keep(id ? [id] : []);
  }

  private keep(ids: number[]): THREE.Mesh {
    const key = ids.join('.');
    let mesh = this.looks.get(key);
    if (!mesh) {
      // (skinned, as a wizard's body is: that is part of the program)
      mesh = new THREE.SkinnedMesh(this.shape, surface(ids));
      mesh.name = 'ward.kept'; mesh.visible = false;
      this.looks.set(key, mesh);
      if (ids.length) { this.kept.add(mesh); this.firstUse.later(mesh); } else this.group.add(mesh);
    }
    return mesh;
  }

  afterStep(w: World): void {
    const b = w.bodies,
      s = w.seats,
      tick = w.clock[0];
    for (let i = 0; i < b.kind.length; i++) {
      const kind = i < MAX_SEATS && b.kind[i] && s.active[i] ? s.ward[i] : 0;
      if (kind === WARD.ward || this.log.has(2 * i)) {
        this.record(w, i, false, kind === WARD.stone ? 0 : kind, kind === WARD.ward ? glassCoats(s.wardEls, i * N_EL)[0] : 0);
      }
      if (b.kind[i] && b.blessT[i]) {
        let best = 0;
        for (let c = 1; c < 5; c++) if (b.bless[i * 5 + c] > b.bless[i * 5 + best]) best = c;
        this.record(w, i, true, 1, resistance[best]);
      } else if (this.log.has(2 * i + 1)) this.record(w, i, true, 0, 0);
    }
    this.ends = this.ends.filter((e) => tick - e.tick < 1800);
  }

  private record(w: World, i: number, faint: boolean, kind: number, dye: number): void {
    const key = 2 * i + Number(faint),
      history = this.log.get(key) ?? [],
      prev = history.at(-1);
    const tick = w.clock[0],
      b = w.bodies;
    while (history.length > 1 && history[1].tick < tick - 1800) history.shift();
    if (!kind && !prev?.kind) {
      if (prev && tick - prev.tick > 1800) this.log.delete(key);
      return;
    }
    const shots = faint ? 0 : w.seats.wardHp[i];
    const raise = kind && (kind !== prev?.kind || (!faint && (prev.dye !== dye || shots > prev.shots)));
    const hit = (b.lastHit[i] > 0 && b.lastHit[i] === tick - 1 && prev?.hit !== tick);
    if (!raise && !hit && prev?.kind === kind && prev.dye === dye) return;
    let dx = prev?.dx ?? 1,
      dz = prev?.dz ?? 0;
    let simultaneous: Contact[] | undefined;
    if (hit) {
      dx = -b.lastDX[i];
      dz = -b.lastDY[i];
      if (Math.hypot(b.kx[i], b.ky[i]) > 0.01) {
        dx = -b.kx[i];
        dz = -b.ky[i];
      }
    }
    // a ward broken by a dispel goes in the dispel's own panes, when its spark arrives (dispel.ts)
    const dispelled = !faint && !kind && w.events.some((e) => e.ev === EV.dispel && e.who === i && e.amount === DISPELLED.wardBroken);
    if (prev?.kind && (!kind || raise) && !dispelled) {
      this.ends.push({ tick, x: b.x[i], z: b.y[i], height: bodyHeight(w, i), dye: prev.dye, faint, peel: !faint && !kind && opened(w, i), dx, dz, simultaneous });
    }
    history.push({
      tick,
      born: raise ? tick : (prev?.born ?? tick),
      kind,
      dye,
      shots,
      dx,
      dz,
      simultaneous,
      hit: hit ? tick : raise ? -1000 : (prev?.hit ?? -1000),
    });
    this.log.set(key, history);
  }

  rewind(tick: number): void {
    for (const [key, list] of this.log) {
      while (list.length && list[list.length - 1].tick > tick) list.pop();
      if (!list.length) this.log.delete(key);
    }
    this.ends = this.ends.filter((e) => e.tick <= tick);
  }

  reset(): void {
    this.log.clear();
    this.ends = [];
    this.group.visible = false;
  }
  dispose(): void {
    for (const mesh of this.meshes) mesh.material.dispose();
    for (const mesh of this.looks.values()) (mesh.material as THREE.Material).dispose();
    this.shape.dispose();
  }

  private flash(
    B: Batch,
    f: StandinFrame,
    x: number,
    y: number,
    z: number,
    r: number,
    hit: Contact & { simultaneous?: Contact[] },
    age: number,
    gain: number
  ): void {
    for (const other of hit.simultaneous ?? []) this.flash(B, f, x, y, z, r, other, age, gain);
    const len = Math.hypot(hit.dx, hit.dz) || 1,
      k = gain * (1 - age / 0.18);
    x += (r * hit.dx) / len;
    z += (r * hit.dz) / len;
    f.lights?.add(x, y, z, 0xffedbb, 3 * k, 3);
    B.blob(B.glowBuf, x, y, z, 0.82 * k, [1.8, 1.35, 0.48], k);
    B.blob(B.glowBuf, x, y, z, 0.42 * k, [3, 2.6, 2], k);
  }

  draw(w: World, f: StandinFrame, at: At, B: Batch): void {
    const s = w.seats,
      b = w.bodies;
    let used = 0;
    for (const [key, list] of this.log) {
      const a = list.at(-1);
      if (!a?.kind) continue;
      const i = key >> 1,
        faint = key & 1,
        [x, z] = at(i),
        h = bodyHeight(w, i);
      const coat = faint ? [a.dye, 0.65, 0, 0] : glassCoats(s.wardEls, i * N_EL);
      const worn = coat.filter((id, j) => j % 2 === 0 && id > 0 && id < 8);
      // until its program is ready it wears its lead elements alone, or the bare mirror
      let ids = worn;
      while (ids.length && !this.firstUse.ready(this.keep(ids))) ids = ids.slice(0, -1);
      const name = 'ward.' + (ids.join('.') || (faint ? 'physical' : 'mirror'));
      const source = f.wardMesh?.(i);
      if (!source) continue;
      let slot = this.meshes[used];
      if (!slot || slot.source !== source) {
        if (slot) {
          this.group.remove(slot.mesh); for (const o of slot.outer ?? []) this.group.remove(o);
          slot.material.dispose();
        }
        // A shallow clone shares the geometry, skeleton and bind transform.
        // Keep its matrix in scene space for skinning, then shift into FX space in GLSL.
        const material = surface(ids);
        const mesh = source.clone(false);
        mesh.material = material;
        mesh.matrixAutoUpdate = false;
        mesh.castShadow = mesh.receiveShadow = false;
        mesh.name = name;
        this.group.add(mesh);
        slot = this.meshes[used] = { mesh, material, source };
      } else if (slot.mesh.name !== name) {
        slot.material.dispose();
        slot.mesh.material = slot.material = surface(ids);
        slot.mesh.name = name;
      }
      used++;
      const { mesh, material } = slot;
      mesh.visible = true;
      const strength = faint
        ? Math.sqrt(Math.min(1, b.bless[i * 5 + resistance.indexOf(a.dye)] / ARMS.blessRate))
        : holdOf(w, s.wardBy[i]);
      const r = 0.66, halfHeight = h * 0.5;
      const y = B.ground(x, z) + halfHeight;
      const U = material.uniforms, dt = Math.max(0, f.t - a.hit / 60);
      source.updateWorldMatrix(true, false);
      mesh.matrix.copy(source.matrixWorld);
      mesh.matrixWorldNeedsUpdate = true;
      U.origin.value.set(sceneX(0), 0, sceneZ(0));
      U.center.value.set(x, y, z, halfHeight);
      const age = Math.max(0, f.t - a.born / 60);
      if (!faint && !wardKnobs.k.uKLook.v) spill(B, x, y, z, r, h, age, strength, coat);
      U.uTime.value = f.t;
      U.coat.value.fromArray(coat);
      U.state.value.set(strength, age, faint, Number(!faint && !!s.wardEls[i * N_EL + EL.life - 1]));
      if (coat.length > 4) U.extras.value.set(coat[4], coat[5], coat[6] ?? 0, coat[7] ?? 0);
      U.dye.value.fromArray(dyes[a.dye]);
      const hues = worn.filter((id) => id !== LIFE);
      hues.slice(0, 4).forEach((id, n) => U.hues.value[n].fromArray(dyes[id]));
      U.hueN.value = Math.min(4, hues.length);
      const len = Math.hypot(a.dx, a.dz) || 1;
      U.strike.value.set(a.dx / len, -0.08, a.dz / len, dt);
      const outside = !faint && hues.length > 0 && wardKnobs.k.uKLook.v === 2;
      // each shell lays down its depth first and then colours only its nearest layer, so folds never show through each other
      if (outside && !slot.outer) slot.outer = [0.15, 0.09, 0.04].flatMap((d, n) => [false, true].map((ink) => {
        const o = source.clone(false), m = surface(ids);
        o.geometry = smooth(source.geometry);
        o.matrixAutoUpdate = false; o.castShadow = o.receiveShadow = false; o.name = 'ward.outer'; m.side = THREE.BackSide;
        m.colorWrite = ink; m.depthWrite = !ink; m.depthFunc = ink ? THREE.EqualDepth : THREE.LessEqualDepth;
        o.renderOrder = 20 + 2 * n + Number(ink);
        Object.assign(m.uniforms, { ...U, outer: { value: d } }); o.material = m; this.group.add(o);
        return o;
      }));
      for (const o of slot.outer ?? []) { o.visible = outside; o.matrix.copy(mesh.matrix); o.matrixWorldNeedsUpdate = true; }
      if (!faint && hues.length) {
        const look = wardKnobs.k.uKLook.v;
        if (look === 1) arcOver(B, x, y - halfHeight, z, f.t, age, strength, hues);
        if (look === 3) ringRound(B, x, y - halfHeight, z, f.t, age, strength, hues);
        if (look === 4) ringFeet(B, x, z, f.t, age, strength, hues);
      }
      // Each bolt carries a separate glint, even when a second hits before the first ripple fades.
      for (let j = list.length - 1; j >= 0 && list[j].tick >= (f.t - 0.18) * 60; j--) {
        const hit = list[j];
        if (hit.tick !== hit.hit || hit.born !== a.born) continue;
        this.flash(B, f, x, y, z, r, hit, Math.max(0, f.t - hit.tick / 60), faint ? 0.45 : 1);
      }
      if (U.state.value.w && !wardKnobs.k.uKLook.v) {
        for (let j = 0; j < 19; j++) {
          const p = (age * 0.47 + j * 0.013) % 1,
            angle = j * 2.4 + p * 2;
          const size = Math.sin(p * Math.PI) * (0.092 + 0.065 * (j % 3));
          B.blob(
            B.glowBuf,
            x + r * Math.cos(angle),
            y + h * (p - 0.5),
            z + r * Math.sin(angle),
            size,
            [1.2, 1.7, 0.28],
            strength
          );
        }
      }
    }
    for (; used < this.meshes.length; used++) this.meshes[used].mesh.visible = false;
    for (const e of this.ends) {
      const t = f.t - e.tick / 60;
      if (e.peel) { peel(B, e, t); continue; }
      if (t < 0 || t > 0.72) continue;
      const g = B.ground(e.x, e.z),
        fade = (1 - t / 0.72) * (e.faint ? 0.22 : 1);
      if (t < 0.18) this.flash(B, f, e.x, g + e.height * 0.52, e.z, 0.55, e, t, e.faint ? 0.12 : 1.5);
      for (let j = 0; j < (e.faint ? 9 : 36); j++) {
        const angle = j * 2.4 + e.tick,
          spin = angle + t * (7 + (j % 8));
        const y = g + e.height * (0.15 + (0.78 * ((j * 13) % 37)) / 37) + t * (1 + (j % 4)) - 6 * t * t;
        if (y < g + 0.12) continue;
        const r = 0.42 + (2 + (j % 5) * 0.56) * t,
          x = e.x + r * Math.sin(angle),
          z = e.z + r * Math.cos(angle);
        const size = (0.18 + 0.072 * (j % 4)) * (e.faint ? 0.48 : 1) * Math.sqrt(1 - t / 0.72),
          dx = size * Math.cos(spin),
          dy = size * Math.sin(spin);
        B.tri(
          B.glowBuf,
          [x - dx, y - dy, z],
          [x + dx, y + dy, z],
          [x - dy * 0.58, y + dx * 0.58, z + size * 0.6],
          [0.15, 0.056, 0.025],
          fade,
          [2.4, 2.1, 1.7],
          fade,
          dyes[e.dye],
          fade
        );
        B.tri(
          B.glowBuf,
          [x - dx, y - dy, z],
          [x + dx, y + dy, z],
          [x + dy * 0.38, y - dx * 0.38, z - size * 0.6],
          dyes[e.dye],
          fade,
          [0.13, 0.045, 0.01],
          fade,
          dyes[e.dye],
          fade * 0.55
        );
      }
    }
  }
}

type V3 = [number, number, number];
/** The same body with one normal per point in space, so a shell pushed out along them has no cracks at hard edges. */
const smoothed = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
function smooth(g: THREE.BufferGeometry): THREE.BufferGeometry {
  let out = smoothed.get(g);
  if (out) return out;
  out = g.clone();
  const p = g.attributes.position, n = g.attributes.normal, sum = new Map<string, THREE.Vector3>(), v = new THREE.Vector3();
  const key = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((c) => Math.round(c * 2000)).join();
  for (let i = 0; i < p.count; i++) { const k = key(i); v.fromBufferAttribute(n, i); const q = sum.get(k); if (q) q.add(v); else sum.set(k, v.clone()); }
  const flat = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) v.copy(sum.get(key(i))!).normalize().toArray(flat, 3 * i);
  out.setAttribute('normal', new THREE.BufferAttribute(flat, 3));
  smoothed.set(g, out);
  return out;
}
/** A curve of light: `on(a, r)` places angle a at r u off its middle line; bright in the middle, soft at both sides, `k(f)` its width and strength along it (f 0..1). */
function lightCurve(B: Batch, on: (a: number, r: number) => V3, a0: number, a1: number, dyeAt: RGB | ((f: number) => RGB), live: number, w: number, k: (f: number) => number, hot: (f: number) => number): void {
  const N = 40, prof: [number, number, number][] = [[-1, 0, 0], [-0.3, 0.42, 0.95], [0, 0.5, 1], [0.3, 0.42, 0.95], [1, 0, 0]];
  for (let j = 0; j < N; j++) {
    const f0 = j / N, f1 = (j + 1) / N, m = (f0 + f1) / 2, k0 = k(f0), k1 = k(f1), a = live * Math.min(1, 1.3 * k(m)), h = hot(m), dye = typeof dyeAt === 'function' ? dyeAt(m) : dyeAt;
    if (a < 0.01) continue;
    const p0 = a0 + (a1 - a0) * f0, p1 = a0 + (a1 - a0) * f1;
    const quads = (buf: Batch['glowBuf'], scale: number, col: RGB, gain: number, c: 1 | 2): void => {
      for (let n = 0; n + 1 < prof.length; n++) {
        const [r0, ...u] = prof[n], [r1, ...v] = prof[n + 1];
        B.quad(buf, on(p0, r0 * w * scale * k0), on(p1, r0 * w * scale * k1), on(p1, r1 * w * scale * k1), on(p0, r1 * w * scale * k0), col, a * gain * u[c - 1], col, a * gain * v[c - 1]);
      }
    };
    quads(B.glowBuf, 2.6, dye, 0.55, 1);
    quads(B.tintBuf, 1, dye, 1, 2);
    quads(B.glowBuf, 0.55, [0.6 * dye[0] + 1.1 * h, 0.6 * dye[1] + 1.05 * h, 0.6 * dye[2] + 0.95 * h], 0.4 + 0.6 * h, 2);
  }
}
/** A light running along a curve at f = p (0..1). */
const runner = (p: number, wide = 0.12) => (f: number): number => { const d = Math.abs(((f - p + 1.5) % 1) - 0.5); return Math.exp(-((d / wide) ** 2)); };

/** The colour at p (turns, any number) of a loop through the worn elements, each held a while and then melting into the next. */
function flow(ids: number[], p: number): RGB {
  const at = (((p % 1) + 1) % 1) * ids.length, n = Math.floor(at), e = Math.max(0, Math.min(1, (at - n - 0.25) * 2)), k = e * e * (3 - 2 * e);
  const a = dyes[ids[n % ids.length]], b = dyes[ids[(n + 1) % ids.length]];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}
/** A half arc over the head. A mix's colours flow along it. */
function arcOver(B: Batch, x: number, g: number, z: number, t: number, age: number, hold: number, ids: number[]): void {
  const R = B.right, U = B.up, open = 1 - (1 - Math.min(1, age / 0.35)) ** 3, live = open * Math.sqrt(hold);
  // drawn a step nearer the camera, or a goblin right behind the wizard covers half of it
  const d = new THREE.Vector3(B.eye.x - x, B.eye.y - g - 2.5, B.eye.z - z).normalize().multiplyScalar(1.2);
  x += d.x; g += d.y; z += d.z;
  const on = (a: number, r: number): V3 => {
    const q = 1.2 + r, c = q * Math.sin(a), s = q * Math.cos(a);
    return [x + R.x * c + U.x * s, g + 1.55 + R.y * c + U.y * s, z + R.z * c + U.z * s];
  };
  lightCurve(B, on, -1.2 * open, 1.2 * open, (f) => flow(ids, f - 0.16 * t), live * (0.9 + 0.1 * Math.sin(2.2 * t)), 0.15, (f) => Math.sin(Math.PI * f) ** 0.8, runner(-0.2 + 1.4 * ((t * 0.4) % 1)));
}
/** A slim ring round the shoulders, tilting slowly; the body hides its far side. A mix shares one ring. */
function ringRound(B: Batch, x: number, g: number, z: number, t: number, age: number, hold: number, ids: number[]): void {
  const open = 1 - (1 - Math.min(1, age / 0.4)) ** 3, live = open * Math.sqrt(hold), part = Math.PI * 2 / ids.length;
  const on = (a: number, r: number): V3 => {
    const q = (0.98 + 0.25 * (1 - open)), tilt = 0.13 * Math.sin(a + 0.7 * t);
    return [x + q * Math.cos(a) + B.up.x * r, g + 1.02 + tilt + B.up.y * r, z + q * Math.sin(a) + B.up.z * r];
  };
  ids.forEach((id, n) => lightCurve(B, on, t * 0.5 + n * part, t * 0.5 + (n + 1) * part, dyes[id], live, 0.085, () => 0.9, runner((t * 0.35) % 1, 0.08)));
}
/** A thin ring on the floor round the feet. A mix shares one ring. */
function ringFeet(B: Batch, x: number, z: number, t: number, age: number, hold: number, ids: number[]): void {
  const open = 1 - (1 - Math.min(1, age / 0.4)) ** 3, live = open * Math.sqrt(hold), part = Math.PI * 2 / ids.length;
  const on = (a: number, r: number): V3 => {
    const q = 0.92 * open + r, px = x + q * Math.cos(a), pz = z + q * Math.sin(a);
    return [px, B.ground(px, pz) + 0.05, pz];
  };
  ids.forEach((id, n) => lightCurve(B, on, t * 0.4 + n * part, t * 0.4 + (n + 1) * part, dyes[id], live, 0.085, () => 1, runner((t * 0.35) % 1, 0.08)));
}

/** How long each pane of a ward takes to peel off an opened wizard (s), how many there are, and the gap between their starts. */
const PEEL = 0.85, PANES = 5, PEEL_LAG = 0.09;
/** A ward leaving an opened wizard: tall panes of its glass roll down from the top one after another, held at the hem, then slide off and thin to nothing. */
function peel(B: Batch, e: Break, t: number): void {
  if (t < 0 || t > PEEL + (PANES - 1) * PEEL_LAG) return;
  const g = B.ground(e.x, e.z), dye = dyes[e.dye], NU = 10, NV = 14;
  const body: RGB = [0.95 * dye[0], 0.72 * dye[1], 0.7 * dye[2]], hot: RGB = [0.5 * dye[0] + 1.3, 0.5 * dye[1] + 1.1, 0.5 * dye[2] + 0.8];
  for (let j = 0; j < PANES; j++) {
    const k = Math.max(0, Math.min(1, (t - PEEL_LAG * j) / PEEL));
    if (k >= 1) continue;
    const ease = k * k * (3 - 2 * k), a0 = (Math.PI * 2 * j) / PANES + 0.5, half = 0.56;
    const L = e.height * 0.98, slip = Math.max(0, (k - 0.45) / 0.55) ** 1.6;
    const bend = 0.05 + 4.2 * ease, out = 0.6 + 0.9 * slip, fade = Math.min(1, (1 - k) * 2.2) * Math.min(1, t * 20);
    // the hem stays put while the top rolls over: the bend gathers toward the top
    const NS = NV, prof: [number, number][] = [[0, 0]];
    for (let s = 0; s < NS; s++) {
      const a = bend * ((s + 0.5) / NS) ** 1.7, [r, h] = prof[s];
      prof.push([r + (L / NS) * Math.sin(a), h + (L / NS) * Math.cos(a)]);
    }
    const vert = (iu: number, iv: number): { p: [number, number, number]; c: RGB; a: number } => {
      const u = (2 * iu) / NU - 1, v = iv / NV, a = a0 + u * half * (1 - 0.15 * ease), r = out + prof[iv][0];
      // glass: a clear amber body, a narrow sheen where it turns, and a deeper edge that the light catches
      const turn = bend * v ** 1.7, sheen = Math.exp(-(((turn - 1.1) / 0.24) ** 2)) * (0.45 + 0.55 * u * u), edge = Math.max(u ** 8, v ** 14);
      const p = Math.min(1, 0.8 * sheen + 0.35 * edge);
      return {
        p: [e.x + r * Math.cos(a), Math.max(g + 0.05, g + 0.06 + prof[iv][1]), e.z + r * Math.sin(a)],
        c: [body[0] + (hot[0] - body[0]) * p, body[1] + (hot[1] - body[1]) * p, body[2] + (hot[2] - body[2]) * p],
        a: fade * Math.min(0.9, 0.3 + 0.45 * sheen + 0.55 * edge),
      };
    };
    for (let iu = 0; iu < NU; iu++) for (let iv = 0; iv < NV; iv++) {
      const a = vert(iu, iv), b = vert(iu + 1, iv), c = vert(iu + 1, iv + 1), d = vert(iu, iv + 1);
      B.tri(B.glowBuf, a.p, b.p, c.p, a.c, a.a, b.c, b.a, c.c, c.a);
      B.tri(B.glowBuf, a.p, c.p, d.p, a.c, a.a, c.c, c.a, d.c, d.a);
    }
  }
}

// Carry a little of the coat beyond the silhouette. The wall-sized features in the
// glass alone can shrink to subpixel lines on a wizard at the game camera.
function spill(B: Batch, x: number, y: number, z: number, r: number, h: number, age: number, hold: number, coat: number[]): void {
  const live = Math.min(1, age * 4) * Math.sqrt(hold);
  for (let n = 0; n < coat.length; n += 2) {
    const id = coat[n],
      power = coat[n + 1];
    if (!id || id === 5) continue;
    // Keep a pair of secondary arcs on opposite visible edges, even at low power.
    const flank = id === 4 && n > 0;
    const count = flank ? 2 : Math.ceil((id === 4 ? 5 : 19) * power);
    for (let j = 0; j < count; j++) {
      const seed = flank ? Math.atan2(B.right.z, B.right.x) + j * Math.PI - 0.47 : j * 2.4 + id;
      const a = seed + 0.24 * Math.sin(age * 2 + seed);
      const phase = age * (id === 4 ? 2.4 : 0.65 + 0.14 * Math.cos(seed)) + j * (flank ? 0.5 : 0.618);
      const p = phase % 1,
        alpha = live * Math.sin(Math.PI * p);
      const up = id !== 2 && id !== 3;
      const radius = r * (0.81 + 0.38 * Math.sin(p * Math.PI));
      const px = x + radius * Math.cos(a),
        pz = z + radius * Math.sin(a),
        py = y + h * (up ? p - 0.5 : 0.5 - p);
      if (id === 4) {
        const pts: [number, number, number][] = [];
        for (let k = 0; k <= 10; k++) {
          const q = k / 10,
            angle = a + q * 0.94 + 0.15 * Math.sin(k * 21 + Math.floor(phase * 4));
          const rad = r * (0.77 + 0.49 * Math.sin(q * Math.PI) + 0.11 * Math.sin(k * 17 + Math.floor(phase * 7)));
          pts.push([x + rad * Math.cos(angle), y + h * (q - 0.5) * 0.72, z + rad * Math.sin(angle)]);
        }
        B.ribbon(B.glowBuf, pts, flank ? 0.27 : 0.19, dyes[id], alpha, [0.33, 0.04, 1], alpha, 0.05);
        B.ribbon(B.glowBuf, pts, 0.083, [1.5, 1.2, 2], alpha, [1, 1, 1.6], alpha, 0.014);
      } else if (id === 1) {
        const rise = alpha * (0.36 + 0.52 * power);
        const curl = 0.16 * Math.sin(3 * a + 6 * age);
        const path: [number, number, number][] = [
          [px, py, pz], [px + curl, py + rise * 0.44, pz], [px - curl * 0.55, py + rise, pz],
        ];
        B.ribbon(B.glowBuf, path, 0.21 * alpha, [1.2, 0.12, 0.002], alpha, [1, 0.036, 0.001], 0, 0.008);
        B.ribbon(B.glowBuf, path, 0.104 * alpha, [2, 1.01, 0.033], alpha, [1.5, 0.32, 0.014], 0, 0.005);
      } else if (id === 3) {
        const dy = -(0.16 + 0.36 * power) * alpha;
        B.ribbon(
          B.glowBuf,
          [
            [px, py, pz],
            [px + 0.05 * Math.sin(a), py + dy * 0.5, pz],
            [px, py + dy, pz],
          ],
          0.115,
          dyes[id],
          alpha,
          [0.35, 0.92, 1],
          alpha,
          0.018
        );
        B.blob(B.glowBuf, px, py, pz, 0.13, [0.42, 0.86, 1], alpha);
      } else {
        if (id === 7) {
          // Let vapour boil up at the flanks without masking the robe.
          const drift = p * (0.38 + 0.17 * Math.sin(a + age));
          const across = Math.abs((px + drift - x) * B.right.x + (pz - z) * B.right.z);
          const opacity = alpha * Math.min(1, (across / r) ** 2);
          B.blob(B.glowBuf, px + drift, py, pz, 0.47 + p * 0.48, [0.29, 0.23, 0.25], opacity * 0.56);
          B.blob(B.glowBuf, px + drift, py + 0.2, pz, 0.43 + p * 0.42, [1, 0.91, 0.83], opacity * 0.77);
          continue;
        }
        const mist = id === 2;
        if (mist) B.blob(B.tintBuf, px, py, pz, 0.44, dyes[id], alpha * 0.38);
        B.blob(B.glowBuf, px, py, pz, mist ? 0.085 : 0.15, dyes[id], alpha);
      }
    }
  }
}
