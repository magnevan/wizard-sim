import * as THREE from 'three';
import { ARMS, DISPELLED, EL, EV, MAX_SEATS, WARD, opened, wornGlass, type World } from '@wizard-sim/sim';
import { bodyHeight } from '../hud-marks';
import { glassCoats, holdOf } from './force-field';
import type { StandinFrame } from './standins';
import type { Batch, RGB } from './standins-batch';
import { sceneX, sceneZ } from '../scene-map';
import { surface } from './ward-glass';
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
/** s: long since raised, or struck. */
const STANDING = 60;
interface Contact { dx: number; dz: number }
interface Skin extends Contact {
  tick: number;
  born: number;
  kind: number;
  shots: number;
  /** How many casters' wards it stands for. */
  count: number;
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
/** Somebody warded who is no body of the sim's (the Water well's keeper): their skinned mesh, where they stand (sim u), how tall they are, u, and the ward's runes by element. */
export interface Warded { readonly mesh: THREE.Mesh; readonly x: number; readonly z: number; readonly h: number; readonly els: Uint8Array }

export class WardFx {
  readonly group = new THREE.Group();
  private meshes: { mesh: THREE.Mesh; material: THREE.ShaderMaterial; source: THREE.Mesh }[] = [];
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
      // the glass wards from every caster are drawn as one
      const worn = i < MAX_SEATS && b.kind[i] && s.active[i] && s.ward[i] ? wornGlass(w, i) : undefined, glass = !!worn?.ks.length;
      if (glass || this.log.has(2 * i)) this.record(w, i, false, glass ? WARD.ward : 0, glass ? glassCoats(worn!.els, 0)[0] : 0, worn?.hp ?? 0, worn?.ks.length ?? 0);
      if (b.kind[i] && b.blessT[i]) {
        let best = 0;
        for (let c = 1; c < 5; c++) if (b.bless[i * 5 + c] > b.bless[i * 5 + best]) best = c;
        this.record(w, i, true, 1, resistance[best]);
      } else if (this.log.has(2 * i + 1)) this.record(w, i, true, 0, 0);
    }
    this.ends = this.ends.filter((e) => tick - e.tick < 1800);
  }

  private record(w: World, i: number, faint: boolean, kind: number, dye: number, shots = 0, count = 0): void {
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
    const raise = kind && (kind !== prev?.kind || (!faint && (prev.dye !== dye || count > prev.count || (count === prev.count && shots > prev.shots))));
    const fell = !faint && !!kind && !!prev?.kind && count < prev.count; // one caster's went, the others' stand
    const hit = (b.lastHit[i] > 0 && b.lastHit[i] === tick - 1 && prev?.hit !== tick);
    if (!raise && !hit && !fell && prev?.kind === kind && prev.dye === dye) return;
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
    const dispelled = !faint && (!kind || fell) && w.events.some((e) => e.ev === EV.dispel && e.who === i && e.amount === DISPELLED.wardBroken);
    if (prev?.kind && (!kind || raise || fell) && !dispelled) {
      this.ends.push({ tick, x: b.x[i], z: b.y[i], height: bodyHeight(w, i), dye: prev.dye, faint, peel: !faint && !kind && opened(w, i), dx, dz, simultaneous });
    }
    history.push({
      tick,
      born: raise ? tick : (prev?.born ?? tick),
      kind,
      dye,
      shots,
      count,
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

  /** The n-th shell, over `source`, in the surface of these elements. */
  private skin(n: number, source: THREE.Mesh, ids: number[], name: string): { mesh: THREE.Mesh; material: THREE.ShaderMaterial; source: THREE.Mesh } {
    let slot = this.meshes[n];
    if (!slot || slot.source !== source) {
      if (slot) {
        this.group.remove(slot.mesh);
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
      slot = this.meshes[n] = { mesh, material, source };
    } else if (slot.mesh.name !== name) {
      slot.material.dispose();
      slot.mesh.material = slot.material = surface(ids);
      slot.mesh.name = name;
    }
    return slot;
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
      const glass = wornGlass(w, i), coat = faint ? [a.dye, 0.65, 0, 0] : glassCoats(glass.els, 0);
      const worn = coat.filter((id, j) => j % 2 === 0 && id > 0 && id < 8);
      // until its program is ready it wears its lead elements alone, or the bare mirror
      let ids = worn;
      while (ids.length && !this.firstUse.ready(this.keep(ids))) ids = ids.slice(0, -1);
      const name = 'ward.' + (ids.join('.') || (faint ? 'physical' : 'mirror'));
      const source = f.wardMesh?.(i);
      if (!source) continue;
      const slot = this.skin(used, source, ids, name);
      used++;
      const { mesh, material } = slot;
      mesh.visible = true;
      const strength = faint
        ? Math.sqrt(Math.min(1, b.bless[i * 5 + resistance.indexOf(a.dye)] / ARMS.blessRate))
        : Math.max(0, ...glass.ks.map((k) => holdOf(w, s.wardBy[k])));
      const r = 0.66, halfHeight = h * 0.5;
      const y = B.ground(x, z) + halfHeight;
      const U = material.uniforms, dt = Math.max(0, f.t - a.hit / 60);
      source.updateWorldMatrix(true, false);
      mesh.matrix.copy(source.matrixWorld);
      mesh.matrixWorldNeedsUpdate = true;
      U.origin.value.set(sceneX(0), 0, sceneZ(0));
      U.center.value.set(x, y, z, halfHeight);
      const age = Math.max(0, f.t - a.born / 60);
      if (!faint) spill(B, x, y, z, r, h, age, strength, coat);
      U.uTime.value = f.t;
      U.coat.value.fromArray(coat);
      U.state.value.set(strength, age, faint, Number(!faint && !!glass.els[EL.life - 1]));
      if (coat.length > 4) U.extras.value.set(coat[4], coat[5], coat[6] ?? 0, coat[7] ?? 0);
      U.dye.value.fromArray(dyes[a.dye]);
      const len = Math.hypot(a.dx, a.dz) || 1;
      U.strike.value.set(a.dx / len, -0.08, a.dz / len, dt);
      // Each bolt carries a separate glint, even when a second hits before the first ripple fades.
      for (let j = list.length - 1; j >= 0 && list[j].tick >= (f.t - 0.18) * 60; j--) {
        const hit = list[j];
        if (hit.tick !== hit.hit || hit.born !== a.born) continue;
        this.flash(B, f, x, y, z, r, hit, Math.max(0, f.t - hit.tick / 60), faint ? 0.45 : 1);
      }
      if (U.state.value.w) {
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
    for (const o of f.warded ?? []) {
      const coat = glassCoats(o.els, 0);
      let ids = coat.filter((id, j) => j % 2 === 0 && id > 0 && id < 8);
      while (ids.length && !this.firstUse.ready(this.keep(ids))) ids = ids.slice(0, -1);
      const { mesh, material } = this.skin(used, o.mesh, ids, 'ward.' + (ids.join('.') || 'mirror')), U = material.uniforms, half = o.h / 2, y = B.ground(o.x, o.z) + half;
      used++;
      mesh.visible = true;
      o.mesh.updateWorldMatrix(true, false);
      mesh.matrix.copy(o.mesh.matrixWorld);
      mesh.matrixWorldNeedsUpdate = true;
      U.origin.value.set(sceneX(0), 0, sceneZ(0));
      U.center.value.set(o.x, y, o.z, half);
      spill(B, o.x, y, o.z, 0.66, o.h, STANDING, 1, coat);
      U.uTime.value = f.t;
      U.coat.value.fromArray(coat);
      U.state.value.set(1, STANDING, 0, 0);
      U.dye.value.fromArray(dyes[coat[0]]);
      U.strike.value.set(1, -0.08, 0, STANDING);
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
