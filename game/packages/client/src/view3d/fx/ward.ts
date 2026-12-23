import * as THREE from 'three';
import { ARMS, DISPELLED, EV, MAX_SEATS, WARD, opened, wornGlass, type World } from '@wizard-sim/sim';
import { bodyHeight } from '../hud-marks';
import { glassCoats, holdOf } from './force-field';
import type { StandinFrame } from './standins';
import type { Batch, RGB } from './standins-batch';
import { sceneX, sceneZ } from '../scene-map';
import { arcOf, arcOver, coloursOf, dyes, growthOf } from './ward-arc';
import { surface } from './ward-glass';
import { FirstUse } from './first-use';

/** The coat id (ward-arc.ts dyes) of each resistance column. */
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
   * last. The loading screen compiles the mirror, and the imbue's elements follow in play.
   * why: code/2026-12-23-shields-ready-soon-after-load
   */
  private looks = new Map<number, THREE.Mesh>();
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
    for (const id of [0, ...resistance]) if (id < 8) this.keep(id);
  }

  private keep(id: number): THREE.Mesh {
    let mesh = this.looks.get(id);
    if (!mesh) {
      // (skinned, as a wizard's body is: that is part of the program)
      mesh = new THREE.SkinnedMesh(this.shape, surface(id));
      mesh.name = 'ward.kept'; mesh.visible = false;
      this.looks.set(id, mesh);
      if (id) { this.kept.add(mesh); this.firstUse.later(mesh); } else this.group.add(mesh);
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

  /** The n-th shell, over `source`, in the surface of coat `id`. */
  private skin(n: number, source: THREE.Mesh, id: number, name: string): { mesh: THREE.Mesh; material: THREE.ShaderMaterial; source: THREE.Mesh } {
    let slot = this.meshes[n];
    if (!slot || slot.source !== source) {
      if (slot) {
        this.group.remove(slot.mesh);
        slot.material.dispose();
      }
      // A shallow clone shares the geometry, skeleton and bind transform.
      // Keep its matrix in scene space for skinning, then shift into FX space in GLSL.
      const material = surface(id);
      const mesh = source.clone(false);
      mesh.material = material;
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = mesh.receiveShadow = false;
      mesh.name = name;
      this.group.add(mesh);
      slot = this.meshes[n] = { mesh, material, source };
    } else if (slot.mesh.name !== name) {
      slot.material.dispose();
      slot.mesh.material = slot.material = surface(id);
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
        grow = growthOf(w, i),
        h = bodyHeight(w, i) * grow;
      const glass = wornGlass(w, i);
      // the imbue takes its element's look (bare until its program is ready), a ward the gold of the plain one
      const dyed = faint && a.dye < 8 && this.firstUse.ready(this.keep(a.dye)) ? a.dye : 0;
      const name = 'ward.' + (dyed || (faint ? 'physical' : 'mirror'));
      const source = f.wardMesh?.(i);
      if (!source) continue;
      const slot = this.skin(used, source, dyed, name);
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
      U.uTime.value = f.t;
      U.coat.value.set(0, faint ? 0.65 : 0, 0, 0);
      U.state.value.set(strength, age, faint);
      U.dye.value.fromArray(dyes[faint ? a.dye : 0]);
      const len = Math.hypot(a.dx, a.dz) || 1;
      U.strike.value.set(a.dx / len, -0.08, a.dz / len, dt);
      const colours = faint || b.downed[i] ? [] : arcOf(w, i);
      if (colours.length) arcOver(B, x, y - halfHeight, z, f.t, age, strength, dt < 0.25 ? 1 - dt / 0.25 : 0, grow, colours);
      // Each bolt carries a separate glint, even when a second hits before the first ripple fades.
      for (let j = list.length - 1; j >= 0 && list[j].tick >= (f.t - 0.18) * 60; j--) {
        const hit = list[j];
        if (hit.tick !== hit.hit || hit.born !== a.born) continue;
        this.flash(B, f, x, y, z, r, hit, Math.max(0, f.t - hit.tick / 60), faint ? 0.45 : 1);
      }
    }
    for (const o of f.warded ?? []) {
      const { mesh, material } = this.skin(used, o.mesh, 0, 'ward.mirror'), U = material.uniforms, half = o.h / 2, y = B.ground(o.x, o.z) + half;
      used++;
      mesh.visible = true;
      o.mesh.updateWorldMatrix(true, false);
      mesh.matrix.copy(o.mesh.matrixWorld);
      mesh.matrixWorldNeedsUpdate = true;
      U.origin.value.set(sceneX(0), 0, sceneZ(0));
      U.center.value.set(o.x, y, o.z, half);
      U.uTime.value = f.t;
      U.coat.value.set(0, 0, 0, 0);
      U.state.value.set(1, STANDING, 0);
      U.dye.value.fromArray(dyes[0]);
      U.strike.value.set(1, -0.08, 0, STANDING);
      const colours = coloursOf(o.els);
      if (colours.length) arcOver(B, o.x, y - half, o.z, f.t, STANDING, 1, 0, 1, colours);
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
